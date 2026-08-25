import { createHash, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { eq } from "drizzle-orm";
import { adminBootstrap, db } from "@workspace/db";
import {
  bootstrapAdminBodyCodeMax,
  bootstrapAdminBodyCodeMin,
} from "@workspace/api-zod";
import { requireAuth, type AuthenticatedRequest } from "./auth";

const DEFAULT_BOOTSTRAP_SLOT = 1;
export const ADMIN_BOOTSTRAP_CODE_MIN_LENGTH = bootstrapAdminBodyCodeMin;
export const ADMIN_BOOTSTRAP_CODE_MAX_LENGTH = bootstrapAdminBodyCodeMax;

export type AdminBootstrapResult =
  | "granted"
  | "invalid-code"
  | "not-configured"
  | "claimed-by-another-user";

function bootstrapSlotId(): number {
  const testSlot = Number(process.env.ADMIN_BOOTSTRAP_TEST_SLOT_ID);
  if (
    process.env.NODE_ENV === "test"
    && Number.isInteger(testSlot)
    && testSlot > 1
    && testSlot <= 2_147_483_647
  ) {
    return testSlot;
  }
  return DEFAULT_BOOTSTRAP_SLOT;
}

function configuredAdminIds(): Set<string> {
  return new Set(
    (process.env.ADMIN_CLERK_USER_IDS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

export function hasConfiguredAdminIds(): boolean {
  return configuredAdminIds().size > 0;
}

export function isBootstrapCodeConfigured(
  expectedCode: string | undefined,
): expectedCode is string {
  return Boolean(
    expectedCode
    && expectedCode.length >= ADMIN_BOOTSTRAP_CODE_MIN_LENGTH
    && expectedCode.length <= ADMIN_BOOTSTRAP_CODE_MAX_LENGTH,
  );
}

export function isBootstrapCodeValid(
  submittedCode: string,
  expectedCode: string,
): boolean {
  const submitted = createHash("sha256").update(submittedCode).digest();
  const expected = createHash("sha256").update(expectedCode).digest();
  const lengthsMatch = submittedCode.length === expectedCode.length;
  const digestsMatch = timingSafeEqual(submitted, expected);
  return lengthsMatch && digestsMatch;
}

export async function attemptAdminBootstrap({
  userId,
  submittedCode,
  expectedCode,
  slotId = bootstrapSlotId(),
}: {
  userId: string;
  submittedCode: string;
  expectedCode?: string;
  slotId?: number;
}): Promise<AdminBootstrapResult> {
  if (!isBootstrapCodeConfigured(expectedCode)) {
    return "not-configured";
  }

  if (!isBootstrapCodeValid(submittedCode, expectedCode)) {
    return "invalid-code";
  }

  const [claimedAdmin] = await db
    .insert(adminBootstrap)
    .values({ id: slotId, clerkUserId: userId })
    .onConflictDoNothing({ target: adminBootstrap.id })
    .returning({ clerkUserId: adminBootstrap.clerkUserId });

  if (claimedAdmin?.clerkUserId === userId) {
    return "granted";
  }

  const [existingAdmin] = await db
    .select({ clerkUserId: adminBootstrap.clerkUserId })
    .from(adminBootstrap)
    .where(eq(adminBootstrap.id, slotId))
    .limit(1);

  return existingAdmin?.clerkUserId === userId
    ? "granted"
    : "claimed-by-another-user";
}

export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  requireAuth(req, res, () => {
    void authorizeAdmin(req, res, next).catch(next);
  });
}

async function authorizeAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const admins = configuredAdminIds();
  const userId = (req as AuthenticatedRequest).userId;

  if (admins.size > 0) {
    if (admins.has(userId)) {
      next();
      return;
    }

    sendForbidden(req, res);
    return;
  }

  const [bootstrapAdmin] = await db
    .select({ clerkUserId: adminBootstrap.clerkUserId })
    .from(adminBootstrap)
    .where(eq(adminBootstrap.id, bootstrapSlotId()))
    .limit(1);

  if (bootstrapAdmin) {
    if (bootstrapAdmin.clerkUserId === userId) {
      next();
      return;
    }

    sendForbidden(req, res);
    return;
  }

  if (isBootstrapCodeConfigured(process.env.ADMIN_BOOTSTRAP_TOKEN)) {
    res.status(428).type("application/problem+json").json({
      type: "https://meduha.app/problems/admin-bootstrap-required",
      title: "Требуется код первоначальной настройки",
      status: 428,
      requestId: req.id,
    });
    return;
  }

  req.log.error("Admin access was requested before an administrator was configured");
  res.status(503).type("application/problem+json").json({
    type: "https://meduha.app/problems/admin-not-configured",
    title: "Доступ администратора не настроен",
    status: 503,
    requestId: req.id,
  });
}

function sendForbidden(req: Request, res: Response): void {
  req.log.warn("A non-admin user requested admin data");
  res.status(403).type("application/problem+json").json({
    type: "https://meduha.app/problems/admin-forbidden",
    title: "Недостаточно прав для доступа к панели",
    status: 403,
    requestId: req.id,
  });
}