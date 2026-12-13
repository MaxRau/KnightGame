import { describe, expect, test } from "bun:test";
import { ContentError, loadContent, type RawFile } from "../../src/content/loader.ts";
import { dataFiles, editFile, fixtureFiles } from "../helpers/content.ts";

function loadErrors(files: RawFile[]): string[] {
  try {
    loadContent(files);
  } catch (err) {
    if (err instanceof ContentError) return err.issues;
    throw err;
  }
  return [];
}

describe("game-data: shipped content", () => {
  test("the whole data/ directory loads and validates", () => {
    expect(loadErrors(dataFiles())).toEqual([]);
  });

  test("data/ layered with the fixture set loads", () => {
    const content = loadContent(fixtureFiles());
    expect(content.game.startLocation).toBe("field");
    expect(content.subskills["herbalism.gathering"]?.category).toBe("mechanical");
  });

  test("content is frozen", () => {
    const content = loadContent(fixtureFiles());
    expect(Object.isFrozen(content.items)).toBe(true);
    expect(() => {
      (content.items as any).stick.name = "x";
    }).toThrow();
  });
});

describe("game-data: schema validation", () => {
  test("negative durationTicks names the action and field", () => {
    const files = editFile(fixtureFiles(), "actions/fixture.json", (d) => {
      d[0].duration.baseTicks = -5;
    });
    const errors = loadErrors(files);
    expect(errors.some((e) => e.includes('"field.gather"') && e.includes("duration.baseTicks"))).toBe(true);
  });

  test("item missing rarity is rejected with item and field", () => {
    const files = editFile(fixtureFiles(), "items/fixture.json", (d) => {
      delete d[0].rarity;
    });
    expect(loadErrors(files).some((e) => e.includes('"stick"') && e.includes("rarity"))).toBe(true);
  });

  test("missing display name is rejected", () => {
    const files = editFile(fixtureFiles(), "skills/herbalism.json", (d) => {
      delete d[0].subskills[0].name;
    });
    expect(loadErrors(files).some((e) => e.includes("subskills.0.name"))).toBe(true);
  });

  test("consumable without effects is rejected", () => {
    const files = editFile(fixtureFiles(), "items/fixture.json", (d) => {
      d[1].effects = [];
    });
    expect(loadErrors(files).some((e) => e.includes('"herb.berry"') && e.includes("effects"))).toBe(true);
  });

  test("equipment with a non-slot subtype is rejected", () => {
    const files = editFile(fixtureFiles(), "items/fixture.json", (d) => {
      d[3].subtype = "ring";
    });
    expect(loadErrors(files).some((e) => e.includes('"charm"') && e.includes("subtype"))).toBe(true);
  });

  test("unknown condition leaf type is named", () => {
    const files = editFile(fixtureFiles(), "actions/fixture.json", (d) => {
      d[0].unlock = { factionRank: "guild", min: 2 };
    });
    expect(loadErrors(files).some((e) => e.includes("Unsupported condition leaf type: factionRank, min"))).toBe(true);
  });

  test("unrecognised file is reported", () => {
    expect(loadErrors([...fixtureFiles(), { file: "monsters.json", data: [] }]).some((e) => e.includes("monsters.json"))).toBe(true);
  });
});

describe("game-data: ids and references", () => {
  test("duplicate id across files names both sources", () => {
    const files = editFile(fixtureFiles(), "items/extra.json", () => [
      { id: "stick", name: "Stick", description: "Another.", type: "material", subtype: "x", rarity: "common", baseValue: 1 },
    ]);
    const errors = loadErrors(files);
    expect(errors.some((e) => e.includes('duplicate items id "stick"') && e.includes("items/extra.json") && e.includes("items/fixture.json"))).toBe(true);
  });

  test("dangling exit names the location and the missing id", () => {
    const files = editFile(fixtureFiles(), "locations/fixture.json", (d) => {
      d[0].exits.push({ to: "swamp", travelTicks: 100 });
    });
    expect(loadErrors(files)).toContain('location "field" exit: unknown location "swamp"');
  });

  test.each([
    ["drop item", "actions/fixture.json", (d: any) => void d[0].drops.push({ item: "nope", chance: 1, min: 1, max: 1 }), 'unknown item "nope"'],
    ["xp subskill", "actions/fixture.json", (d: any) => void (d[0].xp[0].subskill = "nope.sub"), 'unknown subskill "nope.sub"'],
    ["condition subskill", "actions/fixture.json", (d: any) => void (d[0].unlock = { subskill: "x.y", minLevel: 1 }), 'unknown subskill "x.y"'],
    ["condition flag", "actions/fixture.json", (d: any) => void (d[0].unlock = { flag: "nope" }), 'unknown flag "nope"'],
    ["location action", "locations/fixture.json", (d: any) => void d[0].actions.push({ action: "nope" }), 'unknown action "nope"'],
    ["item attribute", "items/fixture.json", (d: any) => void (d[3].attributes = { charm_power: 1 }), 'unknown attribute "charm_power"'],
    ["reward attribute", "skills/herbalism.json", (d: any) => void (d[0].subskills[0].rewards[0].effects[0].attribute = "mana"), 'unknown attribute "mana"'],
  ])("dangling %s reference fails", (_name, file, edit, message) => {
    expect(loadErrors(editFile(fixtureFiles(), file, edit)).some((e) => e.includes(message))).toBe(true);
  });

  test("core attribute set is fixed", () => {
    const files = editFile(dataFiles(), "attributes.json", (d) => d.filter((a: any) => a.id !== "luck"));
    expect(loadErrors(files)).toContain('attributes.json: missing core attribute "luck"');
  });

  test("subskill id must be namespaced by its skill", () => {
    const files = editFile(fixtureFiles(), "skills/herbalism.json", (d) => {
      d[0].subskills[0].id = "gathering";
    });
    expect(loadErrors(files).some((e) => e.includes('must start with "herbalism."'))).toBe(true);
  });
});
