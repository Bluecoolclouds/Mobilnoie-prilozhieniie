import { desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { creditLedger, db } from "@workspace/db";
import { getOrCreateUser } from "../lib/users";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/credits/ledger", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const data = await db
      .select()
      .from(creditLedger)
      .where(eq(creditLedger.userId, user.id))
      .orderBy(desc(creditLedger.createdAt))
      .limit(50);
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

export default router;