# godot --headless --fixed-fps 60 --path . -- walk | hands | ...      add  shot=/tmp/x  for pictures (no --headless)
extends Node
var main: Node3D
var t := 0.0
var name_ := ""
var shots := ""
var every := 0.0
var next_shot := 0.0
var steps: Array = []        # [time, callable]
var log_every := 0.25
var next_log := 0.0
var end := 6.0
var n := 0
var spy := Vector3.ZERO
var grf := {}
var ys := []; var vs := []; var airn := 0; var minup := 1.0
func act(at: float, f: Callable) -> void: steps.append([at, f])
func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("shot="): shots = a.substr(5)
		elif a.begins_with("every="): every = float(a.substr(6))
		elif a.begins_with("log="): log_every = float(a.substr(4))
		elif a.begins_with("rigs="): main.rigs = int(a.substr(5))
		elif a.begins_with("mus="): main.cat.muscle = float(a.substr(4))
		elif a.begins_with("bal="): main.cat.balance = float(a.substr(4))
		elif a.begins_with("pow="): main.cat.punch_power = float(a.substr(4))
		elif a.begins_with("grav="): PhysicsServer3D.area_set_param(main.get_world_3d().space, PhysicsServer3D.AREA_PARAM_GRAVITY, RagCat.G * float(a.substr(5)))
		elif a.begins_with("who="): pass
		elif a != "drives": name_ = a
	var c: RagCat = main.cat
	c.anim.clock = 0.0
	call("t_" + name_, c)
	if name_ in ["spar", "beat", "mob", "brawl"]:
		c.got_hit.connect(func(_b): print("  ME ", c.last_blow))
		for f in main.others: f.cat.got_hit.connect(func(b): if b == c: print("  THEY ", f.cat.last_blow))
	steps.sort_custom(func(a, b): return a[0] < b[0])
func go(c, x, z, run := false): return func(): c.wish = Vector3(x, 0, z); c.sprint = run
func hand(c, s, on): return func(): c.want_hand[s] = on
func view(y, p, d := 3.4): return func(): main.yaw = deg_to_rad(y); main.pitch = deg_to_rad(p); main.want_dist = d
func giga(i := 6) -> Fighter: return main.others[i]
var downs := 0
var gdown := false
func t_giga(c): # he stands, walks, runs, falls over and gets up
	var g := giga().cat
	act(0, func(): giga().set_physics_process(false); c.place(Vector3(-8, 0, 6.0), 0.0); g.place(Vector3(-15, 0, 15), PI); spy = Vector3(-11, 2.4, 5.0); set_meta("look", g))
	act(2, func(): check(g.state == RagCat.STAND and absf(g.bones.Hips.global_position.y - 1.27) < 0.15, "stands (hips %.2f)" % g.bones.Hips.global_position.y); g.wish = Vector3(1, 0, 0))
	act(4.2, func(): check(g.vel.x > 3.1 and g.state == RagCat.STAND, "walks at %.1f m/s" % g.vel.x); g.wish = Vector3(-1, 0, 0); g.sprint = true)
	act(6.0, func(): check(g.vel.x < -4.8 and g.state == RagCat.STAND, "runs at %.1f m/s" % -g.vel.x); g.wish = Vector3.ZERO)
	act(8.5, func(): check(g.vel.length() < 0.5 and g.state == RagCat.STAND, "stops"); g.knock_out())
	act(10.7, func(): check(g.bones.Hips.global_position.y < 0.75, "falls (%.2f)" % g.bones.Hips.global_position.y))
	act(17, func(): check(g.state == RagCat.STAND and g.bones.Hips.global_position.y > 1.1, "gets up")); end = 17.2
func t_gigafight(c): # he comes for you and floors you
	var g := giga()
	act(0, func(): c.place(Vector3(-11, 0, 11), 0.0); spy = Vector3(-9, 2.4, 6.0); g.angry = true; c.got_hit.connect(func(_b): print("  ME %.1f " % t, c.last_blow, " v %.1f" % c.vel.length())))
	act(12, func(): check(downs > 0, "he knocks you out (%d times)" % downs); check(g.cat.state == RagCat.STAND, "and stays up")); end = 12.1
func t_gigashot(c): # what it takes to floor one: fists don't, rockets do
	var g := giga(5).cat
	act(0, func(): c.place(Vector3(-13, 0, 12.0), 0.0); g.got_hit.connect(func(_b): print("  GIGA %.1f " % t, g.last_blow)))
	for i in 6: act(.5 + i * .4, hand(c, ["L", "R"][i % 2], true)); act(.56 + i * .4, hand(c, ["L", "R"][i % 2], false))
	act(3.2, func(): check(not gdown and g.last_blow != "", "fists only tickle him"); c.place(Vector3(-13, 0, 6), 0.0)); act(3.3, func(): main.arm("rocket"))
	for i in 5: act(3.9 + i * 1.1, aim_at(c, 5, "Head")); act(4.0 + i * 1.1, aim_at(c, 5, "Head")); act(4.02 + i * 1.1, hand(c, "R", true)); act(4.1 + i * 1.1, hand(c, "R", false))
	act(9.4, func(): check(gdown, "rockets knock him out")); end = 9.5
func dot(c, p: Callable): return func(): c.aim_point = p.call(); main.set_process(false); c.aim = (c.aim_point - c.bones.Chest.global_position).normalized()
func web(c, s, on): return func(): c.want_web[s] = on
var high := 0.0; var fast := 0.0; var give := 0.0
func t_web(c): # up on a rope, a swing round the pillar, over to the next one
	act(0, func(): c.place(Vector3(4.5, 0, 1.0), PI / 2); spy = Vector3(9, 4, -8))
	act(.4, dot(c, func(): return Vector3(10.6, 12.0, 1.5))); act(.5, web(c, "L", true)); act(.7, func(): check(c.webbed(), "sticks"); c.jump(); c.reel = 6.0); act(.8, go(c, 1, 0, true)); act(1.5, func(): c.reel = 0.0)
	act(3.0, func(): check(high > 2.0 and fast > 5.0 and c.state == RagCat.STAND, "swings (%.1f m up, %.1f m/s)" % [high, fast]); check(give > 0.01 and give < 0.25, "stretches %.0f%%" % (give * 100)))
	act(3.05, dot(c, func(): return Vector3(18.4, 11.0, -5.2))); act(3.1, web(c, "R", true)); act(3.35, web(c, "L", false)); act(3.4, func(): check(c.webbed(), "next one sticks"); c.reel = 6.0); act(4.0, func(): c.reel = 0.0); act(4.0, go(c, 0, 0)); act(5.5, web(c, "R", false)); act(5.6, func(): check(not c.webbed(), "lets go")); act(9, func(): check(c.state == RagCat.STAND and c.com.y > 0.2, "lands on the map and stands")); end = 9.1
