import { api } from "@/lib/mobile";
import { captureOptions, locationSuggestions } from "@/lib/site";

/** Everything the capture forms need offline: the person's projects with their tasks, plus location autocomplete. */
export const GET = api(async (u) => ({ projects: await captureOptions(u), suggest: await locationSuggestions(u) }));
