Items are created through actions (e.g. pine logs from chopping wood or copper daggers in smithing). They are used as equipment, consumables, or crafting ingedients or bought/sold in shops.

Items have a primary type, like equipment, consumable, material, treasure, that determines how it can be used
They have a subtype. For equipment this could be a slot like headgear, primary weapon, etc. For material it could give hint about crafting skill that might use.
They have a rarity, which gives information about how important/valuable it is
They have a base_value. This will be modified in various ways in merchant mechanics but provides a baseline value of the item
Items are not instanced. Every copper dagger is identical to every other one. The way that differences are represented will be separate item entries. E.g. copper dagger +1, ... copper dagger +7 for higher quality results in smithing.
Items have a schema and json representation. Adding items to the game should just involve adding json entries