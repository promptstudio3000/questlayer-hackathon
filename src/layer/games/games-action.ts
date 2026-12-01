// Shared by the games sheet and the game stage: reads the games part of the
// world state and sends `game-*` actions. The server decides everything; the
// browser only plays a round and shows what the server booked for it.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api";
import type { GamesView } from "../../../server/layer/gotchiverse-games.mjs";
import type { BattleView } from "../../../server/layer/gotchiverse-battle.mjs";
import type { Wallet } from "../Alchemica";

export type GamesState = { message?: string; balance: number; alchemica: Wallet; games?: GamesView; battle?: BattleView };
export type GamesReply = { state: GamesState; error?: undefined } | { state?: undefined; error: string };

export function useGames(scope: string) {
  const [state, setState] = useState<GamesState | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const ticket = useRef<{ intent: string; id: string } | null>(null), sending = useRef(false);
  useEffect(() => {
    let current = true;
    void api<GamesState>("/layer/gotchiverse/state").then((next) => { if (current) setState(next); })
      .catch(() => { if (current) setNote("The Guild did not answer. Close this sheet and open it again."); });
    return () => { current = false; };
  }, [scope]);
  const act = useCallback(async (action: string, payload: Record<string, unknown>): Promise<GamesReply> => {
    if (sending.current) return { error: "One moment, the Guild is still writing." };
    const intent = JSON.stringify([action, payload]);
    // A failed request is tried again under the same receipt, so a round is never booked twice.
    ticket.current = ticket.current?.intent === intent ? ticket.current : { intent, id: crypto.randomUUID() };
    sending.current = true; setBusy(true); setNote("");
    try {
      const next = await api<GamesState>("/layer/gotchiverse/action", { scope, action, payload, requestId: ticket.current.id });
      ticket.current = null;
      setState(next);
      return { state: next };
    } catch (failure) {
      const error = failure instanceof Error ? failure.message : "The Guild did not answer. Try again.";
      setNote(error);
      return { error };
    } finally { sending.current = false; setBusy(false); }
  }, [scope]);
  return { state, busy, note, act };
}
