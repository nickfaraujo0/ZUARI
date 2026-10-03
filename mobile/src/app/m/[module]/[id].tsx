import { useState } from "react";
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Button, Card, Chip, Empty, Label } from "@/components/ui";
import { getDetail, openFile, runAction, type Action, type Detail } from "@/lib/api";
import { c, r } from "@/theme";

export default function DetailScreen() {
  const { module, id } = useLocalSearchParams<{ module: string; id: string }>();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["detail", module, id], queryFn: () => getDetail(module, id) });
  const [active, setActive] = useState<Action | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [done, setDone] = useState("");

  const start = (a: Action) => {
    setProblem(""); setValues({});
    if (a.action === "download") { // documents: fetch the file with the login token and open it
      setBusy(true);
      openFile(a.params?.url ?? "", a.params?.filename ?? "document").catch((e: Error) => setProblem(e.message === "No connection" ? "You're offline. Connect to open this file." : e.message)).finally(() => setBusy(false));
      return;
    }
    if (a.inputs?.length) setActive(a);
    else if (a.confirm) Alert.alert(a.confirm, undefined, [{ text: "Cancel", style: "cancel" }, { text: a.label, style: a.tone === "danger" ? "destructive" : "default", onPress: () => { void run(a, {}); } }]);
    else void run(a, {});
  };
  const run = async (a: Action, v: Record<string, string>) => {
    const missing = a.inputs?.find((i) => i.required && !(v[i.name] ?? "").trim());
    if (missing) return setProblem(`${missing.label} is required.`);
    setBusy(true); setProblem("");
    try {
      const res = await runAction(a, v);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setActive(null); setDone(res.message ?? "Done");
      await Promise.all([qc.invalidateQueries({ queryKey: ["mod"] }), qc.invalidateQueries({ queryKey: ["overview"] })]);
      await refetch();
    } catch (e) { setProblem((e as Error).message === "No connection" ? "You're offline. Try again when you have signal." : (e as Error).message); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); }
    setBusy(false);
  };

  if (isLoading) return <><Stack.Screen options={{ title: "" }} /><View style={{ padding: 20 }}><Empty text="Loading…" /></View></>;
  if (error || !data) return <><Stack.Screen options={{ title: "" }} /><View style={{ padding: 20, gap: 16 }}><Empty text={(error as Error)?.message ?? "Not found."} /><Button title="Go back" variant="ghost" onPress={() => router.back()} /></View></>;
  const d: Detail = data;
  return (
    <>
      <Stack.Screen options={{ title: "" }} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 20 }}>
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}><Text style={s.title}>{d.title}</Text>{d.badge && <Chip label={d.badge.label} tone={d.badge.tone === "sand" || d.badge.tone === "dark" ? "grey" : d.badge.tone} />}</View>
          {!!d.subtitle && <Text style={{ color: c.muted, fontSize: 15 }}>{d.subtitle}</Text>}
        </View>
        {!!done && <Text style={s.done}>{done}</Text>}
        {!!problem && !active && <Text accessibilityRole="alert" style={s.error}>{problem}</Text>}
        {d.actions.length > 0 && <View style={{ gap: 10 }}>{d.actions.map((a) => <Button key={a.label} title={a.label} variant={a.tone === "danger" ? "danger" : d.actions[0] === a ? "primary" : "ghost"} onPress={() => start(a)} loading={busy && !active} />)}</View>}
        {d.sections.map((sec, i) => (
          <View key={i}>
            {!!sec.label && <Label>{sec.label}</Label>}
            <Card>
              {sec.fields?.map(([k, v], j) => <View key={k} style={[s.field, j > 0 && s.fieldBorder]}><Text style={{ color: c.muted, fontSize: 14 }}>{k}</Text><Text style={{ color: c.charcoal, fontSize: 15, fontWeight: "600", flexShrink: 1, textAlign: "right" }}>{v}</Text></View>)}
              {sec.text && <Text style={{ padding: 16, fontSize: 15, lineHeight: 22, color: c.charcoal }}>{sec.text}</Text>}
              {sec.rows?.map((row, j) => <View key={row.id} style={[s.field, j > 0 && s.fieldBorder]}><View style={{ flex: 1 }}><Text style={{ color: c.charcoal, fontSize: 15, fontWeight: "600" }}>{row.title}</Text>{!!row.subtitle && <Text style={{ color: c.muted, fontSize: 13, marginTop: 2 }}>{row.subtitle}</Text>}</View>{!!row.value && <Text style={{ fontWeight: "700", color: c.charcoal }}>{row.value}</Text>}</View>)}
              {sec.rows && !sec.rows.length && <Text style={{ padding: 16, color: c.muted }}>Nothing yet.</Text>}
            </Card>
          </View>
        ))}
      </ScrollView>
      <Modal visible={!!active} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setActive(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.ivory }}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
              <Text style={{ fontSize: 22, fontWeight: "700", color: c.riverDeep }}>{active?.label}</Text>
              {active?.inputs?.map((i) => (
                <View key={i.name}>
                  <Label>{i.label}{i.required ? "" : ""}</Label>
                  {i.type === "select" ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{i.options?.map((o) => <Pressable key={o.value} onPress={() => setValues((v) => ({ ...v, [i.name]: o.value }))} style={[s.chip, values[i.name] === o.value && { backgroundColor: c.river, borderColor: c.river }]}><Text style={{ fontWeight: "600", color: values[i.name] === o.value ? c.ivory : c.charcoal }}>{o.label}</Text></Pressable>)}</View>
                  ) : <TextInput value={values[i.name] ?? ""} onChangeText={(t) => setValues((v) => ({ ...v, [i.name]: t }))} multiline={i.multiline} placeholderTextColor={c.muted} style={[s.input, i.multiline && { height: 120, paddingTop: 14, textAlignVertical: "top" }]} />}
                </View>
              ))}
              {!!problem && <Text accessibilityRole="alert" style={s.error}>{problem}</Text>}
              <Button title={active?.label ?? ""} variant={active?.tone === "danger" ? "danger" : "primary"} loading={busy} onPress={() => active && run(active, values)} />
              <Button title="Cancel" variant="ghost" onPress={() => setActive(null)} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
const s = StyleSheet.create({
  title: { flex: 1, fontSize: 26, fontWeight: "700", color: c.riverDeep },
  field: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 16, paddingHorizontal: 16, paddingVertical: 14 },
  fieldBorder: { borderTopWidth: 1, borderTopColor: c.line },
  done: { color: c.green, backgroundColor: c.greenSoft, padding: 12, borderRadius: r.md, fontSize: 14, fontWeight: "600" },
  error: { color: c.red, backgroundColor: c.redSoft, padding: 12, borderRadius: r.md, fontSize: 14 },
  input: { minHeight: 56, borderRadius: r.lg, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, paddingHorizontal: 16, fontSize: 17, color: c.charcoal },
  chip: { paddingHorizontal: 16, height: 46, borderRadius: r.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, alignItems: "center", justifyContent: "center" },
});
