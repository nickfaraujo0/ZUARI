import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_URL } from "./config";
import type { Home, Task, CaptureContext, Profile, LoginResponse, RefreshResponse, Attendance, Detail, ModuleList, Overview, Action, ActResponse } from "@zuari/shared/api";

// Response/request shapes are defined once in @zuari/shared and re-exported for the screens.
export type * from "@zuari/shared/api";

const TOKEN = "zuari_token";
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }
export class NetworkError extends Error { constructor() { super("No connection"); } }

let token: string | null = null;
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };
export const getToken = async () => (token ??= await SecureStore.getItemAsync(TOKEN));
export const saveToken = async (t: string | null) => { token = t; if (t) await SecureStore.setItemAsync(TOKEN, t); else await SecureStore.deleteItemAsync(TOKEN); };

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const t = await getToken();
  let res: Response;
  try { res = await fetch(API_URL + path, { ...init, headers: { ...(init.headers as Record<string, string>), ...(t ? { Authorization: `Bearer ${t}` } : {}) } }); }
  catch { throw new NetworkError(); }
  const body = await res.json().catch(() => ({}));
  if (res.status === 401 && t) onUnauthorized();
  if (!res.ok) throw new ApiError(body.error ?? "Something went wrong. Please try again.", res.status);
  return body as T;
}

/** GET that remembers the last good answer, so lists and the capture forms still open with no signal. */
export async function cachedGet<T>(path: string): Promise<T> {
  const key = `cache:${path}`;
  try { const data = await request<T>(path); AsyncStorage.setItem(key, JSON.stringify(data)).catch(() => {}); return data; }
  catch (e) {
    if (e instanceof NetworkError) { const hit = await AsyncStorage.getItem(key); if (hit) return JSON.parse(hit) as T; }
    throw e;
  }
}
export const clearCache = async () => { const keys = await AsyncStorage.getAllKeys(); await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith("cache:"))); };


export const login = (email: string, password: string) => request<LoginResponse>("/api/mobile/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
export const getHome = () => cachedGet<Home>("/api/mobile/home");
export const getTasks = (show: "active" | "done") => cachedGet<{ tasks: Task[] }>(`/api/mobile/tasks?show=${show}`);
export const getCaptureContext = () => cachedGet<CaptureContext>("/api/mobile/capture-context");
/** Swap the saved token for a fresh 7-day one. Failures are ignored: the old token keeps working until it expires. */
export const refreshToken = async () => { try { const { token: t } = await request<RefreshResponse>("/api/mobile/refresh", { method: "POST" }); await saveToken(t); } catch { /* offline or revoked: the 401 handler deals with revoked */ } };
export const getMe = () => request<Profile>("/api/mobile/me");
export const getHandoff = () => request<{ code: string }>("/api/mobile/handoff", { method: "POST" });

export const getAttendance = (projectId?: string) => cachedGet<Attendance>(`/api/mobile/attendance${projectId ? `?project=${projectId}` : ""}`);

// Server-driven native screens (see the server's mobile-modules.ts).
export const getOverview = () => cachedGet<Overview>("/api/mobile/overview");
export const getModule = (module: string, filter = "") => cachedGet<ModuleList>(`/api/mobile/m/${module}?filter=${encodeURIComponent(filter)}`);
export const getDetail = (module: string, id: string) => cachedGet<Detail>(`/api/mobile/m/${module}/${id}`);
export const runAction = (a: Action, values: Record<string, string> = {}) => request<ActResponse>("/api/mobile/act", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: a.action, id: a.id, values: { ...a.params, ...values } }) });
/** Menu paths that have a native screen; everything else still opens in the web view. */
export const NATIVE_MODULE: Record<string, string> = { "/projects": "projects", "/tasks": "tasks", "/procurement": "procurement", "/expenses": "expenses", "/payments": "expenses", "/bills": "bills", "/change-orders": "change-orders", "/rfis": "rfis", "/issues": "issues", "/budget": "budget", "/materials": "materials", "/inventory": "inventory", "/documents": "documents" };

/** Download a private file with the bearer token, then hand it to the phone's share/open sheet. */
export async function openFile(path: string, filename: string) {
  const [{ Directory, File, Paths }, Sharing] = await Promise.all([import("expo-file-system"), import("expo-sharing")]);
  const dir = new Directory(Paths.cache, "downloads"); dir.create({ idempotent: true, intermediates: true });
  const dest = new File(dir, filename.replace(/[^\w.\- ]/g, "_"));
  if (dest.exists) dest.delete();
  const t = await getToken();
  try { await File.downloadFileAsync(API_URL + path, dest, { headers: t ? { Authorization: `Bearer ${t}` } : {} }); }
  catch { throw new NetworkError(); }
  if (!(await Sharing.isAvailableAsync())) throw new Error("This device can't open files from here.");
  await Sharing.shareAsync(dest.uri);
}
