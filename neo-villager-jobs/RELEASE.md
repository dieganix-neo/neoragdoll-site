Villagers only look for a job block within **5 blocks** of them, instead of 48. It is a gamerule, so you can change it any time:

- `/gamerule villager_job_radius 5` is the default
- Any number from 0 to 48 works. 48 is normal Minecraft, and 0 means they take no new jobs
- The distance is measured in a straight line from the villager to the block
- Villagers who already have a job keep it, and beds and bells work as usual

**Install:** for a Fabric server on Minecraft 26.4. Put **neo-villager-jobs.jar** in the server's `mods` folder and restart it. Players don't need to install anything.
