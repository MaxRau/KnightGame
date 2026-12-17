import { afterEach, describe, expect, test } from "bun:test";
import { act, cleanup, fireEvent, within } from "@testing-library/react";
import pkg from "../../package.json";
import { exportSave, importSave } from "../../src/persistence/save.ts";
import { saveFileName } from "../../src/ui/SaveDialogs.tsx";
import { Shell } from "../../src/ui/Shell.tsx";
import { mount, stateWith } from "./helpers.tsx";

afterEach(cleanup);

const region = (container: HTMLElement, name: string) => container.querySelector(`[data-region=${name}]`) as HTMLElement;

describe("shell", () => {
  test("all six regions are present", () => {
    const { container } = mount(<Shell broken={null} />);
    for (const name of ["top", "tabs", "main", "left", "right", "bottom"]) expect(region(container, name)).not.toBeNull();
    expect(region(container, "bottom").textContent).toBe("");
  });

  test("top bar shows name, enabled Save/Load, and version", () => {
    const { container } = mount(<Shell broken={null} />);
    const top = within(region(container, "top"));
    expect(top.getByText("Tester")).toBeTruthy();
    const save = top.getByRole("button", { name: "Save" }) as HTMLButtonElement;
    const load = top.getByRole("button", { name: "Load" }) as HTMLButtonElement;
    expect(save.disabled || load.disabled).toBe(false);
    expect(top.getByText(`v${pkg.version}`)).toBeTruthy();
    // Dev speed control is absent unless the build sets DEV_HOOKS.
    expect(container.querySelector("[data-testid=speed-control]")).toBeNull();
  });

  test("main tab bar switches between Location (default) and Map", () => {
    const { container } = mount(<Shell broken={null} />);
    const main = region(container, "main");
    expect(main.querySelector(".location-view")).not.toBeNull();
    fireEvent.click(within(region(container, "tabs")).getByRole("tab", { name: "Map" }));
    expect(main.querySelector(".map-view")).not.toBeNull();
    expect(within(main).getByText("Known places")).toBeTruthy();
  });

  test("left tabs switch the left panel without changing the main panel", () => {
    const { container } = mount(<Shell broken={null} />);
    const left = region(container, "left");
    const tabs = within(left).getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toEqual(["Inventory", "Equipment", "Stats", "Skills", "Improvements"]);
    const mainBefore = region(container, "main").innerHTML;
    fireEvent.click(within(left).getByRole("tab", { name: "Skills" }));
    expect(left.querySelector(".skill-view")).not.toBeNull();
    expect(region(container, "main").innerHTML).toBe(mainBefore);
  });

  test("the Improvements tab lists built upgrades with readable effects, or says none are built", () => {
    const empty = mount(<Shell broken={null} />);
    let left = region(empty.container, "left");
    fireEvent.click(within(left).getByRole("tab", { name: "Improvements" }));
    expect(within(left).getByText("You have built no improvements yet.")).toBeTruthy();
    cleanup();

    const { container } = mount(<Shell broken={null} />, stateWith((s) => { s.upgrades = { "fx.clear": true, "fx.scarecrow": true }; }));
    left = region(container, "left");
    fireEvent.click(within(left).getByRole("tab", { name: "Improvements" }));
    const items = [...left.querySelectorAll(".improvement")].map((e) => e.getAttribute("data-upgrade"));
    expect(items).toEqual(["fx.clear", "fx.scarecrow"]);
    expect(within(left).getByText("Keeps birds off.")).toBeTruthy();
    expect(within(left).getByText("+20% Field Yield")).toBeTruthy();
  });

  test("right tabs: Log, Quests and Factions enabled", () => {
    const { container } = mount(<Shell broken={null} />);
    const right = within(region(container, "right"));
    expect((right.getByRole("tab", { name: "Log" }) as HTMLButtonElement).disabled).toBe(false);
    expect((right.getByRole("tab", { name: "Quests" }) as HTMLButtonElement).disabled).toBe(false);
    expect((right.getByRole("tab", { name: "Factions" }) as HTMLButtonElement).disabled).toBe(false);
    expect(right.getByText("Nothing has happened yet.")).toBeTruthy();
  });

  test("Quests tab: clicking it shows the quest view in the right panel; the main panel is unchanged", () => {
    const { container } = mount(<Shell broken={null} />);
    const right = within(region(container, "right"));
    fireEvent.click(right.getByRole("tab", { name: "Quests" }));
    expect(right.getByRole("region", { name: "Quests" })).toBeTruthy();
    expect(within(region(container, "main")).getByTestId("location").textContent).toBe("Field");
  });

  test("Factions tab: clicking it shows the faction view in the right panel", () => {
    const { container } = mount(<Shell broken={null} />);
    const right = within(region(container, "right"));
    fireEvent.click(right.getByRole("tab", { name: "Factions" }));
    expect(right.getByRole("region", { name: "Factions" })).toBeTruthy();
    expect(within(region(container, "main")).getByTestId("location").textContent).toBe("Field");
  });

  test("grid layout puts the tab bar over the main panel's columns", async () => {
    const css = await Bun.file("src/ui/styles.css").text();
    expect(css).toContain('"left tabs right"');
    expect(css).toContain('"left main right"');
    expect(css).toContain("grid-template-columns: 1fr 2fr 1fr");
  });
});

