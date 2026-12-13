import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { join } from "node:path";
import { formatFailure, parseScenario, runScenario } from "../harness/scenario.ts";

const DIR = join(import.meta.dir, "../test_data");

async function load(pattern: string) {
  const out: { file: string; json: unknown }[] = [];
  for await (const file of new Glob(pattern).scan({ cwd: DIR })) out.push({ file, json: await Bun.file(join(DIR, file)).json() });
  return out.sort((a, b) => a.file.localeCompare(b.file));
}

const passing = await load("*.json");
const failing = await load("failing/*.json");

describe("scenarios", () => {
  test("at least one scenario exists", () => expect(passing.length).toBeGreaterThan(0));

  for (const { file, json } of passing) {
    test(file, () => {
      const scenario = parseScenario(json);
      const t0 = performance.now();
      const result = runScenario(scenario);
      if (!result.ok) throw new Error(`${file}: ${formatFailure(result.failure!)}`);
      expect(performance.now() - t0).toBeLessThan(5000);
    });
  }
});

describe("harness self-tests (scenarios that must fail)", () => {
  for (const { file, json } of failing) {
    test(file, () => {
      const scenario = parseScenario(json);
      const result = runScenario(scenario);
      expect(result.ok).toBe(false);
      expect(result.failure?.step).toBe(scenario.expectFailure!.step);
      expect(result.failure?.message).toContain(scenario.expectFailure!.messageIncludes);
    });
  }

  test("failures report unmet labels and the tick", () => {
    const result = runScenario(parseScenario(failing.find((f) => f.file.includes("unreachable"))!.json));
    expect(result.failure?.unmet).toEqual(["Tracking level 1"]);
    expect(result.failure?.tick).toBe(50000);
    const rejected = runScenario(parseScenario(failing.find((f) => f.file.includes("rejected"))!.json));
    expect(rejected.failure?.unmet).toEqual(["Gathering level 1"]);
  });

  test("invalid scenario files are rejected by the schema", () => {
    expect(() => parseScenario({ seed: 1, steps: [{ advanceUntil: { visited: "x" } }] })).toThrow();
    expect(() => parseScenario({ seed: 1, steps: [{ do: { type: "teleport" } }] })).toThrow();
  });
});

describe("multi-seed robustness", () => {
  for (const { file, json } of passing) {
    test(`${file} passes for 5 seeds`, () => {
      const scenario = parseScenario(json);
      for (const seed of [2, 3, 4, 5, 6]) {
        const r = runScenario(scenario, undefined, seed);
        if (!r.ok) throw new Error(`seed ${seed}: ${formatFailure(r.failure!)}`);
      }
    });
  }
});
