import { Router } from "express";
import requireAdmin from "../middleware/requireAdmin.js";

const router = Router();

router.get("/:owner/:repo", requireAdmin, async (req, res) => {
  const { owner, repo } = req.params;
  if (!/^[\w-]+$/.test(owner) || !/^[\w.-]+$/.test(repo) || repo === "." || repo === "..") {
    return res.status(400).json({ error: "Ugyldigt GitHub-link." });
  }

  try {
    const response = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (response.status === 404) {
      return res.status(404).json({ error: "Projektet findes ikke eller er privat." });
    }
    if (response.status === 429 || response.status === 403) {
      return res.status(429).json({ error: "GitHub afviser flere opslag lige nu." });
    }
    if (!response.ok) throw new Error();

    const data = await response.json();
    res.json({
      title: data.name,
      description: data.description || "",
      language: data.language || "",
      repository_url: data.html_url,
      demo_url: data.homepage?.startsWith("https://") ? data.homepage : "",
    });
  } catch {
    res.status(502).json({ error: "Kunne ikke hente oplysninger fra GitHub." });
  }
});

export default router;
