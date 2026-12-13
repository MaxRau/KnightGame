import { createRoot } from "react-dom/client";
import { bundledContent } from "./content/bundled.ts";
import { attachPageLifecycle, browserClock, createDriver } from "./driver/driver.ts";
import { startSession } from "./persistence/save.ts";
import { App } from "./ui/App.tsx";

const content = bundledContent();
const session = startSession(localStorage, content, Date.now(), (Math.random() * 2 ** 32) >>> 0);
const driver = createDriver({
  content,
  state: session.state,
  storage: localStorage,
  clock: browserClock,
  autosaveEnabled: session.status !== "broken",
});
attachPageLifecycle(driver, window, document);

if (process.env.DEV_HOOKS === "true") {
  const { installDevHook } = await import("./driver/devHook.ts");
  installDevHook(driver, window);
}

driver.start();

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Missing #root element");
createRoot(rootEl).render(<App driver={driver} session={session} />);
