import { Router } from "express";
import database from "../database.js";

const router = Router();

router.get("/projects", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(database.prepare("SELECT * FROM projects ORDER BY sort_order, id").all());
});

router.patch("/projects/order", (req, res) => {
  const ids = req.body?.ids;
  const projects = database.prepare("SELECT id, published FROM projects ORDER BY sort_order, id").all();
  // Hvert eksisterende projekt skal optræde præcis én gang.
  if (!Array.isArray(ids) || ids.length !== projects.length ||
      !projects.every(project => ids.includes(project.id))) {
    return res.status(400).json({ error: "Projektlisten er ændret. Genindlæs siden." });
  }

  const update = database.prepare("UPDATE projects SET sort_order = ? WHERE id = ?");
  const saveOrder = database.transaction(() => {
    ids.forEach((id, index) => update.run(index + 1, id));
  });
  saveOrder();

  const published = projects.filter(project => project.published).map(project => project.id);
  const newOrder = ids.filter(id => published.includes(id));
  if (newOrder.some((id, index) => id !== published[index])) {
    req.app.get("io").emit("projectsChanged");
  }
  res.sendStatus(204);
});

export default router;
