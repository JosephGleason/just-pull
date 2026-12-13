import { supabase } from "./supabase";
import type { BackupReader } from "../workoutBackup";

export const backupReader: BackupReader = {
  async history(uid, ids, signal) {
    const { data, error } = await supabase.from("workouts")
      // Match the store's full-row read. An optional deletion flag may be
      // absent from older schemas; the comparison ignores server metadata.
      .select()
      .eq("user_id", uid).in("id", ids).abortSignal(signal);
    if (error) throw error;
    return data;
  },
  async active(uid, signal) {
    const { data, error } = await supabase.from("current_session")
      .select("id,data").eq("id", uid).abortSignal(signal).maybeSingle();
    if (error) throw error;
    return data;
  },
};