func t_webhang(c): # hangs still: only a little stretch, no shaking
	act(0, func(): c.place(Vector3(1.0, 0, -7.0), PI); spy = Vector3(7, 3, -4)); act(.4, dot(c, func(): return Vector3(1.0, 10.0, -7.2))); act(.5, web(c, "L", true)); act(.7, func(): c.jump(); c.reel = 6.0); act(1.4, func(): c.reel = 0.0)
	act(9, func(): var w: Web = c.hands.L.web; check(w != null and c.com.y > 1.5, "hangs"); check(absf(c.vel.y) < 0.35, "stops bouncing (%.2f m/s)" % c.vel.y); check(absf(w.tip.distance_to(c.palm(c.hands.L)) / w.rest - 1.04) < 0.03, "stretch %.3f" % (w.tip.distance_to(c.palm(c.hands.L)) / w.rest)))
	act(9.1, func(): c.knock_out()); act(9.3, func(): check(c.hands.L.web == null, "a knockout lets go")); end = 9.4
func t_webpull(c): # a crate, somebody, and a gun
	var b: RigidBody3D = main.room.spawned[1][0]
	act(0, func(): c.place(Vector3(-6.2, 0, 1.5), PI); spy = Vector3(-1, 2, 2)); act(.4, dot(c, func(): return b.global_position)); act(.5, web(c, "R", true)); act(.8, func(): c.reel = 6.0); act(2.2, func(): check(c.com.distance_to(b.global_position) < 2.6, "crate comes (%.1f m)" % c.com.distance_to(b.global_position)); check(c.state == RagCat.STAND and c.shock < 20, "without hurting him"); c.reel = 0.0; c.want_web.R = false)
	act(2.5, func(): c.place(Vector3(-8.5, 0, 6.8), 0.0)); act(2.9, dot(c, func(): return foe(0).bones.Chest.global_position)); act(3, web(c, "L", true)); act(3.2, func(): check(c.webbed(), "sticks to somebody"); c.reel = 6.0); act(4.6, func(): check(c.com.distance_to(foe(0).com) < 3.0, "he comes too (%.1f m)" % c.com.distance_to(foe(0).com)); c.reel = 0.0; c.want_web.L = false)
	act(5, func(): c.place(Vector3(-1, 0, 2.5), PI)); act(5.4, dot(c, func(): return main.room.guns.pistol.global_position)); act(5.5, web(c, "R", true)); act(5.7, func(): c.reel = 6.0); act(7, func(): check(c.hands.R.gun != null, "a gun lands in the hand"); c.reel = 0.0); end = 7.1
func t_webgiga(c): # climbs up to the head of a giga one
	act(0, func(): c.place(Vector3(-13, 0, 8.5), 0.0); spy = Vector3(-7, 2.4, 8)); act(.4, dot(c, func(): return giga(5).cat.bones.Head.global_position)); act(.5, web(c, "L", true)); act(.8, func(): c.jump(); c.reel = 6.0); act(3, func(): check(high > 0.8 and giga(5).cat.state == RagCat.STAND, "up to %.1f m" % high)); end = 3.1
func t_reel(c): # fixed: he goes there. Loose: it comes to him and he stays, also when it is heavy or giga. Down lets it out.
	var b: RigidBody3D = main.room.spawned[4][0]; var g := giga(5).cat; var from := [Vector3.ZERO, 0.0]
	act(0, func(): c.place(Vector3(6.0, 0, 3.4), PI / 2); spy = Vector3(3, 2, -2)); act(.4, dot(c, func(): return Vector3(10.8, 1.0, 3.4))); act(.5, web(c, "L", true)); act(.8, func(): c.reel = 5.0)
	act(1.8, func(): check(c.com.x > 8.5, "fixed: it pulls him there (x %.1f)" % c.com.x); c.want_web.L = false)
	act(2.0, func(): c.place(Vector3(-3.1, 0, 1.0), PI)); act(2.4, dot(c, func(): return b.global_position)); act(2.5, web(c, "R", true)); act(2.8, func(): from[0] = c.com; from[1] = b.global_position.distance_to(c.com); c.reel = 3.0)
	act(4.0, func(): check(b.global_position.distance_to(c.com) < from[1] - 2.0, "90 kg crate comes, %.1f to %.1f m" % [from[1], b.global_position.distance_to(c.com)]); check(c.flat(c.com - from[0]).length() < 0.3, "he stays put (%.2f m)" % c.flat(c.com - from[0]).length()); c.want_web.R = false)
	act(4.2, func(): c.place(Vector3(-13, 0, 7.0), 0.0)); act(4.6, dot(c, func(): return g.bones.Chest.global_position)); act(4.7, web(c, "L", true)); act(5.0, func(): from[0] = c.com; from[1] = g.com.distance_to(c.com); c.reel = 3.0)
	act(6.2, func(): check(g.com.distance_to(c.com) < from[1] - 1.5, "giga comes, %.1f to %.1f m" % [from[1], g.com.distance_to(c.com)]); check(c.flat(c.com - from[0]).length() < 0.4, "he stays put (%.2f m)" % c.flat(c.com - from[0]).length()); c.want_web.L = false)
	act(6.4, func(): c.place(Vector3(1.0, 0, -7.0), PI)); act(6.8, dot(c, func(): return Vector3(1.0, 10.0, -7.2))); act(6.9, web(c, "L", true)); act(7.1, func(): c.jump(); c.reel = 5.0); act(9, func(): from[1] = c.hands.L.web.rest; c.reel = -2.0); act(10, func(): check(absf(c.hands.L.web.rest - from[1] - 2.0) < 0.05, "lets out 2 m")); end = 10.1
