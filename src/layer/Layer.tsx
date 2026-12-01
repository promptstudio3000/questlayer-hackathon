import {forestTrailhead,inFudGlade} from "../../server/layer/daark-trail.mjs";
import type { GameId } from "../../server/layer/gotchiverse-games.mjs";
import {nearForestSign} from "./daark-waymarks";
import {GreatAltar, type ShrineSave} from "./GreatAltar";
import {altarStops, altarDesk, altarGate, courtGate, atAltarStop} from "../../server/layer/great-altar.mjs";
import "./great-altar.css";
import { ScenePlacementBar } from "./AuthoredScenes";
import type { Workshop,Placement } from "./workshop-types";
// MetaLayer's shared world and Quiet Beacon story. The mounted entry uses the authenticated Layer
// API, with server-confirmed world edits and resource receipts. Settlement stays
// explicitly unconfigured until the owner's dedicated contract integration.
import { AlchemicaHud, AlchemicaPanel, ZoneBanner, coinBearing, useAlchemica, useZone } from "./Alchemica";
import { FallCard, HuntHud, useHunt } from "./Hunt";
import { BattleHud } from "./BattleHud";
import type { HuntReply } from "../../server/layer/gotchiverse-pouch.mjs";
import { EstatePanel } from "./EstatePanel";
import { PortalPanel } from "./PortalPanel";
import { DwellerPanel, ErrandChip, useWild } from "./Dwellers";
import type { Dweller } from "../../server/layer/gotchiverse-wild.mjs";
import { citaadelDistrictAt, mirrorZ, parcelAt } from "../../server/layer/realm-estate.mjs";
import { COURT_PORTAL } from "../../server/layer/realm-portals.mjs";
import type { EstateView } from "../../server/layer/gotchiverse-estate.mjs";
import type { PortalView } from "../../server/layer/gotchiverse-portals.mjs";
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Tree,
  ArrowFatUp,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ChatCircleDots,
  Check,
  Compass,
  Crosshair,
  Cube,
  Diamond,
  Hammer,
  House,
  FlagPennant,
  MapTrifold,
  Hammer as Pickaxe,
  Elevator,
  GameController,
  Scroll,
  Backpack,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import { api, ApiError } from "../api";
import { Dialog } from "../Dialog";
import { DemoControls } from "../DemoControls";
import { Character } from "../Character";
import { WorldSwitcher, type GameLayerConfig } from "../WorldSwitcher";
import { StakeTierChip } from "../StakeTierChip";
import { MapActions, type MapAction } from "../MapActions";
import { ScreenTabs, Details } from "../ScreenTabs";
import { InfoTip } from "../InfoTip";
import { LayerSettings } from "./LayerSettings";
import { CoinIcon } from "../app-bits";
import { formatGold } from "../gold-units";
import { LayerEconomy, type Economy } from "./LayerEconomy";
import { ParcelSheet, type BuyParcel } from "./ParcelSheet";
import { MapSettings } from "../MapSettings";
import type { DemoControl } from "../useDemoWalk";
import { STARTER_SPRITE } from "../character-art";
import { tr } from "../i18n";
import type { Item, Player } from "../types";
import { cssColor } from "./mesher";
import { BLOCK, BUILD_BLOCKS, outfitById } from "./world";
import { MINES, inPlaza } from "../../server/layer/expedition-world.mjs";
import { WorldAtlas, type Waypoint } from "./WorldAtlas";
import {fieldLocation,fieldText as ft,fieldFormat as ftf} from "./field-text";
import { GotchiverseField, fieldProgress, type FieldTab, type FieldSite, type Voyage } from "./GotchiverseField";
import { avatarLoadout, type AvatarLoadout } from "./avatar-loadout";
import { emitTrialScene, isTrial } from "./RegionalTrials";
import { approachLabel, lensStage, passageObjective, southernLead } from "./first-passage";
import type {FieldState} from "./GotchiverseField";
import { regionalSites } from "../../server/layer/regional-sites.mjs";
import { farmGate, farmSites, inWorksFrontage, pumpLines, worksAisle } from "../../server/layer/tideglass.mjs";
import { fieldRoute } from "./field-route";
import { RegionalChart } from "./RegionalChart";
import { chartRegion } from "./chart-projection";
import { DistrictPlots, FieldMinimap } from "./FieldMinimap";
import { fieldSites } from "../../server/layer/gotchiverse-world.mjs";
import { Minimap } from "./Minimap";
import { StoryBoard } from "./StoryBoard";
import { PlacePanel, PlaceDirectory } from "./PlacePanel";
import { objectivePlace, placeName, placeTarget } from "./place-ui";
import { LayerActivity } from "./LayerActivity";
import { storyObjective, siteName, playFailure, type ExpeditionProgress } from "./story-ui";
import { storySiteAt, type WorldPlaceId } from "../../server/layer/story-world.mjs";
import type { BlockEdit, EngineState, LayerEngine, Peer } from "./engine";
import "./layer.css";
import "./realm.css";

export type PublicLayer = {
  id: string;
  name: string;
  community: string;
  seed: number;
  coin: string;
  economyActive: boolean;
  demoActors?: boolean;
  localGotchiverse?: boolean;
  /** The explorer stands on the Day half of the local charted world. */
  day?: boolean;
};
type Progress = ExpeditionProgress;
type Snapshot = Progress & {
  changes: [number, number, number, number][];
  tiles: [number, number][];
};
type Entry = Snapshot & { spawn: { x: number; y: number; z: number } };
type Realm = { scope: string; estate: EstateView; portals: PortalView };
// The Guild games load when their sheet is first opened, so they add nothing to the first screen.
const GamesPanel = lazy(() => import("./games/GamesPanel").then((module) => ({ default: module.GamesPanel })));
/** The Guild games a sheet may open on (kept here so the first screen does not load the games' code). */
const GAME_IDS: readonly GameId[] = ["hop", "watch", "duel", "hunt", "run", "siege"];
type Sheet = "games" | "forest" | "sanctuary" | "trial" | "nera" | "help" | "settings" | "inventory" | "community" | "atlas" | "parcel" | "activity" | "materials" | "place" | "portal" | "estate" | "dweller" | null;
const blockName = (b: number) =>
  ({
    [BLOCK.plank]: tr("Plank"),
    [BLOCK.brick]: tr("Hull plate"),
    [BLOCK.stone]: tr("Basalt"),
    [BLOCK.glass]: tr("Glass"),
    [BLOCK.lantern]: tr("Lamp"),
    [BLOCK.grass]: tr("Star moss"),
    [BLOCK.sand]: tr("Stardust"),
    [BLOCK.wood]: tr("Spore stalk"),
    [BLOCK.leaves]: tr("Spore cap"),
    [BLOCK.crystal]: tr("Crystal"),
  })[b] || tr("Block");
const stateOrder = { available: 0, discover: 1, mine: 2, complete: 3 };
const storyOrder = { expedition: 0, quarry: 1, signals: 2, marker: 3, beacon: 4, complete: 5 };

type LayerProps = {
  player: Player;
  items: Item[];
  layer: PublicLayer;
  onNavigate: (view: { tab: "explore" } | { tab: "fuel" } | { tab: "settings"; profileView: "character" | "settings" }) => void;
  gameLayer?: GameLayerConfig | null;
  buyParcel?: BuyParcel;
};

export function Layer(props: LayerProps) {
  const [voyage,setVoyage] = useState<Voyage|null>(null);
  const [error,setError] = useState("");
  const version=useRef(0);
  const lastWorld=useRef<Voyage|null>(null);
  const [landfall,setLandfall]=useState("");
  const onVoyage=useCallback((next:Voyage)=>{
    version.current++;
    if(lastWorld.current && !lastWorld.current.south && next.south)setLandfall(next.name);
    else if(lastWorld.current?.id!==next.id)setLandfall("");
    lastWorld.current=next;
    setVoyage(old=>old?.id===next.id&&!!old.day===!!next.day?old:next);
  },[]);
  // The lift between the halves: the same layer, opened again under the other sky.
  const [crossing,setCrossing]=useState<{to:"day"|"night";n:number}|null>(null);
  const onHalf=useCallback((day:boolean)=>{
    version.current++;
    if(lastWorld.current)lastWorld.current={...lastWorld.current,day};
    setCrossing(old=>({to:day?"day":"night",n:(old?.n??0)+1}));
    setVoyage(old=>old&&!!old.day!==day?{...old,day}:old);
  },[]);
  useEffect(()=>{
    if(!props.layer.localGotchiverse)return;
    let active=true;
    const refresh=async()=>{
      const snapshot=version.current;
      try {
        const next=await api<Voyage>("/layer/gotchiverse/status");
        if(active&&snapshot===version.current){onVoyage(next);setError("")}
      }catch(e){if(active)setError(e instanceof Error?e.message:"Reconnecting to the world…")}
    };
    void refresh();const timer=setInterval(refresh,2500);
    return ()=>{active=false;clearInterval(timer)};
  },[props.layer.localGotchiverse,onVoyage]);
  if(props.layer.localGotchiverse&&!voyage)return <div className="ml-sheet" role="status">{error||ft("Opening the Citaadel…")} <button className="secondary-button" onClick={()=>props.onNavigate({tab:"explore"})}>{ft("Back")}</button></div>;
  const layer=props.layer.localGotchiverse&&voyage?{...props.layer,id:voyage.id,seed:voyage.seed,demoActors:false,day:!!voyage.day}:props.layer;
  return <LayerWorld key={layer.id+(layer.day?":day":"")} {...props} layer={layer} onVoyage={onVoyage} landfall={landfall} crossing={crossing} onHalf={onHalf}/>;
}

