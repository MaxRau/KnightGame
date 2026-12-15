/** Plot cards (specs/ui-plots-view): one card per plot, grouped by kind, whose main button shows its next step. */
import { useState } from "react";
import { freeHands, handCapacity } from "../../sim/hands.ts";
import { growTicks, plotsAt, plotStatus, sowOptions, type PlotStatus, type SowOption } from "../../sim/plots.ts";
import { Bar, cx, Requirements } from "../common.tsx";
import { formatClock, formatPercent } from "../format.ts";
import { useCommand, useGame, useText } from "../store.ts";
import { useUiState } from "../uiState.tsx";
import { ActionDetailsPanel, ProgressBar } from "./ActionGrid.tsx";

export function PlotCards() {
  const text = useText();
  // Groups in order of each kind's first plot; plots keep content order within a group.
  const groups = useGame((s, c) => {
    const out: { kind: string; plots: string[] }[] = [];
    for (const p of plotsAt(s, c, s.location)) {
      const group = out.find((g) => g.kind === p.kind);
      if (group) group.plots.push(p.plot);
      else out.push({ kind: p.kind, plots: [p.plot] });
    }
    return out;
  });
  // Shown once any hand has been hired.
  const hands = useGame((s, c) => {
    const total = handCapacity(s, c);
    return total > 0 ? { free: freeHands(s, c), total } : null;
  });
  if (groups.length === 0) return null;
  return (
    <section className="plot-section" aria-label={text.t("plots.heading")}>
      {hands && <p className="hands-available" data-testid="hands-available">{text.t("plots.hands", hands)}</p>}
      {groups.map((g) => (
        <section key={g.kind} className="plot-group" data-kind={g.kind} aria-label={text.name("plotKind", g.kind)}>
          <h3 className="plot-group-heading">{text.name("plotKind", g.kind)}</h3>
          <ul className="plot-cards">
            {g.plots.map((id) => <PlotCard key={id} plot={id} />)}
          </ul>
        </section>
      ))}
    </section>
  );
}

/** The selected crop for a sow or hand selector: the remembered choice if still allowed, else the first allowed. */
function useCropChoice(key: string, options: SowOption[], allowed: (o: SowOption) => boolean): [string | undefined, (crop: string) => void] {
  const ui = useUiState();
  const chosen = ui.choice(key);
  const current = options.find((o) => o.crop === chosen && allowed(o)) ?? options.find(allowed);
  return [current?.crop, (crop) => ui.choose(key, crop)];
}

function PlotCard({ plot }: { plot: string }) {
  const text = useText();
  const command = useCommand();
  const status = useGame((s, c) => {
    const st = plotStatus(s, c, plot);
    // Whole seconds of growth, so the card re-renders about once per second.
    const growth = st.growth && { ...st.growth, elapsed: Math.floor(st.growth.elapsed / 1000) * 1000, remaining: Math.ceil(st.growth.remaining / 1000) * 1000 };
    return { ...st, growth, hand: st.hand && { ...st.hand, fraction: Math.round(st.hand.fraction * 100) / 100 } };
  });
  const options = useGame((s, c) => sowOptions(s, c, plot));
  const canHire = useGame((s, c) => c.plotKinds[c.plots[plot]!.kind]!.hiredHands && freeHands(s, c) > 0);
  const active = useGame((s) => {
    const a = s.activeAction;
    return a?.kind === "action" && a.target?.plot === plot ? a.id : null;
  });
  const [sowCrop, setSowCrop] = useCropChoice(`sow:${plot}`, options, (o) => o.affordable);
  const [handCrop, setHandCrop] = useCropChoice(`hand:${plot}`, options, () => true);
  const [open, setOpen] = useState(false);

  const stepActive = active === status.stepAction;
  const clearActive = status.clearAction !== null && active === status.clearAction;
  const isSow = status.stage === "prepared";
  const sowBlocked = isSow && !sowCrop;
  const ready = status.stage === "ready";

  const onStep = () => {
    if (stepActive) return void command({ type: "stopAction" });
    if (sowBlocked) return;
    command(isSow ? { type: "startAction", action: status.stepAction, plot, crop: sowCrop } : { type: "startAction", action: status.stepAction, plot });
  };

  return (
    <li className={cx("plot-card", status.locked && "locked")} data-plot={plot} data-stage={status.stage}>
      <header className="plot-header">
        <span className="plot-name">{text.name("plot", plot)}</span>
        <span className="plot-stage">{stageLabel(text, status)}</span>
      </header>

      {status.locked ? (
        <Requirements results={status.requirements} />
      ) : (
        <>
          {status.growth && status.stage === "growing" && (
            <span className="plot-growth">
              <span className="growth-bar" role="progressbar" aria-label={text.t("plot.growth")} aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={Math.round((status.growth.elapsed / status.growth.total) * 100)}>
                <span className="growth-fill" style={{ width: `${(status.growth.elapsed / status.growth.total) * 100}%` }} />
              </span>
              <span className="growth-label">{text.t("plot.remaining", { time: formatClock(text, status.growth.remaining) })}</span>
            </span>
          )}

          {status.hand ? (
            <HandStatus hand={status.hand} onRelease={() => command({ type: "releaseHand", plot })} />
          ) : (
            <>
              {isSow && (
                <CropSelect label={text.t("plot.cropSelect")} options={options} value={sowCrop} onChange={setSowCrop} disableUnaffordable />
              )}
              <button
                type="button"
                className={cx("action-button", "step-button", ready && "step-ready", stepActive && "active", sowBlocked && "locked")}
                aria-pressed={stepActive}
                aria-disabled={sowBlocked}
                onClick={onStep}
              >
                <span className="action-label">{text.name("action", status.stepAction)}</span>
                {stepActive && <ProgressBar />}
              </button>
              <button type="button" className="details-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
                {text.t("action.details")}
              </button>
              {open && <StepDetails status={status} sowCrop={sowCrop} />}
              {status.clearAction && (
                <button
                  type="button"
                  className={cx("action-button", "clear-button", clearActive && "active")}
                  aria-pressed={clearActive}
                  onClick={() => command(clearActive ? { type: "stopAction" } : { type: "startAction", action: status.clearAction!, plot })}
                >
                  <span className="action-label">{text.name("action", status.clearAction)}</span>
                  {clearActive && <ProgressBar />}
                </button>
              )}
              {canHire && (
                <span className="hand-assign">
                  <CropSelect label={text.t("plot.hand.cropSelect")} options={options} value={handCrop} onChange={setHandCrop} />
                  <button type="button" className="hand-button" disabled={!handCrop}
                    onClick={() => handCrop && command({ type: "assignHand", plot, crop: handCrop })}>
                    {text.t("plot.hand.assign")}
                  </button>
                </span>
              )}
            </>
          )}
        </>
      )}
    </li>
  );
}

