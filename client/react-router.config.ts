import type { Config } from "@react-router/dev/config";

export default {
  // Storefront is server-rendered (D-019). Admin routes opt out with clientLoader + HydrateFallback.
  appDirectory: "src",
  ssr: true,
} satisfies Config;
