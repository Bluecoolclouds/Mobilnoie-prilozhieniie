import type { NextFunction, Request, Response } from "express";
import { requireAuth, type AuthenticatedRequest } from "./auth";

function configuredAdminIds(): Set<string> {
  return new Set(
    (process.env.ADMIN_CLERK_USER_IDS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  requireAuth(req, res, () => {
    if (process.env.ADMIN_ACCESS_MODE === "all-authenticated") {
      next();
      return;
    }

    const admins = configuredAdminIds();
    if (admins.size === 0) {
      req.log.error("Admin access was requested before ADMIN_CLERK_USER_IDS was configured");
      res.status(503).type("application/problem+json").json({
        type: "https://meduha.app/problems/admin-not-configured",
        title: "Доступ администратора не настроен",
        status: 503,
        requestId: req.id,
      });
      return;
    }

    const userId = (req as AuthenticatedRequest).userId;
    if (!admins.has(userId)) {
      req.log.warn("A non-admin user requested admin data");
      res.status(403).type("application/problem+json").json({
        type: "https://meduha.app/problems/admin-forbidden",
        title: "Недостаточно прав для доступа к панели",
        status: 403,
        requestId: req.id,
      });
      return;
    }

    next();
  });
}