describe("save export and import dialogs", () => {
  const played = () => stateWith((s) => { s.inventory.stick = 5; s.coins = 12; s.tick = 4242; });
  const top = (container: HTMLElement) => within(region(container, "top"));

  test("Save opens export with the save string, Copy and Download", () => {
    const m = mount(<Shell broken={null} />, played());
    fireEvent.click(top(m.container).getByRole("button", { name: "Save" }));
    const dialog = within(m.getByRole("dialog", { name: "Export save" }));
    const saved = (dialog.getByTestId("export-text") as HTMLTextAreaElement).value;
    const parsed = importSave(saved, m.driver.content);
    expect(parsed.status === "loaded" && parsed.state).toEqual(m.driver.getState());
    expect(dialog.getByRole("button", { name: "Copy" })).toBeTruthy();
    expect(dialog.getByRole("button", { name: "Download" })).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: "Close" }));
    expect(m.queryByRole("dialog")).toBeNull();
  });

  test("Copy puts the string on the clipboard and confirms", async () => {
    const m = mount(<Shell broken={null} />, played());
    let copied = "";
    const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => void (copied = t) } });
    try {
      fireEvent.click(top(m.container).getByRole("button", { name: "Save" }));
      const dialog = within(m.getByRole("dialog"));
      await act(async () => fireEvent.click(dialog.getByRole("button", { name: "Copy" })));
      expect(copied).toBe((dialog.getByTestId("export-text") as HTMLTextAreaElement).value);
      expect(dialog.getByRole("button", { name: "Copied!" })).toBeTruthy();
    } finally {
      if (original) Object.defineProperty(navigator, "clipboard", original);
      else delete (navigator as { clipboard?: unknown }).clipboard;
    }
  });

  test("Download saves a .txt file named for the character and date", () => {
    expect(saveFileName("Jörg the Serf", new Date(2026, 11, 5))).toBe("knightgame-jorg-the-serf-2026-12-05.txt");
    expect(saveFileName("!!!", new Date(2026, 0, 1))).toBe("knightgame-save-2026-01-01.txt");
    const m = mount(<Shell broken={null} />, played());
    let blob: Blob | null = null;
    let download = "";
    const create = URL.createObjectURL;
    const revoke = URL.revokeObjectURL;
    const click = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = (b: Blob) => { blob = b; return "blob:test"; };
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { download = this.download; };
    try {
      fireEvent.click(top(m.container).getByRole("button", { name: "Save" }));
      const dialog = within(m.getByRole("dialog"));
      fireEvent.click(dialog.getByRole("button", { name: "Download" }));
      expect(download).toMatch(/^knightgame-tester-\d{4}-\d{2}-\d{2}\.txt$/);
      expect(blob).not.toBeNull();
      expect(blob!.type).toStartWith("text/plain");
    } finally {
      URL.createObjectURL = create;
      URL.revokeObjectURL = revoke;
      HTMLAnchorElement.prototype.click = click;
    }
  });

  test("Load opens import with a text box and a file picker", () => {
    const m = mount(<Shell broken={null} />);
    fireEvent.click(top(m.container).getByRole("button", { name: "Load" }));
    const dialog = within(m.getByRole("dialog", { name: "Load save" }));
    expect(dialog.getByTestId("import-text")).toBeTruthy();
    expect((dialog.getByTestId("import-file") as HTMLInputElement).type).toBe("file");
  });

  test("a rejected paste keeps the dialog open and says why", () => {
    const m = mount(<Shell broken={null} />);
    const before = m.driver.getState();
    fireEvent.click(top(m.container).getByRole("button", { name: "Load" }));
    const dialog = within(m.getByRole("dialog"));
    fireEvent.change(dialog.getByTestId("import-text"), { target: { value: "hello" } });
    fireEvent.click(dialog.getByRole("button", { name: "Load" }));
    expect(dialog.getByRole("alert").textContent).toBe("That isn't a save from this game.");
    expect(m.getByRole("dialog")).toBeTruthy();
    expect(m.driver.getState()).toBe(before);
  });

  test("cancelling at the confirmation leaves the game unchanged", () => {
    const m = mount(<Shell broken={null} />);
    const before = m.driver.getState();
    fireEvent.click(top(m.container).getByRole("button", { name: "Load" }));
    const dialog = within(m.getByRole("dialog"));
    fireEvent.change(dialog.getByTestId("import-text"), { target: { value: exportSave(played(), 0) } });
    fireEvent.click(dialog.getByRole("button", { name: "Load" }));
    expect(m.getByTestId("import-summary").textContent).toContain("Tester");
    fireEvent.click(m.getByRole("button", { name: "Cancel" }));
    expect(m.queryByRole("dialog")).toBeNull();
    expect(m.driver.getState()).toBe(before);
  });

  test("a confirmed import closes the dialog and shows the imported game", () => {
    const m = mount(<Shell broken={null} />);
    const imported = { ...played(), characterName: "Imported Hero" };
    fireEvent.click(top(m.container).getByRole("button", { name: "Load" }));
    const dialog = within(m.getByRole("dialog"));
    fireEvent.change(dialog.getByTestId("import-text"), { target: { value: `\n ${exportSave(imported, 0)} \n` } });
    fireEvent.click(dialog.getByRole("button", { name: "Load" }));
    m.run(() => fireEvent.click(m.getByRole("button", { name: "Confirm" })));
    expect(m.queryByRole("dialog")).toBeNull();
    expect(m.driver.getState()).toEqual(imported);
    expect(m.getByTestId("character-name").textContent).toBe("Imported Hero");
    expect(within(region(m.container, "left")).getByText("Stick")).toBeTruthy();
  });

  test("a chosen file is loaded as if pasted", async () => {
    const m = mount(<Shell broken={null} />);
    fireEvent.click(top(m.container).getByRole("button", { name: "Load" }));
    const input = m.getByTestId("import-file") as HTMLInputElement;
    const file = new File([exportSave(played(), 0)], "save.txt", { type: "text/plain" });
    await act(async () => {
      Object.defineProperty(input, "files", { configurable: true, value: [file] });
      fireEvent.change(input);
      await file.text();
    });
    await act(async () => {});
    expect(m.getByTestId("import-summary")).toBeTruthy();
  });
});

