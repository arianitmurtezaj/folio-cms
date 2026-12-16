import { test, before, beforeEach, afterEach, after } from "node:test";
import assert from "node:assert/strict";
import { fork, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import bcrypt from "bcrypt";

// Testene bruger deres egen database, konfiguration og ledige port.
const folder = mkdtempSync(join(tmpdir(), "folio-cms-test-"));
const credentials = { email: "admin@example.com", password: "Only-for-automated-tests-42" };
const env = {
  ...process.env,
  NODE_ENV: "test",
  PORT: "0",
  DOTENV_CONFIG_PATH: join(folder, ".env"),
  DATABASE_PATH: join(folder, "test.sqlite"),
  SESSION_SECRET: "test-only-session-secret-with-more-than-32-characters",
  ADMIN_EMAIL: credentials.email,
  ADMIN_PASSWORD: credentials.password,
};

const backend = join(import.meta.dirname, "..");
let database;
let server;
let baseUrl;

function createAdmin() {
  execFileSync(process.execPath, ["scripts/create-admin.js"], { cwd: backend, env });
}

async function startServer() {
  server = fork("app.js", { cwd: backend, env, execArgv: [] });
  const [port] = await once(server, "message", { signal: AbortSignal.timeout(10000) });
  baseUrl = "http://127.0.0.1:" + port;
}

async function stopServer() {
  if (server && server.exitCode === null && !server.killed) {
    server.kill();
    await once(server, "exit");
  }
}

before(() => {
  createAdmin();
  database = new Database(env.DATABASE_PATH);
});

// Start serveren først, så både projects og sessions findes.
beforeEach(async () => {
  await startServer();
  database.exec("DELETE FROM projects; DELETE FROM sessions;");
});

afterEach(stopServer);

after(() => {
  database?.close();
  rmSync(folder, { recursive: true, force: true });
});

async function request(method, path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  if (options.cookie) headers.Cookie = options.cookie;
  if (options.origin) headers.Origin = options.origin;

  const response = await fetch(baseUrl + path, {
    method,
    headers,
    body: JSON.stringify(options.body),
    signal: AbortSignal.timeout(5000),
  });

  let body = null;
  if (response.status !== 204) body = await response.json();
  return { status: response.status, headers: response.headers, body };
}

async function login(cookie) {
  const result = await request("POST", "/api/auth/login", { body: credentials, cookie });
  assert.equal(result.status, 200);
  return result.headers.get("set-cookie").split(";")[0];
}

async function createProject(cookie, fields) {
  const result = await request("POST", "/api/projects", { cookie, body: fields });
  assert.equal(result.status, 201);
  return result.body;
}

test("setup keeps one admin with a hashed password", async () => {
  createAdmin();
  const users = database.prepare("SELECT * FROM users").all();
  assert.equal(users.length, 1);
  assert.equal(users[0].email, credentials.email);
  assert.notEqual(users[0].password_hash, credentials.password);
  assert.equal(await bcrypt.compare(credentials.password, users[0].password_hash), true);
});

test("anonymous users can only read public projects", async () => {
  const list = await request("GET", "/api/projects");
  assert.equal(list.status, 200);
  const protectedRoutes = [
    ["GET", "/api/auth/me"],
    ["GET", "/api/admin/projects"],
    ["GET", "/api/github/example/repo"],
    ["PATCH", "/api/admin/projects/order"],
    ["POST", "/api/auth/logout"],
    ["POST", "/api/projects"],
    ["PATCH", "/api/projects/1"],
    ["DELETE", "/api/projects/1"],
  ];
  for (const [method, path] of protectedRoutes) {
    const response = await request(method, path);
    assert.equal(response.status, 401, path);
  }
});

test("wrong passwords, unknown users and SQL injection fail", async () => {
  const invalidLogins = [
    { email: credentials.email, password: "wrong" },
    { email: "unknown@example.com", password: credentials.password },
    { email: "' OR 1=1 --", password: credentials.password },
  ];
  for (const body of invalidLogins) {
    const result = await request("POST", "/api/auth/login", { body });
    assert.equal(result.status, 401);
    assert.deepEqual(result.body, { error: "Invalid email or password" });
  }
  const empty = await request("POST", "/api/auth/login", { body: {} });
  assert.equal(empty.status, 400);
});

test("login creates a session without exposing the password", async () => {
  const result = await request("POST", "/api/auth/login", { body: credentials });
  const user = { id: 1, email: credentials.email, role: "admin" };
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, user);
  const header = result.headers.get("set-cookie");
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Lax/i);

  const me = await request("GET", "/api/auth/me", { cookie: header.split(";")[0] });
  assert.equal(me.status, 200);
  assert.equal(me.headers.get("cache-control"), "no-store");
  assert.deepEqual(me.body, user);
});

test("cross-origin changes are rejected", async () => {
  const cookie = await login();
  for (const path of ["/api/auth/login", "/api/auth/logout", "/api/projects"]) {
    const result = await request("POST", path, {
      cookie, origin: "https://another-site.example", body: { ...credentials, title: "Blocked" },
    });
    assert.equal(result.status, 403);
  }
});

