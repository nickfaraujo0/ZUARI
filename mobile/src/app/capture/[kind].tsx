import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Empty, Label, tap } from "@/components/ui";
import { PhotoPicker } from "@/components/photos";
import { getCaptureContext } from "@/lib/api";
import { submit, type Kind, type Photo } from "@/lib/outbox";
import { c, r } from "@/theme";

const TITLE = { progress: "Add progress", issue: "Report an issue", update: "Daily site update" } as const;
const STATUS = [["NOT_STARTED", "Not started"], ["IN_PROGRESS", "In progress"], ["COMPLETED", "Completed"]] as const;
const SEVERITY = [["LOW", "Low"], ["MEDIUM", "Medium"], ["HIGH", "High"], ["CRITICAL", "Critical"]] as const;

function Chips<T extends string>({ options, value, onChange }: { options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {options.map(([v, l]) => <Pressable key={v} onPress={() => { tap(); onChange(v); }} style={[s.chip, value === v && { backgroundColor: c.river, borderColor: c.river }]}><Text style={{ fontWeight: "600", color: value === v ? c.ivory : c.charcoal }}>{l}</Text></Pressable>)}
    </View>
  );
}
const Input = (p: React.ComponentProps<typeof TextInput>) => <TextInput placeholderTextColor={c.muted} {...p} style={[s.input, p.multiline && { height: 100, paddingTop: 14, textAlignVertical: "top" }, p.style]} />;

