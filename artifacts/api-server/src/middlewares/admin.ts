import { clerkClient } from "@clerk/express";
import type { NextFunction, Request, Response } from "express";
import { eq } from "drizzle-orm";
import { adminBootstrap, db } from "@workspace/db";
import { requireAuth, type AuthenticatedRequest } from "./auth";

const ADMIN_SLOT = 1;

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
  return ADMIN_SLOT;
}

function configuredAdminIds(): Set<string> {
  return new Set(
    (process.env.ADMIN_CLERK_USER_IDS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

type FirstRegistrantLookup = () => Promise<string | null>;

const lookupClerkFirstRegistrant: FirstRegistrantLookup = async () => {
  const result = await clerkClient.users.getUserList({ limit: 1, orderBy: "+created_at" });
  return result.data[0]?.id ?? null;
};

let lookupFirstRegistrant = lookupClerkFirstRegistrant;

export function setFirstRegistrantLookupForTests(lookup: FirstRegistrantLookup | null): void {
  if (process.env.NODE_ENV !== "test") throw new Error("Test lookup is unavailable outside tests");
  lookupFirstRegistrant = lookup ?? lookupClerkFirstRegistrant;
}

async function assignedAdminId(): Promise<string | null> {
  const slotId = bootstrapSlotId();
  const [existing] = await db.select({ clerkUserId: adminBootstrap.clerkUserId })
    .from(adminBootstrap).where(eq(adminBootstrap.id, slotId)).limit(1);
  if (existing) return existing.clerkUserId;

  // The first Clerk registration wins, not the first caller of an admin endpoint.
  const firstId = await lookupFirstRegistrant();
  if (!firstId) return null;
  await db.insert(adminBootstrap).values({ id: slotId, clerkUserId: firstId })
    .onConflictDoNothing({ target: adminBootstrap.id });
  const [assigned] = await db.select({ clerkUserId: adminBootstrap.clerkUserId })
    .from(adminBootstrap).where(eq(adminBootstrap.id, slotId)).limit(1);
  return assigned?.clerkUserId ?? null;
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

  const firstAdminId = await assignedAdminId();
  if (firstAdminId === userId) {
    next();
    return;
  }
  if (firstAdminId) {
    sendForbidden(req, res);
    return;
  }
  req.log.error("Clerk has no registered users to assign administrator access");
  res.status(503).type("application/problem+json").json({
    type: "https://meduha.app/problems/admin-not-configured",
    title: "Не удалось определить первого зарегистрированного пользователя",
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