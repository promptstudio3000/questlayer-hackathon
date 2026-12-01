// Owning land in the Gotchiverse layer. The parcels themselves are computed by
// realm-estate.mjs; this module keeps who bought which one and what stands on it.
//
// A parcel carries one installation: a link (a "game house" that opens a game or
// a page of its owner) and whatever the owner builds there with blocks. The
// blocks are ordinary world edits; `mayBuildAt` tells the edit rule that a lot
// belongs to the explorer. Around each spawn point the Gotchiverse Guild holds a
// row of parcels that link to the games the Aavegotchi community plays today.
//
// State lives in the layer's blob: w.estate.parcels[id] = { owner, day, link }.
// Actions: estate-buy, estate-link, estate-unlink (wired by prefix "estate-").
import { assert } from "../domain.mjs";
import { PARCEL_SIZES, ZONES, estateOpen, mirrorZ, parcelAt, parcelById, parcelsNear } from "./realm-estate.mjs";

export const ALCHEMICA_KINDS = Object.freeze(["fud", "fomo", "alpha", "kek"]);
/** Parcels one explorer may hold. */
export const ESTATE_LIMIT = 4;
/** How far from a parcel its buyer may stand. Land is bought on the spot, never from a list. */
export const DEED_REACH = 6;
/**
 * Price of a deed. Alchemica follows the supply ratio of the four elements
 * (10 : 5 : 2.5 : 1); the QGOLD part is a fee that returns to the treasury.
 * Starting values for the local build, to be tuned in play.
 */
const HUMBLE_DEED = Object.freeze({ fud: 300, fomo: 150, alpha: 75, kek: 30 });
const SIZE_FACTOR = Object.freeze({ humble: 1, reasonable: 3, spacious: 12, paartner: 20 });
const SIZE_FEE = Object.freeze({ humble: 1, reasonable: 2, spacious: 5, paartner: 8 });
const ZONE_FACTOR = Object.freeze({ citaadel: 2, grid: 1.5, beyond: 1 });
export function parcelPrice(parcel) {
  const scale = SIZE_FACTOR[parcel.size] * ZONE_FACTOR[parcel.zone];
  const price = { qgold: Math.ceil(SIZE_FEE[parcel.size] * ZONE_FACTOR[parcel.zone]) };
  for (const k of ALCHEMICA_KINDS) price[k] = Math.round(HUMBLE_DEED[k] * scale);
  return price;
}

export const GUILD = Object.freeze({ id: "guild", name: "Gotchiverse Guild" });
/** Games the Aavegotchi community plays today. One guild parcel links to each, on both halves. */
export const GUILD_GAMES = Object.freeze([
  Object.freeze({ title: "Gotchiverse Revival", url: "https://gvr.gg/", note: "The old realm, rekindled by its own citizens." }),
  Object.freeze({ title: "Gotchi Battler", url: "https://gotchibattler.com/", note: "Tournaments where squads of gotchis settle their rivalries." }),
  Object.freeze({ title: "Rektless", url: "https://www.aavegotchi.com/games/rektless", note: "A brisk dungeon run for the bold and the slightly rekt." }),
  Object.freeze({ title: "Licky’s Escape", url: "https://www.aavegotchi.com/games/lickys-escape", note: "Slip the clutches of the Lickquidators, one leap at a time." }),
  Object.freeze({ title: "Gotchi Guardians", url: "https://www.aavegotchi.com/games/gotchi-guardians", note: "Raise your towers and hold the line for the Citaadel." }),
  Object.freeze({ title: "OG Club World", url: "https://world.ogclub.online/", note: "An isometric commons where frens of many collections meet." }),
  Object.freeze({ title: "My Pet Pixel Pal", url: "https://my-pet-pixel-pal.djsuperpaul.chatgpt.site/", note: "Pocket-sized games in which a ghost gathers Alchemica." }),
]);
/** Where every explorer first sets foot, on the Night half and mirrored on the Day half. */
export const SPAWN = Object.freeze({ night: Object.freeze({ x: 12.5, z: 1.5 }), day: Object.freeze({ x: 12.5, z: mirrorZ(1.5) }) });
let guildLots = null;
/** Guild parcels by id: the Reasonable parcels nearest each spawn point, one per game. */
export function guildParcels() {
  if (guildLots) return guildLots;
  const lots = new Map();
  for (const side of ["night", "day"]) {
    const near = parcelsNear(SPAWN[side].x, SPAWN[side].z, 400).filter((p) => p.size === "reasonable" && p.open);
    GUILD_GAMES.forEach((game, n) => { if (near[n]) lots.set(near[n].id, Object.freeze({ parcel: near[n], link: Object.freeze({ title: game.title, url: game.url }), note: game.note })); });
  }
  guildLots = lots;
  return lots;
}

