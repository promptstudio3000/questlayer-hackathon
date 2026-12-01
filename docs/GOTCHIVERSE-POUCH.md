# Gotchiverse layer: the pouch, the Portal Bank and the hunt

Status: local build, one player. Step 5 of the owner's games roadmap (approved 21 Nov 2026), plan of 22 Nov 2026.
Numbers are tuning proposals until the owner confirms them. Companion to `docs/GOTCHIVERSE-ECONOMY.md` and
`docs/GOTCHIVERSE-GAMES.md`. Rules: `server/layer/gotchiverse-pouch.mjs`; tests: `tests/gotchiverse-pouch.test.mjs`;
measurement: `scripts/simulate-gotchiverse-hunt.mjs`.

## The loop

Whatever an explorer gains rides in the pouch. Out in Tier 2 and Tier 3 land of the Night half, Lickquidators hunt
the explorer; three licks and the gotchi falls, and the Lickquidator that felled it swallows half the pouch. Banish
that Lickquidator before the tide turns and it coughs everything up. Only the Portal Bank, in the hall of the Great
Portal, keeps Alchemica safe for good, and the Portal keeps a tenth of every deposit for its war chest, which will
pay the towers of the Great Battle (step 6).

No QGOLD moves anywhere in this step. `w.treasury`, every balance and the altar's offering pot are untouched.
Alchemica is still only gathered and won; a fall and the tithe are the two new ways it leaves an explorer.

## The pouch

- `p.alchemica` stays everything an explorer owns. `p.banked` is the part safe in the bank and never exceeds
  `p.alchemica`. The pouch is the difference (`carriedOf(p)`).
- So every gain the rest of the layer books (shards, spoils, dweller gifts, errands, the Long Survey, Guild games)
  lands in the pouch without a line changed there, and every price (the forge, the altar) is paid from the pouch
  first and from the bank after. `settlePouch(p)` clamps `p.banked` after every action.
- The first time an explorer is seen, everything already owned counts as banked: nothing gathered before the
  pouch existed is put at risk.
- The pouch has no cap. The daily satchel of finds stays as it is.

## The Portal Bank

- Anywhere in the hall of the Great Portal, within 16 blocks of the altar landing (0.5, 15, -658.5) and 4 blocks of
  its floor, reached from Lantern Court through the Lantern Arch. Night half only: the Day half has no Great Portal.
- Action `pouch-bank` banks the whole pouch at once. The Portal keeps `TITHE` = 10 % of each kind, rounded down,
  for its war chest `w.defence`; the rest is banked. Under 10 of a kind pays nothing of that kind.
- The war chest is shared, and nobody draws from it. Step 6 pays the towers of the Great Battle from it.
- Refusals: away from the bank ("Carry your pouch to the Portal Bank, …"), an empty pouch.

## Where the pouch is at risk

| Place | Pouch | Why |
| --- | --- | --- |
| Wards: Lantern Court (150 blocks), the Great Portal (130 blocks) | safe | Lickquidators never come in (`WARDS`) |
| Tier 1 land of the Night half | safe | its Lickquidators are shy and never hunt |
| Tier 2 and Tier 3 land of the Night half, outside the wards | at risk | Lickquidators hunt |
| The Day half | safe | no Lickquidators there |
| Voyages south | safe for now | risk comes with the journey to the unknown |

A Lickquidator hunts only an explorer whose tier is at least the tier of its land, so an explorer never loses a
pouch in land it cannot gather in. A Tier 1 explorer is never hunted at all.

## The hunt

All numbers live in `HUNT`.

| Rule | Proposal |
| --- | --- |
| Hearts | 3; one comes back after 20 s without a lick, all of them at once inside a ward |
| Notices an explorer | within 10 blocks of its spot on its beat |
| Speed | soldier 5, speedy 6.5 blocks/s (walking 4.6, running 8.5) |
| Keeps its distance | 3 blocks: one step closer is a bonk, because the browser bonks on touch (2.2) |
| The tell | 1 s of glowing tongue before every lick; it keeps closing in meanwhile. Longer than the 0.7 s between two position samples, so every tell reaches the screen |
| The lick | lands on anyone within 3.8 blocks when the tell ends, and takes one heart |
| Between licks | at least 3 s; the first may come 0.6 s after the hunt begins |
| The hunt ends | after 12 s, or off the hunting ground; it rests 6 s on its beat before it notices anyone again |
| A bonk | throws the hunter back to its beat and cancels its lick; it may come again after 2 s. Banishing still takes as many bonks as the tier of its land |

So standing still falls in about nine seconds; walking away is caught, because the soldier is a little faster
than a walk and keeps closing in during its tell; running away escapes; turning round and bonking it ends the hunt.

### A fall

