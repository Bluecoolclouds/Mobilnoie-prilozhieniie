import type { IncomingHttpHeaders } from "http";
import type { RequestHandler } from "express";
import { createProxyMiddleware } from "http-proxy-middleware";

export const CLERK_PROXY_PATH = "/api/__clerk";
const CLERK_FAPI = "https://frontend-api.clerk.dev";

function allowedHosts(): Set<string> {
  return new Set(
    (process.env.CLERK_PROXY_ALLOWED_HOSTS ?? "")
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function getClerkProxyHost(req: { headers: IncomingHttpHeaders }): string | undefined {
  const forwarded = req.headers["x-forwarded-host"];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const candidate = (raw?.split(",")[0]?.trim() || req.headers.host?.trim() || "")
    .toLowerCase()
    .replace(/:\d+$/, "");
  return allowedHosts().has(candidate) ? candidate : undefined;
}

export function clerkProxyMiddleware(): RequestHandler {
  if (process.env.NODE_ENV !== "production" || !process.env.CLERK_SECRET_KEY) {
    return (_req, _res, next) => next();
  }
  if (allowedHosts().size === 0) {
    return (_req, res) => {
      res.status(503).type("application/problem+json").json({
        title: "Clerk proxy is not configured",
        status: 503,
      });
    };
  }
  return createProxyMiddleware({
    target: CLERK_FAPI,
    changeOrigin: true,
    pathRewrite: (path) => path.replace(new RegExp(`^${CLERK_PROXY_PATH}`), ""),
    on: {
      proxyReq: (proxyReq, req) => {
        const host = getClerkProxyHost(req);
        if (!host) {
          req.destroy();
          return;
        }
        const protocol = "https";
        proxyReq.setHeader("Clerk-Proxy-Url", `${protocol}://${host}${CLERK_PROXY_PATH}`);
        proxyReq.setHeader("Clerk-Secret-Key", process.env.CLERK_SECRET_KEY!);
      },
    },
  }) as RequestHandler;
}