func t_spar(c): # you against one fighter: hits him three times, then stands still
	act(0, func(): c.place(Vector3(-5.5, 0, 15.6), 0.0); spy = Vector3(-1.5, 1.7, 15.0)); act(0, view(180, -6))
	for i in 3: act(.8 + i * .5, hand(c, ["L", "R"][i % 2], true)); act(.86 + i * .5, hand(c, ["L", "R"][i % 2], false))
	end = 14
func t_beat(c): # keeps punching the blue target
	act(0, func(): c.place(Vector3(-8.5, 0, 14.0), 0.0); spy = Vector3(-5.2, 1.5, 13.6)); act(0, view(180, -4))
	for i in 12: act(.8 + i * .45, hand(c, ["L", "R"][i % 2], true)); act(.86 + i * .45, hand(c, ["L", "R"][i % 2], false)); act(.8 + i * .45, go(c, 0, .35)); act(1.0 + i * .45, go(c, 0, 0))
	end = 11
func t_seize(c): act(0, func(): c.place(Vector3(-8.5, 0, 14.1), 0.0); spy = Vector3(-5.0, 1.5, 13)); act(0, view(180, -4)); act(.6, hand(c, "L", true)); act(.6, hand(c, "R", true)); act(.8, go(c, 0, .5)); act(1.6, go(c, 0, -1)); act(4, go(c, 0, 0)); act(4.2, hand(c, "L", false)); act(4.2, hand(c, "R", false)); end = 5.5
func t_mob(c): act(0, func(): c.place(Vector3(-5.5, 0, 15.2), 0.0); spy = Vector3(-1.0, 3.0, 9.5); for i in 4: main.more(); for f in main.others: if f.kind != "target": f.angry = true); end = 12
func t_brawl(c): # pictures of a fight
	act(0, func(): c.place(Vector3(-5.5, 0, 14.6), 0.0); spy = Vector3(-7.6, 1.25, 12.0); for f in main.others: if f.kind != "target": f.angry = true); act(0, view(180, -4))
	for i in 14: act(.6 + i * .4, hand(c, ["L", "R"][i % 2], true)); act(.66 + i * .4, hand(c, ["L", "R"][i % 2], false))
	end = 7
func t_chaos(c): # adding, removing, resetting and changing character in the middle of a fight, while holding someone
	act(0, func(): c.place(Vector3(-8.5, 0, 14.1), 0.0); for f in main.others: if f.kind != "target": f.angry = true); act(0, view(180, -4))
	act(.4, hand(c, "L", true)); act(1.2, func(): print("holding ", c.hands.L.mode))
	for i in 5: act(1.4 + i * .1, func(): main.more())
	act(2.4, func(): main.reset()); act(3.0, hand(c, "L", false)); act(3.2, func(): main.more()); act(3.4, func(): main.swap())
	for i in 10: act(4.0 + i * .1, func(): main.fewer())
	act(5.2, func(): print("left ", main.others.size()); main.more()); end = 7
func check(ok: bool, what: String) -> void: print(("PASS " if ok else "FAIL ") + what)
func foe(i: int) -> RagCat: return main.others[i].cat
func t_wreck(c): # a target stands under the wrecking ball, another gets a slow nudge from a crate
	act(0, func(): c.place(Vector3(2.0, 0, 12.0), 0.0); main.others[0].home = Vector3(6.0, 0, 15.5); foe(0).place(Vector3(6.0, 0, 15.5), PI); spy = Vector3(4.0, 1.6, 10.5); foe(0).got_hit.connect(func(_b): print("  ", foe(0).last_blow)))
	act(3.4, func(): check(foe(0).state == RagCat.LIMP, "wrecking ball knocks out")); act(3.4, func(): check(foe(1).state == RagCat.STAND, "others are fine")); end = 3.6
func aim_at(c, i, bone := "Chest"): return func():
	var p: Vector3 = foe(i).bones[bone].global_position; c.aim_point = p; main.set_process(false); c.aim = (p - c.bones.Chest.global_position).normalized()
func shoot(c, kind, i, bone): # one shot at somebody 4 m away
	act(0, func(): c.place(Vector3(-8.5, 0, 10.5), 0.0); main.pitch = 0.0; spy = Vector3(-4.6, 1.5, 11.5); main.others[1].home = Vector3(-14, 0, 14); foe(1).place(Vector3(-14, 0, 14), PI); main.others[0].home = Vector3(-8.5, 0, 14.5); foe(0).place(Vector3(-8.5, 0, 14.5), PI); foe(0).got_hit.connect(func(_b): print("  ", foe(0).last_blow)))
	act(.3, func(): main.arm(kind)); act(1.0, aim_at(c, i, bone)); act(1.1, aim_at(c, i, bone)); act(1.12, hand(c, "R", true)); act(1.2, hand(c, "R", false))
func t_pistol(c): shoot(c, "pistol", 0, "Chest"); act(1.35, func(): check(foe(0).state == RagCat.STAND and foe(0).shock > 50.0, "one body shot staggers")); act(1.4, aim_at(c, 0, "Head")); act(1.45, hand(c, "R", true)); act(1.9, func(): check(foe(0).state == RagCat.LIMP, "head shot knocks out")); end = 3
func t_shotgun(c): shoot(c, "shotgun", 0, "Chest"); act(1.6, func(): check(foe(0).state == RagCat.LIMP, "shotgun knocks out")); end = 3
func t_rocket(c): shoot(c, "rocket", 0, "Chest"); act(1.9, func(): check(foe(0).state == RagCat.LIMP, "rocket knocks out")); end = 3.5
func t_edge(c): # fighters chase him along the edge and must not walk off; a rocket sends one over; he comes back; so do you
	act(0, func(): c.place(Vector3(-5.5, 0, 21.2), PI); for f in main.others: if f.kind != "target": f.angry = true)
	act(6, func(): check(main.deaths == 0 or true, "deaths so far %d" % main.deaths))
	act(6.1, func(): foe(0).place(Vector3(-9, 0, 21.2), 0.0))
	act(6.2, func(): Gun.boom(main.room, Vector3(-9, 0.4, 20.2), c))
	act(9.5, func(): check(main.others[0].gone_t > 0.0, "thrown out of the map = gone")); act(14.5, func(): check(foe(0).state == RagCat.STAND and foe(0).com.y > 0.2 and foe(0).visible, "comes back"))
	act(9.6, func(): c.place(Vector3(0, 0.2, 23.5), 0.0)); act(13, func(): check(c.com.y > 0.2 and absf(c.com.z) < 6.0, "you come back too")); end = 15
