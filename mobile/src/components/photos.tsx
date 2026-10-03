import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { Ionicons } from "@expo/vector-icons";
import { keepPhoto, type Photo } from "@/lib/outbox";
import { tap } from "./ui";
import { c, r } from "@/theme";

const MAX = 8, EDGE = 1600;

/** Downscale to <=1600px JPEG so uploads stay fast on site connections, then copy into app storage so the photo survives until it is sent. */
async function prepare(a: ImagePicker.ImagePickerAsset): Promise<Photo> {
  const big = Math.max(a.width, a.height) > EDGE;
  const out = await manipulateAsync(a.uri, big ? [{ resize: a.width >= a.height ? { width: EDGE } : { height: EDGE } }] : [], { compress: 0.82, format: SaveFormat.JPEG });
  return keepPhoto(out.uri);
}

export function PhotoPicker({ photos, onChange }: { photos: Photo[]; onChange: (p: Photo[]) => void }) {
  const [busy, setBusy] = useState(false);
  const add = async (assets: ImagePicker.ImagePickerAsset[]) => {
    setBusy(true);
    try { const next: Photo[] = []; for (const a of assets.slice(0, MAX - photos.length)) next.push(await prepare(a)); onChange([...photos, ...next]); }
    catch { Alert.alert("Couldn't read that photo", "Try taking it again."); }
    setBusy(false);
  };
  const camera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert("Camera is off", "Allow camera access in Settings to take photos.");
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 });
    if (!res.canceled) await add(res.assets);
  };
  const library = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: MAX - photos.length, quality: 1 });
    if (!res.canceled) await add(res.assets);
  };
  return (
    <View>
      {photos.length > 0 && (
        <View style={s.grid}>
          {photos.map((p) => (
            <View key={p.name} style={s.thumb}>
              <Image source={{ uri: p.uri }} style={{ flex: 1 }} contentFit="cover" transition={150} />
              <Pressable accessibilityLabel="Remove photo" hitSlop={8} onPress={() => onChange(photos.filter((x) => x.name !== p.name))} style={s.remove}><Ionicons name="close" size={16} color="#fff" /></Pressable>
            </View>
          ))}
        </View>
      )}
      {photos.length < MAX && (
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Pressable onPress={() => { tap(); void camera(); }} disabled={busy} style={({ pressed }) => [s.big, { backgroundColor: c.river }, pressed && { transform: [{ scale: 0.97 }] }]}><Ionicons name="camera" size={26} color={c.ivory} /><Text style={[s.bigText, { color: c.ivory }]}>{busy ? "Saving…" : "Take photo"}</Text></Pressable>
          <Pressable onPress={() => { tap(); void library(); }} disabled={busy} style={({ pressed }) => [s.big, { backgroundColor: c.white, borderWidth: 2, borderStyle: "dashed", borderColor: "rgba(18,60,54,.3)" }, pressed && { transform: [{ scale: 0.97 }] }]}><Ionicons name="images" size={26} color={c.river} /><Text style={[s.bigText, { color: c.river }]}>Choose photos</Text></Pressable>
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  thumb: { width: "31.5%", aspectRatio: 1, borderRadius: r.md, overflow: "hidden" },
  remove: { position: "absolute", top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(0,0,0,.6)", alignItems: "center", justifyContent: "center" },
  big: { flex: 1, height: 92, borderRadius: r.lg, alignItems: "center", justifyContent: "center", gap: 6 },
  bigText: { fontWeight: "600", fontSize: 14 },
});
