import { desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { creditLedger, db } from "@workspace/db";
import { getOrCreateUser } from "../lib/users";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

async function getLedger(userId: string) {
  return db.select()
    .from(creditLedger)
    .where(eq(creditLedger.userId, userId))
    .orderBy(desc(creditLedger.createdAt))
    .limit(50);
}

router.get("/credits", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    const data = await getLedger(user.id);
    res.json({ balance: user.creditsBalance, data });
  } catch (error) {
    next(error);
  }
});

router.get("/credits/ledger", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    res.json({ data: await getLedger(user.id) });
  } catch (error) {
    next(error);
  }
});

export default router;