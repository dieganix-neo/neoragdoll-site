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
		elif a.begins_with("grav="): PhysicsServer3D.area_set_param(main.get_world_3d().space, PhysicsServer3D.AREA_PARAM_GRAVITY, 9.8 * float(a.substr(5)))
		elif a.begins_with("who="): pass
		elif a != "drives": name_ = a
	var c: RagCat = main.cat
	c.anim.clock = 0.0
	call("t_" + name_, c)
	steps.sort_custom(func(a, b): return a[0] < b[0])
func go(c, x, z, run := false): return func(): c.wish = Vector3(x, 0, z); c.sprint = run
func hand(c, s, on): return func(): c.want_hand[s] = on
func view(y, p, d := 3.4): return func(): main.yaw = deg_to_rad(y); main.pitch = deg_to_rad(p); main.want_dist = d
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
		if name_ in ["spar", "beat", "mob", "seize"]:
			var o := "%.1f ME st%d hp%.0f (%.1f %.1f) phys %.1fms |" % [t, c.state, c.hp, c.com.x, c.com.z, Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * 1000]
			for f in main.others: o += " %s%s st%d hp%.0f (%.1f %.1f)y%.2f |" % [f.kind[0], "!" if f.angry else "", f.cat.state, f.cat.hp, f.cat.com.x, f.cat.com.z, f.cat.bones.Hips.global_position.y]
			print(o); return
		print("%.2f st%d com(%.2f %.2f %.2f) v(%.2f %.2f %.2f) hipY %.2f up %.2f feet%d%d err %.0f fastest %s %.1f L:%s R:%s Lh(%.2f %.2f) Rh(%.2f %.2f)" % [t, c.state, c.com.x, c.com.y, c.com.z, c.vel.x, c.vel.y, c.vel.z, c.bones.Hips.global_position.y, up, int(c.foot_down.L), int(c.foot_down.R), rad_to_deg(err), who, av, c.hands.L.mode, c.hands.R.mode, c.palm(c.hands.L).x, c.palm(c.hands.L).y, c.palm(c.hands.R).x, c.palm(c.hands.R).y], " pull %.1f over%d pitch %.0f" % [c.pull, int(c.over), rad_to_deg(c.assist)], " bag %.2f crate %.2f" % [main.room.spawned[14][0].linear_velocity.length(), main.room.spawned[1][0].position.y], " ball %.2f g%d" % [c.motor.global_position.y - 0.2, int(c.grounded)], c.dbg)
func _process(_dt: float) -> void:
	if spy != Vector3.ZERO: main.cam.look_at_from_position(spy, main.cat.com + (Vector3.UP * 0.3 if name_ == "hero" else Vector3.ZERO))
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
