/** UI-only state that must survive switching tabs (not part of GameState, not saved). */
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

export interface UiState {
  /** Outline nodes by key; absent means expanded. */
  isExpanded(key: string): boolean;
  toggle(key: string): void;
  /** A remembered selection (such as the crop chosen for a plot), by key. */
  choice(key: string): string | undefined;
  choose(key: string, value: string): void;
}

const UiContext = createContext<UiState | null>(null);

export function UiStateProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [choices, setChoices] = useState<Record<string, string>>({});
  const toggle = useCallback((key: string) => setCollapsed((c) => ({ ...c, [key]: !c[key] })), []);
  const choose = useCallback((key: string, value: string) => setChoices((c) => ({ ...c, [key]: value })), []);
  const value: UiState = { isExpanded: (key) => !collapsed[key], toggle, choice: (key) => choices[key], choose };
  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useUiState(): UiState {
  const ui = useContext(UiContext);
  if (!ui) throw new Error("useUiState outside UiStateProvider");
  return ui;
}
