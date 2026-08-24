import { getAuth } from "@clerk/express";
import type { NextFunction, Request, Response } from "express";

export type AuthenticatedRequest = Request & { userId: string };

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const auth = getAuth(req);
  const claimUserId = auth.sessionClaims?.userId;
  const userId = typeof claimUserId === "string" ? claimUserId : auth.userId;
  if (!userId) {
    res.status(401).type("application/problem+json").json({
      type: "https://meduha.app/problems/unauthorized",
      title: "Требуется вход",
      status: 401,
      requestId: req.id,
    });
    return;
  }

  (req as AuthenticatedRequest).userId = userId;
  next();
}