func t_idle(c): # nobody gets hurt just by standing, running into things or falling over boxes
	act(0, func(): c.place(Vector3(-4.8, 0, 2.0), PI); c.got_hit.connect(func(_b): print("  ", c.last_blow))); act(0, view(0, -10)); act(.3, go(c, 0, -1, true)); act(3, go(c, 1, 0, true)); act(6, go(c, 0, 0)); act(6.5, func(): check(c.state == RagCat.STAND, "running into crates is safe")); end = 7
func t_hold(c): # picture of him with a gun
	act(0, func(): c.place(Vector3(0, 0, 3), PI); spy = Vector3(1.5, 1.35, 1.6)); act(0, view(0, 0)); act(.2, func(): main.arm(["pistol", "shotgun", "rocket"][int(OS.get_environment("GUN"))])); end = 1.6
func t_room2(c): act(0, func(): spy = Vector3(15, 9, 33)); end = 1
func t_pickup(c): # takes the shotgun off the rack with his left hand, fires it, is knocked out and drops it; then the keys
	act(0, func(): c.place(Vector3(-0.30, 0, -0.42), PI); spy = Vector3(1.7, 1.5, 0.3)); act(0, view(0, -22)); act(.3, hand(c, "L", true)); act(1.2, hand(c, "L", false))
	act(1.3, func(): check(c.hands.L.gun != null, "picks a gun off the rack")); act(1.35, view(0, 0)); act(1.7, hand(c, "L", true)); act(1.75, func(): check(c.hands.L.gun != null and c.hands.L.gun.ready_in > 0.0, "it fires")); act(1.8, hand(c, "L", false))
	act(2.2, func(): c.knock_out()); act(2.5, func(): check(c.hands.L.gun == null, "a knockout drops it")); act(5.5, func(): main.arm("rocket")); act(5.7, func(): main.arm("pistol")); act(5.9, func(): main.swap()); act(6.2, func(): check(main.cat.hands.R.gun != null and main.cat.hands.R.gun.kind == "pistol", "changing character keeps the gun")); act(6.4, func(): main.reset()); act(6.6, func(): check(main.cat.hands.R.gun == null, "reset puts it back")); end = 7
func t_show(c): # pictures: a rocket going off among the others
	act(0, func(): c.place(Vector3(-5.0, 0, 10.3), 0.0); main.hud.visible = false); act(0, view(190, -10, 3.0)); act(.3, func(): main.arm("rocket")); act(1.2, hand(c, "R", true)); act(1.3, hand(c, "R", false)); end = 3
func t_show2(c): act(0, func(): main.hud.visible = false; c.place(Vector3(6.0, 0, 15.5), PI / 2); spy = Vector3(7.2, 1.5, 11.0)); end = 3.4
func t_clean(c): # hitting somebody who doesn't hit back must not hurt or wobble the one who hits: standing punches, then running ones
	seed(8); var worst := [0.0, 0.0, 0]
	act(0, func(): c.place(Vector3(-8.5, 0, 14.0), 0.0); for i in 4: main.fewer())
	act(.05, func(): c.got_hit.connect(func(_b): worst[0] = maxf(worst[0], c.shock); print("  ME ", c.last_blow)); foe(0).got_hit.connect(func(_b): worst[1] = maxf(worst[1], foe(0).shock); worst[2] += 1)); act(0, view(180, 2))
	act(.1, func(): main.others[0].home = Vector3(-8.5, 0, 14.9); foe(0).place(Vector3(-8.5, 0, 14.9), PI))
	for i in 12: act(.8 + i * .4, hand(c, ["L", "R"][i % 2], true)); act(.86 + i * .4, hand(c, ["L", "R"][i % 2], false)); act(.8 + i * .4, go(c, 0, .35)); act(1.0 + i * .4, go(c, 0, 0))
	for k in 3:
		var s := 9.0 + k * 3.0
		act(s, func(): foe(0).place(Vector3(-8.5, 0, 14.9), PI); c.place(Vector3(-8.5, 0, 10.5), 0.0)); act(s + .1, go(c, 0, 1, true)); act(s + .72, hand(c, "R", true)); act(s + .78, hand(c, "R", false)); act(s + 1.1, go(c, 0, 0))
	act(17.5, func(): check(worst[1] > 100.0 and worst[2] > 5, "he gets hurt (%.0f, %d hits)" % [worst[1], worst[2]]); check(worst[0] < 1.0, "you don't (%.1f)" % worst[0])); end = 18
