import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSelector } from "@legendapp/state/react";
import { useEffect, useState } from "react";
import { auth$ } from "../lib/auth";
import { plannedSession, regularPlan, type DayPlan } from "../dayPlan";
import type { CycleStateInput, Units } from "../types";

// A prepared day is local to this account and phone until Begin. Only the
// existing active-session store is allowed to start the clock or sync sets.
const keyFor = (uid: string) => "just-pull:prepared:v1:" + uid;

type Selection = { scope: string; plan?: DayPlan; problem?: boolean };

export function usePreparation(cycle: CycleStateInput | null, base: Units, active: boolean) {
  const uid = useSelector(auth$.uid);
  const standard = cycle ? regularPlan(cycle, base) : null;
  const scope = uid && standard ? uid + ":" + standard.stamp : "";
  const [state, setState] = useState<Selection>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!uid || !scope) return;
    const account = uid;
    let live = true;
    if (active) {
      setState({ scope });
      // Once the user starts, the session itself owns the order and pairs.
      AsyncStorage.removeItem(keyFor(uid)).catch(() => {});
      return;
    }
    async function read() {
      try {
        const raw = await AsyncStorage.getItem(keyFor(account));
        if (!live) return;
        const plan: DayPlan | undefined = raw ? JSON.parse(raw) : undefined;
        if (plan && account + ":" + plan.stamp === scope) setState({ scope, plan });
        else setState({ scope });
      } catch {
        if (live) setState({ scope, problem: true });
      }
    }
    void read();
    return () => { live = false; };
  }, [uid, scope, active, retry]);

  async function save(plan?: DayPlan) {
    if (!uid || auth$.uid.get() !== uid || active || !cycle || (plan && !plannedSession(cycle, base, plan))) {
      throw new Error("Training day changed");
    }
    if (plan) await AsyncStorage.setItem(keyFor(uid), JSON.stringify(plan));
    else await AsyncStorage.removeItem(keyFor(uid));
    setState({ scope, plan });
  }
  const selected = scope && state?.scope === scope ? state : undefined;
  const invalid = !!(cycle && selected?.plan && !plannedSession(cycle, base, selected.plan));
  return {
    standard, selected: invalid ? undefined : selected?.plan,
    ready: active || !!selected, problem: !active && (invalid || selected?.problem),
    save, retry: () => { setState(undefined); setRetry(value => value + 1); },
    useDefault: () => setState({ scope }),
  };
}
