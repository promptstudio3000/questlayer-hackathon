// Words and clocks shared by everything that shows the Great Battle: the countdown chip on the
// world, the Great Battle block of the games sheet and the war chest in the satchel. Times are
// shown on the explorer's own clock; the server keeps the raid by its fixed hour.
import { useEffect, useState } from "react";
import type { BattleView } from "../../server/layer/gotchiverse-battle.mjs";
import { lang } from "../i18n";

/** Sent with a fresh view whenever an action changed the Great Battle, so the chip follows at once. */
export const BATTLE_EVENT = "gotchiverse:battle";
export const tellBattle = (view: BattleView | undefined) => { if (view) window.dispatchEvent(new CustomEvent<BattleView>(BATTLE_EVENT, { detail: view })); };

const DAY_EN = new Intl.DateTimeFormat("en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const DAY_CS = new Intl.DateTimeFormat("cs-CZ", { weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** "Sunday 20:00" (or localized in Czech) on the explorer's clock. */
export const whenOf = (t: number) => (lang === "cs" ? DAY_CS : DAY_EN).format(new Date(t));
/** "3 h 12 min", "8 min", "2 days" (or "2 dny" / "5 dní" in Czech). */
export function spanOf(ms: number) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  if (minutes < 60) return minutes + " min";
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  if (hours < 48) return hours + " h" + (rest ? " " + rest + " min" : "");
  const days = Math.round(hours / 24);
  if (lang === "cs") return days + (days === 1 ? " den" : days < 5 ? " dny" : " dní");
  return days + (days === 1 ? " day" : " days");
}
const ORDER = ["calm", "warning", "open", "over"] as const;
/**
 * Where the raid stands at `now`: the server's phase when the view was sent, moved on by the explorer's clock as the
 * raid's times pass. Never behind the server's word, so a raid summoned a moment ago is open even if this clock lags.
 */
export function phaseAt(view: BattleView, now: number): BattleView["phase"] {
  const local = now >= view.start && now < view.end ? "open" : now >= view.warn && now < view.start ? "warning" : now >= view.end ? "over" : "calm";
  return ORDER[Math.max(ORDER.indexOf(view.phase), ORDER.indexOf(local))];
}
/** A clock that ticks every `every` milliseconds while the page is shown. */
export function useNow(every: number) {
  const [, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden) setNow(Date.now()); }, every);
    return () => window.clearInterval(timer);
  }, [every]);
  // The tick only asks for a fresh render; the time is read at the render itself.
  return Date.now();
}
/** What the works of the war chest give every defender, in words. */
export function bonusWords(view: BattleView) {
  const { hearts, shield, purse } = view.works.bonus, out: string[] = [];
  if (hearts) out.push(hearts + " more " + (hearts === 1 ? "heart" : "hearts") + " for the Portal");
  if (shield) out.push("a shield against " + shield + " " + (shield === 1 ? "bite" : "bites"));
  const coins = (["fud", "fomo", "alpha", "kek"] as const).filter((k) => purse[k]).map((k) => purse[k] + " " + k.toUpperCase());
  if (coins.length) out.push(coins.join(", ") + " more in the purse");
  return out;
}
