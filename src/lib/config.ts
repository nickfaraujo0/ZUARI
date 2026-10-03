import { Platform } from "react-native";

/** The ZUARI server. In development the Android emulator reaches the host machine at 10.0.2.2; set EXPO_PUBLIC_API_URL for a real phone or production. */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === "android" ? "http://10.0.2.2:3100" : "http://localhost:3100");

// A release build pointing at localhost or plain http would fail silently for every user. Fail at launch instead.
if (!__DEV__ && !API_URL.startsWith("https://")) throw new Error(`EXPO_PUBLIC_API_URL must be an https:// address in release builds (got "${API_URL}"). Set it per profile in eas.json.`);
