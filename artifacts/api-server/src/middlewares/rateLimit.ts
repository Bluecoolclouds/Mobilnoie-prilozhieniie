import type { NextFunction, Request, Response } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import type { AuthenticatedRequest } from "./auth";

const LIMIT = 120;
const AI_CHAT_HOURLY_LIMIT = 12;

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

export async function enforceAiChatRateLimit(
  req: AuthenticatedRequest,
  res: Response,
): Promise<boolean> {
  const key = `ai-chat:user:${req.userId}`;
  const result = await db.execute(sql`
    INSERT INTO rate_limit_buckets (key, window_start, count, updated_at)
    VALUES (${key}, date_trunc('hour', now()), 1, now())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE
        WHEN rate_limit_buckets.window_start = date_trunc('hour', now())
        THEN rate_limit_buckets.count + 1
        ELSE 1
      END,
      window_start = date_trunc('hour', now()),
      updated_at = now()
    RETURNING count
  `);
  const count = Number(result.rows[0]?.count ?? AI_CHAT_HOURLY_LIMIT + 1);
  res.setHeader("X-AI-Chat-RateLimit-Policy", `${AI_CHAT_HOURLY_LIMIT};w=3600`);
  res.setHeader("X-AI-Chat-RateLimit-Remaining", String(Math.max(0, AI_CHAT_HOURLY_LIMIT - count)));
  if (count <= AI_CHAT_HOURLY_LIMIT) return true;

  res.status(429).type("application/problem+json").json({
    type: "https://meduha.app/problems/ai-chat-rate-limit",
    title: "Лимит ИИ-чата исчерпан",
    status: 429,
    requestId: req.id,
  });
  return false;
}