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

describe("game-data: farming content", () => {
  test("fixture plots, crops and upgrades load in content order", () => {
    const content = loadContent(fixtureFiles());
    expect(content.plotOrder).toEqual(["fx.strip_1", "fx.strip_2", "fx.bed_1", "fx.tree_1", "fx.far_strip"]);
    expect(content.cropOrder).toEqual(["fx.grain", "fx.berry", "fx.apple"]);
    expect(content.upgradeByAction["fx.build_clear"]).toBe("fx.clear");
    expect(content.game.harvestTithe).toBe(0.9);
    expect(content.actions["fx.prepare"]!.duration.multiplyFrom).toEqual({ till_speed: 1 });
  });

  test("game config defaults: no starting items and no tithe", () => {
    const files = editFile(fixtureFiles(), "game.json", () => ({ startLocation: "field", characterName: "T", failureXpFraction: 0.25 }));
    const content = loadContent(files);
    expect(content.game.startingItems).toEqual([]);
    expect(content.game.harvestTithe).toBe(0);
  });

  test("harvest tithe must be a fraction", () => {
    const files = editFile(fixtureFiles(), "game.json", (d) => void (d.harvestTithe = 1.5));
    expect(loadErrors(files).some((e) => e.includes("game.json") && e.includes("harvestTithe"))).toBe(true);
  });

  test("unknown plotStep is rejected", () => {
    const files = editFile(fixtureFiles(), "actions/plots.json", (d) => void (d[0].plotStep = "plough"));
    expect(loadErrors(files).some((e) => e.includes('"fx.prepare"') && e.includes("plotStep"))).toBe(true);
  });

  test("an unknown upgrade in a condition is rejected", () => {
    const files = editFile(fixtureFiles(), "plots.json", (d) => void (d.plots[0].unlock = { upgrade: "fx.nope" }));
    expect(loadErrors(files)).toContain('plot "fx.strip_1": unknown upgrade "fx.nope"');
  });

  test("crop yields a missing item", () => {
    const files = editFile(fixtureFiles(), "crops/farm.json", (d) => void (d[0].yields[0].item = "crop.rye"));
    expect(loadErrors(files)).toContain('crop "fx.grain": unknown item "crop.rye"');
  });

  test("shared build action names both upgrades", () => {
    const files = editFile(fixtureFiles(), "upgrades/farm.json", (d) => void (d[1].action = "fx.build_clear"));
    expect(loadErrors(files)).toContain('upgrade "fx.scarecrow": build action "fx.build_clear" is already used by upgrade "fx.clear"');
  });

  test.each([
    ["crop kind", "crops/farm.json", (d: any) => void (d[0].kind = "nope"), 'crop "fx.grain": unknown plot kind "nope"'],
    ["crop planting item", "crops/farm.json", (d: any) => void (d[0].plant.item = "nope"), 'crop "fx.grain": unknown item "nope"'],
    ["plot kind", "plots.json", (d: any) => void (d.plots[0].kind = "nope"), 'plot "fx.strip_1": unknown plot kind "nope"'],
    ["plot location", "plots.json", (d: any) => void (d.plots[0].location = "nope"), 'plot "fx.strip_1": unknown location "nope"'],
    ["kind subskill", "plots.json", (d: any) => void (d.kinds[0].subskill = "x.y"), 'plot kind "fx.field": unknown subskill "x.y"'],
    ["kind attribute", "plots.json", (d: any) => void (d.kinds[0].growthAttribute = "rain"), 'plot kind "fx.field": unknown attribute "rain"'],
    ["kind step action", "plots.json", (d: any) => void (d.kinds[0].steps.sow = "nope"), 'plot kind "fx.field" step "sow": unknown action "nope"'],
    ["kind step mismatch", "plots.json", (d: any) => void (d.kinds[0].steps.sow = "fx.tend"), 'plot kind "fx.field" step "sow": action "fx.tend" must have plotStep "sow"'],
    ["upgrade location", "upgrades/farm.json", (d: any) => void (d[0].location = "nope"), 'upgrade "fx.clear": unknown location "nope"'],
    ["upgrade action", "upgrades/farm.json", (d: any) => void (d[0].action = "nope"), 'upgrade "fx.clear": unknown action "nope"'],
    ["upgrade cost item", "upgrades/farm.json", (d: any) => void (d[0].cost[0].item = "nope"), 'upgrade "fx.clear": unknown item "nope"'],
    ["upgrade effect attribute", "upgrades/farm.json", (d: any) => void (d[0].effects = { rain: 1 }), 'upgrade "fx.clear": unknown attribute "rain"'],
    ["starting item", "game.json", (d: any) => void (d.startingItems = [{ item: "nope", count: 1 }]), 'game.json startingItems: unknown item "nope"'],
  ])("dangling %s reference fails", (_name, file, edit, message) => {
    expect(loadErrors(editFile(fixtureFiles(), file, edit))).toContain(message);
  });

  test("a location cannot list a plot step or build action", () => {
    const files = editFile(fixtureFiles(), "locations/fixture.json", (d) => void d[0].actions.push({ action: "fx.tend" }, { action: "fx.build_clear" }));
    const errors = loadErrors(files);
    expect(errors.some((e) => e.includes('action "fx.tend" is a plot step or build action'))).toBe(true);
    expect(errors.some((e) => e.includes('action "fx.build_clear" is a plot step or build action'))).toBe(true);
  });

  test("a plot step action used by no plot kind is rejected", () => {
    const files = editFile(fixtureFiles(), "actions/plots.json", (d) => void d.push({ ...d[0], id: "fx.orphan" }));
    expect(loadErrors(files)).toContain('action "fx.orphan": plot step action is used by no plot kind');
  });
});

