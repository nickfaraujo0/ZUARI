import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Empty, Progress, Row, tap } from "@/components/ui";
import { getOverview } from "@/lib/api";
import { useSession } from "@/lib/session";
import { c } from "@/theme";

const hour = new Date().getHours();
const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
const TONE = { red: c.red, amber: c.amber, grey: c.charcoal, teal: c.river, green: c.green, sand: c.charcoal, dark: c.charcoal } as const;

export default function Overview() {
  const { user } = useSession();
  const { data, refetch, isRefetching, error } = useQuery({ queryKey: ["overview"], queryFn: getOverview });
  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 22 }} refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.river} />}>
        <View>
          <Text style={s.brand}>ZUARI</Text>
          <Text style={s.hello}>{greeting}, {user?.name.split(" ")[0]}</Text>
          <Text style={{ color: c.muted, marginTop: 4 }}>{user?.title ?? user?.role.replace("_", " ").toLowerCase()} · {user?.company}</Text>
        </View>
        {error && !data && <Empty text="Couldn't load your overview. Pull down to try again." />}
        {data && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>{data.stats.map((x) => <Card key={x.label} style={{ width: "47.5%", padding: 16 }}><Text style={{ fontSize: 30, fontWeight: "700", color: TONE[x.tone] }}>{x.value}</Text><Text style={{ color: c.muted, fontSize: 13, marginTop: 4 }}>{x.label}</Text></Card>)}</View>}
        {data && data.waiting.length > 0 && (
          <View style={{ gap: 12 }}>
            <Text style={s.section}>WAITING ON YOU</Text>
            {data.waiting.map((w) => (
              <Row key={w.id} onPress={w.module ? () => { tap(); router.push({ pathname: "/m/[module]/[id]", params: { module: w.module!, id: w.id } }); } : undefined}>
                <View style={{ flexDirection: "row", gap: 10 }}><View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: "600", color: c.charcoal }} numberOfLines={2}>{w.title}</Text><Text style={{ color: c.muted, fontSize: 13, marginTop: 3 }}>{w.subtitle}</Text></View>{!!w.value && <Text style={{ fontWeight: "700", color: c.charcoal }}>{w.value}</Text>}</View>
              </Row>
            ))}
            <Text onPress={() => router.push("/approvals")} style={{ color: c.river, fontWeight: "600", textAlign: "center", paddingVertical: 6 }}>See everything waiting</Text>
          </View>
        )}
        {data && (
          <View style={{ gap: 12 }}>
            <Text style={s.section}>PROJECTS</Text>
            {data.projects.map((p) => (
              <Row key={p.id} onPress={() => router.push({ pathname: "/m/[module]/[id]", params: { module: "projects", id: p.id } })}>
                <Text style={{ fontSize: 18, fontWeight: "700", color: c.charcoal }}>{p.name}</Text>
                <Text style={{ color: c.muted, fontSize: 13, marginTop: 2 }}>{p.location}</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}><Progress value={p.progress} /><Text style={{ color: c.muted, fontSize: 12 }}>{p.progress}%</Text></View>
                {!!p.used && <Text style={{ color: c.muted, fontSize: 13, marginTop: 8 }}>{p.used}</Text>}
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
  section: { fontSize: 12, fontWeight: "600", letterSpacing: 1.8, color: c.muted },
});

