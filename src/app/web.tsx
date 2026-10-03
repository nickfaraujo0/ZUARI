import { Stack, useLocalSearchParams } from "expo-router";
import { WebScreen } from "@/components/web";

export default function Web() {
  const { path, title } = useLocalSearchParams<{ path: string; title?: string }>();
  return <><Stack.Screen options={{ title: title ?? "ZUARI" }} /><WebScreen path={path ?? "/dashboard"} /></>;
}
