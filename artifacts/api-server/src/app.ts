import express, { type Express } from "express";
import cors from "cors";
import { clerkMiddleware } from "@clerk/express";
import helmet from "helmet";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { CLERK_PROXY_PATH, clerkProxyMiddleware } from "./middlewares/clerkProxyMiddleware";
import { errorHandler, notFound } from "./middlewares/errors";
import { sharedRateLimit } from "./middlewares/rateLimit";

const app: Express = express();
// Replit's deployment router is the single network peer for the app process.
// Trusting exactly one hop exposes the original client IP without accepting
// arbitrary forwarded chains.
app.set("trust proxy", process.env.NODE_ENV === "production" ? 1 : false);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use((req, res, next) => {
  res.setHeader("X-Request-Id", String(req.id));
  next();
});
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
const configuredOrigins = (process.env.CORS_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || process.env.NODE_ENV !== "production" || configuredOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error("Origin is not allowed"));
  },
  credentials: true,
}));
app.use(sharedRateLimit);
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
app.use(express.json({ limit: "256kb" }));
app.use(express.urlencoded({ extended: false, limit: "256kb" }));
app.use(clerkMiddleware());

app.use("/api", router);
app.use(notFound);
app.use(errorHandler);

export default app;
