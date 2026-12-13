/** Inventory view (specs/ui-inventory-view): sections, badges, Use, Equip and Delete. */
import { useState } from "react";
import { ITEM_TYPES, type GearSlot } from "../../content/schema.ts";
import { unlockedQuickSlots } from "../../sim/equipment.ts";
import type { InventoryEntry } from "../../sim/inventory.ts";
import { cx } from "../common.tsx";
import { useCommand, useContent, useGame, useText } from "../store.ts";
import { ItemList } from "./ItemList.tsx";

export function InventoryView() {
  const text = useText();
  const content = useContent();
  const coins = useGame((s) => s.coins);
  const hasItems = useGame((s) => Object.keys(s.inventory).length > 0);
  return (
    <section className="inventory-view">
      <p className="coins" data-testid="coins">{text.t("inventory.coins", { amount: coins })}</p>
      {!hasItems ? (
        <p className="empty">{text.t("inventory.empty")}</p>
      ) : (
        <ItemList>
          {(entries) =>
            ITEM_TYPES.map((type) => {
              const inSection = entries.filter((e) => content.items[e.item]?.type === type);
              if (inSection.length === 0) return null;
              return (
                <section key={type} className="item-section" data-section={type} aria-label={text.t(`itemSection.${type}`)}>
                  <h3>{text.t(`itemSection.${type}`)}</h3>
                  <ul>
                    {inSection.map((e) => <InventoryRow key={e.item} entry={e} />)}
                  </ul>
                </section>
              );
            })
          }
        </ItemList>
      )}
    </section>
  );
}

function InventoryRow({ entry }: { entry: InventoryEntry }) {
  const text = useText();
  const content = useContent();
  const command = useCommand();
  const def = content.items[entry.item]!;
  const quickSlots = useGame((s, c) => unlockedQuickSlots(s, c));
  const [choosingSlot, setChoosingSlot] = useState(false);
  const [deleteCount, setDeleteCount] = useState(1);
  const [confirming, setConfirming] = useState(false);
  const name = text.name("item", entry.item);
  const count = Math.max(1, Math.min(entry.free, deleteCount));

  const equip = () => {
    if (def.type === "equipment") command({ type: "equip", slot: { gear: def.subtype as GearSlot }, item: entry.item });
    else setChoosingSlot(!choosingSlot);
  };

  return (
    <li className={cx("item-row", `rarity-${def.rarity}`)} data-item={entry.item}>
      <div className="item-main" title={text.describe("item", entry.item)}>
        <span className="item-name">{name}</span>{" "}
        <span className="item-qty">
          {entry.equipped > 0
            ? text.t("inventory.quantityEquipped", { count: entry.owned, equipped: entry.equipped })
            : text.t("inventory.quantity", { count: entry.owned })}
        </span>{" "}
        <span className="item-rarity">{text.t(`rarity.${def.rarity}`)}</span>
        {entry.equipped > 0 && <span className="badge badge-equipped">{text.t("inventory.equippedBadge")}</span>}
        {entry.quickSlotted && <span className="badge badge-quick">{text.t("inventory.quickBadge")}</span>}
      </div>
      <div className="item-actions">
        {def.type === "consumable" && (
          <button type="button" onClick={() => command({ type: "useItem", item: entry.item })}>{text.t("inventory.use")}</button>
        )}
        {(def.type === "equipment" || def.type === "consumable") && (
          <button type="button" aria-expanded={def.type === "consumable" ? choosingSlot : undefined} onClick={equip}>{text.t("inventory.equip")}</button>
        )}
        {entry.free === 0 ? (
          <>
            <button type="button" disabled title={text.t("inventory.unequipFirst")}>{text.t("inventory.delete")}</button>
            <span className="hint">{text.t("inventory.unequipFirst")}</span>
          </>
        ) : (
          <>
            <input
              type="number"
              className="delete-count"
              aria-label={text.t("inventory.deleteCount")}
              min={1}
              max={entry.free}
              value={count}
              onChange={(e) => setDeleteCount(Number(e.target.value))}
            />
            <button type="button" onClick={() => setConfirming(true)}>{text.t("inventory.delete")}</button>
          </>
        )}
      </div>
      {choosingSlot && (
        <div className="quick-slot-chooser" role="group" aria-label={text.t("inventory.chooseQuickSlot")}>
          <span>{text.t("inventory.chooseQuickSlot")}</span>
          {quickSlots === 0 && <span className="hint">{text.t("inventory.noQuickSlot")}</span>}
          {Array.from({ length: quickSlots }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                command({ type: "equip", slot: { quick: i }, item: entry.item });
                setChoosingSlot(false);
              }}
            >
              {text.t("slot.quick", { index: i + 1 })}
            </button>
          ))}
        </div>
      )}
      {confirming && (
        <div className="confirm" role="alertdialog" aria-label={text.t("inventory.confirmDelete", { count, item: name })}>
          <span>{text.t("inventory.confirmDelete", { count, item: name })}</span>
          <button
            type="button"
            onClick={() => {
              command({ type: "deleteItem", item: entry.item, count });
              setConfirming(false);
              setDeleteCount(1);
            }}
          >
            {text.t("common.confirm")}
          </button>
          <button type="button" onClick={() => setConfirming(false)}>{text.t("common.cancel")}</button>
        </div>
      )}
    </li>
  );
}
