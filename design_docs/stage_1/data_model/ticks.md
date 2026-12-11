The core engine running the game should be a tick loop. There should be a way to add/remove effects over time (active actions, combat steps, timed buffs etc) to a "tick loop".

There should be an overarching "tick" system. A tick is an unspecified slice of time used as a fundamental unit. We should be able to calculate all effects that are happening over time for a given number of ticks. This allows offline catchup and frame rate independent calculations. It allows us to speed up/down the simulation (this is likely unlockable in the game).

By default the tick loop would move forward at some speed, e.g. 1000 ticks per second. So an action the player is undertaking with a base action time of 2000 would be executed every 2 seconds.