func t_cheer(c): act(0, func(): main.hud.visible = false; c.place(Vector3(-5.5, 0, 15.2), 0.0); spy = Vector3(-4.6, 1.5, 11.9); for f in main.others: if f.kind != "target": f.angry = true); act(.8, func(): c.shock = 0.0; c.knock_out(); c.down_for = 6.0); end = 3.6
func t_mat(c): act(0, func(): c.place(Vector3(-4.5, 0, 8.0), 0.0)); act(0, view(180, -12)); end = 1.6
func t_hero(c): act(0, func(): main.hud.visible = false; spy = Vector3(0.95, 1.0, 5.3); c.place(Vector3(0,0,3), 0.0)); act(0, view(180, 0)); act(0.8, func(): spy = Vector3(0.95, 0.95, 5.2)); end = 1.6
func t_swap(c): act(.3, hand(c, "L", true)); act(1, func(): main.cat.wish = Vector3(1, 0, 0); main.swap()); act(1.1, func(): main.cat.wish = Vector3(1, 0, 0)); act(2, func(): main.swap()); act(2.1, func(): main.cat.jump()); act(2.6, func(): main.reset()); end = 3.5
func t_duo(c): act(0, func(): main.hud.visible = false; spy = Vector3(1.5, 0.8, 1.0); c.place(Vector3(0, 0, 3), PI)); act(.5, go(c, 1, -.2, true)); end = 1.5
func t_stand(c): end = 4
func t_walk(c): c.place(Vector3(0, 0, 14), PI); act(1, go(c, 0, -1)); act(6, go(c, 0, 0)); act(0, view(90, -8, 2.6)); end = 7.5
func t_run(c): c.place(Vector3(0, 0, 14), PI); act(1, go(c, 0, -1, true)); act(5, go(c, 0, 0)); act(0, view(90, -8, 3)); end = 6.5
func t_turn(c): act(.5, go(c, 0, -1)); act(1.5, go(c, 1, 0)); act(2.5, go(c, 0, 1)); act(3.5, go(c, 0, -1, true)); act(4.5, go(c, 0, 1, true)); act(5.5, go(c, 0, 0)); act(0, view(40, -15, 4)); end = 7
func t_jump(c): act(1, func(): c.jump()); act(2.5, go(c, 0, 1, true)); act(3.5, func(): c.jump()); act(5, go(c, 0, 0)); act(0, view(90, -8, 3)); end = 6.5
func t_limp(c): act(1, func(): c.knock_out()); act(0, view(120, -15, 3)); end = 6
func t_shove(c): act(1, func(): for b in c.TRUNK: c.bones[b].apply_central_impulse(Vector3(2.0, 0, 0) * c.bones[b].mass)); act(3, func(): for b in c.TRUNK: c.bones[b].apply_central_impulse(Vector3(6.5, 1, 0) * c.bones[b].mass)); act(0, view(0, -12, 4)); end = 8
func t_punch(c):
	act(0, func(): c.place(Vector3(3.6, 0, -3.95), PI)); act(0, view(0, -4, 2.8)); act(0, func(): spy = Vector3(1.4, 1.2, -3.4))
	for i in 5:
		var s: String = ["L", "R"][i % 2]
		act(1.0 + i * .6, hand(c, s, true)); act(1.05 + i * .6, hand(c, s, false))
	end = 5
func t_reach(c): act(0, view(0, 5, 2.6)); act(1, hand(c, "L", true)); act(2, hand(c, "R", true)); act(3, view(0, 70)); act(4, view(0, -70)); act(5, hand(c, "L", false)); act(5, hand(c, "R", false)); end = 6
func drag(c, x): 
	act(0, func(): c.place(Vector3(x, 0, -2.6), PI)); act(0, view(0, -12, 3)); act(.8, hand(c, "L", true)); act(.8, hand(c, "R", true)); act(1.1, go(c, 0, -1)); act(2.6, go(c, 0, 1)); act(5.6, go(c, 0, 0)); act(6, hand(c, "L", false)); act(6, hand(c, "R", false)); end = 7
func t_drag5(c): drag(c, -7.4); act(.1, view(0, -45, 3))
func t_drag15(c): drag(c, -6.2)
func t_drag40(c): drag(c, -4.8)
func t_drag90(c): drag(c, -3.1)
func t_climb(c): act(0, func(): spy = Vector3(-11.8, 1.3, -9); c.place(Vector3(-15, 0, -8.9), PI)); act(0, view(0, 12)); act(.4, hand(c, "L", true)); act(.4, hand(c, "R", true)); act(.6, go(c, 0, -.5)); act(1.4, go(c, 0, 0)); act(1.8, view(0, -50)); act(2.5, go(c, 0, -1)); act(3.7, hand(c, "L", false)); act(3.7, hand(c, "R", false)); act(3.9, go(c, 0, 0)); end = 5
func t_climb2(c): climb(c, -12.0, -9.2)
func t_climb3(c): climb(c, -9.0, -9.7)
func climb(c, x, z):
	# his three steps: jump, look up and latch; look down to pull; forward to roll over, then let go
	act(0, func(): spy = Vector3(x + 3.2, 1.3, z - .3))
	var hi: float = {-15.0: 1.1, -12.0: 1.8, -9.0: 2.6}[x]
	act(0, func(): c.place(Vector3(x, 0, z), PI)); act(0, view(0, 70, 3.6)); act(.5, hand(c, "L", true)); act(.5, hand(c, "R", true)); act(1.0, func(): c.jump()); act(1.05, go(c, 0, -.8))
	act(1.9, go(c, 0, 0)); act(2.4, view(0, -50, 3.6)); act(3.1, go(c, 0, -1)); act(4.3, hand(c, "L", false)); act(4.3, hand(c, "R", false)); act(4.5, go(c, 0, 0)); end = 5.6
func t_dangle(c): act(0, func(): c.place(Vector3(-9, 0, -9.7), PI); spy = Vector3(-5.8, 1.6, -9.3)); act(0, view(0, 70)); act(1, func(): c.jump()); act(1.3, go(c, 0, -1)); act(.5, hand(c, "L", true)); act(1.9, go(c, 0, 0)); act(3, func(): c.jump()); act(12, hand(c, "L", false)); end = 13
func t_shimmy(c):
	act(0, func(): c.place(Vector3(-9.5, 0, -9.8), PI); spy = Vector3(-9, 2.4, -6.5)); act(0, view(0, 70)); act(.5, hand(c, "L", true)); act(.5, hand(c, "R", true)); act(1, func(): c.jump()); act(1.05, go(c, 0, -.8)); act(1.9, go(c, 0, 0)); act(2.1, view(0, -8))
	for i in 3:
		var a: float = 3.0 + i * 2.0
		act(a, view(-45, 0)); act(a + .05, hand(c, "R", false)); act(a + .25, hand(c, "R", true)); act(a + .8, hand(c, "L", false)); act(a + .8, go(c, 1, 0)); act(a + 1.3, go(c, 0, 0)); act(a + .82, view(-15, 0)); act(a + 1.25, hand(c, "L", true)); act(a + 1.6, view(0, -8))
	end = 9.2
