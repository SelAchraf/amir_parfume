import { defineConfig } from "vitest/config";

const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgresql://amir:amir_dev_password@localhost:5433/amir_test";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "prisma/**/*.test.ts"],
    // Integration tests share one database: run files one after another.
    fileParallelism: false,
    globalSetup: ["src/test/global-setup.ts"],
    testTimeout: 15_000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: TEST_DB,
      TEST_DATABASE_URL: TEST_DB,
      SESSION_SECRET: "test-secret-test-secret-test-secret-test-secret",
      CORS_ORIGINS: "http://localhost:5173",
      PUBLIC_SITE_URL: "http://localhost:5173",
      LOG_LEVEL: "silent",
    },
  },
});
