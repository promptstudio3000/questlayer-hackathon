// Field questions refer to things players can observe or do in this edition.
import { randomInt } from "node:crypto";
const card = (id, prompt, answer, ...others) => ({
  id,
  prompt,
  answer,
  choices: [answer, ...others],
});
export const fieldLore = [
  card(
    "shield",
    "What shelters the Citaadel from the Grid?",
    "Force Field",
    "Aalpha Lake",
    "South Beach Ferry",
    "The Aarena",
  ),
  card(
    "prophecy",
    "Which tree is linked to the invasion prophecy?",
    "Tree of FUD",
    "Fern Glow",
    "Genesis Blocks",
    "Ridge sentinel",
  ),
  card(
    "beyond",
    "Where do traces of the first invasion remain?",
    "The Grid",
    "Copper Market",
    "Survey lodge",
    "Field forge",
  ),
  card(
    "city",
    "What is the Gotchis’ walled city called?",
    "The Citaadel",
    "The Beyond",
    "The Aarena",
    "Poly Lakes",
  ),
  card(
    "portal",
    "Which landmark stands inside the Citaadel?",
    "Great Portal",
    "ROFL Reefs",
    "Laughing Peaks",
    "Genesis Blocks",
  ),
  card(
    "invaders",
    "Which creatures invaded the Gotchiverse?",
    "Lickquidators",
    "Tide pilots",
    "Survey keepers",
    "Market runners",
  ),
  card(
    "arena",
    "Where do Gotchis practice combat?",
    "The Aarena",
    "Daark Forest",
    "South Beach",
    "Maagma Springs",
  ),
  card(
    "rift",
    "What commodity do harvesters collect?",
    "Gotchus Alchemica",
    "Signal lamp plans",
    "Crew invitations",
    "Field notes",
  ),
  card(
    "crew",
    "How do two explorers sail into the same frontier?",
    "Use the same crew code",
    "Match Aura colours",
    "Equip identical lenses",
    "Choose the same home",
  ),
  card(
    "south",
    "Which part of an expedition stays in the shared northern atlas?",
    "None of its temporary terrain",
    "All surveyed vents",
    "Every camp tile",
    "Only the mooring",
  ),
  card(
    "route",
    "What makes an ordered trail advance?",
    "Visiting its next stop",
    "Owning a plot",
    "Taking any photo",
    "Equipping an Aura",
  ),
  card(
    "duel",
    "Which stance counters a Strike?",
    "Guard",
    "Trick",
    "Strike",
    "All three equally",
  ),
  card(
    "duel-trick",
    "Which stance slips past a Guard?",
    "Trick",
    "Guard",
    "Strike",
    "All three equally",
  ),
  card(
    "duel-strike",
    "Which stance beats Trick?",
    "Strike",
    "Trick",
    "Guard",
    "All three equally",
  ),
  card(
    "meet",
    "What confirms a meeting commission?",
    "Two nearby explorers checking in",
    "Matching display names",
    "An invitation alone",
    "Holding the same shard",
  ),
  card(
    "share",
    "Who shares the camp treasure?",
    "Crew members who surveyed the signal",
    "Everyone online",
    "Only the first sailor",
    "Every homestead owner",
  ),
];
export const fieldAuras = [
  card(
    "halo",
    "What does the guardian’s lockbox contain?",
    "Harbour Halo",
    "Beacon Crown",
    "Prism Wake",
    "Hull Crest",
  ),
  card(
    "crown",
    "Which Aura can be forged with two shards and the Harbour Halo?",
    "Beacon Crown",
    "Prism Wake",
    "Hull Crest",
    "Fern Glow",
  ),
  card(
    "prism",
    "Which Aura marks a meeting with the rare Prism?",
    "Prism Wake",
    "Hull Crest",
    "Beacon Crown",
    "Harbour Halo",
  ),
  card(
    "crest",
    "Which trophy goes to contributors when the sentinel falls?",
    "Hull Crest",
    "Harbour Halo",
    "Prism Wake",
    "Beacon Crown",
  ),
  card(
    "tickets",
    "Which encounter awards a ticket for a new Aura?",
    "Pocket Wisp",
    "Brassjaw",
    "Tread",
    "Keelbreaker",
  ),
  card(
    "wear",
    "Where can a collected Aura be equipped?",
    "Field Kit",
    "Crew invitation",
    "Secret price form",
    "Parcel register",
  ),
];
export function fieldPlaces(scene) {
  const get = (id) => scene.points.find((t) => t.id === id);
  const choice = (id, prompt, answerId, otherIds) =>
    card(id, prompt, get(answerId).name, ...otherIds.map((k) => get(k).name));
  const at = (id, prompt, answer, ...other) =>
    card(id, prompt, answer, ...other);
  return [
    choice(
      "home",
      "Where does the local storyteller welcome visitors?",
      "home",
      ["dock", "altar", "boss"],
    ),
    choice(
      "market",
      "You have two shards to exchange for a lens. Where should you go?",
      "market",
      ["dock", "signal", "chest"],
    ),
    choice(
      "altar",
      "Where can a Harbour Halo be forged into a crown?",
      "altar",
      ["keeper", "camp", "wisp"],
    ),
    choice("keeper", "Which site is Orra stationed at?", "keeper", [
      "gate",
      "guardian",
      "signal",
    ]),
    choice("gate", "Which landmark does Tread patrol?", "gate", [
      "home",
      "wisp",
      "chest",
    ]),
    choice(
      "dock",
      "Where does the delivery runner hand over supplies?",
      "dock",
      ["altar", "camp", "guardian"],
    ),
    choice(
      "camp",
      "At which site can you discover a piece of sea glass?",
      "camp",
      ["vent1", "signal", "market"],
    ),
    choice(
      "chest",
      "Where is the cache opened after Brassjaw is defeated?",
      "chest",
      ["keeper", "signal", "vent3"],
    ),
    at(
      "guardian",
      "What does Brassjaw protect?",
      "A locked chest",
      "A return ticket",
      "The town register",
      "A chart price",
    ),
    choice(
      "wisp",
      "Which location hides a glint that reveals a ticket-bearing opponent?",
      "wisp",
      ["gate", "market", "vent1"],
    ),
    choice(
      "boss",
      "Which landmark hosts the shared sentinel encounter?",
      "boss",
      ["keeper", "signal", "market"],
    ),
    at(
      "signal",
      "Count the fins on the local signal lamp.",
      String(scene.fins ?? 3),
      ...["2", "3", "4", "5"].filter((n) => n !== String(scene.fins ?? 3)),
    ),
    choice("vent1", "Where does Dire Tire make its rounds?", "vent1", [
      "camp",
      "vent2",
      "keeper",
    ]),
    choice("vent2", "Which survey stop is watched by Beam Eye?", "vent2", [
      "vent1",
      "vent3",
      "dock",
    ]),
    at(
      "vent3",
      "How many distinct survey sites complete Three Signatures?",
      "3",
      "2",
      "4",
      "5",
    ),
    ...scene.points
      .filter((t) => t.id === "vent4" || t.id === "vent5")
      .map((t) =>
        at(
          t.id,
          "Which local survey group includes " + t.name + "?",
          scene.name ?? "This frontier",
          "Copper Market stalls",
          "Tide Gate arches",
          "South Beach moorings",
        ),
      ),
  ];
}
function shuffle(values) {
  const a = [...values];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function fieldQuestions(scene, foe) {
  const local = fieldPlaces(scene),
    anchor = { roamer1: "gate", roamer2: "vent1" }[foe] ?? foe;
  const nearby = local.find((q) => q.id === anchor) ?? shuffle(local)[0];
  return [
    nearby,
    shuffle(fieldLore)[0],
    shuffle([...fieldAuras, ...local.filter((q) => q !== nearby)])[0],
  ].map((q) => ({
    id: q.id,
    text: q.prompt,
    answer: q.answer,
    options: shuffle(q.choices),
  }));
}
