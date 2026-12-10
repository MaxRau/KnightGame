A player is in one location at any time. A location has a set of actions that can be performed there. Some may be locked based on unmet conditions, which should be visible to the player.

Locations are linked to others to form a map graph. Moving to an adjacent location could be considered an action, and may be locked based on unmet criteria.

There will be a map view where the player can see and "fast travel" to all visited locations. This is equivalent to doing a shortest path set of move actions between the current and target location.

In addition to actions, locations can have NPCs. npcs can be locked/unlocked as well, and can give quests, unlock skills, etc. npcs/quests/factions will be part of phase 2 of implementation.

Locations have a json representation (like basically everything)