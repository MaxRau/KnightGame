/** Equipment view (specs/ui-equipment-view): grouped slots, loadout tabs, quick slots, picker. */
import { useState } from "react";
import { CORE_ATTRIBUTES } from "../../content/schema.ts";
import { equipPreview, loadoutView, SLOT_GROUPS } from "../../sim/equipment.ts";
import { LOADOUT_COUNT, type SlotRef } from "../../sim/types.ts";
import { cx, signed } from "../common.tsx";
import { useCommand, useGame, useText } from "../store.ts";
import { ItemList } from "./ItemList.tsx";

export function EquipmentView() {
  const text = useText();
  const command = useCommand();
  const active = useGame((s) => s.activeLoadout);
  const view = useGame((s, c) => loadoutView(s, c, s.activeLoadout));
  const locks = useGame((s, c) => Array.from({ length: LOADOUT_COUNT }, (_, i) => loadoutView(s, c, i).locked));
  const [picking, setPicking] = useState<SlotRef | null>(null);

  const slotLabel = (slot: SlotRef) => ("gear" in slot ? text.t(`slot.${slot.gear}`) : text.t("slot.quick", { index: slot.quick + 1 }));

  return (
    <section className="equipment-view">
      <div className="loadout-tabs" role="tablist" aria-label={text.t("tab.equipment")}>
        {locks.map((locked, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-disabled={locked}
            title={locked ? text.t("equipment.loadoutLockedHint") : undefined}
            className={cx("tab", i === active && "tab-active", locked && "locked")}
            onClick={() => {
              if (!locked && i !== active) command({ type: "switchLoadout", index: i });
            }}
          >
            {text.t(locked ? "equipment.loadoutLocked" : "equipment.loadout", { index: i + 1 })}
          </button>
        ))}
      </div>

      {SLOT_GROUPS.map(({ group, slots }) => (
        <section key={group} className="slot-group" aria-label={text.t(`slotGroup.${group}`)}>
          <h3>{text.t(`slotGroup.${group}`)}</h3>
          <ul>
            {group === "consumables"
              ? view.quick.map((q) => (
                  <li key={q.index} className={cx("slot", q.locked && "locked")} data-slot={`quick${q.index}`}>
                    <span className="slot-name">{slotLabel({ quick: q.index })}</span>
                    {q.locked ? (
                      <span className="hint">{text.t("equipment.quickLocked")}</span>
                    ) : (
                      <>
                        <button type="button" className="slot-item" onClick={() => setPicking({ quick: q.index })}>
                          {q.item ? text.t("equipment.quickItem", { item: text.name("item", q.item), count: q.quantity }) : text.t("equipment.empty")}
                        </button>
                        {q.item && (
                          <button type="button" disabled={q.quantity === 0} onClick={() => command({ type: "useQuickSlot", index: q.index })}>
                            {text.t("equipment.use")}
                          </button>
                        )}
                      </>
                    )}
                  </li>
                ))
              : slots.map((slot) => {
                  const g = view.gear.find((x) => x.slot === slot)!;
                  return (
                    <li key={slot} className={cx("slot", g.missing && "missing")} data-slot={slot}>
                      <span className="slot-name">{slotLabel({ gear: slot })}</span>
                      <button type="button" className="slot-item" onClick={() => setPicking({ gear: slot })}>
                        {g.item ? text.name("item", g.item) : text.t("equipment.empty")}
                      </button>
                      {g.missing && <span className="missing-marker">{text.t("equipment.missing")}</span>}
                    </li>
                  );
                })}
          </ul>
        </section>
      ))}

      {picking && <SlotPicker slot={picking} title={text.t("picker.title", { slot: slotLabel(picking) })} onClose={() => setPicking(null)} />}
    </section>
  );
}

const UNEQUIP = Symbol("unequip");

export function SlotPicker({ slot, title, onClose }: { slot: SlotRef; title: string; onClose: () => void }) {
  const text = useText();
  const command = useCommand();
  const [selected, setSelected] = useState<string | typeof UNEQUIP | null>(null);
  const base = "gear" in slot ? { types: ["equipment" as const], subtypes: [slot.gear] } : { types: ["consumable" as const] };
  const preview = useGame((s, c) => (selected === null ? null : equipPreview(s, c, slot, selected === UNEQUIP ? null : selected)));

  const confirm = () => {
    if (selected === null) return;
    const r = selected === UNEQUIP ? command({ type: "unequip", slot }) : command({ type: "equip", slot, item: selected });
    if (r.ok) onClose();
  };

  return (
    <div className="popover slot-picker" role="dialog" aria-label={title}>
      <h3>{title}</h3>
      <button type="button" className={cx("pick", selected === UNEQUIP && "picked")} aria-pressed={selected === UNEQUIP} onClick={() => setSelected(UNEQUIP)}>
        {text.t("picker.unequip")}
      </button>
      <ItemList base={base} showTypeFilter={false}>
        {(entries) => (
          <ul className="pick-list">
            {entries.map((e) => (
              <li key={e.item}>
                <button type="button" className={cx("pick", selected === e.item && "picked")} aria-pressed={selected === e.item} data-item={e.item} onClick={() => setSelected(e.item)}>
                  {text.name("item", e.item)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </ItemList>
      <div className="preview" aria-live="polite">
        {preview === null ? (
          <p className="hint">{text.t("picker.selectPrompt")}</p>
        ) : Object.keys(preview).length === 0 ? (
          <p>{text.t("picker.noChange")}</p>
        ) : (
          <>
            <p>{text.t("picker.preview")}</p>
            <ul>
              {Object.entries(preview).map(([attr, delta]) => (
                <li key={attr} className={delta > 0 ? "delta-up" : "delta-down"} data-attribute={attr}>
                  {text.t("picker.delta", { attribute: attributeShortName(text, attr), amount: signed(delta) })}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="picker-actions">
        <button type="button" disabled={selected === null} onClick={confirm}>{text.t(selected === UNEQUIP ? "common.confirm" : "picker.equip")}</button>
        <button type="button" onClick={onClose}>{text.t("common.cancel")}</button>
      </div>
    </div>
  );
}



/** "STR" for core attributes; the full name otherwise. */
export function attributeShortName(text: ReturnType<typeof useText>, attr: string): string {
  return (CORE_ATTRIBUTES as readonly string[]).includes(attr) ? text.t(`attrShort.${attr as (typeof CORE_ATTRIBUTES)[number]}`) : text.name("attribute", attr);
}
