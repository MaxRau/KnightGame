I am picturing 3 types of attributes:
1) Core Attributes
This would be a set of centrally important attributes used in many calculations. Increasing them through subskill levels would be a core part of the game's progression. They'd be loosely ties to the skill categories.
Examples: Strength, Dexterity, Perception, Endurance, Charisma, Luck. Need to finalize this list.

2) Special Attributes:
These would be used in fewer calculations, they are not derived from core attributes. Rarely, a subskill might increase these. These would be highly impactful in some set of calculations.
Examples: Damage Reduction (flat subtraction when damage is dealt), Fire Resistance, Herb Quantity

3) Derived Attributes:
These are calculated based on other attributes. They are not increased directly. They are used in systems and may or may not be visible to the player.

Example: During a swordifght there could be an Attack Rating derived attribute. It might be used in calculations alongside other derived attributes like opponent's armor class + RNG to determine if attacks hit. It could be calculated as follows (not finalized example):

Attack Rating = weapon_attr(STR/AGI depending on weapon_type)\*weapon_quality_mod/100 \* weapon_subskill_level_bonus * (1+(luck/100))+ to_hit_bonus(special attribute)

I'm imagining skill levels and equipment increases core and special attributes. Derived attributed are usually used within the combat/crafting systems themselves.

