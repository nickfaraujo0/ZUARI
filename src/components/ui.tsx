import { ActivityIndicator, Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import * as Haptics from "expo-haptics";
import { c, r, shadow } from "@/theme";

export const tap = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

export function Button({ title, onPress, loading, disabled, variant = "primary", style }: { title: string; onPress: () => void; loading?: boolean; disabled?: boolean; variant?: "primary" | "ghost" | "danger"; style?: StyleProp<ViewStyle> }) {
  const off = disabled || loading;
  return (
    <Pressable accessibilityRole="button" disabled={off} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [s.btn, variant === "primary" && { backgroundColor: c.river }, variant === "ghost" && { backgroundColor: c.white, borderWidth: 1, borderColor: c.line }, variant === "danger" && { backgroundColor: c.white, borderWidth: 1, borderColor: "#FDA29B" }, off && { opacity: 0.5 }, pressed && { transform: [{ scale: 0.98 }], opacity: 0.9 }, style]}>
      {loading ? <ActivityIndicator color={variant === "primary" ? c.ivory : c.river} /> : <Text style={[s.btnText, { color: variant === "primary" ? c.ivory : variant === "danger" ? c.red : c.charcoal }]}>{title}</Text>}
    </Pressable>
  );
}

export const Card = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.card, style]}>{children}</View>;

export function Chip({ label, tone = "grey" }: { label: string; tone?: "grey" | "teal" | "green" | "amber" | "red" }) {
  const t = { grey: [c.line, c.muted], teal: ["#DDEBE8", c.river], green: [c.greenSoft, c.green], amber: [c.amberSoft, c.amber], red: [c.redSoft, c.red] }[tone];
  return <View style={{ backgroundColor: t[0], borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }}><Text style={{ color: t[1], fontSize: 12, fontWeight: "600" }}>{label}</Text></View>;
}

export const Progress = ({ value, dark }: { value: number; dark?: boolean }) => (
  <View style={{ height: 6, borderRadius: 3, backgroundColor: dark ? "rgba(245,242,234,.25)" : c.line, overflow: "hidden", flex: 1 }}><View style={{ height: 6, width: `${Math.max(0, Math.min(100, value))}%`, backgroundColor: dark ? c.sand : c.river, borderRadius: 3 }} /></View>
);

export const Label = ({ children }: { children: React.ReactNode }) => <Text style={s.label}>{children}</Text>;
export const Empty = ({ text }: { text: string }) => <View style={[s.card, { borderStyle: "dashed", padding: 24 }]}><Text style={{ color: c.muted, textAlign: "center", fontSize: 14 }}>{text}</Text></View>;

export function Row({ onPress, children }: { onPress?: PressableProps["onPress"]; children: React.ReactNode }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [s.card, { padding: 16 }, pressed && { transform: [{ scale: 0.985 }] }]}>{children}</Pressable>;
}

export const TASK_LABEL = { NOT_STARTED: "Not started", IN_PROGRESS: "In progress", COMPLETED: "Completed", VERIFIED: "Verified" } as const;
export const TASK_TONE = { NOT_STARTED: "grey", IN_PROGRESS: "teal", COMPLETED: "green", VERIFIED: "green" } as const;
export const dueLabel = (iso: string | null, done: boolean) => {
  if (!iso) return "No due date";
  const days = Math.round((new Date(iso).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);
  if (done) return `Due ${new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
  return days < 0 ? `${-days} day${days === -1 ? "" : "s"} overdue` : days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `Due in ${days} days`;
};

const s = StyleSheet.create({
  btn: { height: 54, borderRadius: r.lg, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  btnText: { fontSize: 16, fontWeight: "600" },
  card: { backgroundColor: c.white, borderRadius: r.lg, borderWidth: 1, borderColor: c.line, ...shadow },
  label: { fontSize: 12, fontWeight: "600", letterSpacing: 1.4, textTransform: "uppercase", color: c.muted, marginBottom: 8 },
});
