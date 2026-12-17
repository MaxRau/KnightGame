/** The six-region page layout (specs/ui-shell): top bar, tab bar, left, main, right, bottom. */
import { useState } from "react";
import { cx, TabBar } from "./common.tsx";
import { EquipmentView } from "./left/EquipmentView.tsx";
import { ImprovementsView } from "./left/ImprovementsView.tsx";
import { InventoryView } from "./left/InventoryView.tsx";
import { SkillView } from "./left/SkillView.tsx";
import { StatsView } from "./left/StatsView.tsx";
import { LocationView } from "./main/LocationView.tsx";
import { MapView } from "./main/MapView.tsx";
import { FactionsView } from "./right/FactionsView.tsx";
import { LogView } from "./right/LogView.tsx";
import { QuestsView } from "./right/QuestsView.tsx";
import { useGame, useText } from "./store.ts";
import { TopBar } from "./TopBar.tsx";
import { useUiState, type MainTab } from "./uiState.tsx";

export type { MainTab };
export type LeftTab = "inventory" | "equipment" | "stats" | "skills" | "improvements";
export type RightTab = "log" | "quests" | "factions";

export function Shell({ broken }: { broken: "corrupt" | "newer" | null }) {
  const text = useText();
  const { mainTab, setMainTab } = useUiState();
  const [leftTab, setLeftTab] = useState<LeftTab>("inventory");
  const [rightTab, setRightTab] = useState<RightTab>("log");
  const theme = useGame((s, c) => c.locations[s.location]?.theme ?? null);
  const later = text.t("tab.comingLater");

  return (
    <div className="shell">
      <header className="region region-top" data-region="top">
        <TopBar />
        {broken && <p role="alert" className="alert">{text.t(broken === "newer" ? "save.newer" : "save.corrupt")}</p>}
      </header>

      <nav className="region region-tabs" data-region="tabs">
        <TabBar
          label={text.t("tab.location")}
          active={mainTab}
          onSelect={setMainTab}
          tabs={[
            { key: "location", label: text.t("tab.location") },
            { key: "map", label: text.t("tab.map") },
          ]}
        />
      </nav>

      <main className={cx("region region-main", theme && `theme-${theme}`)} data-region="main">
        {mainTab === "location" ? <LocationView /> : <MapView />}
      </main>

      <aside className="region region-left" data-region="left">
        <TabBar
          label={text.t("tab.inventory")}
          active={leftTab}
          onSelect={setLeftTab}
          tabs={[
            { key: "inventory", label: text.t("tab.inventory") },
            { key: "equipment", label: text.t("tab.equipment") },
            { key: "stats", label: text.t("tab.stats") },
            { key: "skills", label: text.t("tab.skills") },
            { key: "improvements", label: text.t("tab.improvements") },
          ]}
        />
        <div className="panel-body">
          {leftTab === "inventory" && <InventoryView />}
          {leftTab === "equipment" && <EquipmentView />}
          {leftTab === "stats" && <StatsView />}
          {leftTab === "skills" && <SkillView />}
          {leftTab === "improvements" && <ImprovementsView />}
        </div>
      </aside>

      <aside className="region region-right" data-region="right">
        <TabBar
          label={text.t("tab.log")}
          active={rightTab}
          onSelect={setRightTab}
          tabs={[
            { key: "log", label: text.t("tab.log") },
            { key: "quests", label: text.t("tab.quests") },
            { key: "factions", label: text.t("tab.factions") },
          ]}
        />
        <div className="panel-body">
          {rightTab === "log" && <LogView />}
          {rightTab === "quests" && <QuestsView />}
          {rightTab === "factions" && <FactionsView />}
        </div>
      </aside>

      <footer className="region region-bottom" data-region="bottom" />
    </div>
  );
}
