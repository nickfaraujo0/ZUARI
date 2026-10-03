// Offline outbox. A capture is saved on the phone (photos copied into app storage) and uploaded when there is signal.
// Each item carries a clientId, so the server ignores a retry of something it already received.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";
import { API_URL } from "./config";
import { ApiError, getToken, NetworkError } from "./api";

export type Kind = "progress" | "issue" | "update" | "attendance";
export type Photo = { uri: string; name: string };
export type OutboxItem = { id: string; kind: Kind; label: string; fields: [string, string][]; photos: Photo[]; createdAt: number; error?: string };

const KEY = "outbox:v1";
let items: OutboxItem[] = [];
let loaded = false, flushing = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const persist = () => AsyncStorage.setItem(KEY, JSON.stringify(items));

export async function loadOutbox() {
  if (loaded) return;
  items = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "[]"); loaded = true; emit();
}
export function useOutbox() {
  const snap = useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => items);
  return { items: snap, flushing };
}

function post(item: OutboxItem, token: string | null) {
  const fd = new FormData();
  item.fields.forEach(([k, v]) => fd.append(k, v));
  fd.append("clientId", item.id);
  item.photos.forEach((p) => fd.append("photos", { uri: p.uri, name: p.name, type: "image/jpeg" } as unknown as Blob));
  return fetch(`${API_URL}/api/mobile/capture/${item.kind}`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: fd });
}

/** Send one item. Resolves on success, throws ApiError when the server rejects it, NetworkError when it never got through. */
async function send(item: OutboxItem) {
  let res: Response;
  try { res = await post(item, await getToken()); } catch { throw new NetworkError(); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error ?? "The server rejected this update.", res.status);
}
const dropPhotos = (i: OutboxItem) => i.photos.forEach((p) => { try { new File(p.uri).delete(); } catch {} });

/** Save a photo into app storage: the picker's own copy lives in a cache the OS may clear. */
export function keepPhoto(uri: string): Photo {
  const dir = new Directory(Paths.document, "outbox"); dir.create({ idempotent: true, intermediates: true });
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const dest = new File(dir, name); new File(uri).copy(dest);
  return { uri: dest.uri, name };
}

/** Try to send right away. A server rejection is thrown so the form can show it; no signal queues it for later. */
export async function submit(item: Omit<OutboxItem, "createdAt">): Promise<"sent" | "queued"> {
  await loadOutbox();
  const full = { ...item, createdAt: Date.now() };
  try { await send(full); dropPhotos(full); return "sent"; }
  catch (e) {
    if (!(e instanceof NetworkError)) { dropPhotos(full); throw e; }
    items = [...items, full]; emit(); await persist(); return "queued";
  }
}

export async function flush() {
  await loadOutbox();
  if (flushing || !items.length) return;
  flushing = true; emit();
  try {
    for (const it of items.filter((i) => !i.error)) {
      try { await send(it); dropPhotos(it); items = items.filter((i) => i.id !== it.id); }
      catch (e) { if (e instanceof NetworkError) break; items = items.map((i) => (i.id === it.id ? { ...i, error: (e as Error).message } : i)); }
      emit(); await persist();
    }
  } finally { flushing = false; emit(); }
}
export async function retry(id: string) { items = items.map((i) => (i.id === id ? { ...i, error: undefined } : i)); emit(); await persist(); void flush(); }
export async function discard(id: string) { const it = items.find((i) => i.id === id); if (it) dropPhotos(it); items = items.filter((i) => i.id !== id); emit(); await persist(); }
export const clearOutbox = async () => { items.forEach(dropPhotos); items = []; emit(); await AsyncStorage.removeItem(KEY); };
