/**
 * Location view (specs/ui-main-view): header, People, plot cards, the action/move grid, then
 * improvements. An open conversation replaces everything below the header; it is UI state that
 * closes when it ends, on Leave, when the main tab changes or when the player leaves the
 * location. A fast turn-in from the Quests tab opens its conversation here on arrival.
 */
import { useEffect, useRef } from "react";
import { useCommand, useGame, useText } from "../store.ts";
import { useUiState } from "../uiState.tsx";
import { ActionGrid } from "./ActionGrid.tsx";
import { DialoguePanel } from "./DialoguePanel.tsx";
import { ImprovementsSection } from "./ImprovementsSection.tsx";
import { PeopleSection } from "./PeopleSection.tsx";
import { PlotCards } from "./PlotCards.tsx";

export function LocationView() {
  const text = useText();
  const command = useCommand();
  const { talk, setTalk, turnIn, setTurnIn } = useUiState();
  const location = useGame((s) => s.location);
  const activity = useGame((s) => s.activeAction?.kind ?? null);
  const open = talk && talk.location === location ? talk : null;

  // Leaving the location ends the conversation for good, so returning doesn't reopen it.
  useEffect(() => {
    if (talk && talk.location !== location) setTalk(null);
  }, [talk, location, setTalk]);

  // A pending turn-in waits while travelling. Arriving idle at its destination opens the
  // conversation at the turn-in node; stopping elsewhere or starting other work cancels it.
  // Until the travel has been seen, an idle state elsewhere may just not be published yet.
  const sawTravel = useRef(false);
  useEffect(() => {
    if (!turnIn) {
      sawTravel.current = false;
      return;
    }
    if (activity === "move") {
      sawTravel.current = true;
      return;
    }
    const arrived = activity === null && location === turnIn.location;
    if (!arrived && !sawTravel.current) return;
    setTurnIn(null);
    if (arrived) {
      const r = command({ type: "openConversation", npc: turnIn.npc });
      if (r.ok) setTalk({ npc: turnIn.npc, node: turnIn.node, location });
    }
  }, [turnIn, activity, location]);

  const startTalk = (npc: string) => {
    const r = command({ type: "openConversation", npc });
    if (r.ok && r.reply?.node) setTalk({ npc, node: r.reply.node, location });
  };

  return (
    <section className="location-view">
      <header className="location-header">
        <h2 data-testid="location">{text.name("location", location)}</h2>
        <p className="location-description">{text.describe("location", location)}</p>
      </header>
      {open ? (
        <DialoguePanel talk={open} onNode={(node) => setTalk({ ...open, node })} onClose={() => setTalk(null)} />
      ) : (
        <>
          <PeopleSection onTalk={startTalk} />
          <PlotCards />
          <ActionGrid />
          <ImprovementsSection />
        </>
      )}
    </section>
  );
}
