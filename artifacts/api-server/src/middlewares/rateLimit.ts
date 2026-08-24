import type { NextFunction, Request, Response } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

const LIMIT = 120;

export async function sharedRateLimit(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  // Liveness must remain dependency-free; readiness checks the database itself.
  if (req.path === "/api/healthz" || req.path === "/api/readyz") {
    next();
    return;
  }
  try {
    const key = `ip:${req.ip}`;
    const result = await db.execute(sql`
      INSERT INTO rate_limit_buckets (key, window_start, count, updated_at)
      VALUES (${key}, date_trunc('minute', now()), 1, now())
      ON CONFLICT (key) DO UPDATE SET
        count = CASE
          WHEN rate_limit_buckets.window_start = date_trunc('minute', now())
          THEN rate_limit_buckets.count + 1
          ELSE 1
        END,
        window_start = date_trunc('minute', now()),
        updated_at = now()
      RETURNING count
    `);
    const count = Number(result.rows[0]?.count ?? LIMIT + 1);
    res.setHeader("RateLimit-Policy", `${LIMIT};w=60`);
    res.setHeader("RateLimit-Remaining", String(Math.max(0, LIMIT - count)));
    if (count > LIMIT) {
      res.status(429).type("application/problem+json").json({
        type: "https://meduha.app/problems/rate-limit",
        title: "Слишком много запросов",
        status: 429,
        requestId: req.id,
      });
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}