type Crossing={to:"day"|"night";n:number}|null;
function LayerWorld({player,items,layer,onNavigate,gameLayer,buyParcel,onVoyage,landfall,crossing,onHalf}:LayerProps & {landfall:string;onVoyage:(w:Voyage)=>void;crossing:Crossing;onHalf:(day:boolean)=>void}) {
  /** The Day half of the charted world: the Night half mirrored across the equator, under a lasting day. */
  const dayHalf=!!layer.day;
  const dayCourt=useMemo(()=>({id:"realm:Court Portal",name:"Court Portal",x:COURT_PORTAL.x,z:mirrorZ(COURT_PORTAL.z),description:""}),[]);
  const onExit = () => onNavigate({ tab: "explore" });
  const onProfile = () => onNavigate({ tab: "settings", profileView: "character" });
  const scope = useRef<HTMLElement>(null), objectiveCard = useRef<HTMLDivElement>(null);
  const [mapShown, setMapShown] = useState(Boolean(layer.localGotchiverse)), [communityView, setCommunityView] = useState<"quests" | "journal">("quests");
  const fieldObjective = useRef(layer.id.startsWith("gv-") ? "signal" : layer.day ? "realm:Court Portal" : "market");
  const host = useRef<HTMLDivElement>(null),
    engine = useRef<LayerEngine | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null),
    [hud, setHud] = useState<EngineState | null>(null);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState<Sheet>(null),
    [building, setBuilding] = useState(false),
    [gamesStart, setGamesStart] = useState<GameId | undefined>(undefined);
  const [block, setBlock] = useState<number>(BLOCK.plank),
    [peers, setPeers] = useState(0);
  const [tiles, setTiles] = useState<[number, number][]>([]),
    [mapTiles, setMapTiles] = useState<[number, number][]>([]);
  const [mapCenter, setMapCenter] = useState({ x: 0, z: 0 }),
    [mapBusy, setMapBusy] = useState(false);
  const [held, setHeld] = useState<Set<DemoControl>>(() => new Set()),
    [run, setRun] = useState(true),
    [sprint, setSprint] = useState(false);
  const [saving, setSaving] = useState(false);
  const [economy, setEconomy] = useState<Economy | null>(null), [economyTick, setEconomyTick] = useState(0);
  const ownedParcels = useRef(new Set<string>());
  /** Parcels of the land register this explorer keeps; building is allowed on them. */
  const keptLand = useRef(new Set<string>());
  const shortcutActions = useRef<MapAction[]>([]);
  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector("dialog[open],[role=dialog][aria-modal=true]")) return;
      if (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable=true]")) return;
      const action = shortcutActions.current.find(a => a.shortcut?.length === 1 && a.shortcut.toLowerCase() === e.key.toLowerCase());
      if (!action) return;
      e.preventDefault();
      action.onSelect();
    };
    addEventListener("keydown", keydown);
    return () => removeEventListener("keydown", keydown);
  }, []);

  const [shrineLit,setShrineLit]=useState(false), [shrineVista,setShrineVista]=useState(false);
  const [shrineNote,setShrineNote]=useState(""), [shrineBusy,setShrineBusy]=useState(false);
  const transit=useRef(false), transitEpoch=useRef(0);
  const shrineReceipt=useRef<{intent:string;id:string}|null>(null);
  const closeVista=()=>{setShrineVista(false);engine.current?.canvas.focus({preventScroll:true});};
  useEffect(()=>{
    if(!shrineVista)return;
    const leave=(ev:KeyboardEvent)=>{if(ev.key==="Escape")closeVista();};
    window.addEventListener("keydown",leave);return ()=>window.removeEventListener("keydown",leave);
  },[shrineVista]);
  useEffect(()=>{engine.current?.lightAltar(shrineLit);},[shrineLit,!!progress]);
  const [sceneFocus,setSceneFocus]=useState("");
  const [placement,setPlacement]=useState<Placement|null>(null);
  const workshop=useRef<Workshop|null>(null);
  const [trialFocus,setTrialFocus] = useState("");
  const [fieldResult,setFieldResult]=useState("");
  useEffect(()=>{if(fieldResult){const timer=setTimeout(()=>setFieldResult(""),6000);return ()=>clearTimeout(timer)}},[fieldResult]);
  const [arrival,setArrival] = useState(landfall);
  useEffect(()=>{if(arrival){const timer=setTimeout(()=>setArrival(""),9000);return ()=>clearTimeout(timer)}},[arrival]);
  const [fieldTab,setFieldTab]=useState<FieldTab>("quests");
  const [place, setPlace] = useState<WorldPlaceId>("nera");
  useEffect(()=>{
    if(!layer.localGotchiverse)return;
    const open=(ev:Event)=>{
      const id=(ev as CustomEvent<{id?:string}>).detail?.id;
      if((id==="daark-waymark" || id===forestTrailhead.id)&&!layer.id.startsWith("gv-")){setNotice("");setSheet("forest");return;}
      if(altarStops.some(p=>p.id===id) && !layer.id.startsWith("gv-")){setShrineNote("");setNotice("");setSheet("sanctuary");return;}
      if(id?.startsWith("gcscene-")){setSceneFocus(id);setFieldTab("workshop");setSheet("community");return;}
      if(id==="nera"){setNotice("");setSheet("nera");return;}
      if(id==="trial-kit"){setFieldTab("kit");setSheet("community");return;}
      if(isTrial(id)){setTrialFocus(id!);setNotice("");setSheet("trial");return;}
      const tab:FieldTab=id==="dock"||id==="camp"?"crew":id==="altar"?"kit":id&&["guardian","boss","wisp","glint","roamer1","roamer2","home","keeper"].includes(id)?"encounters":"quests";
      setFieldTab(tab);setSheet("community")
    };
    const handoff=(event:Event)=>{
      setSheet(null);
      if((event as CustomEvent<{fitted:boolean}>).detail.fitted)engine.current?.facePoint(14.9,113.4);
    };
    const watchReservoir=(event:Event)=>{
      const line=pumpLines.find(p=>p.id===(event as CustomEvent<{id:string}>).detail?.id);
      if(!line)return;
      setSheet(null);
      engine.current?.facePoint(line.tankX,line.z);
      setFieldResult(ft("The collar locks. Watch the pink float rise."));
    };
    window.addEventListener("gotchiverse:reservoir-filled",watchReservoir);
    window.addEventListener("gotchiverse:open",open);
    window.addEventListener("gotchiverse:lens-handoff",handoff);
    return ()=>{window.removeEventListener("gotchiverse:reservoir-filled",watchReservoir);window.removeEventListener("gotchiverse:open",open);window.removeEventListener("gotchiverse:lens-handoff",handoff)};

  },[layer.localGotchiverse]);
  useEffect(()=>{
    if(!layer.localGotchiverse||layer.id.startsWith("gv-"))return;
    let active=true, serial=0;
    const apply=(data:Workshop)=>{workshop.current=data;engine.current?.setWorkshop?.(data)};
    const state=(e:Event)=>{serial++;apply((e as CustomEvent<Workshop>).detail)};
    const place=(e:Event)=>{setPlacement((e as CustomEvent<Placement>).detail);setSheet(null)};
    const refresh=async()=>{if(document.hidden)return;const n=++serial;try{
      const data=await api<Workshop>("/layer/gotchiverse/workshop");
      if(active&&n===serial)apply(data);
    }catch{/* Keep visible installations until the next successful read. */}};
    window.addEventListener("gotchiverse:workshop-state",state);
    window.addEventListener("gotchiverse:place-scene",place);
    void refresh();const timer=setInterval(()=>void refresh(),5000);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener("gotchiverse:workshop-state",state);window.removeEventListener("gotchiverse:place-scene",place);workshop.current=null;setPlacement(null)};
  },[layer.localGotchiverse,layer.id]);
  useEffect(()=>{engine.current?.setWorkshopPreview?.(placement)},[placement]);
  const finishPlacement=()=>{setPlacement(null);setFieldTab("workshop");setSheet("community")};
  const openPlace = (id: WorldPlaceId) => { if(layer.localGotchiverse){setNotice("");if(id==="nera"){setSheet("nera");return}setFieldTab("quests");setSheet("community");return} setPlace(id); setNotice(""); setSheet("place"); };
  const heldRef = useRef(new Set<DemoControl>()),
    acting = useRef(false);
  const interactRef = useRef<(body: Record<string, unknown>) => void>(() => {});
  const refresh = useRef<() => Promise<void>>(async () => {});
  useLayoutEffect(() => {
    if (!objectiveCard.current || !scope.current) return;
    const card = objectiveCard.current, root = scope.current;
    const update = () => root.style.setProperty("--hud-card", `${Math.ceil(card.getBoundingClientRect().height) + 8}px`);
    const observer = new ResizeObserver(update); observer.observe(card); update();
    return () => observer.disconnect();
  }, [!!progress, sheet]);
  const trialsRef = useRef<FieldState["trials"]>(undefined);
  const [kit,setKit]=useState<{look?:AvatarLoadout;farmDone?:boolean;farmStarted?:boolean;mothAwake?:boolean;lens?:number;passage?:ReturnType<typeof passageObjective>;balance:number;parcel?:string;equipped?:string;done:number;total:number}>({balance:0,done:0,total:12});
  useEffect(()=>{
    if(!layer.localGotchiverse)return;
    let current=true;let updated=false;
    const hear=(e:Event)=>{updated=true;setKit((e as CustomEvent<typeof kit>).detail)};
    window.addEventListener("gotchiverse:kit",hear);
    void api<FieldState>("/layer/gotchiverse/state").then(s=>{
      if(current)setShrineLit(Boolean((s as FieldState & ShrineSave).altar?.lit));
      if(current&&!updated){
        trialsRef.current=s.trials;emitTrialScene(s.trials);
        const passage=passageObjective(s);
        setKit({passage,mothAwake:s.trials?.mothAwake,farmDone:s.trials?.farm.done,farmStarted:s.trials?.farm.started,lens:lensStage(s),look:avatarLoadout(s.trials?.equipment),balance:s.balance,parcel:s.home?"parcel:"+s.home.x0+":"+s.home.z0:undefined,equipped:s.quests.equipped,...fieldProgress(s)});
        const target=s.sites.find(q=>q.id===passage.id) ?? s.trials?.sites.find(q=>q.id===passage.id);
        if(target)window.dispatchEvent(new CustomEvent("gotchiverse:objective",{detail:!s.world.south&&s.trials?.farm.started&&!s.trials.farm.done?worksAisle:target}));
      }
    }).catch(()=>{});
    return ()=>{current=false;window.removeEventListener("gotchiverse:kit",hear)};
  },[layer.id,layer.localGotchiverse]);
  ownedParcels.current = new Set(kit.parcel&&!layer.id.startsWith("gv-")?[kit.parcel]:(economy?.parcels??[]));
  const fieldAura:Record<string,string>={"Prism Wake":"#ffa4df","Harbour Halo":"#efd064","Beacon Crown":"#62efdc","Pearl Glow":"#eee9ff","Fern Glow":"#74df92","Ember Glow":"#ff895f","Hull Crest":"#ab89f7","Cartographer Pin":"#86bcfa"};
  const avatarAura = (kit.equipped&&fieldAura[kit.equipped])||items.find(
    (item) => item.equipped && item.slot === "above",
  )?.color;
  const live = useRef({ avatarAura, lens:kit.lens??0, look:kit.look });
  live.current = { avatarAura, lens:kit.lens??0, look:kit.look };
  // Alchemica shards and QGOLD coins of the open world; the server books every pick-up.
  const [engineReady,setEngineReady]=useState(false);
  const [realm,setRealm]=useState<Realm|null>(null), [realmTick,setRealmTick]=useState(0), [lift,setLift]=useState(0), [atRest,setAtRest]=useState(false);
  // Arriving through the Ring: the veil of the lift opens onto this half.
  useEffect(()=>{
    if(!crossing||(crossing.to==="day")!==dayHalf)return;
    setLift(n=>n+1);
    setFieldResult(ft(crossing.to==="day"?"The lift sinks through the Ring, and daylight opens beneath you.":"The lift rises through the Ring, and the long night folds around you."));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[crossing?.n]);
  const alchemica=useAlchemica({enabled:!!layer.localGotchiverse,scope:layer.id,engine,engineReady,onNotice:setFieldResult,
    onBalance:balance=>setKit(previous=>({...previous,balance}))});
  const findsRef=useRef(alchemica);findsRef.current=alchemica;
  const wildRef=useRef<ReturnType<typeof useWild>|null>(null);
  const [talkTo,setTalkTo]=useState<Dweller|null>(null);
  const zone=useZone(layer.seed,hud?.x??0,hud?.z??0,!!layer.localGotchiverse&&!!hud,!layer.id.startsWith("gv-"));
  useEffect(()=>{if(kit.look)engine.current?.setAvatarLoadout(kit.look)},[kit.look]);
  useEffect(()=>{engine.current?.setLensStage(kit.lens??0)},[kit.lens]);
  const applyProgress = (next: Progress) =>
    setProgress((old) => {
      if (!old) return next;
      return {
        ...next,
        inventory: {
          diamonds: Math.max(old.inventory.diamonds, next.inventory.diamonds),
          stone: Math.max(old.inventory.stone, next.inventory.stone),
        },
        discoveries: [...new Set([...(old.discoveries || []), ...(next.discoveries || [])])],
        story: {
          ...(storyOrder[old.story.stage] > storyOrder[next.story.stage] ||
            (old.story.stage === next.story.stage && old.story.signals.length > next.story.signals.length)
              ? old.story : next.story),
          sharedBeaconLit: old.story.sharedBeaconLit || next.story.sharedBeaconLit,
        },
        quest:
          stateOrder[old.quest.state] > stateOrder[next.quest.state]
            ? old.quest
            : {
                ...next.quest,
                diamonds: Math.max(old.quest.diamonds, next.quest.diamonds),
              },
      };
    });
  const showError = (failure: unknown) =>
    setNotice(
      playFailure(failure),
    );

  // MetaGold, MetaXP, badges and parcels come from the MetaLayer contract.
  const storyKey = `${progress?.story.stage}:${progress?.quest.state}:${progress?.story.signals?.length}:${progress?.discoveries?.length}`;
  useEffect(() => {
    if(layer.localGotchiverse)return;
    let live = true;
    const load = () => api<Economy>(`/layer/expedition/economy?layer=${encodeURIComponent(layer.id)}`)
      .then(next => { if (live) setEconomy(next); }).catch(() => {});
    void load();
    const timer = setInterval(load, 20_000);
    return () => { live = false; clearInterval(timer); };
  }, [layer.id, storyKey, economyTick]);
  useEffect(() => {
    let active = true,
      view: LayerEngine | null = null,
      syncing = false,
      publishing = false;
    const timers: ReturnType<typeof setInterval>[] = [];
    let mutationEpoch = 0;
    const pending = new AbortController();
    setError("");
    setNotice("");
    setProgress(null);
    const sync = async () => {
      if (!active || !view || syncing || acting.current) return;
      syncing = true;
      const readEpoch = mutationEpoch;
      try {
        const p = view.getState();
        const data = await api<Snapshot>(
          `/layer/expedition/state?layer=${encodeURIComponent(layer.id)}&x=${p.x}&z=${p.z}`,
        );
        if (active && !acting.current && readEpoch === mutationEpoch) {
          view.setChanges(data.changes);
          setTiles(data.tiles);
          applyProgress(data);
        }
      } catch (failure) {
        if (active) showError(failure);
      } finally {
        syncing = false;
      }
    };
    refresh.current = sync;
    // A lost reply retries exactly the same receipt. Displayed inventory comes
    // from the authoritative snapshot; a failed request never predicts a grant.
    const perform = async (route: string, body: Record<string, unknown>) => {
      if (acting.current) return;
      mutationEpoch++;
      acting.current = true;
      setSaving(true);
      try {
        let response: (Progress & { changes: Snapshot["changes"] }) | undefined;
        for (let count = 0; count < 3; count++) {
          try {
            response = await api(`/layer/expedition/${route}`, {
              layer: layer.id,
              ...body,
            });
            break;
          } catch (failure) {
            if (
              (failure instanceof ApiError && failure.status < 500) ||
              count === 2
            )
              throw failure;
          }
        }
        if (active && response) {
          for (const [x, y, z, b] of response.changes || [])
            view?.applyLocal(x, y, z, b);
          applyProgress(response);
          setNotice("");
        }
      } catch (failure) {
        if (active) showError(failure);
      } finally {
        acting.current = false;
        if (active) {
          setSaving(false);
          void sync();
        }
      }
    };
    interactRef.current = (body) => void perform("interact", { ...body, requestId: crypto.randomUUID() });
    void (async () => {
      const entry = await api<Entry>("/layer/expedition/enter", {
        layer: layer.id,
      });
      const { createLayerEngine } = await import("./engine");
      if (!active || !host.current) return;
      view = createLayerEngine(host.current, {
        localGotchiverse: Boolean(layer.localGotchiverse),
        seed: layer.seed,
        south: layer.id.startsWith("gv-"),
        day: dayHalf,
        spawn: entry.spawn,
        facing: layer.localGotchiverse ? fieldSites(layer.seed,layer.id.startsWith("gv-")).find(s=>s.id===(layer.id.startsWith("gv-")?"signal":"market")) : storyObjective(entry).target || undefined,
        expedition: true,
        ownLand: (x, z) => ownedParcels.current.has(`parcel:${Math.floor(x / 16) * 16}:${Math.floor(z / 16) * 16}`) || keptLand.current.has(parcelAt(x, z)?.id ?? ""),
        demoActors: layer.demoActors,
        onPlace: openPlace,
        outfit: outfitById("nebula"),
        aura: live.current.avatarAura,
        phone: matchMedia("(max-width: 700px)").matches,
        reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
        onEdit: ({ x, y, z, block, previous }: BlockEdit) =>
          void perform("edit", {
            x,
            y,
            z,
            block,
            expected: previous,
            requestId: crypto.randomUUID(),
          }),
        onMineStart: async (target) => {
          try {
            return await api("/layer/expedition/mine-start", {
              layer: layer.id,
              x: target.x,
              y: target.y,
              z: target.z,
            });
          } catch (failure) {
            if (active) showError(failure);
            throw failure;
          }
        },
        onMineFinish: (token) =>
          perform("mine-finish", { token, requestId: crypto.randomUUID() }),
        onFindTouch: layer.localGotchiverse ? (touch) => void findsRef.current.touch(touch) : undefined,
        onFindRefused: (reason, tier) => findsRef.current.refused(reason, tier),
        onBonk: layer.localGotchiverse ? (id) => void wildRef.current?.bonk(id) : undefined,
        onCairn: (n) => void wildRef.current?.cairn(n),
        onNotice: (reason) =>
          setNotice(
            reason === "own-plot"
              ? tr("Build on the green areas of the public square or on your own land.")
              : reason === "too-far"
                ? tr("Move closer to that block.")
                : reason === "occupied"
                  ? tr("You are standing there.")
                  : reason === "too-hard"
                  ? tr("This rock is too hard. Dig in Crystal Hollow or Basalt Quarry, or on blocks built on the square.")
                  : tr("That block is outside the building height."),
          ),
      });
      engine.current = view;
      setEngineReady(true);
      // Local test handle for screenshots; only present when a tester opts in on this device.
      try { if (layer.localGotchiverse && localStorage.getItem("gotchiverse-qa") === "1") (window as unknown as { __gotchiverse?: unknown }).__gotchiverse = view; } catch { /* storage unavailable */ }
      if(workshop.current)view.setWorkshop?.(workshop.current);
      view.setLensStage(live.current.lens);
      if(live.current.look)view.setAvatarLoadout(live.current.look);
      emitTrialScene(trialsRef.current);
      if (layer.localGotchiverse) view.setFieldWaypoint(fieldObjective.current);
      view.setChanges(entry.changes);
      setTiles(entry.tiles);
      applyProgress(entry);
      view.canvas.setAttribute(
        "aria-label",
        tr(
          "MetaLayer. Use arrows or WASD to walk and turn. Hold to mine, right-click to build.",
        ),
      );
      const publish = async () => {
        if (!active || !view || publishing || transit.current) return;
        const epoch = transitEpoch.current;
        publishing = true;
        try {
          const p = view.getState();
          const data = await api<{
            peers: Peer[];
            corrected: Entry["spawn"] | null;
            expedition: Progress;
            hunt?: HuntReply;
          }>("/layer/presence", {
            layer: layer.id,
            expedition: true,
            x: p.x,
            y: p.y,
            z: p.z,
            yaw: p.heading,
          });
          if (!active) return;
          if(epoch!==transitEpoch.current || transit.current)return;
          view.setPeers(data.peers);
          setPeers(data.peers.length);
          if (data.corrected) view.teleport(data.corrected);
          if (layer.localGotchiverse) hunt.apply(data.hunt);
          if (data.expedition) applyProgress(data.expedition);
        } catch (failure) {
          if (active) showError(failure);
        } finally {
          publishing = false;
        }
      };
      await publish();
      timers.push(
        setInterval(() => {
          if (active && !document.hidden) void publish();
        }, 700),
      );
      timers.push(
        setInterval(() => {
          if (active && !document.hidden) void sync();
        }, 2000),
      );
      let lastHudKey = "";
      timers.push(
        setInterval(() => {
          if (active && view) {
            const state = view.getState();
            const t = state.target;
            const hudKey = `${Math.round(state.x * 4)}:${Math.round(state.y * 4)}:${Math.round(state.z * 4)}:${Math.round(state.heading * 28)}:${Math.round(state.mining * 50)}:${state.place || ""}:${t ? `${t.x},${t.y},${t.z},${t.mineable ? 1 : 0}` : ""}`;
            if (hudKey !== lastHudKey) {
              lastHudKey = hudKey;
              setHud(state);
            }
            if (host.current) {
              host.current.dataset.position = JSON.stringify({
                x: state.x,
                y: state.y,
                z: state.z,
              });
              host.current.dataset.target = JSON.stringify(state.target);
              host.current.dataset.heading = String(state.heading);
              host.current.dataset.nearbyPlace = state.place || "";
            }
          }
        }, 100),
      );
      const blur = () => {
        if (document.hidden) view?.setMove(0, 0);
      };
      document.addEventListener("visibilitychange", blur, {
        signal: pending.signal,
      });
    })().catch((failure) => {
      if (active)
        setError(
          failure instanceof Error
            ? tr(failure.message)
            : tr("Could not open MetaLayer."),
        );
    });
    return () => {
      active = false;
      pending.abort();
      timers.forEach(clearInterval);
      view?.dispose();
      engine.current = null;
      setEngineReady(false);
      acting.current = false;
      void api("/layer/leave", { layer: layer.id }).catch(() => {});
    };
  }, [layer.id, layer.seed, attempt]);

  useEffect(() => {
    engine.current?.setBuild(building);
  }, [building, !!progress]);
  useEffect(() => {
    engine.current?.setBlock(block);
  }, [block, !!progress]);
  useEffect(() => {
    engine.current?.setRunning(layer.localGotchiverse ? true : run);
  }, [run, layer.localGotchiverse, !!progress]);
  useEffect(() => {
    engine.current?.setBoost(Boolean(layer.localGotchiverse) && sprint);
  }, [sprint, layer.localGotchiverse, !!progress]);
  useEffect(() => {
    if (!progress) return;
    engine.current?.setActiveBeacons([...(progress.story.sharedBeaconLit ? ["plaza"] : []), ...progress.story.signals]);
    engine.current?.setBlueprintVisible(progress.story.stage === "marker");
    engine.current?.setObjectivePlace(objectivePlace(progress));
  }, [progress?.story.sharedBeaconLit, progress?.story.stage, progress?.story.signals.join(","), progress?.quest.state]);
  useEffect(() => {
    engine.current?.setInputEnabled(!sheet && !shrineVista);
    engine.current?.viewAltar(shrineVista);
    if (layer.localGotchiverse) {
      const site = sheet === "trial" ? regionalSites(layer.seed,layer.id.startsWith("gv-")).find(p=>p.id === trialFocus) : null;
      engine.current?.frameEncounter(site ?? null);
    }
    if (sheet) release();
  }, [sheet, shrineVista, trialFocus, layer.id, layer.seed, layer.localGotchiverse, !!progress]);
  useEffect(() => {
    engine.current?.setOutfit(outfitById("nebula"), avatarAura);
  }, [avatarAura, !!progress]);
  useEffect(() => {
    if (sheet !== "atlas") return;
    let active = true;
    setMapBusy(true);
    void api<Snapshot>(
      `/layer/expedition/state?layer=${encodeURIComponent(layer.id)}&x=${mapCenter.x}&z=${mapCenter.z}`,
    )
      .then((data) => {
        if (active) setMapTiles(data.tiles);
      })
      .catch(showError)
      .finally(() => {
        if (active) setMapBusy(false);
      });
    return () => {
      active = false;
    };
  }, [sheet, mapCenter, layer.id]);

  function release() {
    heldRef.current.clear();
    setHeld(new Set());
    engine.current?.setMove(0, 0);
  }
  const press = (control: DemoControl, down: boolean) => {
    if (down) heldRef.current.add(control);
    else heldRef.current.delete(control);
    setHeld(new Set(heldRef.current));
    engine.current?.setMove(
      Number(heldRef.current.has("right")) -
        Number(heldRef.current.has("left")),
      Number(heldRef.current.has("forward")) -
        Number(heldRef.current.has("back")),
    );
  };
  const startQuest = async () => {
    try {
      applyProgress(await api("/layer/expedition/start", { layer: layer.id }));
      engine.current?.facePoint(MINES[0].entranceX, MINES[0].entranceZ);
      setSheet(null);
    } catch (failure) {
      showError(failure);
    }
  };
  const returnToSquare = async () => {
    if(layer.id.startsWith("gv-")){
      const camp=fieldSites(layer.seed,true).find(t=>t.id==="camp");
      if(camp)window.dispatchEvent(new CustomEvent("gotchiverse:track",{detail:camp}));
      return;
    }
    engine.current?.stopMining();
    release();
    if (dayHalf) {
      engine.current?.teleport({ x: COURT_PORTAL.x, y: 15, z: mirrorZ(COURT_PORTAL.z) });
      engine.current?.recenter();
      setNotice("");
      setFieldResult(ft("Returned to the Day Court."));
      return;
    }
    try {
      const data = await api<Entry>("/layer/expedition/enter", {
        layer: layer.id,
        plaza: true,
      });
      engine.current?.teleport(data.spawn);
      engine.current?.recenter();
      setNotice("");
      void refresh.current();
    } catch (failure) {
      showError(failure);
    }
  };
  const [waypoint,setWaypoint] = useState<Waypoint|null>(null);
  const [selectedLot,setSelectedLot]=useState("");
  const [atlasView,setAtlasView] = useState<"region"|"continent"|"local">("region");
  useEffect(() => {
    setWaypoint(null);
    function follow(ev:Event) {
      const next=(ev as CustomEvent<Waypoint>).detail;
      if (!next || !Number.isFinite(next.x) || !Number.isFinite(next.z)) return;
      fieldObjective.current = next.id;
      setWaypoint(next);setSheet(null);engine.current?.setFieldWaypoint(next.id);
      if (engine.current) {
        const stop = fieldRoute(engine.current.getState(),next,layer.id.startsWith("gv-"))[0];
        engine.current.facePoint(stop.x,stop.z);
      }
    }
    function advance(ev: Event) {
      const next = (ev as CustomEvent<Waypoint>).detail;
      if (next && Number.isFinite(next.x) && Number.isFinite(next.z)) {
        fieldObjective.current = next.id;
        setWaypoint(next);
        engine.current?.setFieldWaypoint(next.id);
      }
    }
    // A cairn marked or a letter handed over: the road card moves on only if it was pointing there.
    function realmNext(ev: Event) {
      const { from, next } = (ev as CustomEvent<{ from: string; next: Waypoint | null }>).detail;
      if (fieldObjective.current !== from) return;
      const story = layer.id.startsWith("gv-") ? "signal" : layer.day ? "realm:Court Portal" : "market";
      fieldObjective.current = next?.id ?? story;
      setWaypoint(next);
      engine.current?.setFieldWaypoint(fieldObjective.current);
    }
    const trackCamp=()=>{const camp=fieldSites(layer.seed,true).find(s=>s.id==="camp");if(camp)window.dispatchEvent(new CustomEvent("gotchiverse:track",{detail:camp}));};
    // The field journal links to the sheets of the realm (Guild games, errands, land register).
    // "games:hunt" opens the Guild games on that game's tab (a dweller's keepsake errand points there).
    const openSheet=(event:Event)=>{const [id,game]=String((event as CustomEvent<string>).detail).split(":");if(id!=="games"&&id!=="dweller"&&id!=="estate")return;setNotice("");if(id==="dweller")setTalkTo(null);if(id==="games")setGamesStart(GAME_IDS.includes(game as GameId)?game as GameId:undefined);setSheet(id);};
    window.addEventListener("gotchiverse:sheet",openSheet);
    window.addEventListener("gotchiverse:realm-next",realmNext);
    window.addEventListener("gotchiverse:track-camp",trackCamp);
    window.addEventListener("gotchiverse:track",follow);
    window.addEventListener("gotchiverse:objective",advance);
    return () => {
      window.removeEventListener("gotchiverse:sheet",openSheet);
      window.removeEventListener("gotchiverse:realm-next",realmNext);
      window.removeEventListener("gotchiverse:track-camp",trackCamp);
      window.removeEventListener("gotchiverse:track",follow);
      window.removeEventListener("gotchiverse:objective",advance);
    };
  },[layer.id,layer.seed]);
  const southward = layer.id.startsWith("gv-");
  // The story of the Night half does not follow an explorer through the Ring: on the Day half the road card points home, to the lift.
  const selectedTarget=dayHalf?(waypoint?.id.startsWith("realm:")?waypoint:dayCourt as Waypoint):waypoint??fieldSites(layer.seed,southward).find(s=>s.id===(southward?"signal":"market"))!;
  const position = hud || { x: 0, y: 15, z: 10, heading: 0 };
  // Portals and the land register of the charted world. The server names what is
  // in sight; the world draws it, and the prompt below offers the one thing underfoot.
  const realmOn = !!layer.localGotchiverse && !southward && engineReady;
  // The Citaadel keeps the district numbers of the original map; the place chip names the one underfoot.
  // The chip names a district only where the chart itself says Citaadel; the strip of South Beach inside the walls keeps its own name.
  const chartPlace = layer.localGotchiverse ? chartRegion(position.x, position.z, southward, layer.seed) : "";
  const district = realmOn && chartPlace === "The Citaadel" ? citaadelDistrictAt(position.x, position.z) : null;
  const realmCell = Math.floor(position.x / 16) + ":" + Math.floor(position.z / 16);
  useEffect(() => {
    if (!realmOn) { setRealm(null); keptLand.current = new Set(); return; }
    let current = true;
    const load = () => void api<Realm>("/layer/gotchiverse/realm").then((next) => {
      if (!current || next.scope !== layer.id) return;
      setRealm(next);
      keptLand.current = new Set(next.estate.mine.map((parcel) => parcel.id));
      engine.current?.setRealm({ portals: next.portals.near, kept: next.estate.near });
    }).catch(() => undefined);
    load();
    const timer = setInterval(() => { if (!document.hidden) load(); }, 6000);
    return () => { current = false; clearInterval(timer); };
  }, [realmOn, realmCell, realmTick, layer.id]);
  // Lickquidators who hunt in Tier 2 and 3 land: the presence check answers with the hunt (gotchiverse-pouch.mjs).
  const hunt = useHunt({ engine, onWallet: (wallet, banked) => alchemica.setView((previous) => previous && ({ ...previous, alchemica: wallet, banked })) });
  // Dwellers, errands and Lickquidators of the charted world.
  const wild = useWild({
    enabled: !!layer.localGotchiverse && !southward, scope: layer.id, engine, engineReady, watch: Math.floor(position.x / 32) + ":" + Math.floor(position.z / 32),
    onNotice: setFieldResult,
    onPurse: (wallet, balance) => {
      alchemica.setView((previous) => previous && ({ ...previous, alchemica: wallet, ...(balance === undefined ? {} : { balance }) }));
      if (balance !== undefined) setKit((previous) => ({ ...previous, balance }));
    },
  });
  wildRef.current = wild;
  const dwellerHere = realmOn ? engine.current?.nearestDweller() ?? null : null;
  const portalHere = realm?.portals.near.find((portal) => Math.hypot(portal.x - position.x, portal.z - position.z) <= realm.portals.reach && Math.abs(portal.y - position.y) <= 4) ?? null;
  const lotUnderfoot = realm ? parcelAt(position.x, position.z) : null;
  const lotKept = lotUnderfoot ? realm?.estate.near.find((parcel) => parcel.id === lotUnderfoot.id) ?? null : null;
  // Open land is offered only to an explorer who has stopped on it; a walk through a district stays uncluttered.
  const restKey = Math.round(position.x / 2) + ":" + Math.round(position.z / 2);
  useEffect(() => { setAtRest(false); const timer = setTimeout(() => setAtRest(true), 900); return () => clearTimeout(timer); }, [restKey]);
  const lotHere = lotUnderfoot && (lotKept || (lotUnderfoot.open && atRest)) ? lotUnderfoot : null;
  const realmPrompt = building || placement ? null : portalHere
    ? { sheet: "portal" as const, icon: Elevator, title: portalHere.name, hint: ft("Ride the lift") }
    : dwellerHere ? { sheet: "dweller" as const, icon: ChatCircleDots, title: dwellerHere.name, hint: ft("Stop for a word") }
    : lotHere ? {
      sheet: "estate" as const, icon: lotKept?.link ? GameController : lotKept?.mine ? House : Scroll,
      title: lotKept?.link?.title ?? lotKept?.label ?? ft("Open parcel"),
      hint: lotKept?.link ? ft("Open community site") : lotKept?.mine ? ft("Your land") : lotKept ? ftf("Kept by {0}", lotKept.owner ?? "") : ft("Read the deed"),
    } : null;
  const openPrompt = () => { if (!realmPrompt) return; setNotice(""); if (realmPrompt.sheet === "dweller") setTalkTo(dwellerHere); setSheet(realmPrompt.sheet); };
  const trackSpot = (spot: { x: number; z: number; name: string }) =>
    window.dispatchEvent(new CustomEvent("gotchiverse:track", { detail: { id: "realm:" + spot.name, name: spot.name, x: spot.x, z: spot.z, description: "" } }));
  const rideLift = (spot: { x: number; y: number; z: number }, half?: "day" | "night") => {
    transitEpoch.current++;
    engine.current?.stopMining();
    release();
    // Through the Ring: the world opens again under the other sky, and the lift is played there.
    if (half && (half === "day") !== dayHalf) { setSheet(null); onHalf(half === "day"); return; }
    engine.current?.teleport(spot);
    engine.current?.recenter();
    setSheet(null); setLift((n) => n + 1); setRealmTick((n) => n + 1);
    setFieldResult(ft("The lift sets you down, soft as a held breath."));
    void refresh.current();
  };
  const farmNeighbor=layer.localGotchiverse && !southward && !dayHalf && !kit.farmDone && (selectedTarget.id==="market" || selectedTarget.id===farmGate.id || selectedTarget.id===worksAisle.id)
    ? farmSites.find(site=>Math.hypot(position.x-site.x,position.z-site.z)<=4.7 && Math.abs(position.y-site.y)<=2.5) : undefined;
  const nearbySanctuary=layer.localGotchiverse && !southward && !dayHalf && position.z<altarGate.z+8 && !altarStops.some(p=>p.id===selectedTarget.id)
    ? altarStops.find(place=>atAltarStop(position,place)) : undefined;
  const atGlade=layer.localGotchiverse&&!southward&&!dayHalf&&inFudGlade(position.x,position.z);
  const forestHere=atGlade?regionalSites(layer.seed,false).filter(p=>p.id.startsWith("fud-")&&Math.abs(position.y-p.y)<=2.5)
    .map(site=>({site,d:Math.hypot(position.x-site.x,position.z-site.z)})).filter(p=>p.d<=5).sort((a,b)=>a.d-b.d)[0]?.site:undefined;
  const forestAction=forestHere && (!selectedTarget.id.startsWith("fud-") || selectedTarget.id===forestHere.id) ? forestHere : undefined;
  const byForestSign=layer.localGotchiverse&&!southward&&!dayHalf&&nearForestSign(position.x,position.y,position.z);
  const activeTarget=forestAction??nearbySanctuary??(farmNeighbor?.id===farmGate.id && selectedTarget.id===worksAisle.id ? selectedTarget : farmNeighbor??selectedTarget);
  const currentObjective=layer.localGotchiverse ? {title:activeTarget.name,hint:activeTarget.description,target:activeTarget,ready:true} : storyObjective(progress);
  const distance = currentObjective.target ? Math.ceil(Math.hypot(position.x - currentObjective.target.x, position.z - currentObjective.target.z)) : null;
  const nextTurn = layer.localGotchiverse ? fieldRoute(position, activeTarget, southward)[0] : null;
  const bearingTarget = nextTurn ?? currentObjective.target;
  const via = nextTurn && nextTurn.id !== activeTarget.id ? nextTurn : null;
  const direction = bearingTarget ? (position.heading - Math.atan2(position.x - bearingTarget.x, position.z - bearingTarget.z)) * 180 / Math.PI : 0;
  const mineHere = MINES.find(m => Math.abs(position.x - m.x) <= m.radius && Math.abs(position.z - m.z) <= m.radius);
  const stationHere = storySiteAt(position.x, position.z);
  const here = mineHere ? (mineHere.id === "crystal-hollow" ? tr("Crystal Hollow") : tr("Basalt Quarry"))
    : stationHere ? siteName(stationHere.id) : inPlaza(position.x, position.z) ? tr("Central square") : tr("Wilderness");
  const passageHere = kit.passage?.id === activeTarget.id ? kit.passage : undefined;
  let fieldTitle = ft(activeTarget.id==="fud-moth" ? (kit.mothAwake?"Pitch Moth":"Silken clearing") : passageHere?.title ?? activeTarget.name);
  if (activeTarget.id === farmGate.id && (kit.farmDone || kit.farmStarted))
    fieldTitle = ft(kit.farmDone ? "All four reservoirs are holding." : "Compare the four pump lines");
  let fieldHint = tr("{0} blocks away", {0: distance});
  if (via) {
    const blocks = Math.ceil(Math.hypot(position.x - via.x, position.z - via.z));
    fieldHint = [ft("Next turn"), ft(via.name), tr("{0} blocks", {0: blocks})].join(" · ");
  }
  if (distance !== null && distance <= 5) {
    fieldHint = activeTarget.id.startsWith("realm:") ? ft("You have arrived") : tr("Open field guide");
    if (passageHere) fieldHint = ft(approachLabel(passageHere.id));
    else if (activeTarget.id.startsWith("fud-pod-")) fieldHint = ft("Examine the silk");
    else if (activeTarget.id === "fud-moth") fieldHint = ft("Explore the clearing");
    else if (activeTarget.id === worksAisle.id) fieldHint = ft("Look along the rows and compare their joints.");
    else if (farmNeighbor) fieldHint = ft(farmNeighbor.id === farmGate.id ? "The empty reservoir" : "Examine the joint");
  }
  const faceObjective = () => {
    if (bearingTarget) engine.current?.facePoint(bearingTarget.x, bearingTarget.z);
    host.current?.querySelector("canvas")?.focus({preventScroll:true});
    setSheet(null);
  };
  const facePlace = (id: WorldPlaceId) => {
    const target = placeTarget(id);
    engine.current?.facePoint(target.x,target.z); setSheet(null);
  };
  const contextualPlace = !building ? hud?.place : null;
  // One list for the Actions button and the keyboard: T talk, M mine, B build,
  // Space jump, L land. Shortcuts show beside each label on a keyboard device.
  const onFarm=layer.localGotchiverse && !southward && !dayHalf && inWorksFrontage(position.x,position.z);
  const farmTalk=onFarm ? farmSites.find(site=>site.kind==="pipe" && Math.hypot(position.x-site.x,position.z-site.z)<=5 && Math.abs(position.y-site.y)<=2.5) ?? farmGate : null;
  const shrineAction=async (action:"altar-light"|"altar-cross",payload:Record<string,string>)=>{
    if(transit.current)return;
    const intent=JSON.stringify([action,payload]);
    const ticket=shrineReceipt.current?.intent===intent ? shrineReceipt.current : {intent,id:crypto.randomUUID()};
    shrineReceipt.current=ticket;transit.current=true;transitEpoch.current++;
    setShrineBusy(true);setShrineNote("");
    try{
      const result=await api<FieldState & ShrineSave>("/layer/gotchiverse/action",{scope:layer.id,action,payload,requestId:ticket.id});
      shrineReceipt.current=null;
      setShrineLit(result.altar.lit);
      setKit(previous=>({...previous,...fieldProgress(result)}));
      if(action==="altar-cross" && result.altar.position){
        engine.current?.teleport(result.altar.position);void refresh.current();
        const townSites=fieldSites(layer.seed,false);
        const homeObjective=kit.farmStarted&&!kit.farmDone?worksAisle:
          townSites.find(site=>site.id===kit.passage?.id)??townSites.find(site=>site.id==="market")!;
        const destination=payload.from===courtGate.id?altarDesk:homeObjective;
        window.dispatchEvent(new CustomEvent("gotchiverse:track",{detail:destination}));
      }else if(result.altar.lit){
        setSheet(null);setShrineVista(true);setFieldResult(ft(result.message));
      }else setShrineNote(result.message);
    }catch(error){
      if(error instanceof ApiError)shrineReceipt.current=null;
      setShrineNote(error instanceof Error?error.message:"Reconnect to the voxel world first.");
    }finally{transit.current=false;transitEpoch.current++;setShrineBusy(false);}
  };
  const altarHere=layer.localGotchiverse&&!southward&&!dayHalf?altarStops.find(place=>atAltarStop(position,place)):undefined;
  const actions: MapAction[] = [
    { id: "talk", label: realmPrompt?realmPrompt.hint:forestHere?ft(forestHere.name):byForestSign?ft("Read the waymark"):altarHere?ft(altarHere.name):farmTalk?ft(farmTalk.kind==="pipe"?"Examine the joint":"Talk to the foreman"):tr("Talk"), icon: ChatCircleDots, shortcut: "T", onSelect: () => {
      if(realmPrompt)openPrompt();
      else if(forestHere)window.dispatchEvent(new CustomEvent("gotchiverse:open",{detail:{id:forestHere.id}}));
      else if(byForestSign)setSheet("forest");
      else if(altarHere){setShrineNote("");setSheet("sanctuary");}
      else if(farmTalk)window.dispatchEvent(new CustomEvent("gotchiverse:open",{detail:{id:farmTalk.id}}));
      else openPlace(hud?.place ?? "nera");
    } },
    { id: "mine", label: tr("Mine blocks"), icon: Pickaxe, shortcut: "M", onSelect: () => setBuilding(false) },
    { id: "build", label: tr("Build"), icon: Cube, shortcut: "B", onSelect: () => { setBuilding(true); setSheet("materials"); } },
    { id: "jump", label: tr("Jump"), icon: ArrowFatUp, shortcut: tr("Space"), onSelect: () => engine.current?.jump() },
    { id: "parcel", label: realmOn ? ft("Land register") : tr("Land and building"), icon: House, shortcut: "L", onSelect: () => setSheet(realmOn ? "estate" : "parcel") },
    ...(layer.localGotchiverse ? [{ id: "games", label: ft("Guild games"), icon: GameController, shortcut: "G", onSelect: () => { setNotice(""); setGamesStart(undefined); setSheet("games"); } }] : []),
  ];
  shortcutActions.current = actions;
  const showQuests = () => { setCommunityView("quests"); setSheet("community"); };
  const buildFreely = () => {
    if (progress?.story.stage === "marker") {
      setBlock(BLOCK.wood);
      if (currentObjective.target) engine.current?.facePoint(currentObjective.target.x, currentObjective.target.z);
    }
    setBuilding(true); setSheet(null);
  };
  const close = () => setSheet(null);

  return createPortal(
    <section ref={scope} className="app-shell layer-screen" data-screen="explore" data-sanctuary-view={shrineVista} data-workshop-editing={!!placement} data-sheet-open={!!sheet} data-building={building} data-tool-ready={building || !!hud?.target?.mineable} aria-label={tr("MetaLayer")}>
      <div className="layer-stage" ref={host} data-testid="layer-stage" />
      {shrineVista&&<div className="gv-sanctuary-view"><button autoFocus className="primary-button" onClick={closeVista}><ArrowLeft/>{ft("Back to explorer")}</button></div>}
      <header className="topbar">
        <WorldSwitcher virtual enabled layerName={layer.localGotchiverse ? "Gotchiverse" : layer.name} gameLayer={gameLayer} onChoose={virtual => { if (!virtual) onExit(); }} />
        <div className="hud-left">
          <button className="daily-board-chip" onClick={() => { setCommunityView("quests"); setSheet("community"); }} aria-label={tr("Expedition board")}><Compass size={18} /><b>{layer.localGotchiverse?kit.done+"/"+kit.total:Math.min(storyOrder[progress?.story.stage || "expedition"], 5)+"/5"}</b></button>
        </div>
        <StakeTierChip fallbackTier={player.tier} refreshKey={player.id} onOpen={() => onNavigate({ tab: "fuel" })} />
        <div className="topbar-right">
          <div className="hud-bubble">
            <button className="profile-pill ml-player" onClick={onProfile} aria-label={tr("Profile")}>
              <Character items={items} {...player.appearance} compact />
            </button>
            {layer.localGotchiverse?<button className="balance-pill ml-pocket" onClick={()=>setSheet("inventory")} aria-label={"Local QGOLD "+kit.balance}><CoinIcon/><b>{kit.balance}</b><span>{ft("Local")}</span></button>:economy?.active
              ? <button className="balance-pill ml-pocket ml-metagold" onClick={() => setSheet("inventory")} aria-label={tr("MetaGold")}><CoinIcon /><b>{economy.metagold === null ? "—" : formatGold(Number(economy.metagold))}</b><span>{tr("MetaGold")}</span></button>
              : <button className="balance-pill ml-pocket" onClick={() => setSheet("inventory")} aria-label={tr("Open resource inventory")}><span className="gold-icon ml-resource-icon"><Diamond size={18} /></span><b>{progress?.inventory.diamonds ?? 0}</b></button>}
          </div>
          <MapSettings demo={false} open={sheet === "settings"} onOpen={() => setSheet("settings")} />
        </div>
      </header>
      {layer.localGotchiverse && <div className="gv-hud-stack">
        {alchemica.view && <AlchemicaHud wallet={alchemica.view.alchemica} banked={alchemica.view.banked} coin={coinBearing(alchemica.view,position)} onOpen={()=>setSheet("inventory")}/>}
        <HuntHud view={hunt.view} hit={hunt.hit}/>
        <BattleHud scope={layer.id}/>
        {!sheet && !shrineVista && <ErrandChip view={wild.view} onOpen={() => { setTalkTo(null); setSheet("dweller"); }} />}
      </div>}
      {layer.localGotchiverse && hunt.fell && <FallCard fell={hunt.fell} spill={hunt.view?.spill ?? null} onClose={hunt.dismiss}/>}
      {zone.welcome && !sheet && !shrineVista && !hunt.fell && <ZoneBanner zone={zone.welcome} tier={alchemica.view?.tier??1}/>}
      <div className="map-sky-chip ml-location"><span>{dayHalf ? ft("Day · ") : ""}{layer.localGotchiverse ? fieldLocation(chartPlace) : here}{district ? " · " + district.name : ""}{district && peers === 0 ? "" : <> · {tr("{0} nearby", { 0: peers })}</>}</span></div>
      {mapShown && <aside className="ml-map-tools">
        <button className="ml-atlas-toggle" onClick={() => { setMapCenter({ x: position.x, z: position.z }); setSheet("atlas"); }} aria-label={tr("Open shared atlas")}>
          {layer.localGotchiverse ? <RegionalChart {...position} seed={layer.seed} south={southward} target={activeTarget}/> : <Minimap tiles={tiles} x={position.x} z={position.z} heading={position.heading} />}
        </button>
      </aside>}
      {error ? (
        <div className="ml-failure" role="alert">
          <p>{error}</p>
          <button onClick={() => setAttempt((value) => value + 1)}>
            {tr("Try again")}
          </button>
        </div>
      ) : (
        !progress && (
          <div className="ml-loading" role="status">
            {tr("Opening MetaLayer…")}
          </div>
        )
      )}
      <div className="ml-reticle" aria-hidden="true">
        <i />
        <i />
      </div>
      {hud && hud.mining > 0 && (
        <div
          className="ml-mining"
          role="progressbar"
          aria-label={tr("Mining block")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(hud.mining * 100)}
        >
          <span style={{ width: `${hud.mining * 100}%` }} />
        </div>
      )}
      {progress && (
        <>
          <DemoControls
            movementHint={layer.localGotchiverse && matchMedia("(hover: hover) and (pointer: fine)").matches ? ft("WASD · Hold Shift or tap Sprint for 5× speed") : undefined}
            runLabel={layer.localGotchiverse ? ft("5× Sprint") : undefined}
            held={held}
            running={layer.localGotchiverse ? sprint : run}
            run={layer.localGotchiverse ? sprint : run}
            setRun={layer.localGotchiverse ? setSprint : setRun}
            press={press}
            release={release}
            steer={(vector) =>
              engine.current?.setMove(vector?.x ?? 0, vector?.y ?? 0)
            }
          />
          <MapActions actions={actions}>
            {(building || hud?.target?.mineable) && <div className="ml-action-buttons">
            {building ? (
              <button
                className="map-actions-toggle ml-tool-primary"
                aria-label={tr("Place selected block")}
                onClick={() => engine.current?.actAtCenter()}
              >
                <Cube size={24} />
              </button>
            ) : (
              <button
                className="map-actions-toggle ml-tool-primary"
                aria-label={tr("Hold to mine the aimed block")}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  engine.current?.startMiningAtCenter();
                }}
                onPointerUp={() => engine.current?.stopMining()}
                onPointerCancel={() => engine.current?.stopMining()}
                onLostPointerCapture={() => engine.current?.stopMining()}
                onKeyDown={(event) => {
                  if (
                    (event.key === " " || event.key === "Enter") &&
                    !event.repeat
                  ) {
                    event.preventDefault();
                    engine.current?.startMiningAtCenter();
                  }
                }}
                onKeyUp={() => engine.current?.stopMining()}
              >
                <Pickaxe size={25} />
              </button>
            )}
            </div>}
          </MapActions>
          <div ref={objectiveCard} className="main-panel explore-panel sheet-compact ml-objective-panel"><div className="sheet-peek sheet-peek-selection">
          {placement && layer.localGotchiverse ? <ScenePlacementBar value={placement} update={setPlacement} pose={()=>engine.current?.getState()} scope={layer.id} finish={finishPlacement}/> : layer.localGotchiverse ? <>
            <button className="gv-waypoint-button" onClick={faceObjective} aria-label={tr("Face destination")} title={tr("Face destination")}><ArrowUp size={20} weight="bold" style={{transform:`rotate(${direction}deg)`}}/><span>{ft("Face route")}</span></button>
            <button className="compact-selection ml-objective" onClick={()=>window.dispatchEvent(new CustomEvent("gotchiverse:open",{detail:{id:activeTarget.id===worksAisle.id?farmGate.id:activeTarget.id}}))}>
              <span className="peek-body"><strong>{fieldTitle}</strong><small>{fieldHint}</small></span><ArrowRight size={18}/>
            </button></> : (<button
            className="compact-selection ml-objective"
            onClick={() => contextualPlace ? openPlace(contextualPlace) : progress.quest.state === "available" ? openPlace("nera") : showQuests()}
          >
            <span className="peek-art">
              {contextualPlace ? contextualPlace === "nera" ? <UsersThree size={22} /> : <Compass size={22} /> : progress.story.stage === "complete" ? <Check size={22} /> : <ArrowUp size={23} style={{ transform: `rotate(${direction}deg)` }} />}
            </span>
            <span className="peek-body">
              <strong>{contextualPlace ? placeName(contextualPlace) : currentObjective.title}</strong>
              <small>{contextualPlace ? contextualPlace === "nera" ? tr("Talk to Nera") : tr("Read this place") : progress.quest.state === "available" ? tr("Talk to Nera") : progress.story.stage === "expedition" && progress.quest.state === "mine"
                ? tr("{0} / {1} diamonds", { 0: Math.min(progress.quest.diamonds, progress.quest.goal), 1: progress.quest.goal })
                : distance !== null ? tr("{0} blocks away", { 0: distance }) : tr("Complete")}</small>
            </span>
            <ArrowRight size={20} />
          </button>)}
          </div></div>
        </>
      )}
      {realmPrompt && !sheet && !shrineVista && <button className="gv-realm-prompt" onClick={openPrompt}>
        <realmPrompt.icon size={24} weight="duotone" /><span><b>{realmPrompt.title}</b><small>{realmPrompt.hint}</small></span><ArrowRight size={18} />
      </button>}
      {lift > 0 && <div key={lift} className="gv-lift" aria-hidden="true" onAnimationEnd={() => setLift(0)}><i /></div>}
      {arrival && !sheet && <div className="gv-landfall" role="status"><FlagPennant size={24} weight="duotone"/><div><b>{ft("Across the equator")}</b><small>{arrival}</small><small>{ft(southernLead(arrival))}</small></div></div>}
      <p className="ml-notice" role="status" aria-live="polite">
        {!sheet && (notice || fieldResult || (saving ? tr("Saving your action…") : ""))}
      </p>
      <nav className="nav-rail ml-nav" aria-label={tr("MetaLayer navigation")}><div className="rail-links">
        <button className={!sheet ? "active" : ""} onClick={close} aria-current={!sheet ? "page" : undefined}><Compass size={25} /><span>{tr("Explore")}</span></button>
        <button className={sheet === "inventory" ? "active" : ""} onClick={() => setSheet("inventory")}><Backpack size={25} /><span>{tr("Inventory")}</span></button>
        <button className={sheet === "community" ? "active" : ""} onClick={() => { setCommunityView("quests"); setSheet("community"); }}><UsersThree size={25} /><span>{tr("Community")}</span></button>
      </div></nav>
      {sheet && (
        <Dialog
          label={
            sheet === "games" ? ft("Guild games") : sheet === "portal" ? ft("Portal") : sheet === "estate" ? ft("Land register") : sheet === "dweller" ? talkTo?.name ?? ft("Errands") : sheet === "forest" ? ft("Daark Forest") : sheet === "sanctuary" ? ft("Great Altar") : sheet === "trial" ? ft("Regional adventures") : sheet === "nera" ? tr("Keeper Nera") : sheet === "atlas"
              ? tr("Shared atlas")
              : sheet === "inventory"
                ? tr("Resource inventory")
                : sheet === "community"
                  ? tr("Expedition board")
                  : sheet === "parcel"
                    ? tr("Parcel detail")
                    : sheet === "activity" ? tr("Actions and NEAR proofs") : sheet === "settings" ? tr("Settings") : sheet === "materials" ? tr("Blocks") : sheet === "place" ? placeName(place) : tr("MetaLayer field guide")
          }
          onClose={close}
          presentation="map"
          history={false}
        >
          <div className={"main-panel explore-panel ml-sheet"+(sheet==="trial"?" gv-trial-sheet":"")}>
            <div className="panel-heading">
              <button className="panel-back" onClick={close} aria-label={tr("Back to map")}><ArrowLeft size={20} /></button>
              <div><h1>{sheet==="games" ? ft("Guild games") : sheet==="portal" ? ft("Portal") : sheet==="estate" ? ft("Land register") : sheet==="dweller" ? (talkTo ? ft("A word with a dweller") : ft("Errands")) : sheet==="trial" ? ft("Regional adventures") : sheet==="nera" ? tr("Keeper Nera") : sheet === "community" ? tr(layer.localGotchiverse ? "Field journal" : "Community") : sheet === "inventory" ? tr("Inventory") : sheet === "atlas" ? tr("Shared atlas") : sheet === "materials" ? tr("Blocks") : sheet === "parcel" ? (layer.localGotchiverse ? ft("Land register") : tr("Land and building")) : sheet === "settings" ? tr("Settings") : sheet === "activity" ? tr("Actions and NEAR proofs") : sheet === "place" ? tr("MetaLayer") : tr("MetaLayer field guide")}</h1></div>
              <button className="panel-close" onClick={close} aria-label={tr("Close")}><X size={18} /></button>
            </div>
            {sheet==="nera" && <article className="gv-nera"><img src={STARTER_SPRITE} alt="" width="56" height="56"/><p>{ft(kit.lens===1?"Skiff is waiting. Follow the lantern road through Tide Gate.":kit.lens===2?"The ferry is ready at South Beach.":"Copper has a sea-glass lens for Skiff. At the fork, take the road under the striped awnings.")}</p><button className="primary-button" onClick={()=>{const target=fieldSites(layer.seed).find(q=>q.id===(kit.lens?"dock":"market"));if(target)window.dispatchEvent(new CustomEvent("gotchiverse:track",{detail:target}))}}><Compass size={18}/>{ft(kit.lens?"Track the ferry":"Track Copper Market")}</button></article>}
            {sheet==="dweller" && <DwellerPanel scope={layer.id} dweller={talkTo} position={position} onTrack={trackSpot} onWild={wild.adopt}
              onPurse={(wallet,balance)=>{alchemica.setView(previous=>previous&&({...previous,alchemica:wallet,balance}));setKit(previous=>({...previous,balance}));}}/>}
            {sheet==="games" && <Suspense fallback={<p className="alch-meta">{ft("Setting out the game boards…")}</p>}><GamesPanel scope={layer.id} start={gamesStart}
              onWallet={(wallet,balance)=>{alchemica.setView(previous=>previous&&({...previous,alchemica:wallet,balance}));setKit(previous=>({...previous,balance}));void alchemica.reload();}}/></Suspense>}
            {sheet==="portal" && <PortalPanel scope={layer.id} position={position} onTravel={rideLift} onTrack={trackSpot}/>}
            {(sheet==="estate" || (sheet==="parcel" && layer.localGotchiverse)) && <EstatePanel scope={layer.id} position={position} onTrack={trackSpot}
              onWallet={(wallet,balance)=>{alchemica.setView(previous=>previous&&({...previous,alchemica:wallet,balance}));setKit(previous=>({...previous,balance}));setRealmTick(n=>n+1);}}/>}
            {sheet==="trial" && <GotchiverseField trialId={trialFocus} capturePhoto={()=>engine.current?.captureFieldPhoto()} playerId={player.id} scope={layer.id} onVoyage={onVoyage} onTrack={site=>window.dispatchEvent(new CustomEvent("gotchiverse:track",{detail:site}))}/>}
            {sheet==="forest" && <section className="gv-altar-panel"><header><Tree size={30} weight="duotone"/><h2>{ft("The foresters’ road")}</h2></header>
              <p>{ft("Beyond the northern wall, the split crown of the Tree of FUD rises above the forest. Follow the tree-marked posts into the glade.")}</p>
              <div className="gv-altar-actions"><button className="primary-button" onClick={()=>window.dispatchEvent(new CustomEvent("gotchiverse:track",{detail:forestTrailhead}))}><Compass/>{ft("Walk to Daark Forest")}</button></div></section>}
            {sheet==="sanctuary" && <GreatAltar position={position} lit={shrineLit} note={shrineNote} busy={shrineBusy} act={shrineAction} track={site=>window.dispatchEvent(new CustomEvent("gotchiverse:track",{detail:site}))} overlook={()=>{setSheet(null);setShrineVista(true);}}/>}
            {sheet === "community" && layer.localGotchiverse && <GotchiverseField capturePhoto={()=>engine.current?.captureFieldPhoto()} playerId={player.id} initialTab={fieldTab} sceneFocus={sceneFocus} scope={layer.id} onVoyage={onVoyage} onTrack={site=>window.dispatchEvent(new CustomEvent("gotchiverse:track",{detail:site}))}/>}
            {sheet === "community" && !layer.localGotchiverse && <ScreenTabs sticky={false} withPanel={false} label={tr("Community")} value={communityView}
              tabs={[{ id: "quests", label: tr("Quests"), icon: Compass }, { id: "journal", label: tr("Field journal"), icon: Backpack }]}
              onChange={view => { setCommunityView(view); setSheet("community"); }} />}
            {sheet === "settings" && <LayerSettings south={layer.id.startsWith("gv-")} mapShown={mapShown} onMap={() => setMapShown(v => !v)} onLocate={() => { close(); engine.current?.recenter(); }}
              onAtlas={() => { setMapCenter({ x: position.x, z: position.z }); setSheet("atlas"); }} onSquare={() => { close(); void returnToSquare(); }}
              onLand={() => setSheet(layer.localGotchiverse ? "estate" : "parcel")} onGuide={() => setSheet("help")} onProofs={() => setSheet("activity")}
              onAccount={() => onNavigate({ tab: "settings", profileView: "settings" })} onExit={onExit} />}
            {notice && <p className="ml-sheet-error" role="alert">{notice}</p>}
            {sheet === "activity" && <LayerActivity layer={layer.id} />}
            {sheet === "place" && progress && <PlacePanel id={place} progress={progress} position={position} busy={saving} demoActors={!!layer.demoActors} economy={economy}
              onFace={facePlace} onPlace={openPlace} onStory={showQuests} onStart={() => void startQuest()} onInteract={body => interactRef.current(body)}
              onObjective={faceObjective} onBuild={buildFreely} onActivity={() => setSheet("activity")} />}
            {sheet === "materials" && <div className="ml-palette" role="radiogroup" aria-label={tr("Blocks")}>{BUILD_BLOCKS.map(b => <button className="secondary-button" key={b} role="radio" aria-checked={block === b} aria-label={blockName(b)} onClick={() => { setBlock(b); close(); }}><span style={{ background: cssColor(b) }} /><span>{blockName(b)}</span></button>)}</div>}
            {sheet === "help" && layer.localGotchiverse && <div className="ml-sheet-hero"><Compass size={36}/><p>{ft("Gather Alchemica around Lantern Court, then step through Lantern Arch to bank your pouch at the Great Portal.")}</p><p>{ft("Ride the Court Portal to play Guild Games, cross into the peaceful Day half, or return to any Wayside Portal you discover. Hold Shift or tap the Run button for 5× sprint.")}</p><button className="primary-button" onClick={showQuests}>{ft("Field guide")}</button></div>}
            {sheet === "help" && !layer.localGotchiverse && (
              <>
                <div className="ml-sheet-hero">
                  <img src={STARTER_SPRITE} alt="" />
                  <h2>{tr("Welcome to MetaLayer")}</h2>
                </div>
                <p>
                  {tr(
                    "Meet on the square, build together and follow the beam into Crystal Hollow.",
                  )}
                </p>
                <ul>
                  <li>
                    {tr(
                      "Walk with the stick or arrows. Left and right turn your explorer.",
                    )}
                  </li>
                  <li>
                    {tr(
                      "Hold on a natural block to mine it. Pick Build to place blocks on the square.",
                    )}
                  </li>
                  <li>
                    {tr(
                      "Everyone shares discoveries, tunnels and diamond veins.",
                    )}
                  </li>
                </ul>
                <button className="primary-button ml-wide" onClick={close}>
                  {tr("Let's explore")}
                </button>
              </>
            )}
            {sheet === "community" && !layer.localGotchiverse && progress && <StoryBoard view={communityView} progress={progress} position={position} busy={saving}
              onStart={() => void startQuest()} onInteract={body => interactRef.current(body)} onFace={faceObjective}
              onBuild={buildFreely} onActivity={() => setSheet("activity")} />}
            {sheet === "community" && !layer.localGotchiverse && communityView === "journal" && progress && <Details summary={tr("Places in this world")}><PlaceDirectory progress={progress} onPlace={openPlace} /></Details>}
            {sheet === "inventory" && layer.localGotchiverse && alchemica.view && <AlchemicaPanel scope={layer.id} view={alchemica.view}
              onWallet={(wallet,balance)=>{alchemica.setView(previous=>previous&&({...previous,alchemica:wallet,balance}));setKit(previous=>({...previous,balance}));}}
              onTrackAltar={southward || dayHalf ? null : ()=>{const altar=fieldSites(layer.seed,false).find(site=>site.kind==="altar");if(altar)window.dispatchEvent(new CustomEvent("gotchiverse:track",{detail:altar}));setSheet(null);}}
              onStake={()=>onNavigate({tab:"fuel"})} onReload={()=>void alchemica.reload()}/>}
            {sheet === "inventory" && !layer.localGotchiverse && (
              <>
                {economy?.active && <LayerEconomy economy={economy} />}
                <h2>{tr("Your resources")}</h2>
                <div className="ml-inventory">
                  <div>
                    <Diamond size={32} weight="fill" />
                    <strong>{progress?.inventory.diamonds ?? 0}</strong>
                    <span>{tr("Diamonds")}</span>
                  </div>
                  <div>
                    <Cube size={32} weight="fill" />
                    <strong>{progress?.inventory.stone ?? 0}</strong>
                    <span>{tr("Basalt")}</span>
                  </div>
                </div>
                <button className="primary-button ml-wide" onClick={() => setSheet("community")}>{tr("Continue the story")}</button>
                <div className="ml-story-actions">
                  <button className="secondary-button ml-wide" onClick={() => setSheet("parcel")}>{tr("Land and building")}</button>
                  <button className="secondary-button ml-wide" onClick={() => openPlace("treasury")}>{tr("MetaGold treasury")}</button>
                </div>
              </>
            )}
            {sheet === "parcel" && !layer.localGotchiverse && (
              <ParcelSheet x={position.x} z={position.z} layerId={layer.id} economy={economy} buyParcel={layer.localGotchiverse?undefined:buyParcel}
                onEconomy={() => setEconomyTick(t => t + 1)}
                onAccount={() => onNavigate({ tab: "settings", profileView: "settings" })}
                onSquare={() => { close(); void returnToSquare(); }} />
            )}
            {sheet === "atlas" && (
              <>
                {!layer.localGotchiverse && <><h2>{tr("One world, shared discoveries")}</h2><p>{tr("Every explorer uncovers the same map. Distant journeys keep their own coordinates.")}</p></>}
                {layer.localGotchiverse && <div className="ml-atlas-controls gv-chart-tabs"><button aria-pressed={atlasView==="region"} onClick={()=>setAtlasView("region")}><MapTrifold/> {ft("Regional chart")}</button><button aria-pressed={atlasView==="continent"} onClick={()=>setAtlasView("continent")}><Compass/> {tr("Continent")}</button><button aria-pressed={atlasView==="local"} onClick={()=>setAtlasView("local")}><Crosshair/> {tr("Local terrain")}</button></div>}
                {layer.localGotchiverse && !southward && !dayHalf && <div className="gv-road-links"><button className="secondary-button gv-altar-link" onClick={()=>{setShrineNote("");setSheet("sanctuary");}}><Compass/>{ft("Great Altar")}</button><button className="secondary-button gv-altar-link" onClick={()=>setSheet("forest")}><Tree/>{ft("Daark Forest")}</button></div>}
                {layer.localGotchiverse && atlasView==="region" ? <RegionalChart {...position} seed={layer.seed} south={southward} target={activeTarget} large/> : layer.localGotchiverse && atlasView==="continent" ? <WorldAtlas x={position.x} z={position.z} dayHalf={dayHalf} trials={regionalSites(layer.seed,southward)}/> : <>
                <div className="ml-atlas-large" aria-busy={mapBusy}>
                 {layer.localGotchiverse?<FieldMinimap selectedLot={selectedLot} {...position} centerX={mapCenter.x} centerZ={mapCenter.z} seed={layer.seed} south={southward} target={activeTarget}/>:<Minimap tiles={mapTiles} {...position} centerX={mapCenter.x} centerZ={mapCenter.z}/>}
                </div>
                {layer.localGotchiverse && !southward && !dayHalf && <DistrictPlots onTrackFarm={()=>window.dispatchEvent(new CustomEvent("gotchiverse:track",{detail:farmGate}))} selected={selectedLot} onSelect={(id,x,z)=>{setSelectedLot(id);setMapCenter({x,z})}}/>}
                <div className="ml-atlas-controls">
                  <button
                    className="map-settings-toggle"
                    onClick={() => setMapCenter((c) => ({ ...c, x: c.x - 96 }))}
                    aria-label={tr("Look west")}
                  >
                    <ArrowLeft />
                  </button>
                  <button
                    className="map-settings-toggle"
                    onClick={() => setMapCenter((c) => ({ ...c, z: c.z - 96 }))}
                    aria-label={tr("Look north")}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    className="map-settings-toggle"
                    onClick={() => setMapCenter((c) => ({ ...c, z: c.z + 96 }))}
                    aria-label={tr("Look south")}
                  >
                    <ArrowDown />
                  </button>
                  <button
                    className="map-settings-toggle"
                    onClick={() => setMapCenter((c) => ({ ...c, x: c.x + 96 }))}
                    aria-label={tr("Look east")}
                  >
                    <ArrowRight />
                  </button>
                </div>
                <div className="ml-atlas-controls">
                  <button
                    onClick={() =>
                      setMapCenter({ x: position.x, z: position.z })
                    }
                  >
                    {tr("My location")}
                  </button>
                  <button onClick={() => setMapCenter({ x: 0, z: 0 })}>
                    {tr("Central square")}
                  </button>
                </div>
                <p className="ml-coordinate">
                  {Math.round(mapCenter.x)}, {Math.round(mapCenter.z)}
                </p>
                </>}
                {progress && !layer.localGotchiverse && <Details summary={tr("Places in this world")}><PlaceDirectory progress={progress} onPlace={openPlace} /></Details>}
              </>
            )}
            <div className="ml-preview-note" hidden={layer.localGotchiverse}><span className="badge">{tr("Preview")}</span><InfoTip label={tr("MetaLayer")}>{tr("Play preview. MetaGold coins and rewards open later.")}</InfoTip></div>
          </div>
        </Dialog>
      )}
    </section>,
    document.body,
  );
}
