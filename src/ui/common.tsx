/** Small shared presentational pieces. */
import type { ReactNode } from "react";
import type { LeafResult } from "../sim/conditions.ts";
import { requirementLabels } from "../text/conditions.ts";
import { formatPercent } from "./format.ts";
import { useText } from "./store.ts";

/** Signed number for attribute changes: "+2", "-1". */
export function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(" ");
}

/** A hover/focus tooltip; the trigger must be focusable for keyboard users. */
export function WithTip({ tip, children, className }: { tip: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cx("has-tip", className)}>
      {children}
      <span role="tooltip" className="tip">{tip}</span>
    </span>
  );
}

/** A completion bar with its percentage. */
export function Bar({ fraction, label }: { fraction: number; label?: string }) {
  const text = useText();
  const pct = Math.max(0, Math.min(1, fraction));
  return (
    <span className="bar-wrap">
      <span className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}>
        <span className="bar-fill" style={{ width: `${pct * 100}%` }} />
      </span>
      <span className="bar-label">{label ?? formatPercent(text, pct)}</span>
    </span>
  );
}

export function Requirements({ results }: { results: LeafResult[] }) {
  const text = useText();
  return (
    <span className="requirements">
      <span className="requirements-heading">{text.t("requirement.heading")}</span>
      {requirementLabels(results, text).map((r, i) => (
        <span key={i} className={r.met ? "req req-met" : "req req-unmet"} data-met={r.met}>
          {text.t(r.met ? "requirement.met" : "requirement.unmet", { label: r.label })}
        </span>
      ))}
    </span>
  );
}

export interface TabDef<K extends string> {
  key: K;
  label: string;
  disabled?: boolean;
  hint?: string;
}

export function TabBar<K extends string>({ tabs, active, onSelect, className, label }: {
  tabs: TabDef<K>[];
  active: K;
  onSelect: (key: K) => void;
  className?: string;
  label: string;
}) {
  return (
    <div className={cx("tab-bar", className)} role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={tab.key === active}
          disabled={tab.disabled}
          title={tab.hint}
          className={cx("tab", tab.key === active && "tab-active")}
          onClick={() => onSelect(tab.key)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