/** A link an owner may hang on a parcel: https only, a real host, no credentials. */
export function cleanLink(input) {
  const title = String(input?.title ?? "").replace(/\s+/g, " ").trim();
  assert(title.length >= 2 && title.length <= 40 && !/[\u0000-\u001f<>]/.test(title), "Give your house a name of 2 to 40 letters.", 400);
  const raw = String(input?.url ?? "").trim();
  assert(raw.length <= 200, "That address is too long.", 400);
  let url = null;
  try { url = new URL(raw); } catch { /* refused below */ }
  assert(url && url.protocol === "https:" && !url.username && !url.password && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname), "Use a full https address, such as https://gvr.gg/.", 400);
  return { title, url: url.href };
}

// Reading the register never writes: the estate enters the saved world with its first deed.
const NO_DEEDS = Object.freeze({});
const book = (w) => w.estate?.parcels ?? NO_DEEDS;
const ownedBy = (w, id) => Object.entries(book(w)).filter(([, deed]) => deed.owner === id).map(([parcel]) => parcel);
/** Owner id of a parcel by its id: an explorer id, "guild" or null. */
export const keeperOf = (w, parcel) => (guildParcels().has(parcel) ? GUILD.id : book(w)[parcel]?.owner ?? null);
/** Ids of every parcel somebody keeps, the Guild's included: each of them carries a home portal. */
export const keptParcels = (w) => [...Object.keys(book(w)), ...guildParcels().keys()];
/** Ids of the parcels an explorer owns, for home portals and the build rule. */
export const parcelsOf = (w, p) => ownedBy(w, p.id);
/** Owner id of the lot under a column: an explorer id, "guild", or null for open land. */
export function estateOwnerAt(w, x, z) {
  const parcel = parcelAt(x, z);
  if (!parcel) return null;
  if (guildParcels().has(parcel.id)) return GUILD.id;
  return book(w)[parcel.id]?.owner ?? null;
}
/** Building rule for the world: on a surveyed lot only its owner places and removes blocks. */
export function mayBuildAt(w, p, x, z) {
  const parcel = parcelAt(x, z);
  return parcel ? book(w)[parcel.id]?.owner === p.id : null;
}

