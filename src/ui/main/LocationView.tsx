/**
 * Location view (specs/ui-main-view): header, People, plot cards, the action/move grid, then
 * improvements. An open conversation replaces everything below the header; it is UI state that
 * closes when it ends, on Leave, when the main tab changes (this view unmounts) or when the
 * player leaves the location.
 */
import { useEffect, useState } from "react";
import { useCommand, useGame, useText } from "../store.ts";
import { ActionGrid } from "./ActionGrid.tsx";
import { DialoguePanel, type Conversation } from "./DialoguePanel.tsx";
import { ImprovementsSection } from "./ImprovementsSection.tsx";
import { PeopleSection } from "./PeopleSection.tsx";
import { PlotCards } from "./PlotCards.tsx";

export function LocationView() {
  const text = useText();
  const command = useCommand();
  const location = useGame((s) => s.location);
  const [talk, setTalk] = useState<Conversation | null>(null);
  const open = talk && talk.location === location ? talk : null;
  // Leaving the location ends the conversation for good, so returning doesn't reopen it.
  useEffect(() => {
    if (talk && talk.location !== location) setTalk(null);
  }, [talk, location]);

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
