import { Router } from "express";
import requireAdmin from "../middleware/requireAdmin.js";
import database from "../database.js";

const router = Router();

router.get("/", (req, res) => {
  const projects = database.prepare(
    "SELECT * FROM projects WHERE published = 1 ORDER BY sort_order, id"
  ).all();
  res.json(projects);
});

router.get("/:id", (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: "ID must be a positive number" });
  }

  const project = database.prepare(
    "SELECT * FROM projects WHERE id = ? AND published = 1"
  ).get(id);

  if (!project) {
    return res.status(404).json({ error: "Project not found" });
  }

  res.json(project);
});

router.post("/", requireAdmin, (req, res) => {
  const { title, description } = req.body ?? {};

  if (typeof title !== "string" || !title.trim()) {
    return res.status(400).json({ error: "Title is required" });
  }

  if (description !== undefined && typeof description !== "string") {
    return res.status(400).json({ error: "Description must be text" });
  }

  const result = database.prepare(`
    INSERT INTO projects (title, description, published, sort_order)
    VALUES (?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM projects))
  `).run(title.trim(), description ?? "", req.body.published === true ? 1 : 0);

  const project = database.prepare("SELECT * FROM projects WHERE id = ?").get(result.lastInsertRowid);
  res.status(201).json(project);
});

// Projektændringer er beskyttet; PATCH og DELETE er endnu placeholders.
router.patch("/:id", requireAdmin, (req, res) => {
  res.status(501).json({ error: "Not implemented yet" });
});

router.delete("/:id", requireAdmin, (req, res) => {
  res.status(501).json({ error: "Not implemented yet" });
});

export default router;