function describe(w, p, parcel) {
  const guild = guildParcels().get(parcel.id), deed = book(w)[parcel.id];
  const size = PARCEL_SIZES[parcel.size], zone = ZONES[parcel.ring];
  return {
    ...parcel, label: size.name + " parcel " + parcel.id.toUpperCase(), sizeName: size.name, zoneName: zone.name,
    // The Citaadel keeps the district numbers of the original Gotchiverse map.
    districtName: parcel.citaadel ? "District " + parcel.citaadel : null,
    owner: guild ? GUILD.name : deed ? (w.players[deed.owner]?.name ?? "An explorer") : null,
    mine: !guild && deed?.owner === p.id, guild: !!guild,
    link: guild?.link ?? deed?.link ?? null, note: guild?.note ?? null,
    price: guild || deed ? null : parcelPrice(parcel),
  };
}
// Land opens in waves, as the acts of the old REALM did: the Citaadel first.
const CLOSED = Object.freeze({
  grid: "The Grid is not yet surveyed for sale. For now, deeds are signed only within the Citaadel.",
  beyond: "The Beyond is not yet surveyed for sale. Its day will come after the Grid.",
});
const near = (parcel, r) => !!r && Math.max(parcel.x - r.x, 0, r.x - parcel.x - parcel.width) <= DEED_REACH && Math.max(parcel.z - r.z, 0, r.z - parcel.z - parcel.depth) <= DEED_REACH;
function whyNot(w, p, parcel, view) {
  if (view.guild) return "The Guild keeps this community site open to all.";
  if (view.owner) return view.mine ? null : "This land already has a keeper.";
  if (!parcel.open) return CLOSED[parcel.zone] ?? CLOSED.grid;
  if (ownedBy(w, p.id).length >= ESTATE_LIMIT) return "You hold " + ESTATE_LIMIT + " parcels, as many as one explorer may keep.";
  for (const k of ALCHEMICA_KINDS) if ((p.alchemica?.[k] ?? 0) < view.price[k]) return "The deed asks more " + k.toUpperCase() + " than you carry.";
  if ((p.balance ?? 0) < view.price.qgold) return "The deed also asks " + view.price.qgold + " QGOLD for the treasury.";
  return null;
}

/** What the estate panel and the world need: the lot underfoot, the explorer's land, and every kept lot nearby. */
export function estateView(w, p, h, r) {
  const mine = ownedBy(w, p.id).map((id) => describe(w, p, parcelById(id)));
  if (h?.code) return { limit: ESTATE_LIMIT, open: estateOpen(), here: null, mine, near: [] };
  const here = r ? parcelAt(r.x, r.z) : null, view = here ? describe(w, p, here) : null;
  const kept = new Set(keptParcels(w));
  return {
    limit: ESTATE_LIMIT, open: estateOpen(),
    here: view && { ...view, refusal: view.mine ? null : whyNot(w, p, here, view) },
    mine,
    near: r ? parcelsNear(r.x, r.z, 220).filter((parcel) => kept.has(parcel.id)).map((parcel) => describe(w, p, parcel)) : [],
  };
}

export function estateAction(w, p, h, r, cmd, a, today) {
  assert(!h?.code, "The land register belongs to the charted world. Sail home first.", 409);
  const parcel = parcelById(a?.parcel);
  assert(parcel, "No such parcel in the land register.", 404);
  const view = describe(w, p, parcel);
  if (cmd === "estate-buy") {
    assert(near(parcel, r), "Walk to the land you wish to keep. Deeds are signed on the spot.", 409);
    const refusal = whyNot(w, p, parcel, view);
    assert(!view.mine, "This land is already yours.", 409);
    assert(!refusal, refusal, 409);
    for (const k of ALCHEMICA_KINDS) p.alchemica[k] -= view.price[k];
    // The fee is never destroyed: it returns to the treasury that funds tomorrow's rewards.
    p.balance -= view.price.qgold;
    w.treasury = (w.treasury ?? 0) + view.price.qgold;
    w.receipts.push({ id: "deed:" + parcel.id, player: p.id, amount: -view.price.qgold, source: "deed", date: today, status: "confirmed locally" });
    (w.estate ??= { parcels: {} }).parcels[parcel.id] = { owner: p.id, day: today, link: null };
    return "The deed is signed. " + view.label + " is yours to build upon, and a small portal now stands in its corner.";
  }
  assert(view.mine, "Only the keeper of this land may change what stands on it.", 403);
  if (cmd === "estate-link") {
    book(w)[parcel.id].link = cleanLink(a);
    return "Your house now opens onto " + book(w)[parcel.id].link.title + ".";
  }
  if (cmd === "estate-unlink") {
    book(w)[parcel.id].link = null;
    return "The sign comes down. Your land is quiet again.";
  }
  assert(false, "Unknown estate action.", 404);
}
