import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { join } from "node:path";
import en from "../../data/text/en.json";
import { createText, type TextKey } from "../../src/text/text.ts";
import { ROOT, fixtureContent } from "../helpers/content.ts";

const content = fixtureContent();

function collect() {
  const missing: string[] = [];
  return { missing, text: createText(content, { onMissing: (w) => missing.push(w) }) };
}

describe("game-text: catalog", () => {
  test("fills named placeholders", () => {
    const { text, missing } = collect();
    expect(text.t("event.levelUp", { subskill: "Gathering", level: 3 })).toBe("Gathering reached level 3");
    expect(missing).toEqual([]);
  });

  test("missing key renders the neutral placeholder, never the key", () => {
    const { text, missing } = collect();
    const out = text.t("no.such.key" as TextKey);
    expect(out).toBe("…");
    expect(out).not.toContain("no.such.key");
    expect(missing).toEqual(['catalog key "no.such.key"']);
  });

  test("missing param renders the placeholder and is reported", () => {
    const { text, missing } = collect();
    expect(text.t("event.levelUp", { subskill: "Gathering" })).toBe("Gathering reached level …");
    expect(missing).toHaveLength(1);
  });

  test("default missing handler logs a console error", () => {
    const text = createText(content);
    const original = console.error;
    const logged: unknown[] = [];
    console.error = (...args: unknown[]) => logged.push(args);
    try {
      text.t("nope" as TextKey);
    } finally {
      console.error = original;
    }
    expect(logged).toHaveLength(1);
  });

  test("rewording a template changes output with no code change", () => {
    const reworded = { ...content, text: { ...content.text, "event.levelUp": "Your {subskill} is now level {level}" } };
    expect(createText(reworded).t("event.levelUp", { subskill: "Gathering", level: 2 })).toBe("Your Gathering is now level 2");
  });

  test("every catalog key used in src/ exists in the catalog", async () => {
    const used = new Set<string>();
    const keyPattern = /\bt\(\s*"([^"]+)"/g;
    for await (const rel of new Glob("src/**/*.{ts,tsx}").scan({ cwd: ROOT })) {
      const source = await Bun.file(join(ROOT, rel)).text();
      for (const m of source.matchAll(keyPattern)) used.add(m[1]!);
    }
    const missing = [...used].filter((k) => !(k in en));
    expect(missing).toEqual([]);
    expect(used.size).toBeGreaterThan(0);
  });
});

describe("game-text: content text", () => {
  test("names and descriptions come from display fields", () => {
    const { text, missing } = collect();
    expect(text.name("attribute", "consumable_slots")).toBe("Consumable Slots");
    expect(text.name("flag", "met_hermit")).toBe("Met the hermit");
    expect(text.describe("item", "stick")).toBe("A sturdy stick.");
    expect(text.latinName("skill", "silvestria")).toBe("Silvestria");
    expect(text.rewardLabel("herbalism.gathering", 3)).toBe("+1 Dexterity");
    expect(text.buffLabel("herb.berry")).toBe("Berry Sharpness");
    expect(missing).toEqual([]);
  });

  test("unknown content id renders the placeholder, not the id", () => {
    const { text, missing } = collect();
    expect(text.name("item", "ghost.item")).toBe("…");
    expect(missing).toHaveLength(1);
  });

  test("enum values have catalog labels", () => {
    const { text, missing } = collect();
    expect(text.t("rarity.uncommon")).toBe("Uncommon");
    expect(text.t("itemType.material")).toBe("Material");
    expect(text.t("slot.lumber_axe")).toBe("Lumber Axe");
    expect(missing).toEqual([]);
  });
});
