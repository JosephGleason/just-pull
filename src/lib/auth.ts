import { observable } from "@legendapp/state";
import { AppState, type AppStateStatus } from "react-native";
import { supabase } from "./supabase";

export const auth$ = observable<{ uid: string | null; loading: boolean }>({
  uid: null,
  loading: true,
});

export async function initAuth() {
  const { data } = await supabase.auth.getSession();
  auth$.uid.set(data.session?.user.id ?? null);
  auth$.loading.set(false);

  const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
    auth$.uid.set(session?.user.id ?? null);
  });

  // React Native suspends JS timers while the app is backgrounded, so the
  // supabase-js auto-refresh ticker stops and the (1-hour) access token
  // silently expires.  Once it lapses, every Legend-State sync request 401s:
  // reads fall back to the stale local cache and queued writes retry forever
  // without ever landing — workouts appear "saved" locally but never reach
  // Supabase, and cycle state drifts out of sync.  Per Supabase's React Native
  // guidance we drive startAutoRefresh/stopAutoRefresh from AppState so the
  // token is refreshed whenever the app is in the foreground, and reconnect the
  // realtime socket (also torn down on suspend) on the way back in.
  const handleAppState = (state: AppStateStatus) => {
    if (state === "active") {
      supabase.auth.startAutoRefresh();
      if (!supabase.realtime.isConnected()) {
        supabase.realtime.connect();
      }
    } else {
      supabase.auth.stopAutoRefresh();
    }
  };
  if (AppState.currentState === "active") {
    supabase.auth.startAutoRefresh();
  }
  const appStateSub = AppState.addEventListener("change", handleAppState);

  return () => {
    subscription.unsubscribe();
    appStateSub.remove();
    supabase.auth.stopAutoRefresh();
  };
}

export async function signIn(email: string, password: string) {
  return supabase.auth.signInWithPassword({ email, password });
}

export async function signUp(email: string, password: string) {
  return supabase.auth.signUp({ email, password });
}

export async function signOut() {
  return supabase.auth.signOut();
}