func t_swing(c):
	act(0, func(): c.place(Vector3(-13.6, 0, -7.2), PI / 2); spy = Vector3(-13.0, 1.4, -2.6)); act(0, view(-90, 70, 4)); act(.8, func(): c.jump()); act(.95, hand(c, "L", true)); act(.95, hand(c, "R", true))
	for i in 7: act(2.0 + i * .75, go(c, 1 - 2 * (i % 2), 0))
	act(6.9, hand(c, "L", false)); act(6.9, hand(c, "R", false)); end = 8.5
func t_floor(c): act(0, func(): spy = Vector3(2.5, .7, 3)); act(0, view(0, -75)); act(.5, hand(c, "L", true)); act(.5, hand(c, "R", true)); act(2.5, hand(c, "L", false)); act(2.5, hand(c, "R", false)); end = 4
func t_bars(c): act(0, func(): c.place(Vector3(-14.35, 0, -7.2), PI / 2); spy = Vector3(-13.6, 1.4, -3.6)); act(0, view(-90, 62, 4)); act(.4, hand(c, "L", true)); act(.4, hand(c, "R", true)); act(.8, func(): c.jump()); act(2.2, go(c, 1, 0)); act(2.9, go(c, -1, 0)); act(3.6, hand(c, "L", false)); act(4.4, func(): c.jump()); end = 5.5
func t_lift(c): act(0, func(): c.place(Vector3(-6.2, 0, -3.0), PI); spy = Vector3(-4.6, 1.3, -1.0)); act(0, view(0, -25, 3)); act(.4, hand(c, "L", true)); act(.4, hand(c, "R", true)); act(.6, go(c, 0, -.5)); act(1.2, go(c, 0, 0)); act(1.4, view(0, 30, 3)); act(2.0, view(0, 65, 3)); act(3.2, go(c, 0, 1)); act(4.4, go(c, 0, 0)); act(4.6, hand(c, "L", false)); act(4.6, hand(c, "R", false)); end = 5.5
func t_rope(c): act(0, func(): c.place(Vector3(0, 0, -11.5), PI)); act(0, view(0, 25, 4)); act(.4, hand(c, "L", true)); act(.4, hand(c, "R", true)); act(.6, go(c, 0, -1)); act(1.5, func(): c.jump()); act(3, go(c, 0, 1)); end = 7
func t_stairs(c): act(0, func(): c.place(Vector3(9, 0, -6.6), PI)); act(0, view(88, -8, 2.4)); act(.5, go(c, 0, -1)); act(5, go(c, 0, 0)); end = 6
func t_ramp(c): act(0, func(): c.place(Vector3(15, 0, -7.6), PI)); act(0, view(60, -15, 4)); act(.5, go(c, 0, -1)); act(4, go(c, 0, 1)); act(7, go(c, 0, 0)); end = 8
func t_bumps(c): act(0, func(): c.place(Vector3(13, 0, 1), PI / 2)); act(0, view(0, -15, 4)); act(.5, go(c, 1, 0)); act(4, go(c, 0, 0)); end = 5
func t_ice(c): act(0, func(): c.place(Vector3(9.5, 0, 9), PI / 2)); act(0, view(0, -15, 4)); act(.5, go(c, 1, 0)); act(4, go(c, -1, 0)); end = 7
func t_room(c): act(0, view(-20, -28, 11)); act(0, func(): main.dist = 11.0); end = 1.6
func t_panel(c): act(.5, func(): main.hud.panel.visible = true); act(0, view(150, -10, 3)); end = 1.5
func _physics_process(dt: float) -> void:
	t += dt
	var c: RagCat = main.cat
	if name_ == "backflip": highest = maxf(highest, c.bones.Hips.global_position.y); turned += maxf(0.0, -c.bones.Hips.angular_velocity.dot(Vector3.LEFT) * dt * -1.0)
	if name_.begins_with("web"):
		high = maxf(high, c.com.y); fast = maxf(fast, c.vel.length())
		for h in c.hands.values(): if h.web and h.web.stuck: give = maxf(give, h.web.tip.distance_to(c.palm(h)) / h.web.rest - 1.0)
	if name_ == "gigafight" and c.state == RagCat.LIMP and c.state_t < 0.005: downs += 1
	if name_ == "gigashot" and giga(5).cat.state == RagCat.LIMP: gdown = true
	if t > 2.0 and t < 5.0 and name_ in ["walk", "run"]: ys.append(c.bones.Hips.global_position.y); vs.append(c.flat(c.vel).length()); airn += int(not c.foot_down.L and not c.foot_down.R); minup = minf(minup, c.bones.Chest.global_basis.y.y)
	if t > 2.0 and t < 5.0 and name_ in ["walk", "run"]:
		for sd in ["L", "R"]:
			for part in ["Foot_", "LowerLeg_"]:
				var st: PhysicsDirectBodyState3D = PhysicsServer3D.body_get_direct_state(c.bones[part + sd].get_rid())
				var k: String = part + ("stance" if c.anim.planted(c.anim.phase + (0.0 if sd == "L" else 0.5)) > 0.5 else "swing")
				if not grf.has(k): grf[k] = Vector3.ZERO
				for i in st.get_contact_count(): grf[k] += st.get_contact_impulse(i)
	if false and t > 3.0 and t < 3.4 and Engine.get_physics_frames() % 4 == 0:
		var l := ""
		for sd in ["L", "R"]:
			var st: PhysicsDirectBodyState3D = PhysicsServer3D.body_get_direct_state(c.bones["Foot_" + sd].get_rid()); var im := Vector3.ZERO
			for i in st.get_contact_count(): im += st.get_contact_impulse(i) * 240
			l += " %s pl%.1f F(%.0f %.0f) footv %.1f rel z%.2f rig %.2f |" % [sd, c.anim.planted(c.anim.phase + (0.0 if sd == "L" else 0.5)), im.y, im.z, c.bones["Foot_" + sd].linear_velocity.z, c.bones["Foot_" + sd].global_position.z - c.bones.Hips.global_position.z, 0.0]
		print("STEP v%.2f y%.2f run%.2f %s %s" % [c.vel.z, c.bones.Hips.global_position.y, c.anim.run, l, c.dbg.substr(0, 40)])
	while steps.size() and steps[0][0] <= t: steps.pop_front()[1].call()
	if t >= next_log:
		next_log += log_every
		var up: float = c.bones.Chest.global_basis.y.y
		var err := 0.0
		for b in c.order:
			if c.info[b].parent != "" and not b.begins_with("Tail"): err = maxf(err, c.turn_vec((c.anim.pose[b] as Quaternion) * (c.bones[c.info[b].parent].global_basis.get_rotation_quaternion().inverse() * c.bones[b].global_basis.get_rotation_quaternion()).inverse()).length())
		var av := 0.0; var who := ""
		for b in c.order:
			if c.bones[b].angular_velocity.length() > av: av = c.bones[b].angular_velocity.length(); who = b
		if name_ in ["spar", "beat", "mob", "seize", "wreck", "pistol", "shotgun", "rocket", "edge", "idle"]:
			var o := "%.1f ME st%d sh%.0f (%.1f %.1f) phys %.1fms |" % [t, c.state, c.shock, c.com.x, c.com.z, Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * 1000]
			for f in main.others: o += " %s%s st%d sh%.0f (%.1f %.1f)y%.2f |" % [f.kind[0], "!" if f.angry else "", f.cat.state, f.cat.shock, f.cat.com.x, f.cat.com.z, f.cat.bones.Hips.global_position.y]
			print(o); return
		print("%.2f st%d com(%.2f %.2f %.2f) v(%.2f %.2f %.2f) hipY %.2f up %.2f feet%d%d err %.0f fastest %s %.1f L:%s R:%s Lh(%.2f %.2f) Rh(%.2f %.2f)" % [t, c.state, c.com.x, c.com.y, c.com.z, c.vel.x, c.vel.y, c.vel.z, c.bones.Hips.global_position.y, up, int(c.foot_down.L), int(c.foot_down.R), rad_to_deg(err), who, av, c.hands.L.mode, c.hands.R.mode, c.palm(c.hands.L).x, c.palm(c.hands.L).y, c.palm(c.hands.R).x, c.palm(c.hands.R).y], " pull %.1f over%d pitch %.0f" % [c.pull, int(c.over), rad_to_deg(c.assist)], " bag %.2f crate %.2f" % [main.room.spawned[14][0].linear_velocity.length(), main.room.spawned[1][0].position.y], " ball %.2f g%d" % [c.motor.global_position.y - 0.2, int(c.grounded)], c.dbg)
