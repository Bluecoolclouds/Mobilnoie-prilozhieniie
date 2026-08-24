import { desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { z } from "zod";
import { db, projects } from "@workspace/db";
import { getOrCreateUser } from "../lib/users";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();
const bodySchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).optional(),
});

router.get("/projects", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const data = await db
      .select()
      .from(projects)
      .where(eq(projects.ownerId, user.id))
      .orderBy(desc(projects.updatedAt));
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.post("/projects", requireAuth, async (req, res, next) => {
  try {
    const input = bodySchema.parse(req.body);
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const [project] = await db.insert(projects).values({
      ownerId: user.id,
      title: input.title,
      description: input.description,
    }).returning();
    res.status(201).json(project);
  } catch (error) {
    next(error);
  }
});

export default router;