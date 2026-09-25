import { and, eq } from "drizzle-orm";
import { db, creditLedger, generationJobs, users } from "@workspace/db";

export async function getOrCreateUser(clerkUserId: string) {
  return db.transaction(async (tx) => {
    // The unique Clerk ID serializes concurrent inserts; the row lock also
    // serializes recovery with other account requests and credit reservations.
    await tx.insert(users)
      .values({ clerkUserId })
      .onConflictDoNothing({ target: users.clerkUserId });
    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.clerkUserId, clerkUserId))
      .for("update")
      .limit(1);
    if (!user) throw new Error("User provisioning conflict could not be resolved");

    const [firstEntry] = await tx.select({ id: creditLedger.id })
      .from(creditLedger).where(eq(creditLedger.userId, user.id)).limit(1);
    if (firstEntry) return user;

    // A zero balance alone is not evidence of a missed grant. Any job or
    // ledger activity makes the old balance ambiguous; leave it untouched.
    const [firstJob] = await tx.select({ id: generationJobs.id })
      .from(generationJobs).where(eq(generationJobs.ownerId, user.id)).limit(1);
    if (firstJob || (user.creditsBalance !== 0 && user.creditsBalance !== 8)) return user;

    if (user.creditsBalance === 0) {
      const [credited] = await tx.update(users)
        .set({ creditsBalance: 8, updatedAt: new Date() })
        .where(eq(users.id, user.id)).returning();
      await tx.insert(creditLedger).values({
        userId: user.id, amount: 8, reason: "welcome_grant", referenceId: user.id,
      });
      return credited;
    }
    await tx.insert(creditLedger).values({
      userId: user.id,
      amount: 8,
      reason: "welcome_grant",
      referenceId: user.id,
    });
    return user;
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