- Half of each kind in the pouch (rounded down) goes down the gullet of the Lickquidator that landed the last lick
  and is kept in `p.spill {lick, loot, at}`. The other half stays in the pouch, and the bank is never touched.
- The gotchi wakes in the nearest ward (Lantern Court or the hall of the Great Portal, `WAKES`) with every heart
  mended: the presence reply sets it down there through `corrected`, as for any refused step.
- Banishing that Lickquidator within the same tide wins the whole swallowed half back
  ("It coughs up all it swallowed: …"). A second fall in the same tide adds to what is already swallowed, and the
  newest Lickquidator holds it all. When the tide turns (at most 4 hours), the swallowed half is gone.

## Guild games only on safe ground

`game-start` is refused on hunting ground of the explorer's tier, with `UNSAFE`: "The Guild plays only where no
Lickquidator hunts. Step back into Tier 1 land or a ward, then begin." `gamesView` gains `safe`, and the games sheet
disables Play and says why. A Crystal Hunt already open in the quarry can still be taken up. Winnings land in the
pouch like everything else.

## What the server checks

The browser already sends the gotchi's position every 0.7 s and the server already checks that walk
(`store.visit`). For the default layer, on hunting ground or while a hunter is still on the gotchi's heels, the
server feeds each checked sample to `huntStep`: it moves every hunter between the last sample and this one in
steps of 0.1 s along the straight line between them, starts a tell when the gotchi is in reach, and counts a lick
only if the gotchi is still in reach when the tell ends. Samples more than 30 blocks or 3 s apart (a portal, the
arch, a reconnect) start the hunt afresh. A bonk is the same `wild-bonk` action as before; the hunt only tells it
where a hunting Lickquidator stands (`huntSpot`). The browser draws what the server answered and guesses the
moments in between; it never reports a lick, a heart or a fall.

State per explorer: `p.banked`, `p.hunt {hearts, calm, last, hunters, rest}` and `p.spill`. Shared: `w.defence`.

## On the screen

- The Alchemica bar shows what is in the pouch. The satchel opens on its Bank tab: in the pouch, safe in the bank,
  the risk in one paragraph, the tithe and "Bank it all" at the bank, or "Show the way to the Portal Bank" anywhere
  else, and the war chest.
- Hearts appear under the bar while the pouch is at risk, while hunted, and until the last heart is back, with one
  line: "Lickquidators hunt here", "A Lickquidator is on your heels", "Its tongue glows: run, or bonk it!",
  "Catching your breath". The hearts shake when a lick lands (not with reduced motion).
- A hunter in the world wears a red ring of its reach on the ground; the ring glows through its tell and its tongue
  lashes out when the lick is struck. The Lickquidator holding the swallowed half carries a marker.
- The card of a fall, "Licked flat!", lists what was swallowed and where the gotchi woke, with "Track the
  Lickquidator" (it marks the thief's beat) and "Close". Escape closes it.

## Measured

`node scripts/simulate-gotchiverse-hunt.mjs --tier=2` (and `--tier=3`): 24 sessions of an hour each, an explorer of
that tier gathering one shard every 18 s (a day's satchel in about an hour) in land of the same tier, with the
real rules and a sample every 0.7 s. Four explorers: careless (never looks round), average (walks on while hunted,
and runs for 4 s from a glowing tongue half a second after the answer that shows it: a hand's reaction and the trip
back from the server), fighter (bonks every hunter), runner (always runs, and away from any hunter).
Result of 22 Nov 2026, with the 1 s tell:

| Explorer | Tier 2 falls/hour | Tier 2 kept at the end | Tier 3 falls/hour | Tier 3 kept at the end |
| --- | --- | --- | --- | --- |
| careless | 9.7 | 60 % | 16.4 | 32 % |
| average | 1.5 | 81 % | 3.2 | 75 % |
| fighter | 0 | 100 % | 0 | 100 % |
| runner | 0 | 100 % | 0 | 100 % |

The tell was 0.8 s first. In the browser on a slow machine two answers came more than 0.8 s apart, so a tell began
and ended between them and never reached the screen; at 1 s it always shows. The measured cost is small: the
average explorer falls 1.5 times an hour in Tier 2 land with the 1 s tell and 1.6 times with 0.8 s.

What is not kept is held by a Lickquidator until the tide turns, and can still be won back. An average explorer is
hunted about 18 times an hour in Tier 2 land. Banking all of it pays a tenth to the war chest, so a day's satchel of
about 300 Alchemica puts about 30 into the chest. `tests/gotchiverse-pouch.test.mjs` runs a short slice of the same
walk on every test run.

## Not built yet

A warning when the gotchi crosses into hunting ground (today the hearts appear), sound, risk on the voyages south,
the Great Battle that spends the war chest (step 6), more than one player hunted by one Lickquidator (step 7).
