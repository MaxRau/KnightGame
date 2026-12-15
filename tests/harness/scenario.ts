/**
 * Scenario files (tests/test_data/*.json): a seed plus ordered steps run headless against
 * the simulation core. See specs/test-harness.
 */
import { z } from "zod";
import type { Condition } from "../../src/content/condition.ts";
import { loadContent, type Content } from "../../src/content/loader.ts";
import { readContentDirs } from "../../src/content/readDirs.ts";
import { conditionSchema, GEAR_SLOTS } from "../../src/content/schema.ts";
import { evaluateCondition } from "../../src/sim/conditions.ts";
import { advance, advanceUntil, dispatch, newGame } from "../../src/sim/engine.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { requirementLabels } from "../../src/text/conditions.ts";
import { createText } from "../../src/text/text.ts";
import { DATA_DIR, FIXTURE_DIR } from "../helpers/content.ts";

const slotRef = z.union([z.strictObject({ gear: z.enum(GEAR_SLOTS) }), z.strictObject({ quick: z.number().int().min(0) })]);

export const commandSchema: z.ZodType<Command> = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("startAction"), action: z.string(), plot: z.string().optional(), crop: z.string().optional() }),
  z.strictObject({ type: z.literal("assignHand"), plot: z.string(), crop: z.string() }),
  z.strictObject({ type: z.literal("releaseHand"), plot: z.string() }),
  z.strictObject({ type: z.literal("stopAction") }),
  z.strictObject({ type: z.literal("move"), to: z.string() }),
  z.strictObject({ type: z.literal("fastTravel"), to: z.string() }),
  z.strictObject({ type: z.literal("equip"), slot: slotRef, item: z.string() }),
  z.strictObject({ type: z.literal("unequip"), slot: slotRef }),
  z.strictObject({ type: z.literal("switchLoadout"), index: z.number().int() }),
  z.strictObject({ type: z.literal("useItem"), item: z.string() }),
  z.strictObject({ type: z.literal("useQuickSlot"), index: z.number().int() }),
  z.strictObject({ type: z.literal("deleteItem"), item: z.string(), count: z.number().int() }),
  z.strictObject({ type: z.literal("openConversation"), npc: z.string() }),
  z.strictObject({ type: z.literal("chooseOption"), npc: z.string(), node: z.string(), option: z.string() }),
  z.strictObject({ type: z.literal("abandonQuest"), quest: z.string() }),
]);

export const stepSchema = z.union([
  z.strictObject({ do: commandSchema, expectRejected: z.boolean().optional() }),
  z.strictObject({ advanceTicks: z.number().int().nonnegative() }),
  z.strictObject({ advanceUntil: conditionSchema, maxTicks: z.number().int().positive() }),
  z.strictObject({ expect: conditionSchema }),
]);

export const scenarioSchema = z.strictObject({
  description: z.string().optional(),
  seed: z.number().int(),
  /** "data" (default): shipped content. "fixture": data/ layered with tests/fixtures/data. */
  content: z.enum(["data", "fixture"]).default("data"),
  steps: z.array(stepSchema).min(1),
  /** For harness self-tests: the scenario must fail at this step with this message fragment. */
  expectFailure: z.strictObject({ step: z.number().int(), messageIncludes: z.string() }).optional(),
});

export type Scenario = z.infer<typeof scenarioSchema>;
export type Step = z.infer<typeof stepSchema>;

export interface ScenarioFailure {
  step: number;
  tick: number;
  message: string;
  unmet: string[];
}

export interface ScenarioResult {
  ok: boolean;
  state: GameState;
  failure?: ScenarioFailure;
}

const contentCache = new Map<string, Content>();
export function scenarioContent(set: Scenario["content"]): Content {
  let c = contentCache.get(set);
  if (!c) {
    c = loadContent(readContentDirs(set === "fixture" ? [DATA_DIR, FIXTURE_DIR] : [DATA_DIR]));
    contentCache.set(set, c);
  }
  return c;
}

export function parseScenario(json: unknown): Scenario {
  return scenarioSchema.parse(json);
}

export function runScenario(scenario: Scenario, content = scenarioContent(scenario.content), seedOverride?: number): ScenarioResult {
  const text = createText(content);
  let state = newGame(content, seedOverride ?? scenario.seed);
  const unmetLabels = (cond: Condition) =>
    requirementLabels(evaluateCondition(cond, state, content).leaves, text).filter((r) => !r.met).map((r) => r.label);
  const fail = (step: number, message: string, unmet: string[] = []): ScenarioResult => ({
    ok: false,
    state,
    failure: { step, tick: state.tick, message, unmet },
  });

  for (const [i, step] of scenario.steps.entries()) {
    if ("do" in step) {
      const r = dispatch(state, content, step.do);
      if (r.ok && step.expectRejected) return fail(i, `command ${step.do.type} was expected to be rejected but succeeded`);
      if (!r.ok && !step.expectRejected) {
        const unmet = requirementLabels(r.rejection.requirements ?? [], text).filter((x) => !x.met).map((x) => x.label);
        return fail(i, `command ${step.do.type} rejected: ${r.rejection.code}`, unmet);
      }
      state = r.state;
    } else if ("advanceTicks" in step) {
      state = advance(state, content, step.advanceTicks).state;
    } else if ("advanceUntil" in step) {
      const r = advanceUntil(state, content, step.advanceUntil, step.maxTicks);
      state = r.state;
      if (!r.met) return fail(i, `condition not reached within ${step.maxTicks} ticks`, unmetLabels(step.advanceUntil));
    } else {
      if (!evaluateCondition(step.expect, state, content).met) return fail(i, "expectation not met", unmetLabels(step.expect));
    }
  }
  return { ok: true, state };
}

export function formatFailure(f: ScenarioFailure): string {
  return `step ${f.step} at tick ${f.tick}: ${f.message}${f.unmet.length ? ` (unmet: ${f.unmet.join("; ")})` : ""}`;
}
