// Shared by the estate and portal panels of the Gotchiverse layer: reads the
// part of the world state a panel shows and sends its actions. The server
// decides everything; a panel only shows the answer.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import type { EstateView } from "../../server/layer/gotchiverse-estate.mjs";
import type { PortalView } from "../../server/layer/gotchiverse-portals.mjs";
import type { Wallet } from "./Alchemica";

export type RealmState = { message?: string; balance: number; alchemica: Wallet; estate?: EstateView; portals?: PortalView };

/** `watch` changes whenever the explorer has walked far enough for the view to differ. */
export function useRealm(scope: string, watch: string) {
  const [state, setState] = useState<RealmState | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const ticket = useRef<{ intent: string; id: string } | null>(null);
  useEffect(() => {
    let current = true;
    void api<RealmState>("/layer/gotchiverse/state").then((next) => { if (current) setState(next); }).catch(() => { if (current) setNote("The realm did not answer. Close this sheet and open it again."); });
    return () => { current = false; };
  }, [scope, watch]);
  const act = useCallback(async (action: string, payload: Record<string, unknown>) => {
    if (busy) return null;
    const intent = JSON.stringify([action, payload]);
    // The same request id is reused when a failed request is tried again, so nothing is booked twice.
    ticket.current = ticket.current?.intent === intent ? ticket.current : { intent, id: crypto.randomUUID() };
    setBusy(true); setNote("");
    try {
      const result = await api<RealmState>("/layer/gotchiverse/action", { scope, action, payload, requestId: ticket.current.id });
      ticket.current = null;
      setState(result); setNote(result.message ?? "");
      return result;
    } catch (failure) {
      setNote(failure instanceof Error ? failure.message : "The action failed. Try again.");
      return null;
    } finally { setBusy(false); }
  }, [busy, scope]);
  return { state, busy, note, setNote, act };
}

export const paces = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.max(1, Math.round(Math.hypot(to.x - from.x, to.z - from.z)));
