/**
 * Conversations (see specs/dialogue): greetings, which options are shown and unlocked, and the
 * effects of choosing one. The open conversation's position is UI state; every choice is a
 * command validated here.
 */
import type { Content } from "../content/loader.ts";
import type { DialogueEffect, DialogueOptionDef } from "../content/schema.ts";
import { evaluateCondition, type LeafResult } from "./conditions.ts";
import { addCoins, addItem, freeCount, removeItem } from "./inventory.ts";
import { changeRapport, emptyNpc, meet, npcPresentAt, talkAvailability } from "./npcs.ts";
import { advanceRank, changeReputation, joinFaction, joinStep, promotionStep } from "./factions.ts";
import { questLeafHolds, startQuest, turnInNpc } from "./quests.ts";
import { emit, gainXp, setFlag, unlockSubskill, type Ctx } from "./skills.ts";
import type { GameState, Rejection } from "./types.ts";

/** The node a conversation opens at: the first greeting whose condition holds now. */
export function greetingNode(state: GameState, content: Content, npc: string): string | null {
  const def = content.npcs[npc];
  if (!def) return null;
  return def.greetings.find((g) => evaluateCondition(g.condition, state, content).met)?.node ?? null;
}

/**
 * Requirements the game adds for an option's effects: free items to hand over, coins to pay,
 * the quest state that starting (available) or turning in (ready) needs, and what joining or
 * the next promotion needs. `blocked` is set when an effect can't apply at all (already a
 * member, already at the top rank).
 */
function costLeaves(state: GameState, content: Content, effects: readonly DialogueEffect[]): { leaves: LeafResult[]; blocked: boolean } {
  const items = new Map<string, number>();
  let coins = 0;
  let blocked = false;
  const gates: LeafResult[] = [];
  for (const eff of effects) {
    if (eff.type === "takeItem") items.set(eff.item, (items.get(eff.item) ?? 0) + eff.count);
    else if (eff.type === "payCoins") coins += eff.amount;
    else if (eff.type === "startQuest" || eff.type === "turnInQuest") {
      const status = eff.type === "startQuest" ? "available" : "ready";
      gates.push({ leaf: { quest: eff.quest, status }, met: questLeafHolds(state, content, eff.quest, status) });
    } else if (eff.type === "joinFaction" || eff.type === "advanceRank") {
      const step = eff.type === "joinFaction" ? joinStep(state, content, eff.faction) : promotionStep(state, content, eff.faction);
      if (!step) blocked = true;
      else {
        gates.push(...step.requirements);
        if (!step.allowed) blocked ||= step.requirements.every((r) => r.met); // e.g. an any-group that fails
      }
    }
  }
  const out: LeafResult[] = [...gates, ...[...items].map(([item, count]) => ({ leaf: { item, count }, met: freeCount(state, item) >= count }))];
  if (coins > 0) out.push({ leaf: { coins }, met: state.coins >= coins });
  return { leaves: out, blocked };
}

export interface OptionView {
  id: string;
  locked: boolean;
  /** The option's condition leaves, then its cost leaves. */
  requirements: LeafResult[];
  /** The node it leads to; null ends the conversation. */
  next: string | null;
}

/** Whether an option is shown at all: hidden-and-unmet and used once-only options are omitted. */
function optionState(state: GameState, content: Content, npc: string, opt: DialogueOptionDef): OptionView | null {
  if (opt.once && state.npcs[npc]?.usedOptions.includes(opt.id)) return null;
  const cond = evaluateCondition(opt.condition, state, content);
  if (opt.hidden && !cond.met) return null;
  const costs = costLeaves(state, content, opt.effects);
  const requirements = [...cond.leaves, ...costs.leaves];
  return { id: opt.id, locked: !cond.met || costs.blocked || !costs.leaves.every((r) => r.met), requirements, next: opt.next ?? null };
}

export interface NodeView {
  npc: string;
  node: string;
  options: OptionView[];
}