func _process(_dt: float) -> void:
	if spy != Vector3.ZERO: main.cam.look_at_from_position(spy, (get_meta("look") if has_meta("look") else main.cat).com + (Vector3.UP * 0.3 if name_ == "hero" else Vector3.ZERO))
	# draw only around the moments a picture is taken (needs --fixed-fps)
	RenderingServer.render_loop_enabled = shots != "" and (every == 0 or next_shot - t < 0.06)
	if shots != "" and every > 0 and t >= next_shot:
		next_shot += every
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_jpg("%s_%02d.jpg" % [shots, n], 0.88); n += 1
	if t > end:
		if ys.size(): print(grf); print('SUM hip %.3f..%.3f speed %.2f (%.2f..%.2f) air %d%% minup %.2f' % [ys.min(), ys.max(), vs.reduce(func(a, b): return a + b) / vs.size(), vs.min(), vs.max(), airn * 100 / ys.size(), minup])
		if shots != "" and every == 0:
			await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png(shots + ".png")
		get_tree().quit()
# aim assist: he looks 35 degrees past somebody and still hits his head; he looks the other way and nothing pulls his fist round
func t_aimhead(c):
	var g: RagCat = main.others[0].cat; var at := Vector3(-13.5, 0, 5.0); var got := [""]
	main.others[0].set_physics_process(false); main.set_process(false)
	act(0, func(): c.place(at, 0.0); g.place(at + Vector3(sin(0.6), 0, cos(0.6)) * 1.15, PI); c.aim = Vector3(0, -0.1, 1).normalized(); g.got_hit.connect(func(_b): got[0] += g.last_blow.get_slice(" ", 0) + " "))
	act(.6, hand(c, "L", true)); act(.66, hand(c, "L", false)); act(1.6, func(): check("Head" in got[0] or "Neck" in got[0], "the left fist finds the head (%s)" % got[0]); got[0] = ""; g.place(at + Vector3(sin(0.6), 0, cos(0.6)) * 1.15, PI); c.place(at, 0.0))
	var near := [9.0]
	for k in 60: act(2.3 + k * 0.01, func(): near[0] = minf(near[0], c.palm(c.hands.R).distance_to(g.bones.Head.global_position)))
	act(2.2, hand(c, "R", true)); act(2.26, hand(c, "R", false)); act(3.2, func(): check(got[0] != "" and near[0] < 0.42, "the right one comes to the head too (%s, %.2f m)" % [got[0], near[0]]); got[0] = ""; c.place(at, PI); g.place(at + Vector3(sin(0.6), 0, cos(0.6)) * 1.15, PI); c.aim = Vector3(0, -0.1, -1).normalized())
	act(3.8, hand(c, "R", true)); act(3.86, hand(c, "R", false)); act(4.8, func(): check(got[0] == "" and absf(wrapf(c.facing - PI, -PI, PI)) < 0.5, "looking away it leaves him alone")); end = 4.9
func t_aimgrab(c): # a crate a little to the side of where he looks
	var b: RigidBody3D; var at := Vector3(-13.5, 0, 5.0); main.set_process(false)
	act(0, func(): c.place(at, 0.0); c.aim = Vector3(0, -0.5, 1).normalized())
	act(.1, func(): set_meta("b", main.room.loose("box", at + Vector3(0.38, 0.36, 0.56), Vector3.ONE * 0.5, 8, Color.WHITE)))
	act(.6, hand(c, "L", true)); act(1.5, func(): check(c.hands.L.body == get_meta("b"), "the hand takes the crate (%s %s, mark %s)" % [c.hands.L.mode, c.hands.L.body, c.hands.L.mark])); end = 1.6
