import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { apiRouter } from "./routes.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { requestId } from "./middleware/request-id.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(requestId); // first: every response, even a refused one, carries its id
  app.set("trust proxy", env.TRUST_PROXY); // hops: 1 = nginx (prod); staging per host (TEST_DEPLOYMENT.md)

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          "default-src": ["'none'"],
          "img-src": ["'self'", "https://res.cloudinary.com", "data:"],
          "frame-ancestors": ["'none'"],
        },
      },
      strictTransportSecurity: { maxAge: 31_536_000, includeSubDomains: true },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    }),
  );
  app.use((_req, res, next) => {
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.use("/api/v1", apiRouter());
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
