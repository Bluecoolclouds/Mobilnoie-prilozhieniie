import { Router, type IRouter } from "express";
import { z } from "zod";
import { db, users } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";
import { getOrCreateUser } from "../lib/users";

const router: IRouter = Router();
const updateSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  preferences: z.record(z.string(), z.unknown()).optional(),
}).refine((value) => value.displayName !== undefined || value.preferences !== undefined, {
  message: "Нужно указать хотя бы одно поле для изменения",
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    res.json({
      id: user.id,
      displayName: user.displayName,
      preferences: user.preferences,
      creditsBalance: user.creditsBalance,
      createdAt: user.createdAt,
    });
  } catch (error) {
    next(error);
  }
});

router.patch("/me", requireAuth, async (req, res, next) => {
  try {
    const input = updateSchema.parse(req.body);
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const [updated] = await db
      .update(users)
      .set({
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.preferences !== undefined ? { preferences: input.preferences } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();

    res.json({
      id: updated.id,
      displayName: updated.displayName,
      preferences: updated.preferences,
      creditsBalance: updated.creditsBalance,
      createdAt: updated.createdAt,
    });
  } catch (error) {
    next(error);
  }
});

export default router;