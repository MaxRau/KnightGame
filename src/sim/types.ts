/** Game state, commands and events of the simulation core. Plain serialisable data only. */
import type { GearSlot } from "../content/schema.ts";
import type { LeafResult } from "./conditions.ts";
import type { RngState } from "./rng.ts";

export const SAVE_VERSION = 5;
export const QUICK_SLOT_COUNT = 3;
export const LOADOUT_COUNT = 3;

export interface SubskillState {
  xp: number;
  level: number;
  unlocked: boolean;
}

export interface Loadout {
  gear: Partial<Record<GearSlot, string>>;
  /** Consumable quick slots; null when empty. */
  quick: (string | null)[];
}

/** What a targeted action works on: a plot, and for sowing the crop (see specs/actions). */
export interface ActionTarget {
  plot: string;
  crop?: string;
}

export type ActiveAction =
  | { kind: "action"; id: string; startedAt: number; duration: number; target?: ActionTarget }
  | { kind: "move"; to: string; startedAt: number; duration: number };

export type PlotStage = "unprepared" | "prepared" | "growing" | "ready";

/** A hired hand working one field (see specs/hired-hands). */
export interface HandState {
  crop: string;
  /** The step in progress, or null while waiting (growing crop, or no seeds). */
  step: "prepare" | "sow" | "harvest" | null;
  startedAt: number;
  /** Tick the current step completes; null while waiting. */
  until: number | null;
  /** True once a hand-idle event was emitted for the current wait for seeds. */
  idle: boolean;
}

export interface PlotState {
  stage: PlotStage;
  crop: string | null;
  sownAt: number | null;
  readyAt: number | null;
  hand: HandState | null;
}

/** What the player has done with one NPC (see specs/npcs). */
export interface NpcState {
  met: boolean;
  /** -50..50, changed only by effects. */
  rapport: number;
  /** Once-only dialogue options already chosen. */
  usedOptions: string[];
}

/**
 * A started quest (see specs/quests). Not started means no entry; locked, available and ready
 * are derived. `counts` and `visited` are indexed by objective (unused entries stay 0/false).
 */
export interface QuestState {
  status: "active" | "completed";
  startedAt: number;
  counts: number[];
  visited: boolean[];
}

/** Standing with one faction (see specs/factions). */
export interface FactionState {
  /** Never below 0; kept whether or not the player is a member. */
  reputation: number;
  /** Index into the faction's ranks; null while not a member. */
  rank: number | null;
}

export interface Buff {
  /** The consumable item that applied the buff (buffs refresh per source). */
  source: string;
  modifiers: Record<string, number>;
  expiresAt: number;
}

export interface GameState {
  version: number;
  tick: number;
  rng: RngState;
  characterName: string;
  location: string;
  visited: string[];
  activeAction: ActiveAction | null;
  /** Remaining fast-travel hops after the current move. */
  travelQueue: string[];
  subskills: Record<string, SubskillState>;
  inventory: Record<string, number>;
  coins: number;
  loadouts: Loadout[];
  activeLoadout: number;
  buffs: Buff[];
  flags: Record<string, true>;
  /** Every plot in content, keyed by id. */
  plots: Record<string, PlotState>;
  /** Built upgrades. */
  upgrades: Record<string, true>;
  /** Every NPC in content, keyed by id. */
  npcs: Record<string, NpcState>;
  /** Started quests only. */
  quests: Record<string, QuestState>;
  /** Every faction in content, keyed by id. */
  factions: Record<string, FactionState>;
}

/** Slot references accepted by equip/unequip: a gear slot or a quick slot (0-based). */
export type SlotRef = { gear: GearSlot } | { quick: number };

