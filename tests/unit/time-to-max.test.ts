/**
 * Time to max level for the plot subskills (Farming, Gardening, Orcharding) with the shipped content.
 *
 * Each skill is timed from the moment it is unlocked, working a single plot with the natural action
 * chain: Prepare, Sow/Plant, Tend continuously until ripe, Harvest, repeat (perennial orchards skip
 * replanting). Upgrades are not built, planting stock comes from the starting seeds or the plot's own
 * harvests, and only the plot work counts (no walking, foraging or building). The table is printed;
 * the assertions only guard that max level is reachable and stays within a sane bound.
 */
import { describe, expect, test } from "bun:test";
import { scenarioContent } from "../harness/scenario.ts";
import { advance, dispatch, newGame } from "../../src/sim/engine.ts";
import type { GameState } from "../../src/sim/types.ts";

const content = scenarioContent("data");
const MAX_LEVEL = content.xp.thresholds.length;
/** Game time allowed per skill before the test gives up (12 hours at 1x). */
const CAP_TICKS = 12 * 3_600_000;

interface Chain {
  subskill: string;
  plot: string;
  crop: string;
  /** Unlocks the skill's plot and hands over the first planting stock. */
  setup(s: GameState): void;
}

const CHAINS: Chain[] = [
  { subskill: "herbalism.farming", plot: "farm.field_1", crop: "crop.wheat", setup: () => {} },
  {
    subskill: "herbalism.gardening", plot: "farm.garden_1", crop: "garden.sage",
    setup: (s) => { s.upgrades["farm.garden_plot_1"] = true; s.inventory["herb.sage"] = 1; },
  },
  {
    subskill: "herbalism.orcharding", plot: "farm.orchard_1", crop: "orchard.apple",
    setup: (s) => { s.upgrades["farm.orchard_1"] = true; s.inventory["sapling.apple"] = 1; },
  },
];

interface Result {
  subskill: string;
  /** Ticks from the start of the chain at which each level (1..max) was reached. */
  levelAt: number[];
  harvests: number;
  total: number;
}

function timeToMax(chain: Chain, seed = 1): Result {
  let s = structuredClone(newGame(content, seed));
  s.location = content.plots[chain.plot]!.location;
  if (!s.visited.includes(s.location)) s.visited.push(s.location);
  chain.setup(s);
  // Unlock the subskill the way the game would (unlocks are refreshed on dispatch).
  const r0 = dispatch(s, content, { type: "stopAction" });
  if (r0.ok) s = r0.state;
  const start = s.tick;
  const kind = content.plotKinds[content.plots[chain.plot]!.kind]!;
  const levelAt: number[] = [];
  let harvests = 0;

  while ((s.subskills[chain.subskill]?.level ?? 0) < MAX_LEVEL && s.tick - start < CAP_TICKS) {
    const stage = s.plots[chain.plot]!.stage;
    const action = { unprepared: kind.steps.prepare, prepared: kind.steps.sow, growing: kind.steps.tend, ready: kind.steps.harvest }[stage];
    const r = dispatch(s, content, stage === "prepared"
      ? { type: "startAction", action, plot: chain.plot, crop: chain.crop }
      : { type: "startAction", action, plot: chain.plot });
    if (!r.ok) throw new Error(`${chain.subskill}: ${action} rejected (${r.rejection.code}) at tick ${s.tick}`);
    s = r.state;
    if (stage === "ready") harvests++;
    // Run the step until it stops on its own (one-shot steps finish; Tend stops when the crop ripens).
    while (s.activeAction) {
      s = advance(s, content, s.activeAction.startedAt + s.activeAction.duration - s.tick).state;
      const level = s.subskills[chain.subskill]?.level ?? 0;
      while (levelAt.length < level) levelAt.push(s.tick - start);
      if (level >= MAX_LEVEL) break;
    }
  }
  return { subskill: chain.subskill, levelAt, harvests, total: s.tick - start };
}

const clock = (ticks: number) => {
  const m = Math.round(ticks / 60_000);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};

describe("time to max level (shipped content, 1x speed)", () => {
  const results = CHAINS.map((c) => timeToMax(c));

  test("prints the time each plot subskill takes to reach max level", () => {
    const rows = results.map((r) =>
      `${content.subskills[r.subskill]!.name.padEnd(11)} ${clock(r.total).padStart(8)}  harvests ${String(r.harvests).padStart(2)}  levels: ${r.levelAt.map((t, i) => `${i + 1}@${clock(t)}`).join(" ")}`);
    console.log(`\nTime to level ${MAX_LEVEL} working one plot:\n${rows.join("\n")}`);
    for (const r of results) expect(r.levelAt.length).toBe(MAX_LEVEL);
  });

  for (const chain of CHAINS) {
    test(`${chain.subskill} reaches level ${MAX_LEVEL} within ${CAP_TICKS / 3_600_000} hours`, () => {
      const r = results.find((x) => x.subskill === chain.subskill)!;
      expect(r.levelAt.length).toBe(MAX_LEVEL);
      expect(r.total).toBeLessThanOrEqual(CAP_TICKS);
    });
  }
});
