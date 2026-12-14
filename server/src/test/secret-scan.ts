/**
 * Credential shapes that must never be committed (security audit P4; the repository is public).
 * Returns `path:line: kind` for each hit, never the value itself.
 */
// The value stops at a quote, comma or semicolon: « "CLOUDINARY_API_SECRET=", » in a list is empty.
const SECRET_KEYS = /\b(CLOUDINARY_API_SECRET|CLOUDINARY_API_KEY|SESSION_SECRET|INTERNAL_API_KEY|SUPERADMIN_PASSWORD|SEED_DEMO_PASSWORD|B2_APPLICATION_KEY|RCLONE_CONFIG_\w+_KEY)=["']?([^\s"'`,;]*)/g;
const CLOUDINARY = /cloudinary:\/\/[^:\s"'`<]+:([^@\s"'`<]+)@/g;
const POSTGRES = /postgres(?:ql)?:\/\/[^:/\s"'`<]+:([^@\s"'`]+)@([^:/\s"'`]+)/g;
const PRIVATE_KEY = /-----BEGIN [A-Z ]*PRIVATE KEY-----/;

/** `change-me…`, `...`, `…`, `<…>`, a shell `$VAR` or `$(…)`, or an all-caps word such as PASSWORD. */
const placeholder = (v: string) => v === "" || /^(change-me|\.\.\.|…|<|\$|\*+$)/i.test(v) || /^[A-Z_]+$/.test(v);
/** The local development database (README, D-081) and test fixtures. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);
const DEV_PASSWORDS = new Set(["amir_dev", "p", "postgres"]);

export function findSecrets(path: string, text: string): string[] {
  const hits: string[] = [];
  const name = path.split("/").pop() ?? path;
  if (/^\.env(\..+)?$/.test(name) && name !== ".env.example") hits.push(`${path}: tracked environment file`);
  text.split(/\r?\n/).forEach((line, i) => {
    const where = `${path}:${i + 1}`;
    if (PRIVATE_KEY.test(line)) hits.push(`${where}: private key`);
    for (const [, key, value] of line.matchAll(SECRET_KEYS)) if (!placeholder(value ?? "")) hits.push(`${where}: ${key} has a value`);
    for (const [, secret] of line.matchAll(CLOUDINARY)) if (!placeholder(secret ?? "") && (secret ?? "").length >= 16) hits.push(`${where}: Cloudinary URL with a secret`);
    for (const [, pass = "", host = ""] of line.matchAll(POSTGRES)) {
      if (placeholder(pass) || (LOCAL_HOSTS.has(host) && DEV_PASSWORDS.has(pass))) continue;
      hits.push(`${where}: database URL with a password`);
    }
  });
  return hits;
}
