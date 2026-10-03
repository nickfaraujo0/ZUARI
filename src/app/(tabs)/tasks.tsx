import { useState } from "react";
import { Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Chip, dueLabel, Empty, Progress, Row, TASK_LABEL, TASK_TONE, tap } from "@/components/ui";
import { getTasks } from "@/lib/api";
import { c, r } from "@/theme";

export default function Tasks() {
  const [show, setShow] = useState<"active" | "done">("active");
  const { data, refetch, isRefetching, isLoading } = useQuery({ queryKey: ["tasks", show], queryFn: () => getTasks(show) });
  return (
    <View style={{ flex: 1 }}>
      <View style={s.seg}>
        {(["active", "done"] as const).map((k) => <Pressable key={k} onPress={() => { tap(); setShow(k); }} style={[s.segBtn, show === k && { backgroundColor: c.river }]}><Text style={{ fontWeight: "600", color: show === k ? c.ivory : c.charcoal }}>{k === "active" ? "Active" : "Completed"}</Text></Pressable>)}
      </View>
      <FlashList
        data={data?.tasks ?? []}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ padding: 20, paddingTop: 4 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.river} />}
        ListEmptyComponent={isLoading ? null : <Empty text={show === "done" ? "Nothing completed yet." : "No active tasks."} />}
        renderItem={({ item: t }) => {
          const late = dueLabel(t.dueDate, false).includes("overdue") && show === "active";
          return (
            <Row onPress={show === "active" ? () => router.push({ pathname: "/capture/[kind]", params: { kind: "progress", taskId: t.id } }) : undefined}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}><Text style={{ flex: 1, fontSize: 17, fontWeight: "600", color: c.charcoal }}>{t.title}</Text><Chip label={TASK_LABEL[t.status]} tone={TASK_TONE[t.status]} /></View>
              <Text style={{ color: c.muted, fontSize: 13, marginTop: 2 }}>{t.project.name}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}><Progress value={t.progress} /><Text style={{ color: c.muted, fontSize: 12 }}>{t.progress}%</Text></View>
              <Text style={{ marginTop: 8, fontSize: 13, color: late ? c.red : c.muted, fontWeight: late ? "600" : "400" }}>{dueLabel(t.dueDate, show === "done")}</Text>
            </Row>
          );
        }}
      />
    </View>
  );
}
const s = StyleSheet.create({
  seg: { flexDirection: "row", gap: 8, padding: 20, paddingBottom: 12 },
  segBtn: { flex: 1, height: 44, borderRadius: r.md, alignItems: "center", justifyContent: "center", backgroundColor: c.white, borderWidth: 1, borderColor: c.line },
});
