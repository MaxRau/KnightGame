/**
 * The one way to show a modal dialog. It is portalled into document.body so that it always
 * sits above the page's grid regions: a dialog rendered inside a region (for example the top
 * bar) can otherwise be painted over by a later region, which then takes its clicks.
 */
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "./common.tsx";

export function Modal({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return createPortal(
    <div className="dialog-backdrop">
      <div className={cx("dialog", className)} role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
