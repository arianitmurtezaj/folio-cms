import { Router } from "express";
import bcrypt from "bcrypt";
import { rateLimit } from "express-rate-limit";
import database from "../database.js";
import requireAdmin from "../middleware/requireAdmin.js";

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: "Too many login attempts. Try again later." },
});

// Brug også bcrypt ved en ukendt email, så loginfejlen behandles ens.
const dummyPasswordHash = bcrypt.hashSync("not-an-admin-password", 12);

router.post("/login", loginLimiter, async (req, res, next) => {
  const { email, password } = req.body ?? {};

  if (
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    !password ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  const user = database
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email.trim().toLowerCase());

  const passwordHash = user ? user.password_hash : dummyPasswordHash;
  const passwordMatches = await bcrypt.compare(password, passwordHash);

  if (!user || !passwordMatches) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  // Forny sessions-ID ved login.
  req.session.regenerate((error) => {
    if (error) return next(error);

    req.session.user = { id: user.id, email: user.email, role: user.role };

    req.session.save((error) => {
      if (error) return next(error);
      res.json(req.session.user);
    });
  });
});

router.post("/logout", requireAdmin, (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);

    res.clearCookie("folio-cms.sid", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });

    res.sendStatus(204);
  });
});

router.get("/me", requireAdmin, (req, res) => {
  res.json(req.session.user);
});

export default router;
