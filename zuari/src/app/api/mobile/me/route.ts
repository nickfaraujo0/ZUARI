import { api, profileJson } from "@/lib/mobile";

export const GET = api(async (u) => profileJson(u));
