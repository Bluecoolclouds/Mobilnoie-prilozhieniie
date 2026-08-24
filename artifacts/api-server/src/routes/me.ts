import { Router, type IRouter } from "express";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";
import { getOrCreateUser } from "../lib/users";

const router: IRouter = Router();

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await getOrCreateUser((req as AuthenticatedRequest).userId);
    res.json({
      id: user.id,
      displayName: user.displayName,
      creditsBalance: user.creditsBalance,
      createdAt: user.createdAt,
    });
  } catch (error) {
    next(error);
  }
});

export default router;