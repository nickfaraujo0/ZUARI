import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Linking, Platform, StyleSheet, Text, View } from "react-native";
import { WebView, type WebViewNavigation } from "react-native-webview";
import { useFocusEffect } from "expo-router";
import { Button } from "./ui";
import { getHandoff } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { c } from "@/theme";

/** The ZUARI web app inside the phone app. A 60-second handoff code signs the web view in, then the normal web pages load. */
export function WebScreen({ path }: { path: string }) {
  const ref = useRef<WebView>(null);
  const canGoBack = useRef(false);
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [attempt, setAttempt] = useState(0);
  // Fetch a fresh handoff code on mount, when the path changes and on every retry.
  useEffect(() => {
    let live = true;
    (async () => {
      try { const { code } = await getHandoff(); if (live) setSrc(`${API_URL}/api/mobile/handoff?code=${encodeURIComponent(code)}&next=${encodeURIComponent(path)}`); }
      catch (e) { if (live) { setError((e as Error).message === "No connection" ? "You're offline. This part of ZUARI needs a connection." : (e as Error).message); setLoading(false); } }
    })();
    return () => { live = false; };
  }, [path, attempt]);
  const open = useCallback(() => { setError(null); setLoading(true); setSrc(null); setAttempt((a) => a + 1); }, []);

  // Android back button goes back inside the page before leaving the screen.
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { if (canGoBack.current) { ref.current?.goBack(); return true; } return false; });
    return () => sub.remove();
  }, []));

  // Links to other sites open in the phone's browser, not inside ZUARI.
  const onNav = (req: WebViewNavigation) => {
    if (req.url.startsWith(API_URL) || req.url.startsWith("about:") || req.url.startsWith("blob:") || req.url.startsWith("data:")) return true;
    void Linking.openURL(req.url); return false;
  };

  if (error) return <View style={s.center}><Text style={s.err}>{error}</Text><Button title="Try again" onPress={open} style={{ alignSelf: "stretch" }} /></View>;
  return (
    <View style={{ flex: 1, backgroundColor: c.ivory }}>
      {src && (
        <WebView ref={ref} source={{ uri: src }} applicationNameForUserAgent="ZuariApp/1" pullToRefreshEnabled sharedCookiesEnabled thirdPartyCookiesEnabled setSupportMultipleWindows={false}
          onNavigationStateChange={(n) => { canGoBack.current = n.canGoBack; }} onShouldStartLoadWithRequest={onNav}
          onLoadEnd={() => setLoading(false)} onHttpError={(e) => { if (e.nativeEvent.statusCode >= 500) setError("Something went wrong loading this page."); }} onError={() => setError("Couldn't reach ZUARI. Check your connection.")}
          style={{ flex: 1, backgroundColor: c.ivory }} />
      )}
      {loading && <View pointerEvents="none" style={s.loading}><ActivityIndicator color={c.river} /></View>}
    </View>
  );
}
const s = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 20, backgroundColor: c.ivory },
  err: { color: c.muted, textAlign: "center", fontSize: 16, lineHeight: 23 },
  loading: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: c.ivory },
});
