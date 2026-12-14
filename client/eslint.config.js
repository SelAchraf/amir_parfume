import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

/**
 * Physical direction in class names breaks Arabic (AGENTS rule 5, i18n audit P1, D-098): « ml-2 », « pr-4 »,
 * « left-0 », « text-right », « rounded-l », « border-r »… The logical forms mirror by themselves:
 * ms-/me-, ps-/pe-, start-/end-/inset-s-/inset-e-, text-start/end, rounded-s/e, border-s/e.
 * The class token may carry variants (« sm:ml-2 », « rtl:mr-1 »). esquery regexes cannot hold « / ».
 */
const PHYSICAL = String.raw`(^|[\s:"'\x60])-?(m[lr]|p[lr]|left|right|rounded-[lr]|rounded-[tb][lr]|border-[lr]|scroll-m[lr]|scroll-p[lr])-[\w.%\[\]-]+|(^|[\s:"'\x60])-?(left|right|rounded-[lr]|border-[lr])(?=$|[\s"'\x60])|(^|[\s:])(text|float)-(left|right)(?=$|[\s"'\x60])`;
const PHYSICAL_MESSAGE = "Physical left/right breaks Arabic: use the logical class (ms-/me-, ps-/pe-, start-/end-, text-start/end, rounded-s/e, border-s/e). AGENTS rule 5.";

export default tseslint.config(
  { ignores: ["build", ".react-router", "node_modules", "public"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  reactHooks.configs.flat.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: `Literal[value=/${PHYSICAL}/]`, message: PHYSICAL_MESSAGE },
        { selector: `TemplateElement[value.raw=/${PHYSICAL}/]`, message: PHYSICAL_MESSAGE },
      ],
    },
  },
);
