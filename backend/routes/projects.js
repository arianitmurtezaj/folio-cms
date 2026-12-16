import { Router } from "express";
import requireAdmin from "../middleware/requireAdmin.js";
import database from "../database.js";

const router = Router();

function getProject(id) {
  return database.prepare("SELECT * FROM projects WHERE id = ?").get(id);
}

function validateProject(project) {
  if (typeof project.title !== "string" || !project.title.trim()) {
    return "Skriv en projekttitel.";
  }
  if (typeof project.description !== "string" || typeof project.language !== "string") {
    return "Beskrivelse og sprog skal være tekst.";
  }
  for (const url of [project.image_url, project.repository_url, project.demo_url]) {
    if (url === "") continue;
    if (typeof url !== "string" || !URL.canParse(url) || new URL(url).protocol !== "https:") {
      return "Brug gyldige HTTPS-links.";
    }
  }
  if (![true, false, 1, 0].includes(project.published)) {
    return "Ugyldig status.";
  }
}

router.get("/", (req, res) => {
  const projects = database.prepare(
    "SELECT * FROM projects WHERE published = 1 ORDER BY sort_order, id"
  ).all();
  res.json(projects);
});

router.param("id", (req, res, next, id) => {
  if (!Number.isSafeInteger(Number(id)) || Number(id) < 1) {
    return res.status(400).json({ error: "Ugyldigt projekt-ID." });
  }
  next();
});

router.get("/:id", (req, res) => {
  const project = getProject(req.params.id);
  if (!project?.published) {
    return res.status(404).json({ error: "Projektet findes ikke." });
  }
  res.json(project);
});

router.post("/", requireAdmin, (req, res) => {
  const project = {
    description: "", language: "", image_url: "", repository_url: "", demo_url: "",
    published: false, ...req.body,
  };
  const error = validateProject(project);
  if (error) return res.status(400).json({ error });

  const result = database.prepare(`
    INSERT INTO projects (title, description, language, image_url, repository_url, demo_url, published, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM projects))
  `).run(
    project.title.trim(), project.description, project.language, project.image_url,
    project.repository_url, project.demo_url, Number(project.published)
  );

  if (project.published) req.app.get("io").emit("projectsChanged");
  res.status(201).json(getProject(result.lastInsertRowid));
});

router.patch("/:id", requireAdmin, (req, res) => {
  const current = getProject(req.params.id);
  if (!current) return res.status(404).json({ error: "Projektet findes ikke." });
  if (!req.body || !Object.keys(req.body).length || Array.isArray(req.body)) {
    return res.status(400).json({ error: "Ingen ændringer angivet." });
  }

  const project = { ...current, ...req.body };
  const error = validateProject(project);
  if (error) return res.status(400).json({ error });

  database.prepare(`
    UPDATE projects SET title = ?, description = ?, language = ?, image_url = ?,
      repository_url = ?, demo_url = ?, published = ? WHERE id = ?
  `).run(
    project.title.trim(), project.description, project.language, project.image_url,
    project.repository_url, project.demo_url, Number(project.published), current.id
  );
  if (current.published || project.published) req.app.get("io").emit("projectsChanged");
  res.json(getProject(current.id));
});

router.delete("/:id", requireAdmin, (req, res) => {
  const project = getProject(req.params.id);
  if (!project) return res.status(404).json({ error: "Projektet findes ikke." });
  database.prepare("DELETE FROM projects WHERE id = ?").run(project.id);
  if (project.published) req.app.get("io").emit("projectsChanged");
  res.sendStatus(204);
});

export default router;
