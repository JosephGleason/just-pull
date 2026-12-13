import type { GymAccount } from "../gymBackup";
import { auth$ } from "./auth";
import { supabase } from "./supabase";

// Pin each request to a session belonging to this store. A late write from
// a previous sign-in must never be sent with a new lifter's credentials.
async function preferences(uid: string, signal: AbortSignal, patch?: Record<string, unknown>) {
  const { data, error } = await supabase.auth.getSession();
  const session = data.session;
  if (error || !session || session.user.id !== uid || auth$.uid.get() !== uid || signal.aborted) {
    throw new Error("Account changed");
  }
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL!.replace(/\/$/, "");
  const response = await fetch(`${url}/auth/v1/user`, {
    method: patch ? "PUT" : "GET",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
      "Content-Type": "application/json",
      "Cache-Control": "no-cache",
    },
    ...(patch ? { body: JSON.stringify({ data: patch }) } : {}),
    signal,
  });
  if (!response.ok) throw new Error("Account unavailable");
  const user = await response.json();
  if (!user || user.id !== uid || auth$.uid.get() !== uid || signal.aborted ||
      !user.user_metadata || typeof user.user_metadata !== "object" || Array.isArray(user.user_metadata)) {
    throw new Error("Unverified account");
  }
  return user.user_metadata as Record<string, unknown>;
}

export const gymAccount: GymAccount = {
  read: (uid, signal) => preferences(uid, signal),
  async write(uid, patch, signal) { await preferences(uid, signal, patch); },
};
