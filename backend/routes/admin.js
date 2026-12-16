import { Router } from "express";
import database from "../database.js";

const router = Router();

router.get("/projects", (req, res) => {
  const projects = database.prepare("SELECT * FROM projects ORDER BY sort_order, id").all();
  res.set("Cache-Control", "no-store");
  res.json(projects);
});

function validOrder(ids) {
  const projects = database.prepare("SELECT id FROM projects").all();
  if (!Array.isArray(ids) || ids.length !== projects.length) return false;

  // Samme antal og alle ID'er med betyder, at ingen er gentaget eller glemt.
  for (const project of projects) {
    if (!ids.includes(project.id)) return false;
  }
  return true;
}

function publicOrder() {
  const projects = database.prepare(
    "SELECT id FROM projects WHERE published = 1 ORDER BY sort_order, id"
  ).all();
  return projects.map(project => project.id).join(",");
}

// En transaktion gemmer enten alle placeringer eller ingen af dem.
const saveOrder = database.transaction((ids) => {
  const update = database.prepare("UPDATE projects SET sort_order = ? WHERE id = ?");
  for (let index = 0; index < ids.length; index++) {
    update.run(index + 1, ids[index]);
  }
});

router.patch("/projects/order", (req, res) => {
  const ids = req.body?.ids;
  if (!validOrder(ids)) {
    return res.status(400).json({ error: "Projektlisten er ændret. Genindlæs siden." });
  }

  const before = publicOrder();
  saveOrder(ids);
  if (publicOrder() !== before) {
    req.app.get("io").emit("projectsChanged");
  }
  res.sendStatus(204);
});

export default router;
