import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSession } from "@/lib/session";
import { c } from "@/theme";

const icon = (name: keyof typeof Ionicons.glyphMap) => function TabIcon({ color, size }: { color: unknown; size: number }) { return <Ionicons name={name} size={size} color={color as string} />; };

export default function TabsLayout() {
  const { shell } = useSession(), office = shell === "office";
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: c.river, tabBarInactiveTintColor: c.muted, headerStyle: { backgroundColor: c.ivory }, headerShadowVisible: false, headerTitleStyle: { color: c.riverDeep, fontWeight: "700" }, tabBarStyle: { backgroundColor: c.white, borderTopColor: c.line }, sceneStyle: { backgroundColor: c.ivory } }}>
      {/* Site roles: native capture tabs. Office roles: the ZUARI web app, with a native tab bar and menu. */}
      <Tabs.Screen name="index" options={{ title: "Home", headerShown: false, tabBarIcon: icon("home"), href: office ? null : undefined }} />
      <Tabs.Screen name="tasks" options={{ title: "Tasks", tabBarIcon: icon("checkbox-outline"), href: office ? null : undefined }} />
      <Tabs.Screen name="capture" options={{ title: "Capture", tabBarIcon: icon("add-circle"), href: office ? null : undefined }} />
      <Tabs.Screen name="overview" options={{ title: "Overview", headerShown: false, tabBarIcon: icon("grid"), href: office ? undefined : null }} />
      <Tabs.Screen name="approvals" options={{ title: "Approvals", tabBarIcon: icon("checkmark-done-circle"), href: office ? undefined : null }} />
      <Tabs.Screen name="projects" options={{ title: "Projects", tabBarIcon: icon("business"), href: office ? undefined : null }} />
      <Tabs.Screen name="office-tasks" options={{ title: "Tasks", tabBarIcon: icon("checkbox-outline"), href: office ? undefined : null }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon("ellipsis-horizontal") }} />
    </Tabs>
  );
}
