import { useState } from "react";
import { Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Chip, Empty, Row as Card, tap } from "./ui";
import { getModule, type Row } from "@/lib/api";
import { c } from "@/theme";

/** A server-driven native list: filter chips, pull to refresh, tap a row for its detail. */
export function ModuleList({ module }: { module: string }) {
  const [filter, setFilter] = useState("");
  const { data, refetch, isRefetching, isLoading, error } = useQuery({ queryKey: ["mod", module, filter], queryFn: () => getModule(module, filter) });
  const open = (row: Row) => { if (row.module || data?.canOpen) router.push({ pathname: "/m/[module]/[id]", params: { module: row.module ?? module, id: row.id } }); };
  return (
    <View style={{ flex: 1 }}>
      {!!data?.filters.length && (
        <View style={s.filters}>{data.filters.map((f) => <Pressable key={f.key} onPress={() => { tap(); setFilter(f.key); }} style={[s.pill, filter === f.key && { backgroundColor: c.river, borderColor: c.river }]}><Text style={{ fontWeight: "600", fontSize: 13, color: filter === f.key ? c.ivory : c.charcoal }}>{f.label}</Text></Pressable>)}</View>
      )}
      <FlashList
        data={data?.rows ?? []}
        keyExtractor={(x) => `${x.module ?? ""}${x.id}`}
        contentContainerStyle={{ padding: 20, paddingTop: 4 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.river} />}
        ListEmptyComponent={isLoading ? null : <Empty text={error && !data ? "Couldn't load this. Pull down to try again." : data?.empty ?? ""} />}
        renderItem={({ item }) => (
          <Card onPress={data?.canOpen || item.module ? () => open(item) : undefined}>
            <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: "600", color: c.charcoal }} numberOfLines={2}>{item.title}</Text>
                {!!item.subtitle && <Text style={{ color: c.muted, fontSize: 13, marginTop: 3 }} numberOfLines={2}>{item.subtitle}</Text>}
              </View>
              <View style={{ alignItems: "flex-end", gap: 6 }}>{!!item.value && <Text style={{ fontWeight: "700", color: c.charcoal, fontSize: 15 }}>{item.value}</Text>}{!!item.badge && <Chip label={item.badge.label} tone={item.badge.tone === "sand" || item.badge.tone === "dark" ? "grey" : item.badge.tone} />}</View>
            </View>
          </Card>
        )}
      />
    </View>
  );
}
const s = StyleSheet.create({
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  pill: { paddingHorizontal: 14, height: 38, borderRadius: 99, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, alignItems: "center", justifyContent: "center" },
});

