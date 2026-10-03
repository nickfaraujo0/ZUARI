import { AppState } from "react-native";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { clearCache, getMe, getToken, login, NetworkError, refreshToken, saveToken, setUnauthorizedHandler, type MenuGroup, type Profile, type User } from "./api";
import { clearOutbox } from "./outbox";

type Ctx = { user: User | null; shell: "site" | "office"; menu: MenuGroup[]; ready: boolean; signIn: (email: string, password: string) => Promise<void>; signOut: () => Promise<void> };
const S = createContext<Ctx>(null as unknown as Ctx);
export const useSession = () => useContext(S);
const PROFILE = "profile:v2";

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  const keep = useCallback((p: Profile) => { setProfile(p); AsyncStorage.setItem(PROFILE, JSON.stringify(p)).catch(() => {}); }, []);
  const signOut = useCallback(async () => { await saveToken(null); await clearCache(); await AsyncStorage.removeItem(PROFILE); await clearOutbox(); setProfile(null); }, []);
  useEffect(() => {
    setUnauthorizedHandler(() => { void signOut(); });
    (async () => {
      if (await getToken()) {
        try { keep(await getMe()); void refreshToken(); }
        catch (e) { if (e instanceof NetworkError) { const hit = await AsyncStorage.getItem(PROFILE); if (hit) setProfile(JSON.parse(hit)); } } // no signal at launch: trust the saved profile
      }
      setReady(true);
    })();
  }, [signOut, keep]);
  // Renew the token whenever the app comes back to the foreground, at most every 6 hours.
  useEffect(() => {
    let last = Date.now();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active" && Date.now() - last > 6 * 3600e3) { last = Date.now(); void getToken().then((t) => { if (t) void refreshToken(); }); } });
    return () => sub.remove();
  }, []);
  const signIn = useCallback(async (email: string, password: string) => { const { token, ...p } = await login(email, password); await saveToken(token); keep(p); }, [keep]);
  const value = useMemo<Ctx>(() => ({ user: profile?.user ?? null, shell: profile?.shell ?? "site", menu: profile?.menu ?? [], ready, signIn, signOut }), [profile, ready, signIn, signOut]);
  return <S.Provider value={value}>{children}</S.Provider>;
}
