# NEO Ragdoll Lab

An active ragdoll sandbox for Windows and Mac, made in Godot 4.8 with Jolt physics. Controls and how the physics works: [README.txt](README.txt).

GitHub Actions builds and tests every change. On `main` it replaces both downloads in the [`neo-ragdoll-lab` release](https://github.com/dieganix-neo/neoragdoll-site/releases/tag/neo-ragdoll-lab).

- `cat.gd` the physical character, `anim.gd` the hidden animated skeleton it chases, `fighter.gd` the mind of the others, `guns.gd` guns and explosions, `web.gd` the webs, `marks.gd` the aim rings, `fx.gd` flashes and smoke, `level.gd` the room, `main.gd` input, camera and spawning, `hud.gd` the text and settings.
- Scripted tests: `godot --headless --fixed-fps 60 --path . -- climb3 who=neo`. The names are the `t_...` functions in `dev/test.gd`. Add `shot=/tmp/x every=.5` without `--headless` for pictures.
- `python3 dev/make_doll.py` builds the white character, `python3 dev/make_doll.py neo` builds Neo from the same body (needs torch, scipy, scikit-image).
- `python3 dev/make_sounds.py` makes the gun sounds.
- `./build.sh` builds both versions into `build/` (Linux, with Godot's export templates installed). The version number is `config/version` in `project.godot`.
- The Mac app has no paid Apple signature, so the first open needs System Settings, Privacy & Security, Open Anyway.