test("creating a project trims the title and rejects invalid input", async () => {
  const cookie = await login();
  const project = await createProject(cookie, { title: "  Test project  ", published: true });
  const result = await request("GET", "/api/projects/" + project.id);
  assert.equal(result.body.title, "Test project");

  const invalid = await request("POST", "/api/projects", { cookie, body: { title: 123 } });
  assert.equal(invalid.status, 400);
});

test("only the admin can see drafts in the project list", async () => {
  const cookie = await login();
  const draft = await createProject(cookie, { title: "Private" });
  const admin = await request("GET", "/api/admin/projects", { cookie });
  const publicList = await request("GET", "/api/projects");
  const details = await request("GET", "/api/projects/" + draft.id);
  assert.deepEqual(admin.body, [draft]);
  assert.deepEqual(publicList.body, []);
  assert.equal(details.status, 404);
});

test("edit, publish, hide and delete a project", async () => {
  const cookie = await login();
  const draft = await createProject(cookie, { title: "Draft", language: "Python" });
  const path = "/api/projects/" + draft.id;
  const invalid = await request("PATCH", path, { cookie, body: { demo_url: "invalid" } });
  assert.equal(invalid.status, 400);

  const update = await request("PATCH", path, {
    cookie, body: { title: "Finished", published: true },
  });
  assert.equal(update.status, 200);
  assert.equal(update.body.language, "Python");
  const visible = await request("GET", path);
  assert.equal(visible.body.title, "Finished");

  await request("PATCH", path, { cookie, body: { published: false } });
  const hidden = await request("GET", path);
  assert.equal(hidden.status, 404);
  const deleted = await request("DELETE", path, { cookie });
  const missing = await request("DELETE", path, { cookie });
  assert.equal(deleted.status, 204);
  assert.equal(missing.status, 404);
});

test("ordering requires each project exactly once", async () => {
  const cookie = await login();
  const a = await createProject(cookie, { title: "A", published: true });
  const b = await createProject(cookie, { title: "B", published: true });

  function reorder(ids) {
    return request("PATCH", "/api/admin/projects/order", { cookie, body: { ids } });
  }

  for (const ids of [[a.id, a.id], [a.id], [a.id, -1]]) {
    const invalid = await reorder(ids);
    assert.equal(invalid.status, 400);
  }
  const saved = await reorder([b.id, a.id]);
  assert.equal(saved.status, 204);
  const list = await request("GET", "/api/projects");
  assert.deepEqual(list.body.map(project => project.title), ["B", "A"]);
});

test("a new login replaces the old session and logout ends it", async () => {
  const oldCookie = await login();
  const cookie = await login(oldCookie);
  assert.notEqual(cookie, oldCookie);
  const oldSession = await request("GET", "/api/auth/me", { cookie: oldCookie });
  assert.equal(oldSession.status, 401);

  const logout = await request("POST", "/api/auth/logout", { cookie });
  assert.equal(logout.status, 204);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM sessions").get().count, 0);
  const me = await request("GET", "/api/auth/me", { cookie });
  const blocked = await request("POST", "/api/projects", { cookie, body: { title: "Blocked" } });
  assert.equal(me.status, 401);
  assert.equal(blocked.status, 401);
});

test("a user without the admin role receives 403", async () => {
  database.exec("UPDATE users SET role = 'viewer'");
  try {
    const cookie = await login();
    const me = await request("GET", "/api/auth/me", { cookie });
    const blocked = await request("POST", "/api/projects", { cookie, body: { title: "Blocked" } });
    assert.equal(me.status, 403);
    assert.equal(blocked.status, 403);
  } finally {
    database.exec("UPDATE users SET role = 'admin'");
  }
});

test("an expired session cannot access the dashboard API", async () => {
  const cookie = await login();
  // Simulér udløb i testdatabasen i stedet for at vente to timer.
  database.exec("UPDATE sessions SET expire = datetime('now', '-1 minute')");
  const result = await request("GET", "/api/admin/projects", { cookie });
  assert.equal(result.status, 401);
});

test("the project and the same session survive a server restart", async () => {
  const cookie = await login();
  await createProject(cookie, { title: "Test", description: "Saved", published: true });
  await stopServer();
  await startServer();

  const me = await request("GET", "/api/auth/me", { cookie });
  assert.equal(me.status, 200);
  assert.equal(me.body.email, credentials.email);

  const projects = await request("GET", "/api/projects");
  assert.equal(projects.body.length, 1);
  assert.equal(projects.body[0].title, "Test");
  assert.equal(projects.body[0].description, "Saved");
});

test("the eleventh failed login is rate limited", async () => {
  const body = { email: credentials.email, password: "wrong" };
  for (let attempt = 1; attempt <= 10; attempt++) {
    const failed = await request("POST", "/api/auth/login", { body });
    assert.equal(failed.status, 401);
  }
  const limited = await request("POST", "/api/auth/login", { body });
  assert.equal(limited.status, 429);
});