/** The visible options of a node, in content order; null for an unknown node. */
export function nodeView(state: GameState, content: Content, npc: string, node: string): NodeView | null {
  const def = content.npcNodes[npc]?.[node];
  if (!def) return null;
  const options = def.options.map((o) => optionState(state, content, npc, o)).filter((o): o is OptionView => o !== null);
  return { npc, node, options };
}

function talkRejection(state: GameState, content: Content, npc: string): Rejection | null {
  if (!content.npcs[npc]) return { code: "unknown" };
  if (!npcPresentAt(state, content, npc, state.location)) return { code: "npcNotHere" };
  const talk = talkAvailability(state, content, npc);
  if (talk.locked) return { code: "npcLocked", requirements: talk.requirements };
  return null;
}

/** Opens a conversation: marks the NPC met and replies with the greeting node. */
export function openConversation(ctx: Ctx, npc: string): Rejection | null {
  const rejection = talkRejection(ctx.state, ctx.content, npc);
  if (rejection) return rejection;
  // The greeting is chosen before met is set, so "met" greetings mean "met before".
  const node = greetingNode(ctx.state, ctx.content, npc);
  meet(ctx, npc);
  ctx.reply = { npc, node };
  return null;
}

/** Turns in a ready quest: delivered items are handed over, then rewards apply in order. */
function turnIn(ctx: Ctx, quest: string): void {
  const def = ctx.content.quests[quest]!;
  const npc = turnInNpc(ctx.content, quest);
  for (const obj of def.objectives) {
    if (obj.type !== "item" || !obj.deliver) continue;
    removeItem(ctx.state, obj.item, obj.count);
    emit(ctx, { type: "itemTaken", npc, item: obj.item, count: obj.count });
  }
  for (const reward of def.rewards) applyEffect(ctx, npc, reward);
  ctx.state.quests[quest]!.status = "completed";
  emit(ctx, { type: "questCompleted", quest });
}

/** Applies one dialogue effect or quest reward; `npc` is the speaker. */
export function applyEffect(ctx: Ctx, npc: string, eff: DialogueEffect): void {
  switch (eff.type) {
    case "setFlag": setFlag(ctx, eff.flag); break;
    case "giveItem": addItem(ctx, eff.item, eff.count); break;
    case "takeItem":
      removeItem(ctx.state, eff.item, eff.count);
      emit(ctx, { type: "itemTaken", npc, item: eff.item, count: eff.count });
      break;
    case "gainCoins": addCoins(ctx, eff.amount); break;
    case "payCoins":
      ctx.state.coins -= eff.amount;
      emit(ctx, { type: "coinsPaid", npc, amount: eff.amount });
      break;
    case "rapport": changeRapport(ctx, eff.npc ?? npc, eff.amount); break;
    case "xp": gainXp(ctx, eff.subskill, eff.amount); break;
    case "unlockSubskill": unlockSubskill(ctx, eff.subskill); break;
    case "startQuest": startQuest(ctx, eff.quest); break;
    case "turnInQuest": turnIn(ctx, eff.quest); break;
    case "reputation": changeReputation(ctx, eff.faction, eff.amount); break;
    case "joinFaction": joinFaction(ctx, eff.faction); break;
    case "advanceRank": advanceRank(ctx, eff.faction); break;
  }
}

/** Chooses an option: validates it, records once-only use, applies its effects in order. */
export function chooseOption(ctx: Ctx, npc: string, node: string, option: string): Rejection | null {
  const { state, content } = ctx;
  const rejection = talkRejection(state, content, npc);
  if (rejection) return rejection;
  const def = content.npcNodes[npc]?.[node]?.options.find((o) => o.id === option);
  const view = def && optionState(state, content, npc, def);
  if (!def || !view) return { code: "noOption" };
  if (view.locked) return { code: "optionLocked", requirements: view.requirements };
  if (def.once) (state.npcs[npc] ??= emptyNpc()).usedOptions.push(option);
  for (const eff of def.effects) applyEffect(ctx, npc, eff);
  ctx.reply = { npc, node: view.next };
  return null;
}
