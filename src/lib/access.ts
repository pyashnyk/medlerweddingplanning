import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isAllowed, readConfig } from "./config";

export type Viewer = { name: string; email: string | null };

/**
 * Every page and every server action calls this first. The email is checked
 * against the allowlist on each request, so removing one takes effect at once.
 */
export async function requireViewer(): Promise<Viewer> {
  const config = readConfig(process.env);
  if (config.errors.length) redirect("/login");
  if (!config.loginReady) return { name: "Sample visitor", email: null }; // sample data only

  const session = await auth();
  const email = session?.user?.email;
  if (!isAllowed(config, email)) redirect("/login");
  return { name: session?.user?.name ?? email!, email: email! };
}
