import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import {
  mkdtemp,
  writeFile,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout } from "node:timers/promises";
import Database from "better-sqlite3";
import bcrypt from "bcrypt";

const backendPath = fileURLToPath(new URL("../", import.meta.url));

test("FolioCMS: projects, sessions and authorization", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "folio-cms-test-"));
  const envFile = join(directory, ".env");
  const databasePath = join(directory, "users.sqlite");
  const email = "admin@example.com";
  const password = "Only-for-automated-tests-42";
  let server;
  let baseUrl;

  await writeFile(
    envFile,
    [
      "SESSION_SECRET=test-only-session-secret-with-more-than-32-characters",
      `ADMIN_EMAIL=${email}`,
      `ADMIN_PASSWORD=${password}`,
      "",
    ].join("\n"),
  );

  const environment = {
    ...process.env,
    NODE_ENV: "test",
    DOTENV_CONFIG_PATH: envFile,
    DATABASE_PATH: databasePath,
    SESSION_SECRET: "test-only-session-secret-with-more-than-32-characters",
    ADMIN_EMAIL: email,
    ADMIN_PASSWORD: password,
  };

  async function startServer() {
    const socket = createServer();
    socket.listen(0, "127.0.0.1");
    await once(socket, "listening");
    const port = socket.address().port;
    await new Promise((resolve) => socket.close(resolve));
    baseUrl = `http://127.0.0.1:${port}`;

    server = spawn(process.execPath, ["app.js"], {
      cwd: backendPath,
      env: { ...environment, PORT: String(port) },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let output = "";
    server.stdout.on("data", (chunk) => {
      output += chunk;
    });
    server.stderr.on("data", (chunk) => {
      output += chunk;
    });

    for (let attempt = 0; attempt < 100; attempt++) {
      if (server.exitCode !== null) throw new Error(output);
      if (output.includes("Server running")) return;
      await setTimeout(50);
    }
    throw new Error("Server startup timed out: " + output);
  }

  async function stopServer() {
    if (server && server.exitCode === null) {
      server.kill("SIGTERM");
      await once(server, "exit");
    }
  }

  async function request(path, { method = "GET", body, cookie, headers = {} } = {}) {
    const response = await fetch(baseUrl + path, {
      method,
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(5000),
    });
    const text = await response.text();
    return {
      status: response.status,
      headers: response.headers,
      body:
        response.headers.get("content-type")?.includes("application/json") && text
          ? JSON.parse(text)
          : text,
    };
  }

  function seedAdmin() {
    execFileSync(process.execPath, ["scripts/create-admin.js"], {
      cwd: backendPath,
      env: environment,
      stdio: "pipe",
    });
  }

  let cookie;

  try {
    seedAdmin();
    await startServer();

    await t.test("SQLite contains a hashed admin and setup is repeatable", async () => {
      seedAdmin();
      const database = new Database(databasePath);
      const users = database.prepare("SELECT * FROM users").all();
      database.close();
      assert.equal(users.length, 1);
      assert.equal(users[0].email, email);
      assert.notEqual(users[0].password_hash, password);
      assert.equal(await bcrypt.compare(password, users[0].password_hash), true);
    });

    await t.test("anonymous access is denied by the backend", async () => {
      assert.equal((await request("/api/projects")).status, 200);
      for (const [method, path] of [
        ["GET", "/api/auth/me"],
        ["GET", "/api/admin/projects"],
        ["GET", "/api/github/example/repo"],
        ["PATCH", "/api/admin/projects/order"],
        ["POST", "/api/auth/logout"],
        ["POST", "/api/projects"],
        ["PATCH", "/api/projects/1"],
        ["DELETE", "/api/projects/1"],
      ]) {
        assert.equal((await request(path, { method })).status, 401, path);
      }
    });

    await t.test("wrong passwords, unknown users and SQL injection fail", async () => {
      const wrong = await request("/api/auth/login", {
        method: "POST",
        body: { email, password: "wrong" },
      });
      const unknown = await request("/api/auth/login", {
        method: "POST",
        body: { email: "unknown@example.com", password },
      });
      const injection = await request("/api/auth/login", {
        method: "POST",
        body: { email: "' OR 1=1 --", password },
      });
      assert.equal(wrong.status, 401);
      assert.equal(unknown.status, 401);
      assert.equal(injection.status, 401);
      assert.deepEqual(wrong.body, unknown.body);
      assert.equal(
        (await request("/api/auth/login", { method: "POST", body: {} })).status,
        400,
      );
    });

    await t.test(
      "login creates a safe session without exposing the password",
      async () => {
        const result = await request("/api/auth/login", {
          method: "POST",
          body: { email, password },
        });
        assert.equal(result.status, 200);
        assert.deepEqual(result.body, { id: 1, email, role: "admin" });
        const setCookie = result.headers.get("set-cookie");
        assert.match(setCookie, /HttpOnly/i);
        assert.match(setCookie, /SameSite=Lax/i);
        cookie = setCookie.split(";")[0];
        const me = await request("/api/auth/me", { cookie });
        assert.equal(me.status, 200);
        assert.equal(me.headers.get("cache-control"), "no-store");
        assert.deepEqual(me.body, result.body);
      },
    );

    await t.test("cross-origin changes are rejected", async () => {
      for (const path of ["/api/auth/login", "/api/auth/logout", "/api/projects"]) {
        assert.equal(
          (
            await request(path, {
              method: "POST",
              cookie,
              body: { title: "Blocked", email, password },
              headers: { Origin: "https://another-site.example" },
            })
          ).status,
          403,
        );
      }
    });

    await t.test("project creation", async () => {
      const result = await request("/api/projects", {
        method: "POST",
        cookie,
        body: { title: "  Test project  ", description: "Test description", published: true },
      });
      assert.equal(result.status, 201);
      assert.equal(result.body.id, 1);
      assert.equal(result.body.title, "Test project");
      assert.equal((await request("/api/projects/1")).body.title, "Test project");
      assert.equal(
        (await request("/api/projects", { method: "POST", cookie, body: { title: 123 } }))
          .status,
        400,
      );
    });

    await t.test("drafts stay private until published and can be edited and removed", async () => {
      const draft = await request("/api/projects", {
        method: "POST", cookie, body: { title: "Work in progress", language: "Python" },
      });
      assert.equal(draft.status, 201);
      const path = "/api/projects/" + draft.body.id;
      assert.equal((await request(path)).status, 404);
      assert.equal((await request("/api/projects")).body.length, 1);
      assert.equal((await request("/api/admin/projects", { cookie })).body.length, 2);

      const invalid = await request(path, {
        method: "PATCH", cookie, body: { demo_url: "invalid" },
      });
      assert.equal(invalid.status, 400);
      const update = await request(path, {
        method: "PATCH", cookie, body: { title: "Finished", published: true },
      });
      assert.equal(update.status, 200);
      assert.equal(update.body.language, "Python");
      assert.equal((await request(path)).body.title, "Finished");
      await request(path, { method: "PATCH", cookie, body: { published: false } });
      assert.equal((await request(path)).status, 404);
      assert.equal((await request(path, { method: "DELETE", cookie })).status, 204);
      assert.equal((await request(path, { method: "DELETE", cookie })).status, 404);
    });

    await t.test("ordering requires each project exactly once", async () => {
      const extra = await request("/api/projects", {
        method: "POST", cookie, body: { title: "First", published: true },
      });
      const id = extra.body.id;
      const reorder = ids => request("/api/admin/projects/order", {
        method: "PATCH", cookie, body: { ids },
      });
      assert.equal((await reorder([id, id])).status, 400);
      assert.equal((await reorder([id])).status, 400);
      assert.equal((await reorder([id, 1])).status, 204);
      assert.equal((await request("/api/projects")).body[0].id, id);
      await request("/api/projects/" + id, { method: "DELETE", cookie });
    });

    await t.test("login rotates the session and logout invalidates it", async () => {
      const oldCookie = cookie;
      const login = await request("/api/auth/login", {
        method: "POST",
        cookie,
        body: { email, password },
      });
      assert.equal(login.status, 200);
      cookie = login.headers.get("set-cookie").split(";")[0];
      assert.notEqual(cookie, oldCookie);
      assert.equal((await request("/api/auth/me", { cookie: oldCookie })).status, 401);
      assert.equal(
        (await request("/api/auth/logout", { method: "POST", cookie })).status,
        204,
      );
      assert.equal((await request("/api/auth/me", { cookie })).status, 401);
      assert.equal(
        (
          await request("/api/projects", {
            method: "POST",
            cookie,
            body: { title: "Blocked" },
          })
        ).status,
        401,
      );
    });

    await t.test("a session without the admin role receives 403", async () => {
      const database = new Database(databasePath);
      database.prepare("UPDATE users SET role = 'viewer' WHERE email = ?").run(email);
      database.close();
      const login = await request("/api/auth/login", {
        method: "POST",
        body: { email, password },
      });
      assert.equal(login.status, 200);
      const viewerCookie = login.headers.get("set-cookie").split(";")[0];
      assert.equal((await request("/api/auth/me", { cookie: viewerCookie })).status, 403);
      assert.equal(
        (
          await request("/api/projects", {
            method: "POST",
            cookie: viewerCookie,
            body: { title: "Blocked" },
          })
        ).status,
        403,
      );
    });

    await t.test("repeated failed logins receive 429", async () => {
      let status;
      for (let attempt = 0; attempt < 11; attempt++) {
        status = (
          await request("/api/auth/login", {
            method: "POST",
            body: { email, password: "wrong" },
          })
        ).status;
        if (status === 429) break;
      }
      assert.equal(status, 429);
    });

    await t.test("the database survives a server restart", async () => {
      await stopServer();
      const database = new Database(databasePath);
      database.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
      database.close();
      await startServer();
      assert.equal(
        (await request("/api/auth/login", { method: "POST", body: { email, password } }))
          .status,
        200,
      );
      const projects = (await request("/api/projects")).body;
      assert.equal(projects.length, 1);
      assert.equal(projects[0].title, "Test project");
      assert.equal(projects[0].description, "Test description");
    });
  } finally {
    await stopServer();
    await rm(directory, { recursive: true, force: true });
  }
});
