/**
 * The event log (design D5): formatted messages, newest first, capped, never saved.
 * A batch of events from one advance with more than COLLAPSE_ABOVE messages is collapsed
 * into one summary line.
 */
import { summarizeEvents } from "../persistence/save.ts";
import type { GameEvent } from "../sim/types.ts";
import type { Text } from "../text/text.ts";
import { formatEvent, joinList, summaryParts } from "./format.ts";

export const LOG_CAP = 500;
export const COLLAPSE_ABOVE = 20;

export interface LogEntry {
  id: number;
  text: string;
}

export interface LogStore {
  /** Newest first. The array is replaced on every change. */
  entries(): readonly LogEntry[];
  subscribe(listener: () => void): () => void;
  push(...messages: string[]): void;
  clear(): void;
  pushEvents(events: GameEvent[]): void;
}

export function createLogStore(text: Text, cap = LOG_CAP): LogStore {
  let entries: LogEntry[] = [];
  let nextId = 1;
  const listeners = new Set<() => void>();

  const push = (...messages: string[]) => {
    if (messages.length === 0) return;
    const added = messages.map((m) => ({ id: nextId++, text: m })).reverse();
    entries = [...added, ...entries].slice(0, cap);
    for (const l of listeners) l();
  };

  return {
    entries: () => entries,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    push,
    clear() {
      entries = [];
      for (const l of listeners) l();
    },
    pushEvents(events) {
      const messages = events.map((e) => formatEvent(e, text)).filter((m): m is string => m !== null);
      if (messages.length <= COLLAPSE_ABOVE) return push(...messages);
      const parts = summaryParts(summarizeEvents(events, 0, 0), text);
      push(parts.length > 0
        ? text.t("log.summary", { count: messages.length, details: joinList(text, parts) })
        : text.t("log.summaryEmpty", { count: messages.length }));
    },
  };
}
