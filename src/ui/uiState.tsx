/** UI-only state that must survive switching tabs (not part of GameState, not saved). */
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

export type MainTab = "location" | "map";

/** An open conversation (specs/ui-dialogue-view); which node is shown is UI state. */
export interface Conversation {
  npc: string;
  node: string;
  /** Where it was opened; leaving the location closes it. */
  location: string;
}

/** A fast turn-in on its way (specs/ui-quests-view): opens the conversation on arrival. */
export interface PendingTurnIn {
  quest: string;
  npc: string;
  node: string;
  location: string;
}

export interface UiState {
  /** Outline nodes by key; absent means expanded. */
  isExpanded(key: string): boolean;
  toggle(key: string): void;
  /** A remembered selection (such as the crop chosen for a plot), by key. */
  choice(key: string): string | undefined;
  choose(key: string, value: string): void;
  mainTab: MainTab;
  /** Switching the main tab closes any open conversation. */
  setMainTab(tab: MainTab): void;
  talk: Conversation | null;
  setTalk(talk: Conversation | null): void;
  turnIn: PendingTurnIn | null;
  setTurnIn(pending: PendingTurnIn | null): void;
}

const UiContext = createContext<UiState | null>(null);

export function UiStateProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [mainTab, setMainTabState] = useState<MainTab>("location");
  const [talk, setTalk] = useState<Conversation | null>(null);
  const [turnIn, setTurnIn] = useState<PendingTurnIn | null>(null);
  const toggle = useCallback((key: string) => setCollapsed((c) => ({ ...c, [key]: !c[key] })), []);
  const choose = useCallback((key: string, value: string) => setChoices((c) => ({ ...c, [key]: value })), []);
  const setMainTab = useCallback((tab: MainTab) => {
    setMainTabState((current) => {
      if (current !== tab) setTalk(null);
      return tab;
    });
  }, []);
  const value: UiState = {
    isExpanded: (key) => !collapsed[key],
    toggle,
    choice: (key) => choices[key],
    choose,
    mainTab,
    setMainTab,
    talk,
    setTalk,
    turnIn,
    setTurnIn,
  };
  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useUiState(): UiState {
  const ui = useContext(UiContext);
  if (!ui) throw new Error("useUiState outside UiStateProvider");
  return ui;
}
