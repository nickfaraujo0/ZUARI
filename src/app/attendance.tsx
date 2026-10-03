import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Button, Empty, tap } from "@/components/ui";
import { getAttendance } from "@/lib/api";
import { submit } from "@/lib/outbox";
import { c, r } from "@/theme";

const OPTS = [["PRESENT", "Present"], ["HALF", "Half"], ["ABSENT", "Absent"], ["", "—"]] as const;
type Mark = { status: string; ot: string };

export default function Attendance() {
  const [pid, setPid] = useState<string | undefined>();
  const { data, isLoading } = useQuery({ queryKey: ["attendance", pid], queryFn: () => getAttendance(pid) });
  // What the server already has, with the user's edits laid on top. Derived, so a new project or reload needs no reset effect.
  const [edits, setEdits] = useState<Record<string, Mark>>({});
  const saved = useMemo<Record<string, Mark>>(() => (data ? Object.fromEntries(Object.entries(data.existing).map(([id, v]) => [id, { status: v.status, ot: v.ot ? String(v.ot) : "" }])) : {}), [data]);
  const marks = useMemo(() => ({ ...saved, ...edits }), [saved, edits]);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState<"sent" | "queued" | null>(null);

  const setStatus = (id: string, status: string) => setEdits((e) => ({ ...e, [id]: { ...(marks[id] ?? { ot: "" }), status } }));
  const setOt = (id: string, ot: string) => setEdits((e) => ({ ...e, [id]: { ...(marks[id] ?? { status: "PRESENT" }), ot: ot.replace(/[^0-9.]/g, "") } }));
  const allPresent = () => { tap(); setEdits(Object.fromEntries((data?.workers ?? []).map((w) => [w.id, { ot: marks[w.id]?.ot ?? "", status: "PRESENT" }]))); };
  const counts = Object.values(marks).reduce((a, m) => ({ ...a, [m.status]: (a[m.status] ?? 0) + 1 }), {} as Record<string, number>);

  const save = async () => {
    if (!data?.projectId) return;
    setBusy(true); setError("");
    const fields: [string, string][] = [["projectId", data.projectId], ["date", data.date]];
    for (const w of data.workers) { const m = marks[w.id]; fields.push([`s_${w.id}`, m?.status ?? ""]); if (m?.ot) fields.push([`o_${w.id}`, m.ot]); }
    try {
      const res = await submit({ id: `att-${data.projectId}-${data.date}`, kind: "attendance", label: `Attendance · ${data.projects.find((p) => p.id === data.projectId)?.name} · ${data.date}`, fields, photos: [] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDone(res);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  if (done) return (
    <SafeAreaView style={s.center}>
      <Ionicons name={done === "sent" ? "checkmark-circle" : "cloud-upload"} size={88} color={done === "sent" ? c.green : c.river} />
      <Text style={s.doneTitle}>{done === "sent" ? "Attendance saved" : "Saved on this phone"}</Text>
      <Text style={{ color: c.muted, textAlign: "center", marginTop: 8, fontSize: 16, lineHeight: 23 }}>{done === "sent" ? `${counts.PRESENT ?? 0} present${counts.HALF ? `, ${counts.HALF} half day` : ""}${counts.ABSENT ? `, ${counts.ABSENT} absent` : ""}.` : "It will upload automatically as soon as you have signal."}</Text>
      <View style={{ alignSelf: "stretch", marginTop: 32 }}><Button title="Done" onPress={() => router.back()} /></View>
    </SafeAreaView>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <FlashList
        data={data?.workers ?? []}
        keyExtractor={(w) => w.id}
        keyboardShouldPersistTaps="handled"
        extraData={marks}
        contentContainerStyle={{ padding: 20, paddingBottom: 130 }}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        ListHeaderComponent={data ? (
          <View style={{ gap: 12, marginBottom: 14 }}>
            {data.projects.length > 1 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{data.projects.map((p) => <Pressable key={p.id} onPress={() => { tap(); setPid(p.id); setEdits({}); }} style={[s.pill, p.id === data.projectId && { backgroundColor: c.river, borderColor: c.river }]}><Text style={{ fontWeight: "600", color: p.id === data.projectId ? c.ivory : c.charcoal }}>{p.name}</Text></Pressable>)}</View>}
            <Text style={{ color: c.muted }}>{new Date(data.date).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })} · {counts.PRESENT ?? 0} present{counts.HALF ? ` · ${counts.HALF} half` : ""}{counts.ABSENT ? ` · ${counts.ABSENT} absent` : ""}</Text>
            {data.workers.length > 0 && <Button title="Mark everyone present" variant="ghost" onPress={allPresent} style={{ height: 46 }} />}
          </View>
        ) : null}
        ListEmptyComponent={isLoading ? null : <Empty text={data?.projectId ? "No workers have been added yet. Ask your project manager to add the workforce." : "You're not on an active project."} />}
        renderItem={({ item: w }) => {
          const m = marks[w.id];
          return (
            <View style={s.card}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: "600", color: c.charcoal }}>{w.name}</Text><Text style={{ color: c.muted, fontSize: 13 }}>{w.trade}{w.contractor ? ` · ${w.contractor}` : ""}</Text></View>
                {(m?.status === "PRESENT" || m?.status === "HALF") && <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Text style={{ color: c.muted, fontSize: 12 }}>OT h</Text><TextInput value={m.ot} onChangeText={(v) => setOt(w.id, v)} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={c.muted} style={s.ot} /></View>}
              </View>
              <View style={{ flexDirection: "row", gap: 6, marginTop: 12 }}>
                {OPTS.map(([v, l]) => {
                  const on = (m?.status ?? "") === v;
                  return <Pressable key={l} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => { tap(); setStatus(w.id, v); }} style={[s.opt, on && { backgroundColor: v === "ABSENT" ? c.red : v === "" ? c.muted : c.river, borderColor: v === "ABSENT" ? c.red : v === "" ? c.muted : c.river }]}><Text style={{ fontWeight: "600", color: on ? c.ivory : c.charcoal }}>{l}</Text></Pressable>;
                })}
              </View>
            </View>
          );
        }}
      />
      <SafeAreaView edges={["bottom"]} style={s.bar}>
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        <Button title="Save attendance" onPress={save} loading={busy} disabled={!data?.projectId || !data.workers.length} />
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: c.white, borderRadius: r.lg, borderWidth: 1, borderColor: c.line, padding: 14 },
  opt: { flex: 1, height: 44, borderRadius: r.md, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center", backgroundColor: c.white },
  ot: { width: 56, height: 38, borderRadius: 10, borderWidth: 1, borderColor: c.line, textAlign: "center", fontSize: 15, color: c.charcoal },
  pill: { paddingHorizontal: 16, height: 44, borderRadius: 99, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, alignItems: "center", justifyContent: "center" },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, backgroundColor: "rgba(245,242,234,.96)", borderTopWidth: 1, borderTopColor: c.line, gap: 8 },
  error: { color: c.red, backgroundColor: c.redSoft, padding: 10, borderRadius: r.md, fontSize: 14 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: c.ivory }, doneTitle: { fontSize: 32, fontWeight: "700", color: c.riverDeep, marginTop: 16, textAlign: "center" },
});
