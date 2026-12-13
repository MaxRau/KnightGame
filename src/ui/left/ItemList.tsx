/**
 * Shared item list controls (design D4): search, type/rarity/equipped filters and sorting over
 * the sim's inventory query. Used by the inventory and the equipment slot picker.
 */
import { useState, type ReactNode } from "react";
import { ITEM_TYPES, RARITIES, type ItemType, type Rarity } from "../../content/schema.ts";
import { queryInventory, type InventoryEntry, type InventoryQuery, type InventorySortKey } from "../../sim/inventory.ts";
import { useGame, useText } from "../store.ts";

const SORT_KEYS: InventorySortKey[] = ["name", "quantity", "rarity", "value"];
type EquippedFilter = "all" | "equipped" | "unequipped";

export interface ItemListProps {
  /** Fixed restriction applied before the player's filters (e.g. the picker's slot). */
  base?: Pick<InventoryQuery, "types" | "subtypes">;
  showTypeFilter?: boolean;
  children: (entries: InventoryEntry[]) => ReactNode;
}

export function ItemList({ base, showTypeFilter = true, children }: ItemListProps) {
  const text = useText();
  const [search, setSearch] = useState("");
  const [type, setType] = useState<ItemType | "">("");
  const [rarity, setRarity] = useState<Rarity | "">("");
  const [equipped, setEquipped] = useState<EquippedFilter>("all");
  const [sortBy, setSortBy] = useState<InventorySortKey>("name");
  const [dir, setDir] = useState<"asc" | "desc">("asc");

  const query: InventoryQuery = {
    ...base,
    ...(type ? { types: [type] } : {}),
    ...(rarity ? { rarities: [rarity] } : {}),
    ...(equipped !== "all" ? { equipped: equipped === "equipped" } : {}),
    search,
    sort: { by: sortBy, dir },
  };
  const resolver = { name: (id: string) => text.name("item", id), description: (id: string) => text.describe("item", id) };
  const entries = useGame((s, c) => {
    const all = queryInventory(s, c, query, resolver);
    // A fixed type restriction and a type filter combine as an intersection.
    return base?.types && type ? all.filter((e) => base.types!.includes(c.items[e.item]!.type)) : all;
  });

  return (
    <div className="item-list">
      <div className="item-controls">
        <input type="search" aria-label={text.t("list.search")} placeholder={text.t("list.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
        {showTypeFilter && (
          <label>
            {text.t("list.type")}
            <select value={type} onChange={(e) => setType(e.target.value as ItemType | "")}>
              <option value="">{text.t("list.all")}</option>
              {ITEM_TYPES.map((t) => <option key={t} value={t}>{text.t(`itemType.${t}`)}</option>)}
            </select>
          </label>
        )}
        <label>
          {text.t("list.rarity")}
          <select value={rarity} onChange={(e) => setRarity(e.target.value as Rarity | "")}>
            <option value="">{text.t("list.all")}</option>
            {RARITIES.map((r) => <option key={r} value={r}>{text.t(`rarity.${r}`)}</option>)}
          </select>
        </label>
        <label>
          {text.t("list.equipped")}
          <select value={equipped} onChange={(e) => setEquipped(e.target.value as EquippedFilter)}>
            <option value="all">{text.t("list.all")}</option>
            <option value="equipped">{text.t("list.equippedOnly")}</option>
            <option value="unequipped">{text.t("list.unequippedOnly")}</option>
          </select>
        </label>
        <label>
          {text.t("list.sort")}
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as InventorySortKey)}>
            {SORT_KEYS.map((k) => <option key={k} value={k}>{text.t(`sort.${k}`)}</option>)}
          </select>
        </label>
        <label>
          {text.t("list.direction")}
          <select value={dir} onChange={(e) => setDir(e.target.value as "asc" | "desc")}>
            <option value="asc">{text.t("sort.asc")}</option>
            <option value="desc">{text.t("sort.desc")}</option>
          </select>
        </label>
      </div>
      {entries.length === 0 ? <p className="empty">{text.t("list.noMatches")}</p> : children(entries)}
    </div>
  );
}