export default function Capture() {
  const { kind: k, taskId, projectId } = useLocalSearchParams<{ kind: string; taskId?: string; projectId?: string }>();
  const kind = (["progress", "issue", "update"].includes(k) ? k : "progress") as Exclude<Kind, "attendance">;
  const { data, isLoading } = useQuery({ queryKey: ["capture-ctx"], queryFn: getCaptureContext });
  const projects = useMemo(() => data?.projects ?? [], [data]);
  const initial = projects.find((p) => p.id === projectId) ?? projects.find((p) => p.tasks.some((t) => t.id === taskId)) ?? projects[0];
  const [pid, setPid] = useState<string | undefined>();
  const [tid, setTid] = useState<string | undefined>(taskId);
  const [status, setStatus] = useState("IN_PROGRESS"), [progress, setProgress] = useState<number | undefined>();
  const [severity, setSeverity] = useState("MEDIUM");
  const [t, setT] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState<"sent" | "queued" | null>(null);

  const project = projects.find((p) => p.id === (pid ?? initial?.id));
  const task = project?.tasks.find((x) => x.id === tid);
  const pct = progress ?? (task && task.progress > 0 && task.progress < 100 ? task.progress : 50);
  const set = (key: string) => (v: string) => setT((o) => ({ ...o, [key]: v }));
  const workers = Number(t.workforceCount || 0);

  const send = async () => {
    setError("");
    if (!project) return setError("Choose a project first.");
    if (kind === "issue" && !(t.title ?? "").trim()) return setError("Give the issue a short title.");
    const f: [string, string][] = [["projectId", project.id]];
    if (kind === "progress") {
      if (tid) { f.push(["taskId", tid]); if (task?.quantityTotal) f.push(["quantity", t.quantity || "0"]); else { f.push(["status", status]); if (status === "IN_PROGRESS") f.push(["progress", String(pct)]); } }
      f.push(["note", t.note ?? ""], ["block", t.block ?? ""], ["floor", t.floor ?? ""], ["area", t.area ?? ""]);
    } else if (kind === "issue") {
      f.push(["title", t.title ?? ""], ["severity", severity], ["area", t.area ?? ""], ["block", t.block ?? ""], ["floor", t.floor ?? ""], ["description", t.description ?? ""]);
      if (tid) f.push(["taskId", tid]);
    } else {
      f.push(["workforceCount", String(workers)]);
      for (const key of ["workCompleted", "workPlanned", "materialsReceived", "notes"]) f.push([key, t[key] ?? ""]);
    }
    setBusy(true);
    try {
      const label = `${TITLE[kind]} · ${kind === "issue" ? t.title : task?.title ?? project.name}`;
      const res = await submit({ id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, kind, label, fields: f, photos });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDone(res);
    } catch (e) { setError((e as Error).message); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); }
    setBusy(false);
  };

  if (done) return (
    <SafeAreaView style={s.center}>
      <Ionicons name={done === "sent" ? "checkmark-circle" : "cloud-upload"} size={88} color={done === "sent" ? c.green : c.river} />
      <Text style={s.doneTitle}>{done === "sent" ? "Submitted" : "Saved on this phone"}</Text>
      <Text style={{ color: c.muted, textAlign: "center", marginTop: 8, fontSize: 16, lineHeight: 23 }}>{done === "sent" ? "Your manager can see it in the office right now." : "It will upload automatically as soon as you have signal. You can keep working."}</Text>
      <View style={{ alignSelf: "stretch", gap: 12, marginTop: 32 }}>
        <Button title="Back to home" onPress={() => router.dismissAll()} />
        <Button title="Add another" variant="ghost" onPress={() => { setDone(null); setPhotos([]); setT({}); setTid(undefined); }} />
      </View>
    </SafeAreaView>
  );

  const photoBlock = <View><Label>{kind === "issue" ? "Photo of the issue" : "Photos"}{photos.length ? ` · ${photos.length}` : ""}</Label><PhotoPicker photos={photos} onChange={setPhotos} /></View>;
  const projectBlock = projects.length > 1 && <View><Label>Project</Label><Chips options={projects.map((p) => [p.id, p.name] as const)} value={project?.id ?? ""} onChange={(v) => { setPid(v); setTid(undefined); }} /></View>;
  const taskBlock = (
    <View><Label>{kind === "issue" ? "Related task (optional)" : "Task / activity"}</Label>
      <Pressable onPress={() => setPicking(true)} style={[s.input, { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }]}>
        <Text style={{ fontSize: 17, color: task ? c.charcoal : c.muted, flex: 1 }} numberOfLines={1}>{task?.title ?? (kind === "issue" ? "Not linked to a task" : "General site progress")}</Text><Ionicons name="chevron-down" size={18} color={c.muted} />
      </Pressable>
    </View>
  );
  const where = (
    <View style={{ gap: 12 }}>
      <Label>Where on site (optional)</Label>
      <View style={{ flexDirection: "row", gap: 12 }}><Input value={t.block ?? ""} onChangeText={set("block")} placeholder="Block / tower" style={{ flex: 1 }} /><Input value={t.floor ?? ""} onChangeText={set("floor")} placeholder="Floor" style={{ flex: 1 }} /></View>
      <Input value={t.area ?? ""} onChangeText={set("area")} placeholder="Area / room" />
    </View>
  );
  const area = (key: string, label: string, ph: string) => <View><Label>{label}</Label><Input multiline value={t[key] ?? ""} onChangeText={set(key)} placeholder={ph} /></View>;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 140, gap: 22 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {isLoading && <Empty text="Loading your projects…" />}
        {!isLoading && !projects.length && <Empty text="You're not on any active project yet." />}
        {kind === "progress" && <>{photoBlock}{projectBlock}{taskBlock}
          {task?.quantityTotal ? <View><Label>Quantity completed today ({task.quantityUnit ?? "units"})</Label><Input value={t.quantity ?? ""} onChangeText={(v) => set("quantity")(v.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" placeholder="0" style={{ fontSize: 26, height: 64, fontWeight: "700" }} /><Text style={{ color: c.muted, marginTop: 8 }}>{task.quantityDone} of {task.quantityTotal} {task.quantityUnit} done so far</Text></View>
            : task && <View style={{ gap: 18 }}><View><Label>Status</Label><Chips options={STATUS} value={status as "IN_PROGRESS"} onChange={setStatus} /></View>
              {status === "IN_PROGRESS" && <View><Label>Progress · {pct}%</Label><View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><Button title="−5" variant="ghost" style={s.step} onPress={() => setProgress(Math.max(5, pct - 5))} /><View style={s.bar}><View style={{ width: `${pct}%`, height: "100%", backgroundColor: c.river, borderRadius: 6 }} /></View><Button title="+5" variant="ghost" style={s.step} onPress={() => setProgress(Math.min(95, pct + 5))} /></View></View>}</View>}
          {where}{area("note", "Note (optional)", "What was done? Anything the office should know?")}</>}
        {kind === "issue" && <>
          <View><Label>What&apos;s the problem?</Label><Input value={t.title ?? ""} onChangeText={set("title")} placeholder="e.g. Water leakage, Floor 2" /></View>
          <View><Label>Severity</Label><Chips options={SEVERITY} value={severity as "MEDIUM"} onChange={setSeverity} /></View>
          {photoBlock}{projectBlock}{where}{taskBlock}{area("description", "Details (optional)", "What did you see? Any immediate risk?")}</>}
        {kind === "update" && <>{projectBlock}
          <View><Label>Workers on site</Label><View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Button title="−" variant="ghost" style={s.count} onPress={() => set("workforceCount")(String(Math.max(0, workers - 1)))} /><Input keyboardType="number-pad" value={String(workers)} onChangeText={(v) => set("workforceCount")(v.replace(/\D/g, ""))} style={{ flex: 1, textAlign: "center", fontSize: 26, fontWeight: "700", height: 60 }} /><Button title="+" style={s.count} onPress={() => set("workforceCount")(String(workers + 1))} /></View></View>
          {area("workCompleted", "Work completed today", "Column casting, Block A…")}{area("workPlanned", "Work planned next", "Slab shuttering, Floor 2…")}{area("materialsReceived", "Materials received", "Steel 2.4 t, cement 200 bags…")}{area("notes", "Notes (optional)", "Weather, delays, visitors…")}{photoBlock}</>}
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      </ScrollView>
      <SafeAreaView edges={["bottom"]} style={s.bar2}><Button title={`Submit ${kind === "issue" ? "issue" : kind === "update" ? "update" : "progress"}`} onPress={send} loading={busy} disabled={!project} /></SafeAreaView>
      <Modal visible={picking} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPicking(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.ivory }}>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 10 }}>
            <Text style={{ fontSize: 20, fontWeight: "700", color: c.riverDeep, marginBottom: 6 }}>Choose a task</Text>
            <Pressable onPress={() => { setTid(undefined); setPicking(false); }} style={s.opt}><Text style={s.optText}>{kind === "issue" ? "Not linked to a task" : "General site progress"}</Text></Pressable>
            {project?.tasks.map((x) => <Pressable key={x.id} onPress={() => { setTid(x.id); setProgress(undefined); setStatus(x.status === "NOT_STARTED" ? "IN_PROGRESS" : x.status); setPicking(false); }} style={[s.opt, x.id === tid && { borderColor: c.river }]}><Text style={s.optText}>{x.title}</Text><Text style={{ color: c.muted, fontSize: 13 }}>{x.progress}% · {x.status.replace("_", " ").toLowerCase()}</Text></Pressable>)}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({
  chip: { paddingHorizontal: 16, height: 46, borderRadius: r.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, alignItems: "center", justifyContent: "center" },
  input: { minHeight: 56, borderRadius: r.lg, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, paddingHorizontal: 16, fontSize: 17, color: c.charcoal, justifyContent: "center" },
  error: { color: c.red, backgroundColor: c.redSoft, padding: 12, borderRadius: r.md, fontSize: 14 },
  step: { width: 64, height: 48 }, count: { width: 60, height: 60 },
  bar: { flex: 1, height: 12, borderRadius: 6, backgroundColor: c.line }, bar2: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, backgroundColor: "rgba(245,242,234,.96)", borderTopWidth: 1, borderTopColor: c.line },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: c.ivory }, doneTitle: { fontSize: 32, fontWeight: "700", color: c.riverDeep, marginTop: 16 },
  opt: { padding: 16, borderRadius: r.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, gap: 2 }, optText: { fontSize: 16, fontWeight: "600", color: c.charcoal },
});
