import "server-only";
import { explainReadError } from "../read-error";
import { getGateway } from "../store";
import { readWeddingDay, type DayState } from "./store";

export async function loadDay(): Promise<DayState | { status: "error"; message: string }> {
  try {
    return await readWeddingDay(await getGateway());
  } catch (error) {
    if (error instanceof Error && error.message.includes("missing columns")) return { status: "error", message: error.message };
    return { status: "error", message: explainReadError(error) };
  }
}
export const timeZone = () => process.env.TIME_ZONE || "America/Chicago";