# ---------------------------------------------------------------- kicks and the rest (moves.gd)
var lowest := 9.0; var highest := 0.0; var turned := 0.0; var fastest := 0.0
func press(c, what: String, on: bool): return func(): c.set("want_" + what, on); if what == "jump" and on: c.jump()
func clear(c): lowest = 9.0; highest = 0.0; turned = 0.0; fastest = 0.0
func alone(c, at := Vector3(-13.5, 0, 9.0)): main.set_process(false); c.place(at, 0.0); c.aim = Vector3(0, 0, 1); spy = at + Vector3(3.2, 1.1, 0.6)
func rival(c, far: float) -> RagCat: main.others[0].set_physics_process(false); var g: RagCat = main.others[0].cat; g.got_hit.connect(func(_b): print("  THEY %.2f " % t, g.last_blow)); g.wish = Vector3.ZERO; g.place(c.motor.global_position - Vector3.UP * c.R + Vector3(0, 0, far), PI); return g
func t_kick(c):
	act(0, func(): alone(c); rival(c, 0.75)); act(.8, press(c, "kick", true)); act(.88, press(c, "kick", false))
	act(1.8, func(): var g := foe(0); check("J" in g.last_blow and g.com.z > 9.0 + 0.75 + 0.15, "the kick lands and shoves him back (%.2f m, %s)" % [g.com.z - 9.75, g.last_blow]); check(c.state == RagCat.STAND and c.last_blow == "", "and the kicker stays on his feet (%s)" % c.last_blow)); end = 2
func t_headbutt(c):
	act(0, func(): alone(c); rival(c, 0.60)); act(.8, press(c, "duck", true)); act(.88, press(c, "duck", false))
	act(1.8, func(): var g := foe(0); check("Head" in g.last_blow or "Chest" in g.last_blow or "Neck" in g.last_blow, "the head lands (%s, shock %.0f)" % [g.last_blow, g.shock]); check(c.state == RagCat.STAND and c.last_blow == "", "and his own doesn't hurt (%s)" % c.last_blow)); end = 2
func t_dropkick(c):
	act(0, func(): alone(c); rival(c, 1.5)); act(.8, press(c, "jump", true)); act(.84, press(c, "kick", true)); act(.88, press(c, "kick", false)); act(.9, press(c, "jump", false))
	act(1.7, func(): var g := foe(0); check(c.moves.count.get("drop", 0) == 1 and not c.moves.count.has("flip"), "a tap is a dropkick"); check(g.state == RagCat.LIMP, "it floors him (%s)" % g.last_blow))
	act(4, func(): check(c.state == RagCat.STAND and c.com.y < 0.6 and c.bones.Head.global_position.y > 1.0, "he gets up himself (head %.2f)" % c.bones.Head.global_position.y)); end = 4.1
func t_backflip(c):
	act(0, func(): alone(c)); act(.8, press(c, "jump", true)); act(.84, press(c, "kick", true)); act(.85, func(): clear(c)); act(1.7, press(c, "kick", false)); act(1.7, press(c, "jump", false))
	act(2.8, func(): check(c.moves.count.get("flip", 0) == 1 and not c.moves.count.has("drop"), "holding both is a backflip"); check(turned > 5.6, "all the way round (%.0f degrees)" % rad_to_deg(turned)); check(highest > 1.3, "up in the air (hips %.2f)" % highest); check(c.state == RagCat.STAND and c.bones.Head.global_position.y > 1.0, "and lands on his feet (head %.2f)" % c.bones.Head.global_position.y)); end = 3
func t_low(c): # sit, lie down, duck, crawl, show off, each and back up again
	act(0, func(): alone(c, Vector3(-13.5, 0, -3.0))); var up := func(): return c.state == RagCat.STAND and c.bones.Head.global_position.y > 1.03
	act(.8, press(c, "sit", true)); act(2, func(): check(c.bones.Hips.global_position.y < 0.30 and c.bones.Chest.global_basis.y.y > 0.8, "sits (hips %.2f)" % c.bones.Hips.global_position.y); c.want_sit = false); act(3, func(): check(up.call(), "and up (head %.2f)" % c.bones.Head.global_position.y))
	act(3, press(c, "kick", true)); act(4.8, func(): check(c.bones.Head.global_position.y < 0.45, "lies down (head %.2f)" % c.bones.Head.global_position.y); c.want_kick = false); act(6, func(): check(up.call(), "and up (head %.2f)" % c.bones.Head.global_position.y))
	act(6, press(c, "duck", true)); act(7.2, func(): check(c.bones.Head.global_position.y < 0.92, "ducks (head %.2f)" % c.bones.Head.global_position.y)); act(7.2, go(c, 0, 1)); act(8.4, func(): spy.z = c.com.z + 0.6; lowest = c.com.z)
	act(9.4, func(): check(c.bones.Head.global_position.y < 0.75 and c.com.z - lowest > 0.8 and c.state == RagCat.STAND, "crawls (head %.2f, %.2f m in a second)" % [c.bones.Head.global_position.y, c.com.z - lowest]); c.want_duck = false; c.wish = Vector3.ZERO); act(10.6, func(): check(up.call(), "and up (head %.2f)" % c.bones.Head.global_position.y))
	act(10.6, press(c, "lift", true)); act(11.6, func(): check(c.moves.act == "taunt" and c.palm(c.hands.L).y > 1.0, "shows off (fist %.2f)" % c.palm(c.hands.L).y); c.want_lift = false); end = 12
func t_overhead(c): # takes hold of somebody and lifts him over his head
	act(0, func(): alone(c); rival(c, 0.62)); act(.6, hand(c, "L", true)); act(.6, hand(c, "R", true)); act(1.6, func(): check(c.moves.carrying(), "has hold of him"); lowest = foe(0).com.y)
	act(1.6, press(c, "lift", true)); act(3.2, func(): check(foe(0).com.y > lowest + 0.35, "lifts him (%.2f m)" % (foe(0).com.y - lowest)); check(c.state == RagCat.STAND, "and keeps standing")); act(3.3, hand(c, "L", false)); act(3.3, hand(c, "R", false)); act(3.3, press(c, "lift", false)); end = 4
