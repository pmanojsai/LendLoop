import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [".next/**", ".convex/**", "convex/_generated/**", "n8n/data/**", "node_modules/**"],
  },
];

export default eslintConfig;
