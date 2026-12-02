import { type RouteConfig, index, layout, prefix, route } from "@react-router/dev/routes";

/**
 * French is unprefixed, Arabic lives under /ar (D-020). Both trees share the same page modules;
 * route ids are suffixed for the Arabic copies.
 */
const pages = (suffix = "") => [
  index("pages/home.tsx", { id: `home${suffix}` }),
  route("*", "pages/not-found.tsx", { id: `not-found${suffix}` }),
];

export default [
  layout("app/locale-boundary.tsx", { id: "locale-fr" }, pages()),
  ...prefix("ar", [layout("app/locale-boundary.tsx", { id: "locale-ar" }, pages("-ar"))]),
] satisfies RouteConfig;
