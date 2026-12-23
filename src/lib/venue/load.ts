import "server-only";
import { explainReadError } from "../read-error";
import { getGateway } from "../store";
import { readVenue, type VenueState } from "./store";

export async function loadVenue(): Promise<VenueState | { status: "error"; message: string }> {
  try {
    return await readVenue(await getGateway());
  } catch (error) {
    return { status: "error", message: explainReadError(error) };
  }
}
