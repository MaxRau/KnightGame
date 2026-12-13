/**
 * Development-only speed multiplier (design D8). Rendered only when the build sets DEV_HOOKS,
 * so production builds drop it along with window.__game.
 */
import { useState } from "react";
import { cx } from "./common.tsx";
import { useGameContext } from "./store.ts";

export const SPEEDS = [0, 1, 10, 100] as const;

export function SpeedControl() {
  const { driver, text } = useGameContext();
  const [speed, setSpeed] = useState(driver.getSpeed());
  const choose = (n: number) => {
    driver.setSpeed(n);
    setSpeed(n);
  };
  return (
    <span className="speed-control" data-testid="speed-control" role="group" aria-label={text.t("app.speed")}>
      {SPEEDS.map((n) => (
        <button key={n} type="button" aria-pressed={speed === n} className={cx(speed === n && "speed-active")} onClick={() => choose(n)}>
          {n === 0 ? text.t("speed.pause") : text.t("speed.multiplier", { n })}
        </button>
      ))}
    </span>
  );
}