describe("game-data: NPCs and dialogue", () => {
  const npcs = "npcs/fixture.json";

  test("fixture NPCs load, with nodes indexed by id", async () => {
    const { fixtureContent } = await import("../helpers/content.ts");
    const c = fixtureContent();
    expect(Object.keys(c.npcs).sort()).toEqual(["fx.elder", "fx.hermit"]);
    expect(c.npcNodes["fx.elder"]!.lore!.text).toBe("The field was a forest once.");
    expect(c.locations.glade!.npcs).toEqual([{ npc: "fx.hermit", presence: { flag: "met_hermit" } }]);
  });

  test("schema: base affinity out of range and a zero rapport change are rejected", () => {
    const errors = loadErrors(editFile(fixtureFiles(), npcs, (d) => {
      d[0].baseAffinity = 120;
      d[0].nodes[0].options[1].effects[1].amount = 0;
    }));
    expect(errors.some((e) => e.includes('entry "fx.elder" field "baseAffinity"'))).toBe(true);
    expect(errors.some((e) => e.includes("rapport change must not be 0"))).toBe(true);
  });

  test("schema: an unknown effect type is rejected", () => {
    const errors = loadErrors(editFile(fixtureFiles(), npcs, (d) => void d[0].nodes[0].options[1].effects.push({ type: "teleport" })));
    expect(errors.some((e) => e.includes('entry "fx.elder"') && e.includes("effects"))).toBe(true);
  });

  test("dangling next node names the NPC, the option and the node", () => {
    const errors = loadErrors(editFile(fixtureFiles(), npcs, (d) => void (d[0].nodes[0].options[0].next = "ask_bears")));
    expect(errors).toContain('NPC "fx.elder" option "ask_field": unknown next node "ask_bears"');
  });

  test("unknown NPC at a location names the location and the id", () => {
    const errors = loadErrors(editFile(fixtureFiles(), "locations/fixture.json", (d) => void d[0].npcs.push({ npc: "forest.hermit" })));
    expect(errors).toContain('location "field": unknown NPC "forest.hermit"');
  });

  test("repeatable free XP is rejected, naming the NPC and option", () => {
    const errors = loadErrors(editFile(fixtureFiles(), npcs, (d) => void (d[0].nodes[0].options[2].once = false)));
    expect(errors).toContain('NPC "fx.elder" option "flatter": grants items, coins, XP or rapport for free, so it must be marked "once"');
  });

  test("a repeatable option with a cost may grant rapport", () => {
    expect(loadErrors(fixtureFiles())).toEqual([]); // buy_tea: pays coins, gains rapport, not once
  });

  test.each([
    ["greeting node", (d: any) => void (d[0].greetings[1].node = "nope"), 'NPC "fx.elder" greeting 1: unknown node "nope"'],
    ["conditional last greeting", (d: any) => void (d[0].greetings[1].condition = { visited: "grove" }), 'NPC "fx.elder": the last greeting must have no condition, so a conversation can always open'],
    ["duplicate option id", (d: any) => void (d[0].nodes[1].options[0].id = "ask_field"), 'NPC "fx.elder": duplicate option id "ask_field"'],
    ["duplicate node id", (d: any) => void (d[0].nodes[2].id = "hello"), 'NPC "fx.elder": duplicate node id "hello"'],
    ["effect item", (d: any) => void (d[0].nodes[0].options[1].effects[0].item = "nope"), 'NPC "fx.elder" option "gift_sticks": unknown item "nope"'],
    ["effect flag", (d: any) => void (d[0].nodes[0].options[3].effects[1].flag = "nope"), 'NPC "fx.elder" option "ask_berry": unknown flag "nope"'],
    ["effect subskill", (d: any) => void (d[0].nodes[0].options[2].effects[0].subskill = "x.y"), 'NPC "fx.elder" option "flatter": unknown subskill "x.y"'],
    ["effect NPC", (d: any) => void (d[0].nodes[0].options[1].effects[1].npc = "nope"), 'NPC "fx.elder" option "gift_sticks": unknown NPC "nope"'],
    ["leaf NPC", (d: any) => void (d[0].nodes[0].options[5].condition = { affinity: "nope", min: 1 }), 'NPC "fx.elder" option "secret": unknown NPC "nope"'],
    ["talk condition", (d: any) => void (d[1].talk = { met: "nope" }), 'NPC "fx.hermit" talk: unknown NPC "nope"'],
  ])("dangling %s fails", (_name, edit, message) => {
    expect(loadErrors(editFile(fixtureFiles(), npcs, edit))).toContain(message);
  });
});

