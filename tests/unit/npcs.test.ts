import { describe, expect, test } from "bun:test";
import { affinityTier, npcAffinity } from "../../src/sim/affinity.ts";
import { dispatch, newGame } from "../../src/sim/engine.ts";
import { npcPresentAt, presentNpcs } from "../../src/sim/npcs.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { requirementLabels } from "../../src/text/conditions.ts";
import { createText } from "../../src/text/text.ts";
import { fixtureContent } from "../helpers/content.ts";
import { eventsOf } from "../helpers/sim.ts";

const content = fixtureContent();
const text = createText(content, { onMissing: (w) => { throw new Error(`missing ${w}`); } });

function stateWith(edit: (s: GameState) => void): GameState {
  const s = newGame(content, 1);
  edit(s);
  return s;
}

describe("npcs: definition and presence", () => {
  test("an NPC loaded from data has its name and base affinity", () => {
    expect(content.npcs["fx.elder"]).toMatchObject({ name: "The Elder", baseAffinity: 40 });
  });

  test("an NPC listed without a presence condition is present", () => {
    const s = stateWith((x) => void (x.location = "grove"));
    expect(npcPresentAt(s, content, "fx.hermit", "grove")).toBe(true);
    expect(presentNpcs(s, content).map((p) => p.npc)).toEqual(["fx.hermit"]);
  });

  test("an unmet presence condition keeps the NPC away; one NPC can be listed by several locations", () => {
    expect(npcPresentAt(newGame(content, 1), content, "fx.hermit", "glade")).toBe(false);
    expect(npcPresentAt(stateWith((x) => void (x.flags.met_hermit = true)), content, "fx.hermit", "glade")).toBe(true);
    expect(npcPresentAt(newGame(content, 1), content, "fx.hermit", "field")).toBe(false);
  });
});

describe("npcs: talk condition", () => {
  test("a present NPC whose talk condition fails is reported locked, with its requirements", () => {
    const s = stateWith((x) => {
      x.location = "grove";
      x.subskills["herbalism.gathering"]!.level = 1;
    });
    const [hermit] = presentNpcs(s, content);
    expect(hermit!.locked).toBe(true);
    expect(requirementLabels(hermit!.requirements, text)).toEqual([{ label: "Gathering level 2", met: false }]);
  });
});

describe("npcs: met status", () => {
  test("the first conversation marks the NPC met and emits one event; the second emits none", () => {
    let s = newGame(content, 1);
    const first = runAllWithEvents(s, { type: "openConversation", npc: "fx.elder" });
    expect(eventsOf(first.events, "npcMet")).toEqual([expect.objectContaining({ npc: "fx.elder" })]);
    s = first.state;
    expect(s.npcs["fx.elder"]!.met).toBe(true);
    const again = runAllWithEvents(s, { type: "openConversation", npc: "fx.elder" });
    expect(eventsOf(again.events, "npcMet")).toEqual([]);
  });

  test("a subskill unlocked by a met leaf unlocks on that command", () => {
    const r = runAllWithEvents(newGame(content, 1), { type: "openConversation", npc: "fx.elder" });
    expect(r.state.subskills["rhetoric.persuasion"]!.unlocked).toBe(true);
    expect(eventsOf(r.events, "subskillUnlocked").map((e) => e.subskill)).toEqual(["rhetoric.persuasion"]);
  });
});

describe("npcs: rapport and affinity", () => {
  test("rapport is clamped to 50 and the event reports the change applied", () => {
    // flatter adds rapport +5 on top of 47.
    const s = stateWith((x) => void (x.npcs["fx.elder"]!.rapport = 47));
    const r = runAllWithEvents(s, { type: "chooseOption", npc: "fx.elder", node: "hello", option: "flatter" });
    expect(r.state.npcs["fx.elder"]!.rapport).toBe(50);
    expect(eventsOf(r.events, "rapportChanged")).toEqual([expect.objectContaining({ npc: "fx.elder", amount: 3 })]);
  });

  test("affinity = base + rapport + 2 × (Charisma − 5) + npc_affinity", () => {
    // base 40, rapport 10, Charisma 7 (+4), npc_affinity 5 → 59, Neutral.
    const s = stateWith((x) => {
      x.npcs["fx.elder"]!.rapport = 10;
      x.buffs.push({ source: "herb.berry", modifiers: { charisma: 2, npc_affinity: 5 }, expiresAt: 1_000_000 });
    });
    expect(npcAffinity(s, content, "fx.elder")).toBe(59);
    expect(affinityTier(59)).toBe("neutral");
  });

  test("affinity is clamped to 0–100", () => {
    const high = stateWith((x) => {
      x.npcs["fx.elder"]!.rapport = 50;
      x.buffs.push({ source: "herb.berry", modifiers: { npc_affinity: 22 }, expiresAt: 1_000_000 });
    });
    expect(npcAffinity(high, content, "fx.elder")).toBe(100); // 40 + 50 + 22 = 112
    expect(affinityTier(100)).toBe("devoted");
    const low = stateWith((x) => void (x.npcs["fx.hermit"]!.rapport = -50));
    expect(npcAffinity(low, content, "fx.hermit")).toBe(0);
  });

  test("tiers", () => {
    expect([0, 19, 20, 39, 40, 59, 60, 79, 80].map(affinityTier)).toEqual(["wary", "wary", "cool", "cool", "neutral", "neutral", "friendly", "friendly", "devoted"]);
  });
});

describe("npcs: query", () => {
  test("people at the start: present, unlocked, not met, with affinity and tier", () => {
    expect(presentNpcs(newGame(content, 1), content)).toEqual([
      { npc: "fx.elder", met: false, affinity: 40, tier: "neutral", locked: false, requirements: [] },
    ]);
  });
});

function runAllWithEvents(state: GameState, cmd: Command) {
  const r = dispatch(state, content, cmd);
  if (!r.ok) throw new Error(`rejected: ${r.rejection.code}`);
  return r;
}
