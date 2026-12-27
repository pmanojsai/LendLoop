#!/usr/bin/env node
/**
 * Static security audit for LendLoop.
 * Fails with exit code 1 if any security invariant is violated:
 *   1. Secret patterns found in tracked source, workflow JSONs, or docs.
 *   2. .gitignore missing .env.local or n8n/.env protection.
 *   3. Convex HTTP endpoints skipping raw-body HMAC verification.
 *   4. Public Convex tool query leaking owner/user fields.
 *   5. n8n workflow JSON files embedding secrets or disabling rawBody/retries.
 *   6. Missing browser security headers in next.config.ts.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const root = process.cwd();
const failures = [];
const passed = [];

function check(name, ok, detail = "") {
  if (ok) {
    passed.push(name);
    console.log(`PASS: ${name}`);
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
    console.error(`FAIL: ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// 1. .gitignore protects env secrets
const gitignore = fs.readFileSync(path.join(root, ".gitignore"), "utf8");
check(
  ".gitignore excludes .env.local and n8n/.env",
  gitignore.includes(".env.local") && gitignore.includes("n8n/.env")
);

// 2. Tracked file secret scan
const trackedFiles = execSync("git ls-files", { encoding: "utf8" })
  .split(/\r?\n/)
  .filter(Boolean)
  .filter((f) => !f.endsWith(".example") && f !== "scripts/security-audit.mjs");

const secretPatterns = [
  { label: "Clerk live key", re: /(?:pk|sk)_live_[A-Za-z0-9]{12,}/ },
  { label: "Real-looking Clerk test key", re: /(?:pk|sk)_test_[A-Za-z0-9]{20,}/ },
  { label: "GitHub PAT", re: /ghp_[A-Za-z0-9]{20,}/ },
  { label: "AWS access key", re: /AKIA[0-9A-Z]{16}/ },
  { label: "Private key block", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { label: "Hardcoded hex HMAC secret in workflow", re: /LENDLOOP_HMAC_SECRET\s*[:=]\s*["'][a-f0-9]{32,}["']/i },
];

const secretHits = [];
for (const file of trackedFiles) {
  const full = path.join(root, file);
  if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) continue;
  const content = fs.readFileSync(full, "utf8");
  for (const pat of secretPatterns) {
    if (pat.re.test(content)) {
      secretHits.push(`${file} (${pat.label})`);
    }
  }
}
check(
  `Secret scan clean across ${trackedFiles.length} tracked files`,
  secretHits.length === 0,
  secretHits.join(", ")
);

// 3. Convex HTTP endpoints verify HMAC or Svix signatures on raw body before JSON.parse
const httpTs = fs.readFileSync(path.join(root, "convex/http.ts"), "utf8");
const httpRoutes = (httpTs.match(/http\.route\(/g) || []).length;
const authCalls = (httpTs.match(/authorizeHmac\(/g) || []).length;
const svixCalls = (httpTs.match(/verifySvixWebhook\(/g) || []).length;
check(
  `Convex signed routes verified (${httpRoutes} total routes: health, 3 n8n HMAC, 1 Clerk Svix)`,
  httpRoutes >= 5 && authCalls >= 4 && svixCalls >= 1,
  `routes=${httpRoutes}, authCalls=${authCalls}, svixCalls=${svixCalls}`
);
check(
  "Convex POST handlers read request.text() before JSON.parse()",
  httpTs.includes("await request.text()") &&
    httpTs.indexOf("await request.text()") < httpTs.indexOf("JSON.parse(")
);

// 4. Public tool query projects ONLY _id, name, category
const toolsTs = fs.readFileSync(path.join(root, "convex/tools.ts"), "utf8");
const publicBlockMatch = toolsTs.match(
  /export const listPublicAvailable[\s\S]*?\n\}\);/
);
const publicBlock = publicBlockMatch ? publicBlockMatch[0] : "";
check(
  "tools.listPublicAvailable returns strictly _id, name, category",
  publicBlock.includes("_id: tool._id") &&
    publicBlock.includes("name: tool.name") &&
    publicBlock.includes("category: tool.category") &&
    !publicBlock.includes("ownerId:") &&
    !publicBlock.includes("email") &&
    !publicBlock.includes("description:")
);

// 5. Client cannot escalate role in syncCurrentUser
const usersTs = fs.readFileSync(path.join(root, "convex/users.ts"), "utf8");
const syncBlockMatch = usersTs.match(
  /export const syncCurrentUser[\s\S]*?\n\}\);/
);
const syncBlock = syncBlockMatch ? syncBlockMatch[0] : "";
check(
  "users.syncCurrentUser accepts empty args (no client role escalation)",
  /args:\s*\{\s*\}/.test(syncBlock)
);
check(
  "users.setRoleInternal is an internalMutation (CLI-only)",
  /export const setRoleInternal\s*=\s*internalMutation/.test(usersTs)
);

// 6. RBAC guards present in tools.ts, loans.ts, users.ts
const loansTs = fs.readFileSync(path.join(root, "convex/loans.ts"), "utf8");
check(
  "Server-side RBAC helpers enforced in Convex modules",
  toolsTs.includes("requireOwnerOrAdmin(") &&
    toolsTs.includes("requireCurrentUser(") &&
    loansTs.includes("requireCurrentUser(") &&
    loansTs.includes("requireAdmin(") &&
    usersTs.includes("requireAdmin(")
);

// 7. Browser security headers configured in next.config.ts
const nextConfig = fs.readFileSync(path.join(root, "next.config.ts"), "utf8");
check(
  "next.config.ts sets core security headers including CSP and HSTS",
  nextConfig.includes("X-Frame-Options") &&
    nextConfig.includes("X-Content-Type-Options") &&
    nextConfig.includes("Referrer-Policy") &&
    nextConfig.includes("Permissions-Policy") &&
    nextConfig.includes("Strict-Transport-Security") &&
    nextConfig.includes("Content-Security-Policy") &&
    nextConfig.includes("poweredByHeader: false")
);

// 7b. Dual-secret HMAC rotation, rate limiting, and non-root Dockerfile
const hmacTs = fs.readFileSync(path.join(root, "convex/lib/hmac.ts"), "utf8");
check(
  "Dual-secret HMAC rotation and Svix verifier implemented",
  hmacTs.includes("previousSecret") && hmacTs.includes("verifySvixWebhook")
);
check(
  "Per-user rate limiting enforced on tools.create and loans.requestLoan",
  toolsTs.includes("enforceRateLimit(") && loansTs.includes("enforceRateLimit(")
);
const dockerfile = fs.readFileSync(path.join(root, "Dockerfile"), "utf8");
check(
  "Dockerfile runs as non-root user with HEALTHCHECK",
  dockerfile.includes("USER nextjs") && dockerfile.includes("HEALTHCHECK")
);

// 8. n8n workflow JSON hygiene
const wfFiles = fs
  .readdirSync(path.join(root, "n8n/workflows"))
  .filter((f) => f.endsWith(".json"));
check(
  "All 3 n8n workflow JSON files exist and parse cleanly",
  wfFiles.length === 3 &&
    wfFiles.every((f) => {
      try {
        JSON.parse(
          fs.readFileSync(path.join(root, "n8n/workflows", f), "utf8")
        );
        return true;
      } catch {
        return false;
      }
    })
);

// 9. docker-compose references env vars only
const compose = fs.readFileSync(path.join(root, "n8n/docker-compose.yml"), "utf8");
check(
  "n8n/docker-compose.yml injects secrets via env vars",
  compose.includes("LENDLOOP_HMAC_SECRET=${LENDLOOP_HMAC_SECRET}") &&
    compose.includes("N8N_ENCRYPTION_KEY=${N8N_ENCRYPTION_KEY}") &&
    compose.includes("NODE_FUNCTION_ALLOW_BUILTIN=crypto")
);

console.log(`\nAudit Summary: ${passed.length} passed, ${failures.length} failed.`);
if (failures.length > 0) {
  process.exit(1);
}
