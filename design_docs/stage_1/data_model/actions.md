Every action increases one or more subskills. There is a action time (suggest better name), ticks taken can be affected by attributes. There is a success rate, which again is based on attributes. Actions can only be taken in particular locations. Actions may be grayed out if not yet available, in which case the unlock conditions should be visible to the player.

Actions can produce items or coins in the player inventory. Actions can increase standing with NPCs or factions (tbd). There should be a table of possible items produced and their probability

Example action
Chop pine tree:
Available in a particular forest location. Unlocked by woodcutting level 0. Speed/success based on axe item stats, strength attribute, and woodcutting skill. Increases woodcutting.
Success produces pine logs, occasionally branches. Very occasionally other forestry items (bird eggs, mushrooms)
Consumes stamina and small chance of injuring yourself on critically bad rolls

There should a standardized schema and a json representation for each action. This would allow new actions to be added purely through json (specifying the subskills, items dropped, attributes needed to make it work, etc). Then a location could specify the action being available and unlock condition

