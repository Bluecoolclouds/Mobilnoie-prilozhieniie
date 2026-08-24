import { and, eq } from "drizzle-orm";
import { db, creditLedger, users } from "@workspace/db";

export async function getOrCreateUser(clerkUserId: string) {
  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.clerkUserId, clerkUserId))
    .limit(1);
  if (existing) return existing;

  return db.transaction(async (tx) => {
    const [insideTransaction] = await tx
      .select()
      .from(users)
      .where(eq(users.clerkUserId, clerkUserId))
      .limit(1);
    if (insideTransaction) return insideTransaction;

    const [created] = await tx
      .insert(users)
      .values({ clerkUserId })
      .onConflictDoNothing({ target: users.clerkUserId })
      .returning();
    if (!created) {
      const [racingUser] = await tx
        .select()
        .from(users)
        .where(eq(users.clerkUserId, clerkUserId))
        .limit(1);
      if (racingUser) return racingUser;
      throw new Error("User provisioning conflict could not be resolved");
    }
    await tx.insert(creditLedger).values({
      userId: created.id,
      amount: 8,
      reason: "welcome_grant",
      referenceId: created.id,
    });
    return created;
  });
}

export async function getOwnedProject(projectId: string, ownerId: string) {
  const { projects } = await import("@workspace/db");
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.ownerId, ownerId)))
    .limit(1);
  return project ?? null;
}