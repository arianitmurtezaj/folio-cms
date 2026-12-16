import { Router } from "express";
import requireAdmin from "../middleware/requireAdmin.js";

const router = Router();

const projects = [
  {
    id: 1,
    title: "FolioCMS",
    description: "My personal portfolio management system",
  },
];

router.get("/", (req, res) => {
  res.json(projects);
});

router.get("/:id", (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: "ID must be a positive number" });
  }

  const project = projects.find((project) => project.id === id);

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

  const newProject = {
    id: Math.max(0, ...projects.map((project) => project.id)) + 1,
    title: title.trim(),
    description: description ?? "",
  };

  projects.push(newProject);

  res.status(201).json(newProject);
});

// Projektændringer er beskyttet; PATCH og DELETE er endnu placeholders.
router.patch("/:id", requireAdmin, (req, res) => {
  res.status(501).json({ error: "Not implemented yet" });
});

router.delete("/:id", requireAdmin, (req, res) => {
  res.status(501).json({ error: "Not implemented yet" });
});

export default router;
