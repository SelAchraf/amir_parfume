import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "prisma/**/*.test.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://test:test@localhost:5433/test",
      SESSION_SECRET: "test-secret-test-secret-test-secret-test-secret",
      CORS_ORIGINS: "http://localhost:5173",
      PUBLIC_SITE_URL: "http://localhost:5173",
      LOG_LEVEL: "silent",
    },
  },
});
