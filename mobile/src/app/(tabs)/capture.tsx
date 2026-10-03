import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Row } from "@/components/ui";
import { c } from "@/theme";

const OPTIONS = [
  ["progress", "Add progress", "Photo and a quick status update on a task", "camera"],
  ["issue", "Report an issue", "Something wrong, unsafe or blocking the work", "warning"],
  ["update", "Daily site update", "Workers on site, work done, materials received", "clipboard"],
] as const;

export default function Capture() {
  return (
    <View style={{ padding: 20, gap: 14 }}>
      {OPTIONS.map(([kind, title, sub, icon]) => (
        <Row key={kind} onPress={() => router.push({ pathname: "/capture/[kind]", params: { kind } })}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <View style={s.icon}><Ionicons name={icon} size={26} color={c.river} /></View>
            <View style={{ flex: 1 }}><Text style={{ fontSize: 18, fontWeight: "600", color: c.charcoal }}>{title}</Text><Text style={{ color: c.muted, marginTop: 2 }}>{sub}</Text></View>
            <Ionicons name="chevron-forward" size={20} color={c.muted} />
          </View>
        </Row>
      ))}
      <Row onPress={() => router.push("/attendance")}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <View style={s.icon}><Ionicons name="people" size={26} color={c.river} /></View>
          <View style={{ flex: 1 }}><Text style={{ fontSize: 18, fontWeight: "600", color: c.charcoal }}>Today&apos;s attendance</Text><Text style={{ color: c.muted, marginTop: 2 }}>Mark who is present, half day or absent</Text></View>
          <Ionicons name="chevron-forward" size={20} color={c.muted} />
        </View>
      </Row>
    </View>
  );
}
const s = StyleSheet.create({ icon: { width: 52, height: 52, borderRadius: 16, backgroundColor: "#DDEBE8", alignItems: "center", justifyContent: "center" } });
