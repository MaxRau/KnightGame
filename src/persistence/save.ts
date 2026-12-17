/**
 * Save format, versioning/migration, sanitising against current content, and offline
 * catch-up (see specs/persistence). Pure: storage and clock are passed in.
 */
import type { Content } from "../content/loader.ts";
import { GEAR_SLOTS, type GearSlot } from "../content/schema.ts";
import { advance, newGame } from "../sim/engine.ts";
import { RAPPORT_MAX, RAPPORT_MIN } from "../sim/affinity.ts";
import { handCapacity } from "../sim/hands.ts";
import { LOADOUT_COUNT, QUICK_SLOT_COUNT, SAVE_VERSION, type GameEvent, type GameState, type Loadout } from "../sim/types.ts";

export const SAVE_KEY = "knightgame.save";
export const TICKS_PER_MS = 1;
export const OFFLINE_CAP_MS = 24 * 60 * 60 * 1000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SaveFile {
  saveVersion: number;
  savedAt: number;
  state: unknown;
}

/**
 * Migrations from version N to N+1, keyed by N. Add one whenever the GameState shape
 * changes or content ids are renamed, and bump SAVE_VERSION.
 */
export const MIGRATIONS: Record<number, (state: any, content: Content) => any> = {
  // v1 -> v2 (add-farming): plots and upgrades are new; Till/Weed were replaced by the field
  // loop, so existing players get a new game's starting items (the wheat seeds) to start it.
  1: (state, content) => {
    const inventory = isObj(state.inventory) ? { ...state.inventory } : {};
    for (const { item, count } of content.game.startingItems) inventory[item] = (isNum(inventory[item]) ? inventory[item] : 0) + count;
    return { ...state, inventory, plots: {}, upgrades: {} };
  },
  // v2 -> v3 (add-npcs): NPC state is new; sanitising fills in every NPC as not met.
  2: (state) => ({ ...state, npcs: {} }),
  // v3 -> v4 (add-quests): quest state is new. Fields 5-8 now unlock by quest; their old
  // placeholder flags are no longer content, so sanitising drops them with a warning.
  3: (state) => ({ ...state, quests: {} }),
  // v4 -> v5 (add-factions): faction standing is new. The entry quests now reward 10
  // reputation, so players who completed them before get it here.
  4: (state) => {
    const factions: Record<string, { reputation: number; rank: null }> = {};
    const quests = isObj(state.quests) ? state.quests : {};
    for (const [quest, faction] of [["forest.snares", "wardens"], ["forest.kiln_wood", "fellowship"]] as const) {
      if (isObj(quests[quest]) && quests[quest].status === "completed") factions[faction] = { reputation: 10, rank: null };
    }
    return { ...state, factions };
  },
};

export function serializeSave(state: GameState, savedAt: number): string {
  const file: SaveFile = { saveVersion: SAVE_VERSION, savedAt, state };
  return JSON.stringify(file);
}

export type ParseResult =
  | { status: "loaded"; state: GameState; savedAt: number; warnings: string[] }
  | { status: "corrupt"; error: string }
  | { status: "newer"; saveVersion: number };

