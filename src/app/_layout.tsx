import { useEffect } from "react";
import { AppState } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import NetInfo from "@react-native-community/netinfo";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SessionProvider, useSession } from "@/lib/session";
import { flush, loadOutbox } from "@/lib/outbox";
import { c } from "@/theme";

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

function Gate() {
  const { user, ready } = useSession();
  useEffect(() => {
    if (!user) return;
    void loadOutbox().then(flush);
    const net = NetInfo.addEventListener((s) => { if (s.isConnected) void flush(); });
    const app = AppState.addEventListener("change", (s) => { if (s === "active") void flush(); });
    const poll = setInterval(() => { void flush(); }, 30_000);
    return () => { net(); app.remove(); clearInterval(poll); };
  }, [user]);
  if (!ready) return null;
  return (
    <Stack screenOptions={{ headerTintColor: c.river, headerStyle: { backgroundColor: c.ivory }, headerShadowVisible: false, contentStyle: { backgroundColor: c.ivory } }}>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="capture/[kind]" options={{ presentation: "modal", title: "Capture" }} />
        <Stack.Screen name="m/[module]/index" options={{ title: "ZUARI" }} />
        <Stack.Screen name="m/[module]/[id]" options={{ title: "" }} />
        <Stack.Screen name="web" options={{ title: "ZUARI" }} />
        <Stack.Screen name="attendance" options={{ title: "Today's attendance" }} />
      </Stack.Protected>
      <Stack.Protected guard={!user}><Stack.Screen name="login" options={{ headerShown: false }} /></Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return <SessionProvider><QueryClientProvider client={qc}><StatusBar style="dark" /><Gate /></QueryClientProvider></SessionProvider>;
}
