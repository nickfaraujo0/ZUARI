import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@/components/ui";
import { useSession } from "@/lib/session";
import { c, r } from "@/theme";

export default function Login() {
  const { signIn } = useSession();
  const [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const go = async () => {
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setBusy(true); setError("");
    try { await signIn(email.trim(), password); } catch (e) { setError((e as Error).message === "No connection" ? "No connection. Check your signal and try again." : (e as Error).message); }
    setBusy(false);
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.ivory }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <Text style={s.brand}>ZUARI SITE</Text>
        <Text style={s.title}>Welcome back</Text>
        <Text style={s.sub}>Sign in to log progress, report issues and see your tasks.</Text>
        <View style={{ marginTop: 32, gap: 14 }}>
          <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={c.muted} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" style={s.input} />
          <TextInput value={password} onChangeText={setPassword} placeholder="Password" placeholderTextColor={c.muted} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={go} returnKeyType="go" style={s.input} />
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          <Button title="Sign in" onPress={go} loading={busy} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({
  wrap: { flexGrow: 1, justifyContent: "center", padding: 28 },
  brand: { fontSize: 12, fontWeight: "700", letterSpacing: 4, color: c.river },
  title: { fontSize: 36, fontWeight: "700", color: c.riverDeep, marginTop: 10 },
  sub: { fontSize: 15, color: c.muted, marginTop: 8, lineHeight: 22 },
  input: { height: 56, borderRadius: r.lg, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, paddingHorizontal: 16, fontSize: 17, color: c.charcoal },
  error: { color: c.red, backgroundColor: c.redSoft, padding: 12, borderRadius: r.md, fontSize: 14 },
});