/** Base64 of UTF-8 text (btoa alone only handles Latin-1). */
function toBase64(text: string): string {
  let binary = "";
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Inverse of toBase64; null when the input isn't base64 or isn't valid UTF-8. */
function fromBase64(encoded: string): string | null {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 !== 0) return null;
  try {
    const binary = atob(encoded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** The whole save as one portable string (specs/persistence "Save export"). */
export function exportSave(state: GameState, now: number): string {
  return toBase64(serializeSave(state, now));
}

export type ImportResult = ParseResult | { status: "notSave" };

/**
 * Decodes and parses an exported save string under the same rules as a stored save.
 * Anything that isn't base64 of a save file is "notSave"; the caller decides what to do with
 * a loaded result (imports skip offline catch-up).
 */
export function importSave(text: string, content: Content): ImportResult {
  const trimmed = text.replace(/\s+/g, "");
  const json = trimmed === "" ? null : fromBase64(trimmed);
  if (json === null) return { status: "notSave" };
  const parsed = parseSave(json, content);
  return parsed.status === "corrupt" ? { status: "notSave" } : parsed;
}

const isObj = (v: unknown): v is Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function parseSave(raw: string, content: Content, migrations = MIGRATIONS, currentVersion = SAVE_VERSION): ParseResult {
  let file: unknown;
  try {
    file = JSON.parse(raw);
  } catch (err) {
    return { status: "corrupt", error: `not JSON: ${(err as Error).message}` };
  }
  if (!isObj(file) || !isNum(file.saveVersion) || !isNum(file.savedAt) || !isObj(file.state)) {
    return { status: "corrupt", error: "missing saveVersion, savedAt or state" };
  }
  if (file.saveVersion > currentVersion) return { status: "newer", saveVersion: file.saveVersion };
  let state: any = file.state;
  for (let v = file.saveVersion; v < currentVersion; v++) {
    const migrate = migrations[v];
    if (!migrate) return { status: "corrupt", error: `no migration from save version ${v}` };
    state = migrate(state, content);
  }
  try {
    const { state: clean, warnings } = sanitizeState(state, content);
    return { status: "loaded", state: clean, savedAt: file.savedAt, warnings };
  } catch (err) {
    return { status: "corrupt", error: (err as Error).message };
  }
}

/**
 * Rebuilds a valid GameState from saved data, dropping references to content that no longer
 * exists (with warnings) and initialising anything new content added.
 */
export function sanitizeState(raw: any, content: Content): { state: GameState; warnings: string[] } {
  const warnings: string[] = [];
  const drop = (what: string) => warnings.push(`dropped ${what}`);
  if (!isNum(raw.tick) || !Array.isArray(raw.rng) || raw.rng.length !== 4 || !raw.rng.every(isNum)) {
    throw new Error("save state has no valid tick or rng");
  }
  const fresh = newGame(content, 0);
  const known = (table: Record<string, unknown>, id: unknown): id is string => typeof id === "string" && id in table;

  const inventory: Record<string, number> = {};
  for (const [item, n] of Object.entries(isObj(raw.inventory) ? raw.inventory : {})) {
    if (!known(content.items, item)) drop(`item "${item}"`);
    else if (isNum(n) && n > 0) inventory[item] = Math.floor(n);
  }

  const subskills = fresh.subskills;
  for (const [id, s] of Object.entries(isObj(raw.subskills) ? raw.subskills : {})) {
    if (!known(content.subskills, id)) {
      drop(`subskill "${id}"`);
      continue;
    }
    if (isObj(s) && isNum(s.xp) && isNum(s.level)) subskills[id] = { xp: s.xp, level: s.level, unlocked: s.unlocked === true };
  }

  const visited = (Array.isArray(raw.visited) ? raw.visited : []).filter((l: unknown) => {
    if (known(content.locations, l)) return true;
    drop(`visited location "${String(l)}"`);
    return false;
  });
  let location: string = known(content.locations, raw.location) ? raw.location : content.game.startLocation;
  if (location !== raw.location) drop(`current location "${String(raw.location)}"`);
  if (!visited.includes(location)) visited.push(location);

  let activeAction: GameState["activeAction"] = null;
  const a = raw.activeAction;
  if (isObj(a) && isNum(a.startedAt) && isNum(a.duration)) {
    if (a.kind === "action" && known(content.actions, a.id)) {
      const step = content.actions[a.id]!.plotStep;
      const t = a.target;
      if (!step) activeAction = { kind: "action", id: a.id, startedAt: a.startedAt, duration: a.duration };
      else if (isObj(t) && known(content.plots, t.plot) && (step !== "sow" || (known(content.crops, t.crop) && content.crops[t.crop]!.kind === content.plots[t.plot]!.kind))) {
        const target = step === "sow" ? { plot: t.plot, crop: t.crop as string } : { plot: t.plot };
        activeAction = { kind: "action", id: a.id, startedAt: a.startedAt, duration: a.duration, target };
      } else drop("active action target");
    } else if (a.kind === "move" && known(content.locations, a.to)) activeAction = { kind: "move", to: a.to, startedAt: a.startedAt, duration: a.duration };
    else drop("active action");
  }
  const travelQueue = (Array.isArray(raw.travelQueue) ? raw.travelQueue : []).filter((l: unknown) => known(content.locations, l));

  const loadouts: Loadout[] = fresh.loadouts;
  (Array.isArray(raw.loadouts) ? raw.loadouts : []).slice(0, LOADOUT_COUNT).forEach((l: any, i: number) => {
    const out = loadouts[i]!;
    for (const slot of GEAR_SLOTS) {
      const item = isObj(l?.gear) ? l.gear[slot] : undefined;
      if (item === undefined) continue;
      if (known(content.items, item)) out.gear[slot as GearSlot] = item;
      else drop(`equipped item "${String(item)}"`);
    }
    for (let q = 0; q < QUICK_SLOT_COUNT; q++) {
      const item = Array.isArray(l?.quick) ? l.quick[q] : null;
      if (item == null) continue;
      if (known(content.items, item)) out.quick[q] = item;
      else drop(`quick-slot item "${String(item)}"`);
    }
  });

  const buffs = (Array.isArray(raw.buffs) ? raw.buffs : []).flatMap((b: any) => {
    if (!isObj(b) || !known(content.items, b.source) || !isNum(b.expiresAt)) {
      drop("buff");
      return [];
    }
    const modifiers: Record<string, number> = {};
    for (const [attr, v] of Object.entries(isObj(b.modifiers) ? b.modifiers : {})) {
      if (known(content.attributes, attr) && isNum(v)) modifiers[attr] = v;
    }
    return [{ source: b.source, modifiers, expiresAt: b.expiresAt }];
  });

  const flags: Record<string, true> = {};
  for (const f of Object.keys(isObj(raw.flags) ? raw.flags : {})) {
    if (known(content.flags, f)) flags[f] = true;
    else drop(`flag "${f}"`);
  }

  const upgrades: Record<string, true> = {};
  for (const u of Object.keys(isObj(raw.upgrades) ? raw.upgrades : {})) {
    if (known(content.upgrades, u)) upgrades[u] = true;
    else drop(`upgrade "${u}"`);
  }

  const STAGES = ["unprepared", "prepared", "growing", "ready"];
  const plots = fresh.plots;
  for (const [id, p] of Object.entries(isObj(raw.plots) ? raw.plots : {})) {
    if (!known(content.plots, id)) {
      drop(`plot "${id}"`);
      continue;
    }
    if (!isObj(p) || !STAGES.includes(p.stage)) continue;
    const kind = content.plots[id]!.kind;
    const cropOk = known(content.crops, p.crop) && content.crops[p.crop]!.kind === kind;
    const out = plots[id]!;
    if (p.stage === "growing" || p.stage === "ready") {
      if (!cropOk || !isNum(p.sownAt) || !isNum(p.readyAt)) {
        drop(`crop in plot "${id}"`);
      } else {
        Object.assign(out, { stage: p.stage, crop: p.crop, sownAt: p.sownAt, readyAt: p.readyAt });
      }
    } else {
      out.stage = p.stage;
    }
    const h = p.hand;
    if (isObj(h)) {
      if (content.plotKinds[kind]!.hiredHands && known(content.crops, h.crop) && content.crops[h.crop]!.kind === kind) {
        const step = h.step === "prepare" || h.step === "sow" || h.step === "harvest" ? h.step : null;
        const until = step && isNum(h.until) ? h.until : null;
        out.hand = { crop: h.crop, step: until === null ? null : step, startedAt: isNum(h.startedAt) ? h.startedAt : raw.tick, until, idle: h.idle === true };
        if (out.hand.step === "sow") {
          if (cropOk && p.stage === "prepared") out.crop = p.crop;
          else out.hand = { ...out.hand, step: null, until: null };
        }
      } else {
        drop(`hired hand on plot "${id}"`);
      }
    }
  }

  const npcs = fresh.npcs;
  for (const [id, n] of Object.entries(isObj(raw.npcs) ? raw.npcs : {})) {
    if (!known(content.npcs, id)) {
      drop(`NPC "${id}"`);
      continue;
    }
    if (!isObj(n)) continue;
    const options = new Set(content.npcs[id]!.nodes.flatMap((node) => node.options.map((o) => o.id)));
    const used = (Array.isArray(n.usedOptions) ? n.usedOptions : []).filter((o: unknown) => {
      if (typeof o === "string" && options.has(o)) return true;
      drop(`used dialogue option "${String(o)}" of NPC "${id}"`);
      return false;
    });
    npcs[id] = {
      met: n.met === true,
      rapport: isNum(n.rapport) ? Math.max(RAPPORT_MIN, Math.min(RAPPORT_MAX, Math.round(n.rapport))) : 0,
      usedOptions: [...new Set<string>(used)],
    };
  }

  const quests: GameState["quests"] = {};
  for (const [id, q] of Object.entries(isObj(raw.quests) ? raw.quests : {})) {
    const def = content.quests[id];
    if (!def) {
      drop(`quest "${id}"`);
      continue;
    }
    if (!isObj(q) || (q.status !== "active" && q.status !== "completed")) {
      drop(`quest "${id}" (unreadable)`);
      continue;
    }
    const n = def.objectives.length;
    const counts = Array.isArray(q.counts) ? q.counts : [];
    const seen = Array.isArray(q.visited) ? q.visited : [];
    if (counts.length !== n || seen.length !== n) drop(`progress of quest "${id}" for changed objectives`);
    quests[id] = {
      status: q.status,
      startedAt: isNum(q.startedAt) && q.startedAt >= 0 ? Math.min(Math.floor(q.startedAt), raw.tick) : 0,
      counts: def.objectives.map((o, i) => {
        const c = counts[i];
        return o.type === "action" && isNum(c) && c >= 0 ? Math.min(Math.floor(c), o.count) : 0;
      }),
      visited: def.objectives.map((o, i) => o.type === "visit" && seen[i] === true),
    };
  }

  const factions = fresh.factions;
  for (const [id, f] of Object.entries(isObj(raw.factions) ? raw.factions : {})) {
    const def = content.factions[id];
    if (!def) {
      drop(`faction "${id}"`);
      continue;
    }
    if (!isObj(f)) continue;
    let rank: number | null = isNum(f.rank) && f.rank >= 0 ? Math.floor(f.rank) : null;
    if (rank !== null && rank >= def.ranks.length) {
      rank = def.ranks.length - 1;
      drop(`rank of faction "${id}" above its highest rank`);
    }
    factions[id] = { reputation: isNum(f.reputation) && f.reputation > 0 ? Math.floor(f.reputation) : 0, rank };
  }

  const state: GameState = {
    version: SAVE_VERSION,
    tick: raw.tick,
    rng: [raw.rng[0], raw.rng[1], raw.rng[2], raw.rng[3]],
    characterName: typeof raw.characterName === "string" && raw.characterName ? raw.characterName : content.game.characterName,
    location,
    visited: [...new Set<string>(visited)].sort(),
    activeAction,
    travelQueue,
    subskills,
    inventory,
    coins: isNum(raw.coins) && raw.coins >= 0 ? Math.floor(raw.coins) : 0,
    loadouts,
    activeLoadout: isNum(raw.activeLoadout) && raw.activeLoadout >= 0 && raw.activeLoadout < LOADOUT_COUNT ? raw.activeLoadout : 0,
    buffs,
    flags,
    plots,
    upgrades,
    npcs,
    quests,
    factions,
  };
  // Hands beyond the capacity the built upgrades give are released, in plot id order.
  let capacity = handCapacity(state, content);
  for (const id of Object.keys(plots).sort()) {
    if (!plots[id]!.hand) continue;
    if (capacity > 0) capacity--;
    else {
      plots[id]!.hand = null;
      drop(`hired hand on plot "${id}" (over capacity)`);
    }
  }
  return { state, warnings };
}

export interface CatchUpSummary {
  /** Real milliseconds simulated (after the cap). */
  elapsedMs: number;
  ticks: number;
  xp: Record<string, number>;
  levels: { subskill: string; level: number }[];
  items: Record<string, number>;
  coins: number;
}

export function summarizeEvents(events: GameEvent[], ticks: number, elapsedMs: number): CatchUpSummary {
  const summary: CatchUpSummary = { elapsedMs, ticks, xp: {}, levels: [], items: {}, coins: 0 };
  for (const e of events) {
    if (e.type === "xpGained") summary.xp[e.subskill] = (summary.xp[e.subskill] ?? 0) + e.amount;
    else if (e.type === "levelUp") summary.levels.push({ subskill: e.subskill, level: e.level });
    else if (e.type === "itemGained") summary.items[e.item] = (summary.items[e.item] ?? 0) + e.count;
    else if (e.type === "coinsGained") summary.coins += e.amount;
  }
  return summary;
}

/** Simulates time away since `savedAt`, capped; a clock that went backwards simulates nothing. */
export function catchUp(state: GameState, content: Content, savedAt: number, now: number, capMs = OFFLINE_CAP_MS) {
  const elapsedMs = Math.min(Math.max(0, now - savedAt), capMs);
  const ticks = Math.floor(elapsedMs * TICKS_PER_MS);
  const result = advance(state, content, ticks);
  return { state: result.state, events: result.events, summary: summarizeEvents(result.events, ticks, elapsedMs) };
}

export type SessionStart =
  | { status: "new"; state: GameState }
  | { status: "loaded"; state: GameState; warnings: string[]; catchUp: CatchUpSummary | null }
  | { status: "broken"; state: GameState; reason: "corrupt" | "newer"; backupKey: string };

/**
 * Loads the save (or starts a new game) and runs offline catch-up. A broken save is copied
 * to a backup key and left in place; the caller must not autosave over it until the player
 * confirms starting a new game.
 */
export function startSession(storage: StorageLike, content: Content, now: number, seed: number): SessionStart {
  const raw = storage.getItem(SAVE_KEY);
  if (raw === null) return { status: "new", state: newGame(content, seed) };
  const parsed = parseSave(raw, content);
  if (parsed.status !== "loaded") {
    const backupKey = `${SAVE_KEY}.broken-${now}`;
    storage.setItem(backupKey, raw);
    return { status: "broken", state: newGame(content, seed), reason: parsed.status, backupKey };
  }
  for (const w of parsed.warnings) console.warn(`[save] ${w}`);
  const result = catchUp(parsed.state, content, parsed.savedAt, now);
  const catchUpSummary = result.summary.ticks > 0 ? result.summary : null;
  return { status: "loaded", state: result.state, warnings: parsed.warnings, catchUp: catchUpSummary };
}
