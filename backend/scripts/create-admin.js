import dotenv from "dotenv";
import bcrypt from "bcrypt";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import database from "../database.js";

const envPath = process.env.DOTENV_CONFIG_PATH ?? new URL("../.env", import.meta.url);

// Opret lokal konfiguration uden at overskrive en eksisterende .env.
if (!existsSync(envPath)) {
  const secret = randomBytes(32).toString("hex");
  const password = randomBytes(18).toString("base64url");

  writeFileSync(
    envPath,
    [
      "PORT=5054",
      `SESSION_SECRET=${secret}`,
      "ADMIN_EMAIL=admin@foliocms.local",
      `ADMIN_PASSWORD=${password}`,
      "",
    ].join("\n"),
    { mode: 0o600 },
  );
}

dotenv.config({ path: envPath, quiet: true });

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;

if (!email || !email.includes("@")) {
  throw new Error("Set ADMIN_EMAIL in backend/.env");
}

if (!password || password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
  throw new Error(
    "ADMIN_PASSWORD must contain at least 12 characters and at most 72 bytes",
  );
}

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error("SESSION_SECRET must contain at least 32 characters");
}

const passwordHash = await bcrypt.hash(password, 12);

database
  .prepare(
    `
  INSERT INTO users (email, password_hash, role)
  VALUES (?, ?, 'admin')
  ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash
`,
  )
  .run(email, passwordHash);

database.close();

console.log("Admin ready. Find your local login details in backend/.env.");