describe("game-data: quests", () => {
  const quests = "quests/fixture.json";

  test("fixture quests load in content order, with giver, objectives and rewards", async () => {
    const { fixtureContent } = await import("../helpers/content.ts");
    const c = fixtureContent();
    expect(c.questOrder).toEqual(["fx.sticks", "fx.rounds", "fx.errand"]);
    expect(c.quests["fx.sticks"]).toMatchObject({ giver: "fx.elder", turnIn: { node: "work" } });
    expect(c.quests["fx.sticks"]!.objectives).toEqual([{ type: "item", item: "stick", count: 5, deliver: true }]);
    expect(c.quests["fx.rounds"]!.rewards[0]).toEqual({ type: "unlockSubskill", subskill: "hunting.falconry" });
  });

  test("schema: an unknown objective type, a zero count and a cost as a reward are rejected", () => {
    const errors = loadErrors(editFile(fixtureFiles(), quests, (d) => {
      d[0].objectives.push({ type: "kill", count: 3 });
      d[1].objectives[0].count = 0;
      d[2].rewards.push({ type: "takeItem", item: "stick", count: 1 });
    }));
    expect(errors.some((e) => e.includes('entry "fx.sticks"') && e.includes("objectives"))).toBe(true);
    expect(errors.some((e) => e.includes('entry "fx.rounds"') && e.includes("objectives.0.count"))).toBe(true);
    expect(errors.some((e) => e.includes('entry "fx.errand"') && e.includes("rewards"))).toBe(true);
  });

  test("schema: a quest leaf with an unknown status is rejected", () => {
    const errors = loadErrors(editFile(fixtureFiles(), quests, (d) => void (d[2].offer = { quest: "fx.sticks", status: "done" })));
    expect(errors.some((e) => e.includes('"quest" leaf needs "status" to be one of available, active, ready, completed'))).toBe(true);
  });

  test("Missing turn-in option: a turn-in node without the quest's turnInQuest option fails, naming quest and node", () => {
    const errors = loadErrors(editFile(fixtureFiles(), quests, (d) => void (d[0].turnIn.node = "lore")));
    expect(errors).toContain('quest "fx.sticks": turn-in node "lore" of NPC "fx.elder" has no option that turns it in');
  });

  test("a quest file needs only JSON: the fixture quests need no code of their own", () => {
    expect(loadErrors(fixtureFiles())).toEqual([]);
  });

  test.each([
    ["giver", (d: any) => void (d[0].giver = "nope"), 'quest "fx.sticks": unknown giver NPC "nope"'],
    ["turn-in NPC", (d: any) => void (d[2].turnIn.npc = "nope"), 'quest "fx.errand" turn-in: unknown NPC "nope"'],
    ["turn-in node", (d: any) => void (d[0].turnIn.node = "nope"), 'quest "fx.sticks": unknown turn-in node "nope" of NPC "fx.elder"'],
    ["offer leaf", (d: any) => void (d[2].offer = { quest: "nope", status: "completed" }), 'quest "fx.errand" offer: unknown quest "nope"'],
    ["objective item", (d: any) => void (d[0].objectives[0].item = "nope"), 'quest "fx.sticks" objective 0: unknown item "nope"'],
    ["objective action", (d: any) => void (d[1].objectives[0].action = "nope"), 'quest "fx.rounds" objective 0: unknown action "nope"'],
    ["objective action location", (d: any) => void (d[1].objectives[0].location = "nope"), 'quest "fx.rounds" objective 0: unknown location "nope"'],
    ["objective visit", (d: any) => void (d[1].objectives[1].location = "nope"), 'quest "fx.rounds" objective 1: unknown location "nope"'],
    ["objective condition", (d: any) => void (d[2].objectives[0].condition = { subskill: "x.y", minLevel: 1 }), 'quest "fx.errand" objective 0: unknown subskill "x.y"'],
    ["reward item", (d: any) => void (d[0].rewards[0].item = "nope"), 'quest "fx.sticks" reward 0: unknown item "nope"'],
    ["reward subskill", (d: any) => void (d[1].rewards[0].subskill = "x.y"), 'quest "fx.rounds" reward 0: unknown subskill "x.y"'],
    ["reward flag", (d: any) => void (d[1].rewards[1].flag = "nope"), 'quest "fx.rounds" reward 1: unknown flag "nope"'],
    ["reward NPC", (d: any) => void (d[2].rewards[0].npc = "nope"), 'quest "fx.errand" reward 0: unknown NPC "nope"'],
  ])("dangling quest %s fails", (_name, edit, message) => {
    expect(loadErrors(editFile(fixtureFiles(), quests, edit))).toContain(message);
  });

  test("a dialogue effect naming an unknown quest fails", () => {
    const errors = loadErrors(editFile(fixtureFiles(), "npcs/fixture.json", (d) => void (d[0].nodes[3].options[0].effects[0].quest = "nope")));
    expect(errors).toContain('NPC "fx.elder" option "take_sticks": unknown quest "nope"');
  });
});

