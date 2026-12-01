import { assert } from "../domain.mjs";
import {
  researchMission,
  researchMarker,
  readOrder,
} from "./northern-fieldwork.mjs";
const check = (v, m) => assert(v, m, 409);
export const blankStudy = () => ({ step: 0, setting: 0, carrying: false });
export function studyAction(book, args, atSite) {
  const loc = atSite(args.site),
    s = researchMission(loc.id),
    marker = researchMarker(loc.id);
  check(s, "Choose a northern field station.");
  check(!book.landmarks?.[s.id], "This field note is already recorded.");
  const studies = (book.northStudies ??= {});
  const state = (studies[s.id] ??= blankStudy());
  const action = args.operation;
  if (marker >= 0) {
    if (s.task === "sequence") {
      check(action === "sound", "Use this marker in person.");
      const correct = state.step + 1 === readOrder(s, marker);
      if (!correct) {
        state.step = 0;
        return "The signal faded. Start with one band.";
      }
      state.step++;
      if (state.step < 3) return "The next marker answers.";
    } else {
      check(
        s.task === "sample" && action === "collect",
        "Use this marker in person.",
      );
      if (s.answer !== marker) return "This edge is dull. Leave it in place.";
      state.carrying = true;
      return "Sample wrapped. Take it back to the workbench.";
    }
  } else if (s.task === "sample") {
    check(
      action === "place" && state.carrying,
      "Bring the bright-tipped sample to the workbench.",
    );
    state.carrying = false;
  } else if (s.task === "channel") {
    check(["turn", "release"].includes(action), "Use the flow wheel.");
    if (action === "turn") {
      state.setting = (state.setting + 1) % 3;
      return "The wheel clicked into its next channel.";
    }
    if (state.setting !== s.answer)
      return "The dry gate rattles. Inspect the inlet carrying the bright flow.";
  } else if (s.task === "weight") {
    check(["add", "remove", "raise"].includes(action), "Use the winch.");
    if (action !== "raise") {
      state.setting = Math.max(
        0,
        Math.min(3, state.setting + (action === "add" ? 1 : -1)),
      );
      return "The winch load changed.";
    }
    if (state.setting !== s.answer)
      return state.setting < s.answer
        ? "The line sags. More ballast is needed."
        : "The line snaps taut. Take a weight off.";
  } else if (s.task === "span") {
    check(
      action === "fit" &&
        Number.isInteger(args.size) &&
        args.size >= 0 &&
        args.size < 3,
      "Choose one of the three spare spans.",
    );
    if (args.size !== s.answer)
      return args.size < s.answer
        ? "The beam falls short of the second socket."
        : "The beam overhangs the second socket.";
  } else check(false, "Visit the marked instruments in the landscape.");
  (book.landmarks ??= {})[s.id] = true;
  return "Field note saved.";
}
