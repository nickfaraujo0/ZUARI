import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Button, Card, Label } from "@/components/ui";
import { discard, flush, retry, useOutbox } from "@/lib/outbox";
import { useSession } from "@/lib/session";
import { NATIVE_MODULE } from "@/lib/api";
import { c } from "@/theme";

export default function More() {
  const { user, menu, signOut } = useSession();
  const { items, flushing } = useOutbox();
  const confirmOut = () => Alert.alert("Sign out?", items.length ? `${items.length} update${items.length > 1 ? "s" : ""} not yet uploaded will be lost.` : "You will need to sign in again.", [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: () => { void signOut(); } }]);
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 20 }}>
      <Card style={{ padding: 18 }}>
        <Text style={{ fontSize: 20, fontWeight: "700", color: c.charcoal }}>{user?.name}</Text>
        <Text style={{ color: c.muted, marginTop: 2 }}>{user?.title ?? user?.role.replace("_", " ").toLowerCase()} · {user?.company}</Text>
        <Text style={{ color: c.muted, marginTop: 2 }}>{user?.email}</Text>
      </Card>
      {menu.map((g) => (
        <View key={g.label}>
          <Label>{g.label}</Label>
          <Card>
            {g.items.map((it, i) => (
              <Pressable key={it.path} onPress={() => (NATIVE_MODULE[it.path] ? router.push({ pathname: "/m/[module]", params: { module: NATIVE_MODULE[it.path] } }) : router.push({ pathname: "/web", params: { path: it.path, title: it.label } }))} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, height: 52, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }, pressed && { backgroundColor: c.ivory }]}>
                <Text style={{ flex: 1, fontSize: 16, color: c.charcoal }}>{it.label}</Text><Ionicons name="chevron-forward" size={18} color={c.muted} />
              </Pressable>
            ))}
          </Card>
        </View>
      ))}
      <View>
        <Label>Upload queue</Label>
        {items.length === 0 ? <Card style={{ padding: 16 }}><Text style={{ color: c.muted }}>Everything is uploaded.</Text></Card> : (
          <View style={{ gap: 10 }}>
            {items.map((i) => (
              <Card key={i.id} style={{ padding: 16 }}>
                <Text style={{ fontWeight: "600", color: c.charcoal }}>{i.label}</Text>
                <Text style={{ color: i.error ? c.red : c.muted, fontSize: 13, marginTop: 2 }}>{i.photos.length} photo{i.photos.length === 1 ? "" : "s"} · {i.error ?? (flushing ? "Uploading…" : "Waiting for signal")}</Text>
                {i.error && <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}><Button title="Try again" onPress={() => { void retry(i.id); }} style={{ flex: 1, height: 44 }} /><Button title="Discard" variant="danger" onPress={() => { void discard(i.id); }} style={{ flex: 1, height: 44 }} /></View>}
              </Card>
            ))}
            <Button title="Upload now" variant="ghost" loading={flushing} onPress={() => { void flush(); }} />
          </View>
        )}
      </View>
      <Button title="Sign out" variant="danger" onPress={confirmOut} />
    </ScrollView>
  );
}
