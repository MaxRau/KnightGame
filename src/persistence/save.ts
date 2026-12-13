/**
 * Save format, versioning/migration, sanitising against current content, and offline
 * catch-up (see specs/persistence). Pure: storage and clock are passed in.
 */
import type { Content } from "../content/loader.ts";
import { GEAR_SLOTS, type GearSlot } from "../content/schema.ts";
import { advance, newGame } from "../sim/engine.ts";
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
export const MIGRATIONS: Record<number, (state: any) => any> = {};

export function serializeSave(state: GameState, savedAt: number): string {
  const file: SaveFile = { saveVersion: SAVE_VERSION, savedAt, state };
  return JSON.stringify(file);
}

export type ParseResult =
  | { status: "loaded"; state: GameState; savedAt: number; warnings: string[] }
  | { status: "corrupt"; error: string }
  | { status: "newer"; saveVersion: number };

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
    state = migrate(state);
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
    if (a.kind === "action" && known(content.actions, a.id)) activeAction = { kind: "action", id: a.id, startedAt: a.startedAt, duration: a.duration };
    else if (a.kind === "move" && known(content.locations, a.to)) activeAction = { kind: "move", to: a.to, startedAt: a.startedAt, duration: a.duration };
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
  };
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
