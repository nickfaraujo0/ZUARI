import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Card, Chip, dueLabel, Empty, Progress, Row, TASK_LABEL, TASK_TONE, tap } from "@/components/ui";
import { getHome } from "@/lib/api";
import { useOutbox } from "@/lib/outbox";
import { useSession } from "@/lib/session";
import { c, r } from "@/theme";

const hour = new Date().getHours();
const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

export default function Home() {
  const { user, shell } = useSession();
  const { data, refetch, isRefetching, error } = useQuery({ queryKey: ["home"], queryFn: getHome, enabled: shell === "site" });
  const { items } = useOutbox();
  if (shell === "office") return <Redirect href="/overview" />; // office roles start on their own overview
  const actions = [["progress", "Add Progress", "camera", true], ["issue", "Report Issue", "warning", false], ["update", "Site Update", "clipboard", false]] as const;
  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 20 }} refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.river} />}>
        <View>
          <Text style={s.brand}>ZUARI SITE</Text>
          <Text style={s.hello}>{greeting}, {user?.name.split(" ")[0]}</Text>
          <Text style={{ color: c.muted, marginTop: 4 }}>{user?.title ?? "Site team"} · {user?.company}</Text>
        </View>
        {items.length > 0 && <Pressable onPress={() => router.push("/more")}><View style={s.sync}><Ionicons name="cloud-upload" size={18} color={c.amber} /><Text style={{ flex: 1, color: c.amber, fontWeight: "600" }}>{items.length} update{items.length > 1 ? "s" : ""} waiting to upload</Text><Text style={{ color: c.amber }}>View</Text></View></Pressable>}
        {error && !data && <Empty text="Couldn't load your projects. Pull down to try again." />}
        {data?.projects.map((p) => (
          <View key={p.id} style={s.project}>
            <Text style={s.loc}>{p.location.toUpperCase()}</Text>
            <Text style={s.projName}>{p.name}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 }}><Progress value={p.progress} dark /><Text style={{ color: c.ivory, fontWeight: "600" }}>{p.progress}%</Text></View>
          </View>
        ))}
        {data && !data.projects.length && <Empty text="You haven't been added to a project yet. Ask your project manager to add you." />}
        {data && <View style={{ flexDirection: "row", gap: 12 }}>{([["Tasks", data.counts.total], ["Completed", data.counts.completed], ["Remaining", data.counts.remaining]] as const).map(([l, v]) => <Card key={l} style={{ flex: 1, padding: 14 }}><Text style={s.stat}>{v}</Text><Text style={{ color: c.muted, fontSize: 12, marginTop: 4 }}>{l}</Text></Card>)}</View>}
        <View>
          <Text style={s.section}>QUICK ACTIONS</Text>
          <View style={{ flexDirection: "row", gap: 12 }}>
            {actions.map(([k, l, icon, primary]) => (
              <Pressable key={k} onPress={() => { tap(); router.push({ pathname: "/capture/[kind]", params: { kind: k } }); }} style={({ pressed }) => [s.action, primary && { backgroundColor: c.river, borderColor: c.river }, pressed && { transform: [{ scale: 0.96 }] }]}>
                <Ionicons name={icon} size={28} color={primary ? c.ivory : c.river} />
                <Text style={{ fontWeight: "600", textAlign: "center", color: primary ? c.ivory : c.charcoal }}>{l}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        {data && data.tasks.length > 0 && (
          <View style={{ gap: 12 }}>
            <Text style={s.section}>TODAY&apos;S TASKS</Text>
            {data.tasks.map((t) => (
              <Row key={t.id} onPress={() => router.push({ pathname: "/capture/[kind]", params: { kind: "progress", taskId: t.id } })}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}><Text style={s.taskTitle}>{t.title}</Text><Chip label={TASK_LABEL[t.status]} tone={TASK_TONE[t.status]} /></View>
                <Text style={{ color: c.muted, fontSize: 13, marginTop: 2 }}>{t.project.name}</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}><Progress value={t.progress} /><Text style={{ color: c.muted, fontSize: 12 }}>{t.progress}%</Text></View>
                <Text style={{ marginTop: 8, fontSize: 13, color: dueLabel(t.dueDate, false).includes("overdue") ? c.red : c.muted, fontWeight: dueLabel(t.dueDate, false).includes("overdue") ? "600" : "400" }}>{dueLabel(t.dueDate, false)}</Text>
              </Row>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  brand: { fontSize: 11, fontWeight: "700", letterSpacing: 3.5, color: c.river },
  hello: { fontSize: 30, fontWeight: "700", color: c.riverDeep, marginTop: 8 },
  sync: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.amberSoft, padding: 14, borderRadius: r.md, borderWidth: 1, borderColor: "#FEDF89" },
  project: { backgroundColor: c.river, borderRadius: r.xl, padding: 20, paddingTop: 44 },
  loc: { color: "rgba(245,242,234,.7)", fontSize: 11, letterSpacing: 2.2, fontWeight: "600" },
  projName: { color: c.ivory, fontSize: 26, fontWeight: "700", marginTop: 2 },
  stat: { fontSize: 28, fontWeight: "700", color: c.charcoal },
  section: { fontSize: 12, fontWeight: "600", letterSpacing: 1.8, color: c.muted, marginBottom: 12 },
  action: { flex: 1, height: 104, borderRadius: r.lg, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, alignItems: "center", justifyContent: "center", gap: 10, padding: 8 },
  taskTitle: { flex: 1, fontSize: 17, fontWeight: "600", color: c.charcoal },
});