function stageLabel(text: ReturnType<typeof useText>, status: PlotStatus): string {
  const crop = status.crop ? text.name("crop", status.crop) : "";
  return text.t(`plot.stage.${status.stage}`, { crop });
}

function CropSelect({ label, options, value, onChange, disableUnaffordable = false }: {
  label: string;
  options: SowOption[];
  value: string | undefined;
  onChange: (crop: string) => void;
  disableUnaffordable?: boolean;
}) {
  const text = useText();
  return (
    <select className="crop-select" aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.crop} value={o.crop} disabled={disableUnaffordable && !o.affordable}>
          {text.t("plot.cropOption", { crop: text.name("crop", o.crop), owned: o.owned })}
        </option>
      ))}
    </select>
  );
}

function HandStatus({ hand, onRelease }: { hand: NonNullable<PlotStatus["hand"]>; onRelease: () => void }) {
  const text = useText();
  const step = hand.idle ? text.t("plot.hand.idle") : text.t(`plot.hand.step.${hand.step ?? "waiting"}`);
  return (
    <div className="hand-status">
      <p className="hand-worked">{text.t("plot.hand.worked")}</p>
      <p className="hand-crop">{text.t("plot.hand.crop", { crop: text.name("crop", hand.crop) })}</p>
      <p className="hand-step">{step}</p>
      {hand.step && !hand.idle && <Bar fraction={hand.fraction} />}
      <button type="button" className="hand-button" onClick={onRelease}>{text.t("plot.hand.release")}</button>
    </div>
  );
}

/** The step's action details, plus the growth time (Sow) or the yield table and tithe note (Harvest). */
function StepDetails({ status, sowCrop }: { status: PlotStatus; sowCrop: string | undefined }) {
  const text = useText();
  const extra = useGame((s, c) => {
    const kind = c.plotKinds[status.kind]!;
    if (status.stage === "prepared" && sowCrop) return { growTicks: growTicks(s, c, status.plot, sowCrop), yields: null, tithe: null };
    if (status.stage === "ready" && status.crop) {
      return { growTicks: null, yields: c.crops[status.crop]!.yields, tithe: kind.tithed ? c.game.harvestTithe : null };
    }
    return { growTicks: null, yields: null, tithe: null };
  });
  return (
    <div className="step-details">
      <ActionDetailsPanel action={status.stepAction} />
      {extra.growTicks !== null && <p>{text.t("details.growTime", { time: formatClock(text, extra.growTicks) })}</p>}
      {extra.yields && (
        <>
          <p>{text.t("details.yields")}</p>
          <ul className="yield-table">
            {extra.yields.map((y, i) => {
              const args = {
                item: text.name("item", y.item),
                range: y.min === y.max ? y.min : text.t("details.range", { min: y.min, max: y.max }),
                chance: formatPercent(text, y.chance),
              };
              return <li key={i}>{text.t(extra.tithe !== null && !y.tithed ? "details.yieldUntithed" : "details.drop", args)}</li>;
            })}
          </ul>
          {extra.tithe !== null && <p className="tithe-note">{text.t("details.tithe", { share: formatPercent(text, 1 - extra.tithe) })}</p>}
        </>
      )}
    </div>
  );
}