describe("game-data: factions", () => {
  const factions = "factions/fixture.json";

  test("fixture factions load, with ranks in order and indexed by id", async () => {
    const { fixtureContent } = await import("../helpers/content.ts");
    const c = fixtureContent();
    expect(c.factionOrder).toEqual(["fx.guild"]);
    expect(c.factions["fx.guild"]!.ranks.map((r) => r.id)).toEqual(["fx.guild.hand", "fx.guild.reaper", "fx.guild.steward"]);
    expect(c.ranks["fx.guild.reaper"]).toMatchObject({ faction: "fx.guild", index: 1, name: "Reaper" });
    expect(c.npcs["fx.elder"]!.faction).toBe("fx.guild");
    expect(c.actions["glade.burn"]!.inputs).toEqual([{ item: "stick", count: 3 }]);
  });

  test("schema: a faction without ranks, a negative threshold and a zero reputation change are rejected", () => {
    let errors = loadErrors(editFile(fixtureFiles(), factions, (d) => { d[0].ranks[1].minReputation = -5; }));
    expect(errors.some((e) => e.includes('entry "fx.guild"') && e.includes("minReputation"))).toBe(true);
    errors = loadErrors(editFile(fixtureFiles(), factions, (d) => { d[0].ranks = []; }));
    expect(errors.some((e) => e.includes('entry "fx.guild"') && e.includes("ranks"))).toBe(true);
    errors = loadErrors(editFile(fixtureFiles(), "npcs/fixture.json", (d) => void (d[0].nodes[3].options[7].effects[1].amount = 0)));
    expect(errors.some((e) => e.includes("reputation change must not be 0"))).toBe(true);
  });

  test("Unknown rank: a leaf naming a rank the faction doesn't define fails, naming the owner and the rank", () => {
    const errors = loadErrors(editFile(fixtureFiles(), "locations/fixture.json", (d) => void (d[2].exits[0].unlock = { faction: "fx.guild", minRank: "fx.guild.ranger" })));
    expect(errors).toContain('location "glade" exit to "grove": unknown rank "fx.guild.ranger" of faction "fx.guild"');
  });

  test("a faction file needs only JSON", () => {
    expect(loadErrors(fixtureFiles())).toEqual([]);
  });

  test.each([
    ["rank id prefix", (d: any) => void (d[0].ranks[1].id = "guild.reaper"), 'faction "fx.guild": rank id "guild.reaper" must start with "fx.guild."'],
    ["duplicate rank id", (d: any) => void (d[0].ranks[1].id = "fx.guild.hand"), 'faction "fx.guild": duplicate rank id "fx.guild.hand"'],
    ["decreasing threshold", (d: any) => void (d[0].ranks[2].minReputation = 10), 'faction "fx.guild": rank "fx.guild.steward" needs less reputation (10) than the rank below it (15)'],
    ["reward attribute", (d: any) => void (d[0].ranks[0].rewards[0].attribute = "nope"), 'faction "fx.guild" rank "fx.guild.hand": unknown attribute "nope"'],
    ["reward flag", (d: any) => void (d[0].ranks[2].rewards[1].flag = "nope"), 'faction "fx.guild" rank "fx.guild.steward": unknown flag "nope"'],
    ["join condition", (d: any) => void (d[0].join = { met: "nope" }), 'faction "fx.guild" join: unknown NPC "nope"'],
    ["rank condition", (d: any) => void (d[0].ranks[1].condition = { reputation: "nope", min: 1 }), 'faction "fx.guild" rank "fx.guild.reaper": unknown faction "nope"'],
  ])("faction %s fails", (_name, edit, message) => {
    expect(loadErrors(editFile(fixtureFiles(), factions, edit))).toContain(message);
  });

  test.each([
    ["NPC faction", "npcs/fixture.json", (d: any) => void (d[0].faction = "nope"), 'NPC "fx.elder": unknown faction "nope"'],
    ["dialogue effect", "npcs/fixture.json", (d: any) => void (d[0].nodes[3].options[5].effects[0].faction = "nope"), 'NPC "fx.elder" option "join_guild": unknown faction "nope"'],
    ["quest reward", "quests/fixture.json", (d: any) => void (d[1].rewards[2].faction = "nope"), 'quest "fx.rounds" reward 2: unknown faction "nope"'],
    ["action input", "actions/fixture.json", (d: any) => void (d[d.length - 1].inputs[0].item = "nope"), 'action "glade.burn" input: unknown item "nope"'],
  ])("dangling %s fails", (_name, file, edit, message) => {
    expect(loadErrors(editFile(fixtureFiles(), file, edit))).toContain(message);
  });

  test("repeatable free reputation is rejected", () => {
    const errors = loadErrors(editFile(fixtureFiles(), "npcs/fixture.json", (d) => void d[0].nodes[3].options[7].effects.shift()));
    expect(errors).toContain('NPC "fx.elder" option "donate": grants items, coins, XP or rapport for free, so it must be marked "once"');
  });
});