export type Command =
  | { type: "startAction"; action: string; plot?: string; crop?: string }
  | { type: "assignHand"; plot: string; crop: string }
  | { type: "releaseHand"; plot: string }
  | { type: "stopAction" }
  | { type: "move"; to: string }
  | { type: "fastTravel"; to: string }
  | { type: "equip"; slot: SlotRef; item: string }
  | { type: "unequip"; slot: SlotRef }
  | { type: "switchLoadout"; index: number }
  | { type: "useItem"; item: string }
  | { type: "useQuickSlot"; index: number }
  | { type: "deleteItem"; item: string; count: number }
  | { type: "openConversation"; npc: string }
  | { type: "chooseOption"; npc: string; node: string; option: string }
  | { type: "abandonQuest"; quest: string };

export type RejectCode =
  | "unknown"
  | "notHere"
  | "locked"
  | "noExit"
  | "notVisited"
  | "alreadyHere"
  | "noRoute"
  | "wrongSlot"
  | "notOwned"
  | "slotLocked"
  | "loadoutLocked"
  | "notConsumable"
  | "quickSlotEmpty"
  | "invalidCount"
  | "exceedsFree"
  | "notActive"
  | "needsTarget"
  | "noPlot"
  | "wrongStage"
  | "noSeeds"
  | "wrongCrop"
  | "noHandsHere"
  | "handBusy"
  | "noFreeHands"
  | "noHand"
  | "npcNotHere"
  | "npcLocked"
  | "noOption"
  | "optionLocked"
  | "questNotActive";

export interface Rejection {
  code: RejectCode;
  /** For "locked": every leaf with its met/unmet status. */
  requirements?: LeafResult[];
  /** For "exceedsFree": how many could be removed. */
  free?: number;
}

export type StopReason = "locked" | "routeBlocked" | "done";

export type GameEventBody =
  | { type: "itemGained"; item: string; count: number }
  | { type: "coinsGained"; amount: number }
  | { type: "xpGained"; subskill: string; amount: number }
  | { type: "levelUp"; subskill: string; level: number }
  | { type: "subskillUnlocked"; subskill: string }
  | { type: "actionCompleted"; action: string; success: boolean }
  | { type: "actionFailed"; action: string }
  | { type: "actionStopped"; action?: string; to?: string; plot?: string; reason: StopReason }
  | { type: "cropSown"; plot: string; crop: string }
  | { type: "cropReady"; plot: string; crop: string }
  | { type: "plotCleared"; plot: string; crop: string }
  | { type: "tithePaid"; plot: string; taken: Record<string, number>; kept: Record<string, number> }
  | { type: "upgradeBuilt"; upgrade: string }
  | { type: "handIdle"; plot: string; crop: string }
  | { type: "locationEntered"; location: string }
  | { type: "buffApplied"; source: string; expiresAt: number }
  | { type: "buffExpired"; source: string }
  | { type: "itemUsed"; item: string }
  | { type: "itemDeleted"; item: string; count: number }
  | { type: "flagSet"; flag: string }
  | { type: "npcMet"; npc: string }
  | { type: "rapportChanged"; npc: string; amount: number }
  | { type: "itemTaken"; npc: string; item: string; count: number }
  | { type: "coinsPaid"; npc: string; amount: number }
  | { type: "questStarted"; quest: string }
  | { type: "questObjectiveMet"; quest: string; objective: number }
  | { type: "questReady"; quest: string }
  | { type: "questCompleted"; quest: string }
  | { type: "questAbandoned"; quest: string }
  | { type: "reputationChanged"; faction: string; amount: number }
  | { type: "factionJoined"; faction: string; rank: string }
  | { type: "rankAdvanced"; faction: string; rank: string }
  | { type: "loadoutSwitched"; index: number; missing: SlotRef[] };

export type GameEvent = { tick: number } & GameEventBody;

/** Where a conversation continues after a dialogue command: a node id, or null when it ends. */
export interface DialogueReply {
  npc: string;
  node: string | null;
}

export type DispatchResult =
  | { ok: true; state: GameState; events: GameEvent[]; reply?: DialogueReply }
  | { ok: false; state: GameState; events: []; rejection: Rejection };

export interface AdvanceResult {
  state: GameState;
  events: GameEvent[];
}
