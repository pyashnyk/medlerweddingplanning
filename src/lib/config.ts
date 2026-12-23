/**
 * Reads settings from environment variables. Pure, so the rules that keep real
 * data behind login can be tested.
 */
export type Env = Record<string, string | undefined>;

export type AppConfig = {
  source: "sample" | "sheet";
  /** True when Google login is fully set up. When true, login is always required. */
  loginReady: boolean;
  allowedEmails: string[];
  /** Problems that must block the site. Names of settings only, never values. */
  errors: string[];
};

const LOGIN_KEYS = ["AUTH_SECRET", "AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET", "ALLOWED_EMAILS"];
const SHEET_KEYS = ["GOOGLE_SHEET_ID", "GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_PRIVATE_KEY"];

export function parseEmails(raw: string | undefined): string[] {
  return [
    ...new Set(
      (raw ?? "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

export function readConfig(env: Env): AppConfig {
  const errors: string[] = [];
  const has = (key: string) => Boolean(env[key]?.trim());
  const rawSource = env.DATA_SOURCE?.trim() || "sample";
  if (rawSource !== "sample" && rawSource !== "sheet") {
    errors.push('DATA_SOURCE must be "sample" or "sheet".');
  }
  const source = rawSource === "sheet" ? "sheet" : "sample";

  const allowedEmails = parseEmails(env.ALLOWED_EMAILS);
  if (allowedEmails.length > 2) errors.push("ALLOWED_EMAILS must list at most two emails.");

  const missingLogin = LOGIN_KEYS.filter((k) => !has(k));
  const loginStarted = missingLogin.length < LOGIN_KEYS.length;
  // Half-configured login fails closed rather than leaving the site open.
  if (loginStarted && missingLogin.length > 0) {
    errors.push(`Login is only partly set up. Missing: ${missingLogin.join(", ")}.`);
  }
  if (source === "sheet") {
    if (!loginStarted) errors.push("Your real sheet can't be used until Google login is set up.");
    const missingSheet = SHEET_KEYS.filter((k) => !has(k));
    if (missingSheet.length) errors.push(`Sheet access is missing: ${missingSheet.join(", ")}.`);
  }

  return { source, loginReady: missingLogin.length === 0, allowedEmails, errors };
}

export function isAllowed(
  config: Pick<AppConfig, "allowedEmails">,
  email: string | null | undefined,
): boolean {
  return Boolean(email) && config.allowedEmails.includes(email!.trim().toLowerCase());
}
