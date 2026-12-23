# NEO Villager Jobs

A small server mod that adds the gamerule `villager_job_radius` to a Fabric 26.4 server. Players join with normal Minecraft.
What it does and how to install it is in [RELEASE.md](RELEASE.md).

It is a mod because a datapack can't add a gamerule or change how far villagers look.

- `GameRulesMixin.java`: adds the gamerule
- `AcquirePoiMixin.java`: limits a villager's own search for a job block
- `YieldJobSiteMixin.java`: the same limit when one villager hands a job block to another

Needs Java 25 and Python 3:

```
python3 build.py    # makes build/neo-villager-jobs.jar
python3 test.py     # starts a real server and checks which job blocks villagers find
```

Every merge to `main` that changes this folder puts the new jar in the `neo-villager-jobs` release.