describe("modals sit above the page regions", () => {
  // A dialog rendered inside a grid region can be painted over by a later region, which then
  // intercepts its clicks (this broke the import dialog in CI's e2e run but not locally).
  test("the save dialogs render outside every region", () => {
    const m = mount(<Shell broken={null} />);
    for (const name of ["Save", "Load"]) {
      fireEvent.click(within(region(m.container, "top")).getByRole("button", { name }));
      const dialog = m.getByRole("dialog");
      expect(dialog.closest("[data-region]")).toBeNull();
      expect(dialog.closest(".dialog-backdrop")!.parentElement).toBe(document.body);
      fireEvent.click(within(dialog).getByRole("button", { name: name === "Save" ? "Close" : "Cancel" }));
    }
  });

  // Inline, non-modal dialogs (like the equipment slot picker) sit in normal flow inside their
  // region and are fine; anything modal must go through <Modal>.
  test("only Modal.tsx declares aria-modal", async () => {
    const offenders: string[] = [];
    for await (const file of new Bun.Glob("src/ui/**/*.tsx").scan(".")) {
      if (file.replaceAll("\\", "/").endsWith("src/ui/Modal.tsx")) continue;
      if ((await Bun.file(file).text()).includes("aria-modal")) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});

describe("dev speed control", () => {
  test("offers pause/1x/10x/100x and sets the driver speed; 100x runs 100,000 ticks per second", async () => {
    const { SpeedControl } = await import("../../src/ui/SpeedControl.tsx");
    const m = mount(<SpeedControl />);
    expect(m.getAllByRole("button").map((b) => b.textContent)).toEqual(["Pause", "1x", "10x", "100x"]);
    fireEvent.click(m.getByRole("button", { name: "100x" }));
    expect(m.driver.getSpeed()).toBe(100);
    expect(m.getByRole("button", { name: "100x" }).getAttribute("aria-pressed")).toBe("true");
    const { TICKS_PER_MS } = await import("../../src/persistence/save.ts");
    expect(1000 * TICKS_PER_MS * m.driver.getSpeed()).toBe(100_000);
    fireEvent.click(m.getByRole("button", { name: "Pause" }));
    expect(m.driver.getSpeed()).toBe(0);
  });
});
