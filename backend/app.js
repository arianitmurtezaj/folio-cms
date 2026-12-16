import "dotenv/config";
import { createServer } from "node:http";
import { Server } from "socket.io";
import express from "express";
import session from "express-session";
import sqliteSessionStore from "better-sqlite3-session-store";
import database from "./database.js";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import projectsRouter from "./routes/projects.js";
import authRouter from "./routes/auth.js";
import adminRouter from "./routes/admin.js";
import githubRouter from "./routes/github.js";
import requireAdmin from "./middleware/requireAdmin.js";

const app = express();
const server = createServer(app);
const io = new Server(server);
app.set("io", io);
const PORT = Number(process.env.PORT ?? 5054);
const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret || sessionSecret.length < 32) {
  throw new Error("Run npm run setup before starting the server");
}

const frontendPath = fileURLToPath(new URL("../frontend/dist/", import.meta.url));

app.use(express.json());

// Biblioteket opretter selv sessions-tabellen i vores SQLite-database.
const SQLiteStore = sqliteSessionStore(session);

app.use(
  session({
    store: new SQLiteStore({ client: database }),
    name: "folio-cms.sid",
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 2 * 60 * 60 * 1000,
    },
  }),
);

app.use("/api/auth", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// Afvis ændringer, som en browser sender fra en anden origin.
app.use((req, res, next) => {
  const origin = req.get("origin");
  const expectedOrigin = `${req.protocol}://${req.get("host")}`;

  if (
    ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) &&
    origin &&
    origin !== expectedOrigin
  ) {
    return res.status(403).json({ error: "Origin not allowed" });
  }

  next();
});

// Endpoints
app.use("/api/admin", requireAdmin, adminRouter);
app.use("/api/github", githubRouter);
app.use("/api/projects", projectsRouter);
app.use("/api/auth", authRouter);

if (existsSync(frontendPath)) {
  app.use(express.static(frontendPath));

  // SPA-routes til Svelte.
  app.get(["/", "/login", "/admin", "/projects/:id"], (req, res) => {
    res.sendFile("index.html", { root: frontendPath });
  });
}

app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Fejlhåndtering
app.use((error, req, res, next) => {
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON" });
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body too large" });
  }

  if (error.status === 415) {
    return res.status(415).json({ error: "Unsupported media type" });
  }

  res.status(500).json({ error: "Internal server error" });
});

server.listen(PORT, () => {
  const port = server.address().port;
  console.log(`Server running on http://localhost:${port}`);
  // Når en anden Node-proces har startet serveren, får den portnummeret.
  if (process.send) process.send(port);
});
