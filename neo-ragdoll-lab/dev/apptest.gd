# godot --headless --fixed-fps 60 --path . -- app menu | fall | falloak | wear ...      with shot=/tmp/x (no --headless) it saves the pictures
# (pictures: nothing is drawn between two shots, which needs --fixed-fps)
extends Node
var app: Node
var t := 0.0
var shots := ""
var plan: Array = []          # [time, callable or picture name]
var bad := 0
var end := 0.0
func check(ok: bool, what: String) -> void: print("PASS " if ok else "FAIL ", what); bad += 0 if ok else 1
func _ready() -> void:
	var name_ := ""
	for a in OS.get_cmdline_user_args():
		if a.begins_with("shot="): shots = a.substr(5)
		elif a not in ["app", "touch", "few"] and name_ == "": name_ = a
	call("t_" + name_); plan.sort_custom(func(a, b): return a[0] < b[0])
	if shots != "": RenderingServer.render_loop_enabled = false
func at(s: float, f: Variant) -> void: plan.append([s, f]); end = maxf(end, s + 0.1)
func _process(dt: float) -> void:
	t += dt
	while not plan.is_empty() and plan[0][0] <= t:
		var p: Array = plan.pop_front()
		if p[1] is Callable: p[1].call()
		elif shots != "": await shot(p[1])
	if t > end and plan.is_empty(): print("done, %d bad" % bad); get_tree().quit(1 if bad else 0)
func shot(n: String) -> void:
	set_process(false); get_tree().paused = false; Engine.time_scale = 0.001; RenderingServer.render_loop_enabled = true
	for i in 4: await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_jpg("%s_%s.jpg" % [shots, n], 0.92); RenderingServer.render_loop_enabled = false; Engine.time_scale = 1.0; set_process(true)
func t_menu() -> void:
	at(1.0, "home"); at(3.1, func(): app.show_page("options")); at(4.5, "options"); at(4.6, func(): app.edit_pad()); at(4.8, "pad"); at(4.9, func():
		var p: PadEdit = app.pad; var was: Array = TouchPad.spot(app.opt, "Jump", p.size); var ev := InputEventMouseButton.new(); ev.button_index = MOUSE_BUTTON_LEFT; ev.pressed = true; ev.position = was[0]; p._gui_input(ev)
		var mo := InputEventMouseMotion.new(); mo.position = was[0] + Vector2(-300, -200); p._gui_input(mo); ev.pressed = false; p._gui_input(ev); p.bar.value = 130
		var now: Array = TouchPad.spot(app.opt, "Jump", p.size); check(now[0].distance_to(was[0] + Vector2(-300, -200)) < 1.0 and is_equal_approx(now[1], 130.0), "the jump button moved and grew (%s)" % [now])
		app.recall(); check(app.opt.pad.has("Jump"), "and it is remembered"); app.opt.pad = {}; app.keep(); app.leave_pad(); check(app.page == "options", "back in the options"))
func t_wear() -> void:
	at(0.1, func(): app.show_page("wear"); app.dress(Outfit.full(Outfit.PRESETS[3][1]))); at(2.5, "presets"); at(2.6, func(): app.tab = "Hat"; app.dress({"Hat": "Crown"})); at(4, "hat"); at(4.1, func(): app.tab = "Colour"; app.fill_wardrobe(); app.spin_to = 2.6); at(6, "colour"); at(6.1, func(): app.dress(Outfit.full({})); check(app.cat.worn.is_empty(), "takes it all off"))
func fall(id: String) -> void:
	at(0.5, func(): app.drop_into(id))
	for s in 17: at(1.0 + s * 0.3 - 0.05, "%02d" % s)
	at(7.9, func(): check(app.mode == "play", "lands and plays (%s, %.1f s)" % [app.mode, app.fall_t]); check(app.cat.state == RagCat.STAND and app.cat.com.y > 0.3 and app.cat.com.y < 1.5, "stands (%.2f)" % app.cat.com.y); check(app.field == null, "meadow is gone"))
	at(8.4, "play"); at(8.6, func(): app.main.hud.toggle()); at(8.9, "pause"); at(9.0, func(): app.back_to_menu()); at(10.0, func(): check(app.mode == "menu" and app.main == null and app.cat.puppet, "back to the menu")); at(10.1, "back")
func t_card1() -> void:
	at(0.2, func(): app.dress(Outfit.full({})); app.drop_into("playground")); at(8.0, func():
		m = app.main; c = app.cat; m.hud.visible = false; m.set_process(false); m.played = false; c.place(Vector3(-6.0, 0, 11.5), 0.3); c.want_hand.L = true; c.aim = Vector3(0.3, 0.2, 1).normalized(); look_from(Vector3(-2.2, 2.0, 7.2), Vector3(-7.6, 1.55, 15.0), 58))
	at(8.8, "x")
func t_card3() -> void:
	at(0.2, func(): app.dress(Outfit.full({})); app.drop_into("trucks")); at(9.0, func():
		m = app.main; c = app.cat; m.hud.visible = false; m.room.next = 0.0); at(14.0, func():
		m.set_process(false); m.played = false; for f in m.others: f.process_mode = Node.PROCESS_MODE_DISABLED
		c.place(Vector3(2.2, 1.0, 1.6), PI / 2); c.want_hand.L = true; c.want_hand.R = true; c.wish = Vector3(1, 0, 0); c.aim = Vector3(1, 0.6, 0).normalized(); look_from(Vector3(2.6, 3.3, 9.2), Vector3(2.0, 0.2, -3.0), 58))
	at(14.12, "x")
func t_card2() -> void:
	at(0.2, func(): app.dress(Outfit.full({})); app.drop_into("oak")); at(8.0, func():
		m = app.main; c = app.cat; m.hud.visible = false; m.set_process(false); m.played = false; c.place(Vector3(0.6, 0, -23.2), PI); c.want_hand.L = true; c.want_hand.R = true; c.aim = Vector3(0, 0.45, -1).normalized(); look_from(Vector3(3.1, 2.5, -20.1), Vector3(-0.9, 0.75, -31.0), 60))
	at(8.8, "x")
func look_from(p: Vector3, to: Vector3, fov: float) -> void: m.cam.fov = fov; m.cam.global_transform = Transform3D(Basis(), p).looking_at(to)
func t_pad() -> void:
	at(0.2, func(): app.touchy = true; app.drop_into("playground")); at(8.4, "play"); at(8.5, func(): app.main.touch.fingers[0] = {"what": "stick", "at": app.main.touch.middle + Vector2(50, -60), "from": app.main.touch.middle}; app.main.touch.fingers[1] = {"what": "HandR", "at": Vector2.ZERO, "from": Vector2.ZERO}; app.main.touch.push("HandR", true); app.main.touch.push("WebL", true)); at(9.0, "hold")
# real finger events: buttons must leave the camera alone, and only one finger at a time may turn it
func finger(i: int, p: Vector2, down: bool) -> void: var e := InputEventScreenTouch.new(); e.index = i; e.position = p; e.pressed = down; get_viewport().push_input(e, true)
func drag(i: int, p: Vector2, by: Vector2) -> void: var e := InputEventScreenDrag.new(); e.index = i; e.position = p + by; e.relative = by; get_viewport().push_input(e, true)
func t_fingers() -> void:
	at(0.2, func(): app.touchy = true; app.drop_into("playground")); at(8.4, func():
		m = app.main; var pad: TouchPad = m.touch; pad.layout(); var mid := Vector2(pad.size.x * 0.6, pad.size.y * 0.35); var by := Vector2(40, 0); var was: float = m.yaw
		for n in ["HandL", "HandR", "Jump", "WebL", "WebR"]:
			var k: Vector2 = pad.keys[n][0]; was = m.yaw; finger(1, k, true); drag(1, k, by); check(is_equal_approx(m.yaw, was), "holding %s leaves the camera alone (%.3f)" % [n, m.yaw - was]); finger(1, k + by, false)
		was = m.yaw; finger(2, mid, true); drag(2, mid, by); var one: float = m.yaw - was; check(absf(one) > 0.05, "one finger turns it (%.3f)" % one)
		var h: Vector2 = pad.keys.HandR[0]; finger(1, h, true); check(m.cat.want_hand.R, "the hand is held"); was = m.yaw
		drag(1, h, -by); drag(2, mid + by, by); check(is_equal_approx(m.yaw - was, one), "a held button does not fight the camera finger (%.3f)" % (m.yaw - was))
		var b := mid + Vector2(0, 120); finger(3, b, true); was = m.yaw; drag(2, mid + by * 2, -by); drag(3, b, by); check(is_equal_approx(m.yaw - was, one), "of two camera fingers the newest turns it (%.3f)" % (m.yaw - was))
		finger(3, b + by, false); was = m.yaw; drag(2, mid + by, by); check(is_equal_approx(m.yaw - was, one), "the first one takes over again without a jump (%.3f)" % (m.yaw - was))
		finger(2, mid + by * 2, false); finger(1, h, false); check(not m.cat.want_hand.R and pad.fingers.is_empty(), "all let go"))
func t_keys() -> void: # real keys and mouse buttons
	at(0.2, func(): app.drop_into("playground")); at(8.4, func():
		m = app.main; c = app.cat; m.loose_mouse = true
		for k in [["L", MOUSE_BUTTON_LEFT, KEY_Q], ["R", MOUSE_BUTTON_RIGHT, KEY_E]]:
			var b := InputEventMouseButton.new(); b.button_index = k[1]; b.position = Vector2(400, 300); var q := InputEventKey.new(); q.physical_keycode = k[2]
			b.pressed = true; m._unhandled_input(b); check(c.want_hand[k[0]] and not c.want_web[k[0]], "%s mouse button: hand" % k[0]); b.pressed = false; m._unhandled_input(b); check(not c.want_hand[k[0]], "and let go")
			q.pressed = true; m._unhandled_input(q); check(c.want_web[k[0]] and not c.want_hand[k[0]], "%s key: web" % k[0]); q.pressed = false; m._unhandled_input(q); check(not c.want_web[k[0]], "and let go")
		for k in [[KEY_V, "want_kick"], [KEY_C, "want_duck"], [KEY_CTRL, "want_duck"], [KEY_F, "want_lift"], [KEY_Z, "want_sit"]]:
			var q := InputEventKey.new(); q.physical_keycode = k[0]; q.pressed = true; m._unhandled_input(q); check(c.get(k[1]), "%s: %s" % [OS.get_keycode_string(k[0]), k[1]]); q.pressed = false; m._unhandled_input(q); check(not c.get(k[1]), "and let go")
		for k in [[JOY_BUTTON_X, "want_kick"], [JOY_BUTTON_B, "want_duck"], [JOY_BUTTON_Y, "want_lift"], [JOY_BUTTON_DPAD_DOWN, "want_sit"]]:
			var q := InputEventJoypadButton.new(); q.button_index = k[0]; q.pressed = true; m._unhandled_input(q); check(c.get(k[1]), "controller: %s" % k[1]); q.pressed = false; m._unhandled_input(q); check(not c.get(k[1]), "and let go")
		m.arm("pistol"))
	at(9.4, func(): var b := InputEventMouseButton.new(); b.button_index = MOUSE_BUTTON_RIGHT; b.pressed = true; m._unhandled_input(b); check(c.hands.R.gun != null and c.want_hand.R, "with a gun the mouse button fires"); b.pressed = false; m._unhandled_input(b))
# what is drawn: the heaviest meshes, how many instances, how many materials
func count_up(root: Node, what: String) -> void:
	var by := {}; var n := 0; var all := 0; var mats := {}; var shade := 0
	for i in root.find_children("*", "GeometryInstance3D", true, false):
		if not i.is_visible_in_tree(): continue
		var me: Mesh = i.mesh if i is MeshInstance3D else i.multimesh.mesh if i is MultiMeshInstance3D else null; var k: int = i.multimesh.instance_count if i is MultiMeshInstance3D else 1; n += 1
		if i.cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF: shade += 1
		if me == null: by[i.get_class()] = by.get(i.get_class(), 0) + 1; continue
		var f := 0; for s in me.get_surface_count(): var a := me.surface_get_arrays(s); f += (a[Mesh.ARRAY_INDEX].size() if a[Mesh.ARRAY_INDEX] else a[Mesh.ARRAY_VERTEX].size()) / 3
		var key := "%s %s x%d" % [i.get_parent().name.left(18), me.get_class(), f]; by[key] = by.get(key, 0) + f * k; all += f * k
	print("COUNT ", what, ": ", n, " things, ", shade, " cast shadows, ", all / 1000, "k triangles")
	var ks := by.keys(); ks.sort_custom(func(a, b): return by[a] > by[b]); for k in ks.slice(0, 14): print("   ", by[k], "  ", k)
func t_count() -> void:
	at(1.0, func(): count_up(app, "menu"); app.drop_into("playground")); at(8.6, func(): count_up(app, "playground"); app.back_to_menu()); at(9.5, func(): app.drop_into("oak")); at(18.0, func(): count_up(app, "oak"))
func t_fall() -> void: fall("playground")
func t_ride() -> void: # pictures of a ride
	at(0.2, func(): app.drop_into("trucks")); at(8.2, func(): app.main.room.next = 0.0)
	at(8.6, "a"); at(12.8, "b"); at(14.0, "c"); at(20.0, func(): app.main.yaw = 0.8); at(21.5, "d"); at(24.0, func(): app.main.yaw = -0.7; app.main.pitch = -0.6); at(26.0, "e"); at(32.0, func(): app.main.yaw = 0.0; app.main.pitch = -0.34); at(34.0, "f")
func t_falltrucks() -> void: fall("trucks")
func t_trucks() -> void: # stand, walk, jump over, get swept, get carried off by the road
	set_process(false); app.drop_into("trucks")
	while app.mode != "play": await tick()
	m = app.main; c = app.cat; m.played = false; var r: TruckRoom = m.room; r.next = 999.0
	for f in m.others.duplicate(): f.process_mode = Node.PROCESS_MODE_DISABLED
	await wait(0.6); check(c.grounded and c.com.y > 0.2 and c.com.y < 1.2, "stands on the roof (%.2f)" % c.com.y); var from: float = c.com.z - r.trucks[0].position.z; await wait(3.0); check(absf(c.com.z - r.trucks[0].position.z - from) < 0.15 and c.state == RagCat.STAND, "the truck takes him along (%.2f, state %d)" % [c.com.z - r.trucks[0].position.z - from, c.state])
	await go(-0.6, 1.5); face(5, 1.5); c.wish = Vector3(1, 0, 0); c.sprint = true
	while c.motor.global_position.x < r.trucks[0].position.x + 1.05: await tick()
	c.jump(); await wait(0.95); c.wish = Vector3.ZERO; await wait(0.8); check(c.com.x > 3.2 and c.com.y > 0.2, "jumps to the other truck (x %.1f y %.1f)" % [c.com.x, c.com.y])
	r.next = 0.0; r.rng.seed = 1; await tick(4); r.gate.get_node("Plate").position.x = 0.0; r.next = 999.0; await wait(9.5); check(c.state == RagCat.STAND and c.com.y > 0.2, "a sign over the other lane passes him")
	r.next = 0.0; await tick(4); r.gate.get_node("Plate").position.x = 4.6; r.next = 999.0; var hit := false
	for i in Engine.physics_ticks_per_second * 9:
		await tick(); if c.state == RagCat.LIMP: hit = true
	check(hit, "a sign over his lane sweeps him"); c.place(Vector3(2.3, -3.8, 0)); var before: float = app.opt.best.get("trucks", 0.0); r.clock = before + 5.0; await wait(4.0); check(c.com.y > 0.0 and c.com.x < 1.5, "the road carries him off, and he is back on the truck (%s)" % c.com); check(app.opt.best.trucks > before, "the ride is remembered")
	finish()
func t_brawl() -> void: # the fighters come over to him
	set_process(false); app.drop_into("trucks")
	while app.mode != "play": await tick()
	m = app.main; c = app.cat; m.room.next = 999.0; var over := false
	for i in Engine.physics_ticks_per_second * 25:
		await tick(); m.others[1].angry = true
		if m.others[1].cat.com.x < 1.4 and m.others[1].cat.grounded and m.others[1].cat.com.y > 0.0: over = true
	check(over, "the red one jumps over to him"); finish()
func t_falloak() -> void: fall("oak")

# ------------------------------------------- the sky garden, played by a robot that uses the same buttons
var m: Node3D
var c: RagCat
func tick(n := 1) -> void: for i in n: await get_tree().physics_frame
func wait(s: float) -> void: await tick(roundi(s * Engine.physics_ticks_per_second))
func face(x: float, z: float, pitch := -0.1) -> void:
	var d := Vector3(x, 0, z) - c.com; m.yaw = atan2(-d.x, -d.z); m.pitch = pitch
func hands(on: bool) -> void: c.want_hand.L = on; c.want_hand.R = on
func go(x: float, z: float, run := false, near := 0.25, most := 8.0, turn := true) -> bool:
	for i in int(most * Engine.physics_ticks_per_second):
		var d := Vector3(x, 0, z) - c.motor.global_position; d.y = 0
		if d.length() < near: c.wish = Vector3.ZERO; return true
		c.wish = d.normalized() * clampf(d.length() * 2.0, 0.35, 1.0); c.sprint = run
		if turn: face(x, z, m.pitch)
		await tick()
	c.wish = Vector3.ZERO; return false
var vary := float(OS.get_environment("VARY"))      # a slightly different start
func garden(room: int, id := "oak") -> void:
	set_process(false); app.drop_into(id)
	while app.mode != "play": await tick()
	m = app.main; c = app.cat; m.played = false
	if room > 0: m.room.reached = room; c.place(m.room.spot() + (Vector3(sin(vary * 2.1), 0, cos(vary * 3.3)) * 0.12 if vary > 0.0 else Vector3.ZERO), PI); await wait(0.6 + 0.013 * vary)
func block_to(b: RigidBody3D, to: Vector3, close := 0.42) -> bool:
	# behind the block as seen from the plate, hold it, walk
	for k in 4:
		var d := to - b.global_position; d.y = 0
		if b.global_position.y > to.y + 1.0 or b.global_position.y < to.y - 1.5: hands(false); return true      # the wind has it, or it fell off a shelf
		if d.length() < close: hands(false); return true
		d = d.normalized(); var p := b.global_position - d * 1.25; await go(p.x, p.z, false, 0.2, 5.0)
		face(b.global_position.x, b.global_position.z, -0.45); await wait(0.3); hands(true); await wait(0.25)
		for i in Engine.physics_ticks_per_second * 7:
			var e := to - b.global_position; e.y = 0
			if e.length() < 0.25 or b.global_position.y > to.y + 1.0 or b.global_position.y < to.y - 1.5: break
			c.wish = e.normalized() * 0.8; face(b.global_position.x, b.global_position.z, -0.45); await tick()
		c.wish = Vector3.ZERO; hands(false); await wait(0.4)
		if OS.has_environment("TRACE"): print("LOG block ", b.global_position, " to ", to, " him ", c.com)
	return (to - b.global_position).length() < 0.6
func one() -> void:
	await go(1.75, -5.6); face(1.75, -9.0, -0.12); await wait(0.3); c.want_hand.R = true; c.wish = Vector3(0, 0, -0.6); await wait(1.0); print("LOG hand ", c.palm(c.hands.R), " ", c.hands.R.mode, " him ", c.com, " feel ", m.room.press.feel.global_position, m.room.press.feel.get_overlapping_bodies(), " yaw ", m.yaw); c.wish = Vector3.ZERO; c.want_hand.R = false
	check(m.room.press.on, "1 the hand presses the button"); await wait(0.8); await go(0, -6.0); check(await go(0, -9.0), "1 through the door (z %.1f)" % c.com.z)
func two() -> void:
	check(not m.room.doors[1].open, "2 door is shut"); var pl: Vector3 = m.room.plates[0].global_position
	await go(pl.x, pl.z); await wait(0.6); check(m.room.doors[1].up > 0.2, "2 he opens it by standing there"); await go(0, -11.0); await wait(1.4); check(m.room.doors[1].up < 0.05, "2 and it shuts when he leaves")
	var b: RigidBody3D = m.room.spawned[0][0]; check(await block_to(b, pl), "2 block on the plate"); await wait(1.0); check(m.room.doors[1].up > 0.9, "2 the block keeps it open"); await go(0, -17.5); check(await go(0, -21.0), "2 through the door (z %.1f)" % c.com.z)
func swing(rope_z: float, edge: float, land: float, up: float) -> bool:
	await go(0, edge + 3.6); face(0, rope_z, 0.05); await wait(0.4); c.wish = Vector3(0, 0, -1); c.sprint = true
	while c.motor.global_position.z > edge + 0.35: await tick()
	hands(true); c.jump(); m.pitch = 0.25; var best := 0.0; var t0 := 0.0; var held := false
	while t0 < 9.0:
		await tick(); t0 += 1.0 / Engine.physics_ticks_per_second
		if Engine.get_physics_frames() % 60 == 0 and OS.has_environment("TRACE"): print("LOG t %.2f z %.1f y %.1f vz %.1f %s%s" % [t0, c.com.z, c.com.y, c.vel.z, c.hands.L.mode, c.hands.R.mode])
		if c.hands.L.mode == "hold" or c.hands.R.mode == "hold": held = true
		if held:
			# pump: push the way he already goes
			c.wish = Vector3(0, 0, -1) if c.vel.z < 0.3 else Vector3(0, 0, 1)
			best = maxf(best, -c.vel.z)
			if c.com.z < land + 2.3 and c.vel.z < -1.0 and c.com.y > up + 0.2: break
		if c.com.y < m.room.fall_y + 4: break
	print("LOG rope held=%s z %.1f y %.1f v %.1f best %.1f after %.1fs" % [held, c.com.z, c.com.y, -c.vel.z, best, t0])
	hands(false); c.wish = Vector3(0, 0, -1); await wait(0.15)
	if up > -0.1: hands(true); m.pitch = -0.3; await wait(1.0); m.pitch = -1.0; await wait(2.0); hands(false)
	else:
		for i in 400:
			if c.motor.global_position.z < land - 0.6: break
			await tick()
		c.wish = Vector3(0, 0, 0.5); await wait(0.4)
	c.wish = Vector3.ZERO; await wait(1.5); print("LOG at z %.1f y %.1f" % [c.com.z, c.com.y]); return c.com.z < land + 0.2 and c.com.y > up
func three() -> void: check(await swing(-28.3, -24.0, -32.9, -0.6), "3 over the first rope")
func four() -> void:
	var ok := false
	for k in 3:      # (a rope takes people more than one try too)
		if ok: break
		if k > 0 and c.com.y < 0.0: m.room.reached = 3; c.place(m.room.spot(), PI); await wait(1.5)
		ok = await swing(-40.8, -37.0, -44.8, 0.6)
	check(ok, "3 over the second rope and up")
func five() -> void:
	var pl: Array = m.room.plates; var bl := []; for s in m.room.spawned: if not s[0].is_in_group("hang"): bl.append(s[0])
	check(not m.room.doors[2].open, "4 door is shut"); check(await block_to(bl[1], pl[1].global_position), "4 first block"); await wait(0.3); check(pl[1].on and not m.room.doors[2].open, "4 one is not enough")
	# up on the ledge: jump, grab, pull up
	for k in 3:
		if c.motor.global_position.y < 2.0: await go(3.3, -46.9); face(3.3, -50.0, 0.0); await wait(0.3); hands(true); c.wish = Vector3(0, 0, -1); await wait(0.25); c.jump(); await wait(0.6); m.pitch = -1.0; await wait(1.6); hands(false); c.wish = Vector3.ZERO; await wait(0.8)
	check(c.motor.global_position.y > 2.0, "4 up on the ledge (%.1f)" % c.motor.global_position.y); var b: RigidBody3D = bl[2]
	for k in 4:
		if b.global_position.y < 1.6: break
		c.wish = Vector3.ZERO; var p := b.global_position + Vector3(1.0, 0, 0.55 - 0.35 * k); await go(p.x, p.z, false, 0.25, 3.0); print("LOG him ", c.com, " block ", b.global_position)
		face(b.global_position.x - 1.0, b.global_position.z, -0.4); await wait(0.2 * k); hands(true)
		for i in Engine.physics_ticks_per_second * 4:
			c.wish = Vector3(-1, 0, 0); await tick()
			if b.global_position.y < 1.6: break
		hands(false); c.wish = Vector3.ZERO; await wait(0.5)
	hands(false); await wait(1.2); check(b.global_position.y < 1.2, "4 the block is down (%s)" % b.global_position)
	if c.motor.global_position.y > 1.6: await go(1.0, -50.0, false, 0.4, 3.0)
	check(await block_to(b, pl[2].global_position), "4 second block"); await wait(1.3); check(m.room.doors[2].up > 0.9, "4 the last door opens"); await go(0, -56.5); check(await go(0, -60.4), "4 through")
func t_ledge() -> void: # how often, and how fast, he gets up on the ledge
	await garden(4); var n := 0
	for k in 6:
		c.place(Vector3(3.3, 0.6, -46.9), PI); await wait(0.5); face(3.3, -50.0, 0.0); await wait(0.3); hands(true); c.wish = Vector3(0, 0, -1); await wait(0.25); c.jump(); await wait(0.45 + 0.06 * k); m.pitch = -1.0; var t0 := 0.0; var line := ""
		while t0 < 3.0 and not (c.grounded and c.motor.global_position.y > 2.0):
			await wait(0.1); t0 += 0.1
			if roundi(t0 * 10) % 4 == 0: line += " %.2f%s%s" % [c.motor.global_position.y, c.hands.L.mode.left(1), c.hands.R.mode.left(1)]
		hands(false); c.wish = Vector3.ZERO; await wait(0.6); print("LOG ", k, " up ", c.motor.global_position.y > 2.0, " after %.1f" % t0, line); n += int(c.motor.global_position.y > 2.0)
	check(n >= 5, "gets up on the ledge %d times out of 6" % n); finish()
func finish() -> void: print("done, %d bad" % bad); get_tree().quit(1 if bad else 0)
# --- the two later ones. Rooms count from 0.
func cheer() -> void: # the end of a level: what has to be on the screen, and that it is over afterwards
	check(m.room.done and app.page == "end" and app.finish != null, "the star (%.1f s)" % m.room.clock); await wait(3.6); var e: Control = app.pages.end
	check(is_equal_approx(Engine.time_scale, 1.0) and e.get_node("Big").modulate.a > 0.99 and e.get_node("Bars").modulate.a > 0.99, "words and bars are there"); check(c.state != RagCat.LIMP and c.com.y > m.room.goal.position.y - 1.5, "he cheers (%s)" % c.com)
	var way: Vector3 = m.cam.global_position - c.com; way.y = 0; check(way.normalized().dot(c.bones.Chest.global_basis.z) > 0.6, "facing the camera (%.2f)" % way.normalized().dot(c.bones.Chest.global_basis.z))
func wind(room: int) -> void:
	var r: WindRoom = m.room
	match room:
		0:
			await go(0, -5.7, false, 0.4); await wait(2.6)
			check(c.com.y > 4.6, "1 the wind lifts him (%.1f)" % c.com.y); check(await go(0, -9.0) and c.com.y > 4.4, "1 up on the cliff (%s)" % c.com)
		1:
			await go(0, -18.2, false, 0.4); await wait(1.0); check(c.com.y < 6.0, "2 the fan stands still"); var b: RigidBody3D = r.spawned[0][0]; await go(0, -12.0)
			check(await block_to(b, r.plates[0].global_position), "2 block on the plate"); await go(0, -15.5); await go(0, -18.2, false, 0.4); await wait(2.8); check(await go(0, -21.4) and c.com.y > 9.0, "2 up again (%s)" % c.com)
		2:
			await go(0, -22.0); face(0, -40, -0.1); c.wish = Vector3(0, 0, -1); c.sprint = true
			while c.motor.global_position.z > -24.4: await tick()
			c.jump(); await wait(0.6); await hover(-28.4); await cross(-35.0, 6.6); await hover(-35.0); await cross(-40.6, 6.6); c.wish = Vector3.ZERO; await wait(1.0); check(c.com.z < -39.0 and c.com.y > 8.0 and c.state != RagCat.LIMP, "3 across both winds (%s)" % c.com)
		3:
			check(not r.doors[0].open, "4 door is shut"); var b: RigidBody3D = r.spawned[1][0]; var f: Vector3 = r.fans[4].global_position; var v := float(OS.get_environment("VARY")); check(await block_to(b, f + Vector3(0.3 + 0.35 * sin(v), 0, 0.3 + 0.35 * cos(v * 1.7))), "4 the wind takes the block"); hands(false); await go(0.8, -46.5); await wait(2.5)
			check(b.global_position.y > 10.4, "4 the block floats up (%.1f)" % b.global_position.y); check(r.doors[0].up > 0.9, "4 the door opens"); await go(0, -51.0); check(await go(0, -54.8), "4 through")
func hover(z: float) -> void:
	for i in Engine.physics_ticks_per_second * 3: c.wish = Vector3(clampf(-c.com.x, -1, 1), 0, clampf(z + 0.4 - c.com.z - c.vel.z * 0.3, -1, 1)); c.sprint = false; await tick()
	print("LOG hover ", c.com)
func cross(z: float, most: float) -> void:
	c.wish = Vector3(0, 0, -1); c.sprint = true; var t0 := 0.0
	while c.com.z > z and t0 < most and c.com.y > 3.0: await tick(); t0 += 1.0 / Engine.physics_ticks_per_second
	print("LOG crossed ", c.com)
func flip(p: Gadgets.Press) -> void: # walks up to a switch and pushes it
	var at: Vector3 = p.global_position; var was: bool = m.room.light_
	if c.com.z < at.z + 0.6: await go(at.x - 1.8, c.com.z, false, 0.3, 4.0); await go(at.x - 1.8, at.z + 1.0, false, 0.3, 4.0)      # (round it, not into its back)
	for k in 3:
		await go(at.x, at.z + 1.0, false, 0.15, 5.0); face(at.x, at.z - 2.0, -0.12); await wait(0.3); c.want_hand.R = true; c.wish = Vector3(0, 0, -0.5)
		for i in Engine.physics_ticks_per_second: if m.room.light_ == was: await tick()
		c.want_hand.R = false; c.wish = Vector3(0, 0, 0.6); await wait(0.5); c.wish = Vector3.ZERO; await wait(0.2)
		if m.room.light_ != was: break
	check(m.room.light_ != was, "a push flips the switch (now %s)" % m.room.status())
func moon(room: int) -> void:
	var r: MoonRoom = m.room; var up := -INF
	match room:
		0:
			await go(-1.0, -6.5); c.jump(); for i in Engine.physics_ticks_per_second: up = maxf(up, c.com.y); await tick()
			check(up < 2.8, "1 heavy: a small jump (%.1f)" % up); await flip(r.switches[0]); await go(-1.0, -6.6); c.wish = Vector3(0, 0, -0.4); c.jump(); await wait(1.9); c.wish = Vector3(0, 0, -1); await wait(1.2); c.wish = Vector3.ZERO; await wait(1.6); check(c.com.z < -9.0 and c.com.y > 4.2, "1 light: over the wall (%s)" % c.com)
		1:
			if r.light_: r.set_light(false)
			var b: RigidBody3D = r.weights[0]; var from := b.global_position; await go(0, -12.0); var pl: Vector3 = r.plates[0].global_position; await go(pl.x, pl.z); await wait(0.5); check(not r.plates[0].on, "2 he is not heavy enough")
			await go(b.global_position.x + 1.3, b.global_position.z + 0.5); face(b.global_position.x, b.global_position.z, -0.4); await wait(0.3); hands(true); c.wish = Vector3(-1, 0, 0); await wait(2.5); hands(false); c.wish = Vector3.ZERO; check(from.distance_to(b.global_position) < 0.7, "2 heavy: it hardly moves (%.2f)" % from.distance_to(b.global_position))
			await flip(r.switches[1]); check(await block_to(b, pl), "2 light: he takes it to the plate"); await wait(0.8); check(not r.plates[0].on, "2 but there it weighs nothing"); await go(0, -17.5); await flip(r.switches[1]); await wait(1.4); check(r.doors[0].up > 0.9, "2 heavy again: the door opens"); await go(0, -19.6); check(await go(0, -23.0), "2 through (%s)" % c.com)
		2:
			await flip(r.switches[2]); await go(0, -22.4); await leap_to(-35.6); check(c.com.y > 3.0, "3 on the small island (%s)" % c.com); await go(0, -34.8); await leap_to(-48.0); check(c.com.z < -46.0 and c.com.y > 4.0, "3 over (%s)" % c.com)
		3:
			if not r.light_: r.set_light(true); await wait(3.0)
			check(r.lift.position.y > 11.0, "4 the lift is up there"); await go(0, -52.0); await flip(r.switches[3]); await wait(4.0); check(r.lift.position.y < 4.1, "4 heavy: it comes down (%.1f)" % r.lift.position.y)
			await go(1.05, -56.0); await flip(r.switches[4]); await wait(5.0); check(c.com.y > 12.0, "4 light: it takes him up (%s)" % c.com); await go(-0.6, -58.0); await go(-0.6, -61.0); check(await go(0, -62.6), "4 off the lift")
func leap_to(z: float) -> void:
	c.wish = Vector3(0, 0, -1); c.sprint = true; await wait(0.25); var edge := -25.2 if z > -40.0 else -37.0
	while c.motor.global_position.z > edge: await tick()
	c.jump(); await wait(0.3); var t0 := 0.0
	while not c.grounded and t0 < 8.0: c.wish = Vector3(0, 0, clampf((z - c.com.z) * 0.5 - c.vel.z * 0.35, -1, 1)); await tick(); t0 += 1.0 / Engine.physics_ticks_per_second
	c.wish = Vector3.ZERO; await wait(0.8)
func t_wind() -> void: # all of it, then the bar to the next level
	await garden(0, "wind"); for k in 4: await wind(k)
	for k in [4, 5, 6]: await wind_late(k)
	await cheer()
	app.next_level(); await wait(1.0); check(app.level == "moon" and app.mode == "fall" and app.finish == null, "on to the next level"); finish()
func t_moon() -> void:
	await garden(0, "moon"); for k in 4: await moon(k)
	for k in [4, 5]: await moon_late(k)
	await cheer(); check(app.pages.end.get_node("Bars/Nextlevel").visible, "one more after this"); app.again(); await wait(0.5); check(not m.room.light_ and m.live and m.hud.visible and c.com.z > 2.0, "again, and heavy"); app.back_to_menu(); await wait(0.3); check(is_equal_approx(PhysicsServer3D.area_get_param(app.get_world_3d().space, PhysicsServer3D.AREA_PARAM_GRAVITY), RagCat.G), "gravity is back in the menu"); finish()
func t_windn() -> void:
	await garden(int(OS.get_environment("ROOM")), "wind"); for f in m.room.fans: f.t = float(OS.get_environment("VARY"))      # the same wind, a moment later
	await wind(int(OS.get_environment("ROOM"))); finish()
func t_moonn() -> void: await garden(int(OS.get_environment("ROOM")), "moon"); await moon(int(OS.get_environment("ROOM"))); finish()
func t_fallwind() -> void: fall("wind")
func t_fallmoon() -> void: fall("moon")
func t_cardwind() -> void:
	at(0.2, func(): app.dress(Outfit.full({})); app.drop_into("wind")); at(8.2, func():
		m = app.main; c = app.cat; m.hud.visible = false; m.set_process(false); m.played = false; c.place(Vector3(0.0, 9.6, -28.2), PI + 0.5); c.want_hand.L = true; c.want_hand.R = true; c.aim = Vector3(-0.5, 0.6, -1).normalized(); look_from(Vector3(4.2, 12.4, -22.6), Vector3(-0.6, 8.9, -33.0), 56))
	at(9.0, "x")
func t_cardmoon() -> void:
	at(0.2, func(): app.dress(Outfit.full({})); app.drop_into("moon")); at(8.2, func():
		m = app.main; c = app.cat; m.hud.visible = false; m.set_process(false); m.played = false; m.room.set_light(true); c.place(Vector3(0.6, 5.4, -28.4), PI + 0.4); c.want_hand.L = true; c.want_hand.R = true; c.aim = Vector3(-0.3, 0.3, -1).normalized(); look_from(Vector3(4.6, 5.6, -23.0), Vector3(-2.4, 7.0, -37.0), 60))
	at(8.7, "x")
# pictures: every room of a level, and its end
func views(id: String, l: Array) -> void:
	at(0.1, func(): app.dress(Outfit.full({})); app.drop_into(id)); var t0 := 9.0
	for i in l.size():
		var v: Array = l[i]
		at(t0, func(): m = app.main; c = app.cat; m.set_process(false); m.played = false; m.live = false; m.hud.visible = false; c.place(v[0], PI); look_from(v[1], v[2], 62))
		at(t0 + 0.7, "r%d" % i); t0 += 0.9
	at(t0, func(): c.place(m.room.goal.position + Vector3(0, -0.9, 0.5), PI); m.live = true; m.set_process(true); m.yaw = 0.0)
	for s in [0.25, 0.5, 0.75, 1.15, 2.2, 3.4]: at(t0 + s, "end%d" % int(s * 100))
func t_viewwind() -> void: views("wind", [[Vector3(0, 0, -1), Vector3(-3.2, 3.2, 6.4), Vector3(0, 2.4, -6)], [Vector3(0, 4.4, -9), Vector3(3.6, 8.2, -5.2), Vector3(0, 5.6, -16)], [Vector3(0, 9.0, -22), Vector3(4.6, 13, -18), Vector3(0, 7, -34)], [Vector3(0, 8, -42), Vector3(3.4, 11.4, -40), Vector3(-0.8, 9.6, -51)]])
func t_viewmoon() -> void: views("moon", [[Vector3(0, 0, -1), Vector3(3.8, 3.0, 5.4), Vector3(-0.6, 2.4, -8)], [Vector3(0, 4, -11), Vector3(-3.6, 7.2, -8.2), Vector3(1, 5, -17)], [Vector3(0, 4, -23), Vector3(3.0, 7.4, -22.0), Vector3(-1, 4, -36)], [Vector3(0, 4, -50), Vector3(-4, 8, -46), Vector3(1, 7, -58)]])
func t_oak1() -> void: await garden(0); await one(); await two(); finish()
func t_oak3() -> void: await garden(2); await three(); finish()
func t_leap() -> void: # without the rope he must not get across
	await garden(2); for r in m.room.ropes: r.get_parent().remove_child(r)
	await go(0, -20.4); c.wish = Vector3(0, 0, -1); c.sprint = true; face(0, -40, -0.1)
	while c.motor.global_position.z > -23.75: await tick()
	c.jump(); hands(true); await wait(0.9); m.pitch = -1.0; await wait(2.5); hands(false); c.wish = Vector3.ZERO; await wait(1); check(c.com.z > -24.5 or c.com.y < -1.0, "no way over without the rope (z %.1f y %.1f)" % [c.com.z, c.com.y]); finish()
func t_oak4() -> void: await garden(3); await four(); finish()
func t_oak5() -> void: await garden(4); await five(); finish()
func t_oakall() -> void:
	await garden(0); await one(); await two(); await three(); await four(); await five()
	for k in [5, 6, 7]: await oak_late(k)
	await cheer(); app.again(); await wait(0.5); check(c.com.z > 2.0 and not m.room.doors[0].open and m.live, "again from the start"); finish()
func t_countwind() -> void: at(0.5, func(): app.drop_into("wind")); at(8.6, func(): count_up(app, "wind"))
# pictures of the rooms that came later: [he stands here, camera, looks at]
func snaps(id: String, l: Array) -> void:
	at(0.1, func(): app.dress(Outfit.full({})); app.drop_into(id)); var t0 := 9.0
	for i in l.size():
		var v: Array = l[i]
		at(t0, func(): m = app.main; c = app.cat; m.set_process(false); m.played = false; m.live = false; m.hud.visible = false; c.place(v[0], PI); look_from(v[1], v[2], 66))
		at(t0 + 0.8, "n%d" % i); t0 += 1.0
func t_newoak() -> void: snaps("oak", [[Vector3(0, 0.6, -60.4), Vector3(0, 4.4, -59.6), Vector3(0, 0.6, -69)], [Vector3(0, 0.6, -74.8), Vector3(-3.6, 4.6, -73.8), Vector3(0.6, 1.0, -83)], [Vector3(0, 0.6, -90), Vector3(-3.8, 4.8, -89.0), Vector3(0.8, 1.2, -100)], [Vector3(0, 0.6, -104), Vector3(3.8, 4.8, -102.4), Vector3(-0.6, 0.8, -113)], [Vector3(0, 0.6, -115), Vector3(9, 14, -100), Vector3(0, 0, -112)]])
func t_newwind() -> void: snaps("wind", [[Vector3(0, 8, -54.8), Vector3(3.8, 13.6, -53.6), Vector3(-1, 10.5, -64)], [Vector3(0, 16.4, -68.6), Vector3(3.6, 20.4, -65.6), Vector3(0, 14.5, -80)], [Vector3(1, 16.4, -82), Vector3(9, 23, -76), Vector3(0, 12, -100)], [Vector3(0, 16, -108.5), Vector3(0, 21.6, -106.6), Vector3(0, 18.6, -117)], [Vector3(0, 16, -125), Vector3(5, 20, -121), Vector3(0, 16.5, -129)]])
func t_newmoon() -> void: snaps("moon", [[Vector3(0, 12, -61.6), Vector3(3.8, 16.4, -60.8), Vector3(-0.6, 12.6, -74)], [Vector3(0, 12, -83.6), Vector3(-3.6, 16.6, -82.8), Vector3(1.4, 12.4, -90)], [Vector3(0, 12, -92.4), Vector3(4.6, 16.8, -90.4), Vector3(-1, 11.5, -104)], [Vector3(0, 12, -111), Vector3(3.6, 16.6, -110), Vector3(-0.8, 12, -120)], [Vector3(0, 12, -122.5), Vector3(5, 16, -118), Vector3(0, 13, -127)]])
func t_newlight() -> void: snaps("light", [[Vector3(0, 0, 3), Vector3(-3.6, 3.8, 5.4), Vector3(0.8, 0.4, -6)], [Vector3(0, 0, -10.6), Vector3(-3.4, 4.0, -9.8), Vector3(0.8, 0.4, -20)], [Vector3(0, 0, -25.4), Vector3(-3.8, 4.2, -24.6), Vector3(0.8, 0.4, -36)], [Vector3(0, 0, -43.4), Vector3(0, 4.3, -42.5), Vector3(0, 0, -53)], [Vector3(0, 0, -59.4), Vector3(0, 4.4, -58.5), Vector3(0, 0, -71)], [Vector3(0, 0, -81), Vector3(3, 3.4, -80.6), Vector3(0, 0.6, -85)]])

# ------------------------------------------- the later rooms, solved by the robot, and the shortcuts that must not work
func press(p: Gadgets.Press) -> void: # reaches for a wall button, whatever way it looks
	var at: Vector3 = p.global_position; var out: Vector3 = p.global_basis.z; out.y = 0; out = out.normalized(); var got := [false]; p.pressed.connect(func(): got[0] = true)
	for k in 3:
		var f := at + out * 1.1; await go(f.x, f.z, false, 0.15, 6.0); var t := at - out * 2.0; face(t.x, t.z, (at.y - c.com.y - 0.9) * 0.4 - 0.12); await wait(0.3); c.want_hand.R = true; c.wish = -out * 0.5
		for i in Engine.physics_ticks_per_second: if not got[0]: await tick()
		c.want_hand.R = false; c.wish = out * 0.7; await wait(0.3); c.wish = Vector3.ZERO; await wait(0.15)
		if got[0]: return
	check(false, "pressed the button at %s (he is at %s)" % [at, c.com])
func through(z: float, n: String) -> void: await wait(1.0); await go(0, z + 2.6); check(await go(0, z - 1.6), "%s through the door (%s)" % [n, c.com])
func oak_late(n: int) -> void:
	var r: OakRoom = m.room
	match n:
		5:
			for i in [0, 2, 1, 3]: await press(r.order.keys[i])
			check(not r.order.open and not r.order.keys[0].on, "5 a wrong order goes back"); await wait(0.6)
			for i in 4: await press(r.order.keys[i])
			check(r.order.open, "5 one, two, three, four"); await through(-72.7, "5")
		6:
			var a: Vector3 = r.plates[3].global_position; var b: Vector3 = r.plates[4].global_position
			check(not r.doors[4].open, "6 shut"); await go(a.x, a.z); await wait(0.4); check(r.plates[3].kilos == 0.0, "6 he does not count")
			# 30+15 = 45, 25+20+10 = 55. weights: 15 30 10 25 20
			var plan_ := []; for q in [[1, a, -0.8, -0.7], [0, a, 0.8, 0.5], [3, b, -0.8, -0.7], [4, b, 0.85, -0.6], [2, b, 0.0, 0.8]]: plan_.append([r.weights[q[0]], q[1] + Vector3(q[2], 0, q[3]), q[1]])
			check(await settle(plan_, 1.3), "6 all five in place")
			await wait(0.6); check(r.plates[3].on and r.plates[4].on, "6 both scales (%d, %d)" % [r.plates[3].kilos, r.plates[4].kilos]); await go(0, c.com.z, false, 0.25, 4.0); await go(0, -85.0); if not await go(0, -85.6, false, 0.3, 1.5) or not r.doors[4].open: print("LOG scales ", r.plates[3].kilos, " ", r.plates[4].kilos, " ", c.com); await settle(plan_, 1.3); await go(0, -84.0)
			await through(-87.7, "6")
		7:
			await over(); check(c.com.z < -101.4, "7 over the wall (%s)" % c.com); await go(3.3, -104.0); var b: RigidBody3D = r.spawned.filter(func(q): return not q[0].is_in_group("hang"))[-1][0]; check(await block_to(b, r.plates[5].global_position), "7 the block holds the short way open"); await wait(1.0); check(r.short.up > 0.9, "7 it is open")
			await go(0.5, -104.5); await go(3.3, -103.0); await go(3.3, -99.0); await press(r.timer); check(r.timer.on, "7 the clock runs"); await go(3.3, -99.0, true, 0.5); await go(3.2, -103.0, true, 0.6); await go(0.6, -110.5, true, 0.6); await go(0, -112.4, true, 0.4); check(await go(0, -115.0, true, 0.5, 4.0), "7 in time (%s, %.1f s left)" % [c.com, r.timer.left]); await go(0, -117.0); await wait(0.4)
func over() -> void: # up on the low part of the wall, and down behind it
	for k in 4:
		if c.motor.global_position.y < 1.9: await go(-2.9, -98.6); face(-2.9, -103.0, 0.0); await wait(0.3); hands(true); c.wish = Vector3(0, 0, -1); await wait(0.25); c.jump(); await wait(0.6); m.pitch = -1.0; await wait(1.4); hands(false); await wait(0.5)
	await go(-2.9, -103.4, false, 0.3, 4.0); await wait(0.4)
# every block on its plate, and the ones that got knocked off once more. l: [block, place, middle of the plate]
func settle(l: Array, half: float) -> bool:
	var off := func(q: Array) -> bool: var d: Vector3 = q[0].global_position - q[2]; return absf(d.x) > half or absf(d.z) > half
	for k in 9:
		for q in l:
			if not off.call(q): continue
			if k > 0: await go(c.com.x + (1.3 if k % 2 else -1.3), c.com.z + 1.2, false, 0.4, 2.0)      # from another side than last time
			await block_to(q[0], q[1])
		await wait(0.3); if not l.any(off): return true
		print("LOG settle ", k, " ", l.map(func(q): return [q[0].global_position, q[2]]), " him ", c.com)
	return false
func t_oakn() -> void: var n := int(OS.get_environment("ROOM")); await garden(n); await oak_late(n); finish()
func t_oakslow() -> void: # the long way must take longer than the door stays open
	await garden(7); var r: OakRoom = m.room; await press(r.timer); await over(); await go(0.6, -110.5, true, 0.6); await go(0, -112.4, true, 0.4); check(not await go(0, -115.0, true, 0.5, 3.0) , "over the wall is too slow (%s)" % c.com); finish()

func wind_late(n: int) -> void:
	var r: WindRoom = m.room
	match n:
		4:
			var pl: Vector3 = r.plates[2].global_position; await go(pl.x, pl.z); await wait(0.5); check(not r.strong.on, "5 he alone does not start it"); await go(0, -56.0)
			check(await block_to(r.threes[1], pl + Vector3(-0.8, 0, -0.7)), "5 first block"); await wait(1.2); check(r.strong.on and r.strong.high < 2.5, "5 a weak wind"); await go(-1.0, -54.6); await go(-4.4, -54.9); await go(-4.4, -56.2); check(await block_to(r.threes[0], pl + Vector3(0.8, 0, -0.6)), "5 second block"); await wait(1.8); check(absf(r.strong.high - 6.0) < 0.1, "5 stronger")
			for k in 3: await settle([[r.threes[1], pl + Vector3(-0.8, 0, -0.7), pl], [r.threes[0], pl + Vector3(0.8, 0, -0.6), pl]], 1.3); await go(-1.0, c.com.z, false, 0.4, 4.0); await go(-1.0, -61.0, false, 0.4, 5.0); if r.strong.high > 5.9: break
			await go(0, -61.5); await go(0, -64.7, false, 0.3); await hover(-65.2)
			check(c.com.y > 13.4, "5 up to the shelf (%.1f)" % c.com.y); await go(-2.6, -64.6, false, 0.4, 5.0); await wait(0.6); check(c.com.y > 13.2, "5 on it (%s)" % c.com)
			var b: RigidBody3D = r.threes[2]; for k in 3: if b.global_position.y > 12.6: await go(-4.4, -63.0, false, 0.3, 4.0); await go(-4.45, b.global_position.z, false, 0.3, 4.0); await block_to(b, Vector3(-0.9, 13.4, b.global_position.z))
			c.wish = Vector3.ZERO; await wait(1.5); check(b.global_position.y < 9.0, "5 the third block is down (%s)" % b.global_position)
			if c.com.y > 12.0: await go(-0.5, -59.0, false, 0.4, 5.0); await wait(1.0)
			check(await block_to(b, pl + Vector3(0.1, 0, 0.8)), "5 third block"); check(await settle([[r.threes[1], pl + Vector3(-0.8, 0, -0.7), pl], [r.threes[0], pl + Vector3(0.8, 0, -0.6), pl], [b, pl + Vector3(0.1, 0, 0.8), pl]], 1.3), "5 all three in place"); await wait(1.8); check(absf(r.strong.high - 10.6) < 0.1, "5 a storm (%.1f)" % r.strong.high); await go(-0.8, c.com.z, false, 0.3, 4.0); await go(-0.8, -61.5); await go(0, -62.0); await go(0, -64.7, false, 0.3); await hover(-65.2); check(await go(0, -68.6, false, 0.5, 6.0) and c.com.y > 16.6, "5 out (%s)" % c.com); await wait(0.6)
		5:
			check(not r.turns[0].on, "6 the first fan stands still"); await press(r.swaps[0]); check(r.turns[0].on and not r.turns[1].on, "6 now the first one runs"); await sail(-72.0, -76.4, -82.4); await press(r.swaps[1]); check(r.turns[1].on and not r.turns[2].on, "6 the middle one"); await sail(-85.9, -89.8, -95.8); await press(r.swaps[2]); check(r.turns[2].on, "6 the last one"); await sail(-99.3, -103.2, -108.6); check(c.com.z < -107.2 and c.com.y > 16.2, "6 across (%s)" % c.com)
		6:
			var a: Vector3 = r.plates[3].global_position; var pl: Vector3 = r.plates[5].global_position; var b: Vector3 = r.plates[4].global_position
			await go(0, -109.5); check(await block_to(r.finals[0], pl), "7 a block for the first fan"); await go(c.com.x - 0.8, -110.0, false, 0.3, 3.0); await settle([[r.finals[0], pl, pl]], 0.9); await wait(0.8); check(r.last_[0].on, "7 it runs"); await go(0, -110.5); check(await block_to(r.finals[1], Vector3(a.x + 0.2, 16.4, a.z + 0.2)), "7 the second goes up"); await wait(2.5); check(r.plates[3].on and r.last_[1].on, "7 and starts the second fan"); check(not r.doors[1].open, "7 but the door needs one more")
			await go(-0.7, -114.6); print("LOG fan ", r.last_[0].on, r.last_[0].power, " him ", c.com, c.state); 
			for k in 3:       # (whoever slips off the shelf goes up again)
				if k > 0 and c.com.y > 19.2 and c.com.z < -116.0: break
				await go(-0.7, -113.6, false, 0.4, 4.0); await go(-1.2, -112.6); await go(-3.0, -113.0); await go(-3.0, -115.1, false, 0.2, 2.0); await wait(1.5); print("LOG him ", c.com, " block ", r.finals[1].global_position); await go(-3.0, -117.6, false, 0.3, 5.0); await wait(0.5);
			check(c.com.y > 19.2 and c.com.z < -116.0, "7 on the shelf (%s)" % c.com)
			var q: RigidBody3D = r.finals[2]; await go(-4.5, -117.4, false, 0.3, 4.0); await go(-4.4, -119.3, false, 0.3, 4.0); await block_to(q, Vector3(-0.7, 19.4, q.global_position.z)); c.wish = Vector3.ZERO; await wait(1.5)
			if c.com.y > 18.0: await go(0.0, -117.0, false, 0.4, 5.0); await wait(1.0)
			if q.global_position.y < 18.0: check(await block_to(q, Vector3(b.x - 0.2, 16.4, b.z + 0.2)), "7 the third goes up"); await wait(2.6)
			check(r.doors[1].up > 0.9, "7 the door (%s)" % q.global_position); await through(-123.7, "7"); await go(0, -128.4); await wait(0.3)
func sail(edge: float, mid: float, land: float) -> void:
	await wait(1.2); c.wish = Vector3(0, 0, -1); c.sprint = true; await go(0, edge + 1.6, false, 0.3); c.wish = Vector3(0, 0, -1); c.sprint = true
	while c.motor.global_position.z > edge + 0.3: c.sprint = false; await tick()
	c.jump(); await wait(0.5); await hover(mid); await cross(land, 5.0); c.wish = Vector3.ZERO; await wait(1.0); check(c.com.z < land + 1.0 and c.com.y > 15.9, "6 over the gap (%s)" % c.com)
func t_windl() -> void: var n := int(OS.get_environment("ROOM")); await garden(n if n < 6 else 8, "wind"); await wind_late(n); finish()

func weigh(p: Gadgets.Press, light: bool) -> void:
	await wait(0.3); if m.room.light_ != light: await flip(p)
	check(m.room.light_ == light, "it is " + ("light" if light else "heavy"))
func moon_late(n: int) -> void:
	var r: MoonRoom = m.room
	match n:
		4:
			await weigh(r.switches[5], false)
			var b: RigidBody3D = r.weights[1]; var pl: Vector3 = r.plates[1].global_position; await wait(2.0); check(r.floaty.global_position.y < 13.0, "5 the balloon lies there")
			await weigh(r.switches[5], true); await wait(2.5); check(r.floaty.global_position.y > 14.0, "5 light: up it goes (%.1f)" % r.floaty.global_position.y); check(not r.plates[2].on, "5 but in the wrong place"); await weigh(r.switches[5], false); await wait(2.0)
			await go(1.0, -68.0); await go(4.2, -70.6); check(await block_to(r.floaty, Vector3(-2.7, 12, -77.0)), "5 the balloon under the plate"); await go(0, -70.0); await weigh(r.switches[5], true); await go(0, -68.0); check(await block_to(b, pl), "5 the weight on its plate"); await wait(1.5); check(r.plates[2].on and r.doors[2].open and not r.doors[1].open, "5 light: only the second door is open (balloon %s)" % r.floaty.global_position); await go(0, -70.0)
			await weigh(r.switches[5], false); await wait(1.4); check(r.doors[1].open and not r.doors[2].open, "5 heavy: only the first one"); await go(0, -79.0); check(await go(0, -84.0), "5 between the doors"); await weigh(r.switches[6], true); await wait(3.2); check(r.doors[2].up > 0.9, "5 light again: the second one"); await through(-89.7, "5")
		5:
			await weigh(r.switches[7], true)
			var b: RigidBody3D = r.weights[2]; var pl: Vector3 = r.plates[3].global_position; await block_to(b, Vector3(-0.2, 12, -95.0)); await block_to(b, Vector3(0, 12, -112.0)); check(await block_to(b, pl), "6 on the plate"); check(r.panes.all(func(g): return g.gone <= 0.0), "6 the glass holds"); check(not r.doors[3].open, "6 light: shut"); await go(1.0, -114.0); await weigh(r.switches[8], false); await wait(1.4); check(r.doors[3].up > 0.9, "6 heavy: open (%s)" % b.global_position); await through(-120.7, "6"); await go(0, -126.0); print("LOG him ", c.com, c.wish, m.room.done, c.vel); await wait(0.3); print("LOG him ", c.com, c.wish)
func t_moonl() -> void:
	var n := int(OS.get_environment("ROOM")); await garden(n, "moon"); await moon_late(n)
	if n == 5: await cheer()
	finish()
func t_moonglass() -> void: await garden(5, "moon"); await go(0, -97.0); await go(0, -101.0, false, 0.3, 4.0); await wait(1.5); check(c.com.y < 11.5 or c.com.z > -98.0, "heavy: the glass breaks (%s)" % c.com); await wait(4.0); check(m.room.panes.all(func(g): return g.gone <= 0.0), "and it mends"); finish()

func bend(i: int) -> void: # the button beside a mirror
	var r: LightRoom = m.room; var was: int = r.mirrors[i].state; var f: Vector3 = r.mirrors[i].press.global_position; var lane := f.x + 1.3 if f.x < 1.5 else f.x - 2.3; await go(lane, c.com.z, false, 0.3, 4.0); await go(lane, f.z + 1.4, false, 0.3, 8.0); await press(r.mirrors[i].press); check(r.mirrors[i].state != was, "mirror %d turns" % i)
func light(n: int) -> void:
	var r: LightRoom = m.room; await wait(0.3)
	match n:
		0: check(not r.doors[0].open, "1 shut"); await bend(0); await wait(1.4); check(r.eyes[0].on, "1 the eye is awake"); await through(-8.7, "1")
		1: await bend(1); await bend(2); await wait(0.5); check(not r.eyes[1].on, "2 the block is in the way"); check(await block_to(r.blocks[0], Vector3(-1.4, 0, -17.4)), "2 out of the way"); await wait(1.4); check(r.eyes[1].on, "2 the eye"); await through(-23.7, "2")
		2:
			await bend(3); await wait(1.5); check(r.eyes[2].on != r.eyes[3].on or not r.eyes[3].on, "3 only one at a time"); print("LOG eyes ", r.eyes[2].on, r.eyes[3].on); 
			if not r.eyes[2].on: await bend(4); await wait(1.2)
			check(r.eyes[2].on and r.cell.open, "3 the cell opens"); await go(2.9, -28.9); await go(2.6, -31.6); await go(2.4, -33.8); await go(3.9, -34.2, false, 0.3, 2.0); check(await block_to(r.blocks[1], Vector3(3.5, 0, -28.6)), "3 the block comes out"); await go(3.6, -26.6); await go(4.4, -27.4); await block_to(r.blocks[1], Vector3(-3.4, 0, -29.6)); await go(-3.4, -28.0); check(await block_to(r.blocks[1], r.plates[0].global_position), "3 on the plate"); await wait(1.0); check(r.shutter.open and not r.doors[2].open, "3 the shutter is up"); await bend(4); await wait(1.4); check(r.eyes[3].on, "3 the second eye"); await through(-41.7, "3")
		3:
			check(not r.doors[3].open, "4 shut"); await bend(5); await bend(6); await bend(7); await wait(1.0); check(r.eyes[4].on and r.eyes[5].on and r.eyes[6].on and not r.doors[3].open, "4 both green ones, but red is awake too"); await go(0.0, -49.0); await go(-1.4, -56.4); check(await block_to(r.blocks[2], Vector3(0.0, 0, -49.4)) and await block_to(r.blocks[2], Vector3(4.2, 0, -49.6)) and await block_to(r.blocks[2], Vector3(4.2, 0, -46.7)), "4 the block shades it"); await wait(1.4); check(r.doors[3].up > 0.9, "4 open"); print("LOG hands ", c.hands.L.mode, c.hands.R.mode, " him ", c.com, " block ", r.blocks[2].global_position, r.blocks[2].linear_velocity); await go(1.2, -45.2); await go(0.6, -50.0); await wait(1.0); print("LOG eyes ", r.eyes.slice(4, 8).map(func(e): return e.on), " block ", r.blocks[2].global_position); await through(-57.7, "4")
		4:
			var want := [1, 0, 1, 1, 0, 0, 1]; check(not r.doors[4].open, "5 shut")
			for i in 7: if r.mirrors[8 + i].state != want[i]: await bend(8 + i)
			await wait(1.5); check(r.doors[4].open, "5 three eyes (%s)" % [r.eyes.slice(8).map(func(e): return e.on)]); await through(-79.7, "5")
		5:
			check(not r.doors[5].open, "6 shut"); await bend(15); await bend(16); await bend(17); await wait(1.2); check(not r.eyes[12].on and not r.eyes[11].on, "6 the mirrors alone do not do it"); await go(-3.0, -86.4)
			check(await settle([[r.blocks[3], r.plates[1].global_position, r.plates[1].global_position]], 0.5), "6 the block on the plate"); await wait(1.6); check(r.eyes[11].on and r.eyes[12].on and not r.eyes[13].on, "6 both eyes (%s)" % [r.eyes.slice(11).map(func(e): return e.on)]); await go(-2.8, c.com.z, false, 0.3, 4.0); await go(-2.8, -93.5); await through(-95.7, "6"); await go(0, -100.0); await wait(0.3)
func t_lightn() -> void: var n := int(OS.get_environment("ROOM")); await garden(n, "light"); await light(n); finish()
func t_falllight() -> void: fall("light")
func t_light() -> void:
	await garden(0, "light"); for k in 6: await light(k)
	await cheer(); check(app.pages.end.get_node("Bars/Nextlevel").visible, "the snow is next"); app.again(); await wait(0.5); check(m.room.mirrors.all(func(q): return q.state == q.first) and not m.room.doors[0].open, "again: the mirrors are back"); finish()
func t_cardlight() -> void:
	at(0.2, func(): app.dress(Outfit.full({})); app.drop_into("light")); at(8.2, func():
		m = app.main; c = app.cat; m.hud.visible = false; m.set_process(false); m.played = false; for q in [[8, 1], [9, 1], [10, 0], [11, 1], [12, 1], [13, 1], [14, 0]]: m.room.mirrors[q[0]].state = q[1]
		c.place(Vector3(1.5, 0, -64.6), PI - 0.6); c.want_hand.R = true; c.aim = Vector3(0.5, -0.2, -1).normalized(); look_from(Vector3(-3.6, 4.2, -59.4), Vector3(0.6, -0.2, -69.0), 62))
	at(9.4, "x")
func t_countlight() -> void: at(0.5, func(): app.drop_into("light")); at(8.6, func(): count_up(app, "light"))

# ---- Frostbite Peak
func snow(n: int) -> void:
	var r: SnowRoom = m.room
	match n:
		0:
			check(not await go(0, -9.6, false, 0.3, 4.0), "1 the ice is in the way"); await fetch(r.torches[0]); await go(0, -7.2, false, 0.3); await wait(4.0); check(r.ices[0].left <= 0.0, "1 the torch melts it (%.2f)" % r.ices[0].left); hands(false); check(await go(0, -10.4), "1 through")
		1:
			await glide(r.boards[0], -50.0); check(c.com.y > -8.0 and c.com.z < -49.0, "2 over the gap (%s)" % c.com); c.wish = Vector3(0, 0, 1); await wait(2.0); c.wish = Vector3.ZERO; check(c.board != null and c.flat(c.vel).length() < 2.6 and c.com.y > -8.0, "2 and he stops (%s)" % c.com)
		2:
			var b: Frost.Board = r.boards[0]; if c.board == null: c.place(Vector3(0, -7.5, -51.0), PI); b.global_transform = Transform3D(Basis(), Vector3(0, -7.55, -51.0)); b.reset_physics_interpolation(); await wait(0.5)
			check(c.board == b, "3 he is on it"); m.pitch = -1.15; await wait(0.3); c.want_hand.R = true; await wait(1.6); check(c.board == null, "3 pulled off (%.2f)" % b.tug); check(c.hands.R.body == b, "3 and in his hand (%s)" % c.hands.R.mode); m.pitch = -0.3
			var pl: Vector3 = r.plates[0].global_position; await go(pl.x - 0.2, pl.z + 0.6, false, 0.3); hands(false); await wait(0.6)
			if not r.plates[0].on: await block_to(b, pl)
			await go(0, -60.0); await wait(1.2); check(r.plates[0].on and r.doors[1].up > 0.9, "3 it holds the door open (%s)" % b.global_position); await through(-65.6, "3")
		3:
			var pl: Vector3 = r.plates[1].global_position; check(await block_to(r.cube, pl), "4 the ice on the plate"); await wait(1.2); check(r.cell.up > 0.9 and r.doors[2].up > 0.9, "4 both doors are open"); await go(0.3, -70.4); await settle([[r.cube, pl, pl]], 0.6); await go(0.0, -70.4, false, 0.4); await go(3.3, -70.2); await go(3.3, -73.6); await fetch(r.torches[1]); await go(3.3, -73.6, false, 0.3); await go(3.3, -70.2); await go(-3.8, -70.6); await go(-4.0, -78.6); await go(0, -81.3, false, 0.35)
			check(r.cube.left > 0.9 and r.doors[2].open, "4 the ice is still whole (%.2f)" % r.cube.left); await wait(4.0); check(r.ices[1].left <= 0.0, "4 the ice behind the door (%.2f)" % r.ices[1].left); hands(false); await through(-83.6, "4")
		4:
			await fetch(r.torches[2], 0.0, -1.0); await go(3.4, -86.0); await go(3.4, -88.4); await wait(0.8); await go(3.4, -93.0); await go(2.0, -94.4, false, 0.25); c.jump(); await go(0.3, -94.4, false, 0.3, 3.0); check(c.com.y > -9.95, "5 on the raft (%s)" % c.com); await go(0, -93.5, false, 0.2, 3.0); face(0, -90, -0.3)
			var t0 := 0.0
			while r.basin.left > 0.0 and t0 < 30.0: await tick(); t0 += 1.0 / Engine.physics_ticks_per_second; c.wish = Vector3(0, 0, clampf(-93.3 - c.com.z, -1, 1) * 0.5)
			check(r.basin.left <= 0.0, "5 the ice is gone (%.1f s)" % t0); print("LOG tip ", r.torches[2].heat(), " ice ", r.basin.left, " him ", c.com); m.pitch = 0.0; t0 = 0.0
			while (r.deep < 2.4 or r.raft.position.z > -96.2) and t0 < 20.0: await tick(); t0 += 1.0 / Engine.physics_ticks_per_second; var d := r.raft.position - c.motor.global_position; c.wish = Vector3(d.x, 0, d.z - 0.3).limit_length(1.0)
			check(r.torches[2].lit and c.com.y > -7.6, "5 up, and the torch is dry (%s)" % c.com); await go(0, -100.6, true, 0.3); await wait(4.0); check(r.ices[2].left <= 0.0, "5 the last ice (%.2f)" % r.ices[2].left); await go(0, -103.6)
			check(c.com.z < -102.5, "5 through")
		5:
			var t := r.torches[2]; if t.global_position.z > -100.0: t.global_transform = Transform3D(Basis(Vector3.BACK, -PI / 2), Vector3(1.0, -7.45, -104.4)); t.reset_physics_interpolation(); await wait(0.3); await fetch(t)
			await go(1.4, -106.2, false, 0.2); face(0, -106.4, -0.3); await wait(4.5); check(r.ices[4].left <= 0.0, "6 the board is free (%.2f)" % r.ices[4].left); hands(false); await wait(0.3); await glide(r.boards[1], -184.0, [[-148.0, 0.0], [-154.0, 0.1]])
			if c.com.z > -184.0: print("LOG missed the far side, once more"); await wait(3.0); await glide(r.boards[1], -184.0)      # (as anybody would)
			check(c.com.z < -184.0 and c.com.y > -26.5, "6 down the mountain (%s)" % c.com); c.wish = Vector3(0, 0, 1); await wait(2.5)
			if not r.done: await go(0, -202.0)
func glide(b: Frost.Board, z: float, _l := []) -> void:
	await go(b.global_position.x + 0.05, b.global_position.z + 1.2, false, 0.2); c.wish = Vector3(0, 0, -1); c.sprint = false; var t0 := 0.0
	while c.board == null and t0 < 3.0: await tick(); t0 += 1.0 / Engine.physics_ticks_per_second
	check(c.board == b, "his feet click in"); t0 = 0.0; var fast := 0.0; var out := 0
	while c.com.z > z and t0 < 25.0 and c.board != null:
		await tick(); t0 += 1.0 / Engine.physics_ticks_per_second; fast = maxf(fast, c.flat(c.vel).length()); c.wish = Vector3(clampf(-c.com.x * 0.5 - c.vel.x * 0.2, -0.6, 0.6), 0, -1).normalized()
		out += 1
		if out % int(Engine.physics_ticks_per_second * 0.5) == 0: print("LOG ride ", c.com.snapped(Vector3.ONE * 0.1), " v ", c.vel.snapped(Vector3.ONE * 0.1), " ", c.grounded, " st ", c.state)
	print("LOG fastest ", fast, " in ", t0, " s, board ", c.board != null)
func fetch(t: RigidBody3D, dx := 0.0, dz := 1.0) -> void: # from that side of it
	for k in 3:
		var p := t.global_position; await go(p.x + dx, p.z + dz, false, 0.15, 5.0); face(p.x, p.z, -0.55 if p.y > c.com.y - 0.1 else -0.85); await wait(0.8); c.want_hand.R = true; await wait(0.5)
		if c.hands.R.mode != "hold": c.wish = Vector3(-dx, 0, -dz) * 0.4; await wait(0.7); c.wish = Vector3.ZERO
		if c.hands.R.body == t: break
		print("LOG hand ", c.hands.R.mode, " ", c.hands.R.body, " palm ", c.palm(c.hands.R), " torch ", p, " him ", c.com); hands(false); await wait(0.3)
	check(c.hands.R.body == t, "he has the torch"); m.pitch = 0.0; await wait(0.4)
func t_snown() -> void: var n := int(OS.get_environment("ROOM")); await garden(n, "snow"); await snow(n); finish()
func t_viewsnow() -> void: views("snow", [[Vector3(0, 0, 0), Vector3(3.4, 3.4, 6.2), Vector3(-1, 1.2, -6)], [Vector3(-1.2, 0, -12.6), Vector3(3.0, 2.6, -10.2), Vector3(-0.4, -0.6, -16)], [Vector3(0, -7.6, -52), Vector3(-3.6, -3.4, -46), Vector3(0.6, -6.6, -60)], [Vector3(0, -7.6, -68), Vector3(-3.6, -3.4, -64.6), Vector3(0.8, -6.6, -76)], [Vector3(0, -7.6, -84), Vector3(-3.4, -3.6, -82.6), Vector3(0.5, -9, -94)], [Vector3(-1.4, -7.6, -105), Vector3(3.0, -5.0, -103.2), Vector3(-0.2, -8, -109)], [Vector3(0, -17, -151), Vector3(4.5, -12, -143.0), Vector3(0, -21, -165)]])
func t_cardsnow() -> void: # over the gap
	await cards("snow"); c.place(Vector3(0, -6.9, -36.0), PI); var b: Frost.Board = m.room.boards[0]; b.global_transform = Transform3D(Basis(), Vector3(0, -6.72, -36.0)); await wait(0.5)
	c.push_all_by(Vector3(0, 2.0, -12.0)); c.wish = Vector3(0, 0, -1); RenderingServer.render_loop_enabled = true
	for i in 200: await tick(); if c.com.z < -42.0: break
	c.want_hand.L = true; c.want_hand.R = true; look_from(c.com + Vector3(1.9, -0.25, -3.4), c.com + Vector3(-0.75, 0.25, 0.6), 62); await snap("x")
	for i in 20: await tick()
	look_from(c.com + Vector3(2.2, 0.5, -3.0), c.com + Vector3(-0.75, 0.2, 0.6), 62); await snap("y"); finish()
func t_cardecho() -> void:
	await cards("echo"); m.room.reached = 1; c.place(Vector3(-1.5, 0, -13.5), PI); await wait(0.5); m.room.desks[1].echo.record(c); hands(true); c.aim = Vector3(0.2, 0.25, 1).normalized(); await wait(0.6); hands(false); m.room.desks[1].echo.finish()
	c.place(Vector3(0.2, 0, -14.6), 0.4); await wait(1.4); c.want_hand.L = true; c.aim = Vector3(-0.75, 0.35, 0.6).normalized(); await wait(0.6); RenderingServer.render_loop_enabled = true
	look_from(Vector3(1.4, 1.5, -10.6), Vector3(-0.9, 0.9, -15.6), 60); await snap("x"); finish()
func cards(id: String) -> void:
	app.dress(Outfit.full({})); await garden(0, id); m.hud.visible = false; m.set_process(false); m.played = false
func snap(n: String) -> void:
	for i in 4: await get_tree().process_frame
	await RenderingServer.frame_post_draw; get_viewport().get_texture().get_image().save_jpg("%s_%s.jpg" % [shots, n], 0.92)
func t_snow() -> void: # all of it in one go
	await garden(0, "snow"); for k in 6: await snow(k)
	await cheer(); app.again(); await wait(0.5); check(c.board == null and m.room.ices.all(func(q): return q.left == 1.0) and m.room.torches.all(func(q): return q.lit), "again: the ice is back"); finish()
func t_fallsnow() -> void: fall("snow")
func t_gapsnow() -> void: # without the board nobody gets over the gap
	await garden(1, "snow"); await go(2.0, -14.0); c.sprint = true; c.wish = Vector3(0, 0, -1)
	while c.motor.global_position.z > -39.2: await tick()
	c.jump(); hands(true); await wait(0.9); m.pitch = -1.0; await wait(2.0); hands(false); c.wish = Vector3.ZERO; await wait(1.0); check(c.com.z > -40.5, "the gap is too wide on foot (%s)" % c.com); finish()

# ---- The Echo
func rec(d: Echo.Desk) -> void:
	for k in 3:
		await press_at(d.rec); if d.echo.mode == "record": return
	check(false, "recording")
func press_at(p: Gadgets.Press) -> void: await press(p)
func echo(n: int) -> void:
	var r: EchoRoom = m.room
	match n:
		0:
			var pl: Vector3 = r.plates[0].global_position; await go(pl.x, pl.z); await wait(1.0); check(r.doors[0].up > 0.9, "1 the plate opens it"); await go(0, -7.4, true); check(not await go(0, -10.0, true, 0.3, 2.0), "1 but he is not quick enough (%.1f)" % r.doors[0].up)
			await go(0.6, -2.0); await go(-0.6, 1.5); await rec(r.desks[0]); await go(pl.x, pl.z); while r.desks[0].echo.mode == "record": await tick()
			await go(0, -6.6); await wait(5.0); check(r.plates[0].on, "1 the echo holds the plate (%s)" % r.desks[0].echo.mode); await through(-9.0, "1")
		1:
			var a: Vector3 = r.plates[1].global_position; var b: Vector3 = r.plates[2].global_position; await rec(r.desks[1]); await go(-1.4, -14.5); await go(a.x, a.z); while r.desks[1].echo.mode == "record": await tick()
			await go(0, -15.5); await wait(4.0); check(r.cell.up > 0.9 and not r.doors[1].open, "2 the blue one opens the cell"); await rec(r.desks[2]); await go(1.4, -14.8); await go(3.3, -16.0); await go(b.x, b.z); while r.desks[2].echo.mode == "record": await tick()
			await go(3.3, -16.0); await go(0, -16.0); await go(0, -22.0); await wait(4.5); check(r.doors[1].up > 0.9, "2 both on their plates"); await through(-25.0, "2")
		2:
			var d := r.desks[3]; await go(2.4, -27.0); await rec(d); await go(-0.6, -30.0); await go(-2.2, -32.3); while d.echo.mode == "record": await tick()
			await go(-2.4, -30.2); while d.echo.mode != "stay": await tick()
			await wait(0.3); check(d.echo.post.collision_layer == 17, "3 the echo stands there (%s)" % d.echo.post.global_position)
			await leg_up(d.echo, Vector3(0, 0, -1), 3.1)
			check(c.motor.global_position.y > 3.1, "3 up on the ledge (%s)" % c.com); await go(0, -36.5); check(await go(0, -40.4), "3 through")
		3:
			var d := r.desks[4]; await rec(d); await go(1.5, -43.3); await go(1.6, -46.0); await go(3.9, -50.6); while d.echo.t < 7.2: await tick()
			face(7.0, -50.6, -0.25); c.want_hand.R = true; c.wish = Vector3(0.5, 0, 0); await wait(1.0); hands(false); c.wish = Vector3.ZERO; while d.echo.mode == "record": await tick()
			for p in r.pair: p.pressed.connect(func(): print("LOG pushed ", p.position.x, " at ", d.echo.t, " ", d.echo.mode))
			check(not r.both, "4 one is not enough"); print("LOG a ", d.echo.t); await go(-3.0, -50.6, true, 0.5); print("LOG b ", d.echo.t, " near ", d.echo.takes.map(func(q): return (q[3][1] as Vector3).distance_to(r.pair[1].cap.global_position)).min(), " out ", d.echo.takes[-20][2]); while d.echo.t < 7.2: await tick()
			face(-7.0, -50.6, -0.25); c.want_hand.R = true; c.wish = Vector3(-0.5, 0, 0); await wait(0.9); hands(false); c.wish = Vector3.ZERO; check(r.both, "4 both at once"); await go(0, -50.0); await through(-55.0, "4")
		4:
			var a: Vector3 = r.plates[3].global_position; var b: Vector3 = r.plates[4].global_position; var d := r.desks[5]; await go(-0.9, -57.4); await rec(d); await go(-3.3, -57.6); await go(a.x, a.z); while d.echo.t < 10.5: await tick()
			await go(b.x, b.z); while d.echo.mode == "record": await tick()
			await go(-1.6, -68.0); await go(-0.6, -62.0, true, 0.4); await go(0.4, -60.8, true, 0.4); await go(3.3, -60.4, true, 0.4); while r.lock_a.up < 0.85 and d.echo.t < 12.0: await tick()
			await go(3.3, -65.0); check(c.com.z < -63.0, "5 in the lock (%s)" % c.com); await go(3.3, -69.6); while r.cell_b.up < 0.9 and d.echo.t < 25.0: await tick()
			check(await go(3.3, -72.8), "5 and out of it"); await go(0, -72.9); await go(0, -76.4); check(c.com.z < -75.5, "5 through")
		5:
			var p: Array = [5, 6, 7].map(func(i): return r.plates[i].global_position); var b: RigidBody3D = r.spawned[0][0]
			await rec(r.desks[6]); await go(-0.9, -81.0); await go(-0.9, -84.2); await go(-1.85, -85.0, false, 0.15); while r.desks[6].echo.mode == "record": await tick()
			await go(-0.6, -85.6); while r.desks[6].echo.mode != "stay": await tick()
			await wait(0.3); var e: Vector3 = r.desks[6].echo.post.global_position; print("LOG echo ", e)
			await leg_up(r.desks[6].echo, Vector3(-1, 0, 0), 6.15)
			check(c.motor.global_position.y > 6.15, "6 up to the block (%s)" % c.com)
			for k in 4:
				if b.global_position.y < 5.4: break
				if c.motor.global_position.y < 6.15: await leg_up(r.desks[6].echo, Vector3(-1, 0, 0), 6.15)
				await go(b.global_position.x + 0.85, b.global_position.z, false, 0.12, 2.0); face(b.global_position.x, b.global_position.z, -0.4); c.wish = Vector3(-0.4, 0, 0); hands(true); await wait(0.5)      # takes hold, and off the ledge with it
				for i in Engine.physics_ticks_per_second * 4:
					c.wish = Vector3(1, 0, 0); await tick()
					if b.global_position.y < 5.4: break
				hands(false); c.wish = Vector3.ZERO; await wait(0.5)
			await wait(1.0); check(b.global_position.y < 4.0, "6 the block is down (%s)" % b.global_position); await go(0.6, c.com.z, false, 0.4, 3.0); check(await settle([[b, p[1], p[1]]], 0.6), "6 the block on its plate"); await go(1.4, -84.0); await go(0, -77.4)
			for q in [[6, 0, -0.6], [7, 2, 0.6]]:
				await go(q[2], -77.6); await rec(r.desks[q[0]]); await go(0.1, -80.6); await go(0.9, -87.0); await go(p[q[1]].x, -88.6); await go(p[q[1]].x, p[q[1]].z); while r.desks[q[0]].echo.mode == "record": await tick()
				await go(p[q[1]].x, -88.0); await go(0.9, -87.0)
			await settle([[b, p[1], p[1]]], 0.6)
			await wait(8.0); check(r.doors[5].up > 0.9, "6 all three (%s)" % [[5, 6, 7].map(func(i): return r.plates[i].on)]); await go(1.5, -89.0); await go(1.5, -92.4); await through(-95.0, "6"); await go(0, -99.0); await wait(0.3)
func t_echo() -> void:
	await garden(0, "echo"); for k in 6: await echo(k)
	await cheer(); check(not app.pages.end.get_node("Bars/Nextlevel").visible, "nothing after this one"); app.again(); await wait(0.5); check(m.room.echoes.all(func(e): return e.mode == "empty"), "again: the echoes are gone"); finish()
func grab_up(way: Vector3, k: int) -> void: # a jump at the wall, hands up, and pull
	var q := c.com + way * 6.0; face(q.x, q.z, 0.9); await wait(0.3); c.wish = way * 0.5; c.jump(); await wait(0.15 + 0.08 * k); hands(true); c.wish = way; await wait(0.5); m.pitch = -1.0; await wait(1.9); hands(false); await wait(0.5); c.wish = Vector3.ZERO; await wait(0.6) # and on forwards after letting go
func leg_up(e: Echo, way: Vector3, top: float) -> void: # onto the echo's head, and from there up the wall
	var p: Vector3 = e.post.global_position; var low := p.y
	for k in 8:
		if c.motor.global_position.y > top: # really up there, not just hanging over the edge
			c.wish = way; await wait(0.5); c.wish = Vector3.ZERO; await wait(0.3)
			if c.motor.global_position.y > top: return
		if c.com.y < low + 1.0:
			var s := p - way * 1.5; await go(s.x, s.z, false, 0.2, 5.0); face(p.x, p.z, 0.0); await wait(0.3); c.wish = way; c.jump(); await wait(0.1); hands(true); await wait(0.5); m.pitch = -1.0
			for i in Engine.physics_ticks_per_second: c.wish = ((p - c.motor.global_position) * Vector3(1, 0, 1) * 3.0).limit_length(1.0); await tick()
			hands(false); await go(p.x, p.z, false, 0.1, 1.5); await wait(0.3)
		print("LOG on ", c.com, " echo ", p)
		if c.com.y > low + 1.2: await grab_up(way, 1 + k % 3)
func t_noecho() -> void: # alone the ledge stays out of reach
	await garden(2, "echo")
	for k in 4: await go(-3.5, -30.2); await go(-3.5, -32.3, false, 0.25, 2.0); await grab_up(Vector3(0, 0, -1), k); check(c.motor.global_position.y < 2.5, "no way up without the echo (%s)" % c.com)
	finish()
func t_fallecho() -> void: fall("echo")
func t_echon() -> void: var n := int(OS.get_environment("ROOM")); await garden(n, "echo"); await echo(n); finish()
func t_viewecho() -> void: views("echo", [[Vector3(0, 0, 3), Vector3(3.4, 3.4, 6.2), Vector3(-1, 1.0, -5)], [Vector3(0, 0, -11.5), Vector3(-3.6, 3.4, -9.8), Vector3(0.6, 0.6, -19)], [Vector3(0, 0, -28), Vector3(-3.4, 3.4, -25.6), Vector3(0.4, 1.6, -35)], [Vector3(0, 3.2, -42.5), Vector3(3.4, 7.0, -40), Vector3(-0.4, 4.0, -50)], [Vector3(0, 3.4, -57), Vector3(-3.6, 7.4, -55.8), Vector3(0.6, 3.6, -66)], [Vector3(0, 3.4, -78), Vector3(3.6, 7.4, -76), Vector3(-0.6, 4.0, -88)]])
# what a level costs: milliseconds of work for one second of play, and what is drawn (LEVEL=snow)
func t_cost() -> void:
	var id := OS.get_environment("LEVEL"); var was := [0, 0.0, 0]
	at(0.3, func(): app.drop_into(id)); at(10.0, func(): was[0] = Time.get_ticks_usec(); was[2] = Engine.get_process_frames())
	at(20.0, func(): print("COST %s grade %s: %.0f ms work per second, %d draws, %dk triangles" % [id, app.get("grade"), (Time.get_ticks_usec() - was[0]) / 10000.0, Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME) / 1000]))
# the automatic graphics: what it starts with, how it steps down and up, and that the game survives a step in the middle of a level
func t_auto() -> void:
	var g: Gfx = app.gfx; var real: Dictionary = app.opt.duplicate(true)
	check(Gfx.guess(Gfx.CARD, 12, false, false) == 3 and Gfx.guess(Gfx.ONBOARD, 8, false, false) == 1 and Gfx.guess(Gfx.ONBOARD, 8, false, true) == 3 and Gfx.guess(Gfx.CARD, 4, false, false) == 1 and Gfx.guess(Gfx.SOFTWARE, 16, false, false) == 0 and Gfx.guess(0, 4, true, false) == 2, "a fair first guess")
	for w in [[{"fine": 1}, false, 0], [{"fine": 0}, false, 2], [{"fine": 1}, true, 3], [{"fine": 0}, true, 0], [{}, false, 0], [{"gfx": 1.0, "fine": 1}, false, 1]]: Gfx.settle(w[0], w[1]); check(w[0].gfx == w[2], "old setting kept: %s" % w[0])
	app.opt.gfx = 0; app.opt.top = 3; app.opt.auto = 3; check(g.grade == 3 and Engine.physics_ticks_per_second == 240, "high to begin with")
	for i in 9: g.judge(60, 60, 0.2, 0.9)
	check(g.grade == 3, "fast: nothing changes"); g.judge(40, 60, 0.1, 1); g.judge(60, 60, 0.1, 1); g.judge(40, 60, 0.1, 1); g.judge(40, 60, 0.1, 1); check(g.grade == 3, "a short dip: nothing changes")
	g.judge(40, 60, 0.1, 1); check(g.grade == 2 and not Shapes.few, "three slow seconds: medium"); check(not get_tree().get_nodes_in_group("air")[0].environment.ssao_enabled, "and the soft corners are off")
	for i in 60: g.judge(60, 60, 0.1, 0.1)
	check(g.grade == 2, "it does not go back to what was too much"); app.opt.top = 3
	for i in 16: g.judge(60, 60, 0.1, 0.1)
	check(g.grade == 3, "but up again when that is allowed"); for i in 40: g.judge(28, 30, 0.1, 0.9)
	check(g.grade == 3, "a 30 hertz screen is not a slow computer"); app.opt.gfx = 0
	at(0.3, func(): app.drop_into("playground")); at(9.0, func():
		m = app.main; c = app.cat; check(g.grade == 3 and m.others.size() == 7, "playing"); g.judge(20, 60, 0.9, 1); g.judge(20, 60, 0.9, 1)
		check(g.grade == 1 and Shapes.few and Engine.physics_ticks_per_second == 120 and is_equal_approx(c.rate, 120.0) and m.thrifty, "the processor is too slow: half the physics, at once"); m.played = false; c.wish = Vector3(0, 0, -1))
	at(10.5, func():
		check(c.state == RagCat.STAND and c.com.y > 0.3 and c.com.y < 1.2 and c.vel.length() > 1.5, "he still walks (%.2f high, %.1f m/s)" % [c.com.y, c.vel.length()]); c.wish = Vector3.ZERO
		check(m.others.all(func(f): return f.cat.com.y > 0.3), "and the others stand"); check(m.others.any(func(f): return f.cat.asleep), "the far ones rest")
		for i in 12: g.judge(20, 60, 0.1, 1)
		check(g.grade == 0 and g.bare and not get_tree().get_nodes_in_group("sun")[0].shadow_enabled, "all the way down: no shadows"); check(not g.down(), "and no further"))
	at(11.0, func(): app.back_to_menu()); at(11.5, func(): app.show_page("options"); g.choose(3); check(g.grade == 3 and not Shapes.few and Engine.physics_ticks_per_second == 240 and app.cat.rate == 240.0 and app.page == "options", "High in Options")); at(12.0, "options")
	at(12.1, func(): g.choose(1); check(g.grade == 1 and Shapes.few, "Low in Options")); at(12.5, func(): app.opt = real; app.keep())
# a slow computer found out half way through a level: everything turned down there, and the level can still be played to the end
func t_midway() -> void:
	await garden(0, OS.get_environment("LEVEL") if OS.has_environment("LEVEL") else "oak"); app.opt.gfx = 0
	if m.level == "light": await light(0); await light(1)
	else: await one(); await two()
	app.gfx.judge(20, 60, 0.9, 1); app.gfx.judge(20, 60, 0.9, 1); await wait(0.5); check(Shapes.few and app.gfx.grade == 1, "turned down in the middle")
	if m.level == "light": for k in [2, 3, 4, 5]: await light(k)
	else:
		await three(); await four(); await five(); for k in [5, 6, 7]: await oak_late(k)
	await cheer(); finish()

# ---------------------------------------------------------------- the Play page and the mode Fight
func t_play() -> void:
	at(0.4, func(): app.opt.game = {"net": 0, "mode": "Puzzle", "wins": 3, "stage": {}}; app.show_page("play")); at(0.9, "a"); at(1.5, "b"); at(2.2, "c"); at(4.5, "d"); at(4.6, func():
		check(app.line.there(app.cat), "he walked to his place (%s)" % app.cat.com); var p: PlayPage = app.play_
		check(p.stage() == "oak", "a puzzle first"); p.turn("Stage", 1); check(p.stage() == "wind", "the next one"); p.turn("Mode", 1); check(p.g.mode == "Fight" and p.stage() == "random", "fight"); p.turn("Wins", 1); check(p.g.wins == 4, "4 wins"); p.turn("Stage", -1); check(p.stage() == "ring", "the ring"))
	at(5.0, "fight"); at(5.1, func(): app.show_page("home")); at(7.5, "home"); at(7.6, func(): check(app.cat.puppet, "back against the oak"); app.show_page("play")); at(11.0, func(): check(app.line.there(app.cat), "and there again"); app.play_.begin()); at(20.0, func(): check(app.mode == "play" and app.main.fight != null and app.main.level == "ring" and app.main.wins == 4, "fights in the ring"))
# the longest match: each of the four wins once, then a fifth round, 75 s each
func battle(id: String, secs: float, every := 0.0) -> void:
	at(0.2, func(): app.drop_into(id, 2)); at(8.0, func(): m = app.main; c = app.cat; check(app.mode == "play" and m.fight.men.size() == 4, "a fight of four"))
	if every > 0.0: for k in int(secs / every): at(8.2 + k * every, "%02d" % k)
	at(8.3, func(): watch_fight(secs)); at(8.4 + secs, func(): pass)
func watch_fight(secs: float) -> void:
	var f: Fight = m.fight; var was := ""; var outs := 0; var t0 := t; m.played = OS.get_environment("IDLE") != ""
	if not m.played: # a fifth brain plays for him
		var b := Brawler.new(); b.cat = c; b.main = m; b.fight = f; b.kind = "bully"; c.add_child(b); b.setup(); b.fresh()
	while t - t0 < secs - 1.0 and f.phase != "done":
		await get_tree().physics_frame
		var now: String = "%s %d %s" % [f.phase, f.round_, f.men.map(func(x): return "%s%s%d" % [x.name[0], "-" if x.out else "+", x.won])]
		if now != was: was = now; print("%6.1f %s" % [t - t0, now])
	for x in f.men: print(x.name, " ", x.cat.moves.count)
	check(f.phase == "done", "somebody won %d rounds (%s)" % [m.wins, was]); check(app.page == "end", "the end page"); await wait(4.0); await shot("end") if shots != "" else null
	app.again(); await wait(2.5); check(f.phase == "on" and f.men.all(func(x): return x.won == 0), "play again starts from nothing (%s)" % f.phase); app.back_to_menu(); await wait(0.5); check(app.mode == "menu" and app.cat.puppet, "menu"); finish()
func t_fightring() -> void: battle("ring", 400.0)
func t_fightroof() -> void: battle("roof", 400.0)
func t_fighttrucks() -> void: battle("trucks", 400.0)
func t_filmring() -> void: battle("ring", 30.0, 1.0)
func t_filmroof() -> void: battle("roof", float(OS.get_environment("SECS")) if OS.has_environment("SECS") else 30.0, 1.0)
func t_filmtrucks() -> void: battle("trucks", 30.0, 1.0)
func cardfight(id: String) -> void:
	at(0.2, func(): app.dress(Outfit.full({})); app.drop_into(id, 2)); at(8.3, func(): m = app.main; c = app.cat; m.hud.visible = false; m.played = false; var b := Brawler.new(); b.cat = c; b.main = m; b.fight = m.fight; b.kind = "bully"; c.add_child(b); b.setup(); b.fresh())
	for k in (int(OS.get_environment("SHOTS")) if OS.has_environment("SHOTS") else 24): at(9.6 + k * 0.5, near_fight); at(9.61 + k * 0.5, "%02d" % k)
func near_fight() -> void:
	var at_ := Vector3.ZERO; for x in m.fight.left(): at_ += x.cat.com / m.fight.left().size()
	var mid: Vector3 = at_ * 0.6 + m.room.middle * 0.4; m.set_process(false); look_from(mid + (m.room.view - m.room.middle) * 0.62, mid + Vector3.UP * 0.2, 46)
func t_cardroof() -> void: cardfight("roof")
func t_cardring() -> void: cardfight("ring")
func t_cardtruck() -> void: cardfight("trucks")

# a controller (and the arrow keys) through the menus
func joy(b: int) -> void: for on in [true, false]: var e := InputEventJoypadButton.new(); e.button_index = b; e.pressed = on; e.device = 0; get_viewport().push_input(e, true)
func t_nav() -> void:
	at(0.5, nav1); at(1.0, nav2); at(9.0, nav3)
func nav1() -> void:
	app.opt.game = {"net": 0, "mode": "Puzzle", "wins": 3, "stage": {}}; var n: Nav = app.nav
	joy(JOY_BUTTON_DPAD_DOWN); check(n.on and n.at.text == "PLAY", "the frame is on Play"); joy(JOY_BUTTON_DPAD_DOWN); check(n.at.text == "CUSTOMISE", "one down"); joy(JOY_BUTTON_DPAD_UP); joy(JOY_BUTTON_A); check(app.page == "play", "A opens it")
	joy(JOY_BUTTON_DPAD_DOWN); check(n.at.name == "Start", "on Start"); joy(JOY_BUTTON_DPAD_UP); check(n.at.get_meta("row", "") == "Stage", "up to Stage"); joy(JOY_BUTTON_DPAD_RIGHT); check(app.play_.stage() == "wind", "right: the next stage")
	joy(JOY_BUTTON_DPAD_UP); check(n.at.get_meta("row", "") == "Mode", "past Wins, which is off (%s)" % n.at.name); joy(JOY_BUTTON_DPAD_RIGHT); check(app.play_.g.mode == "Fight", "fight"); joy(JOY_BUTTON_DPAD_DOWN); joy(JOY_BUTTON_DPAD_RIGHT); check(app.play_.g.wins == 4, "wins"); joy(JOY_BUTTON_B); check(app.page == "home", "B goes back")
	app.show_page("options"); for i in 10: joy(JOY_BUTTON_DPAD_DOWN)
	check(n.on and n.at is Button, "down the options to the last one"); app.show_page("wear")
func nav2() -> void:
	for i in 4: joy(JOY_BUTTON_DPAD_DOWN)
	joy(JOY_BUTTON_DPAD_RIGHT); check(app.nav.at is Button, "the wardrobe"); joy(JOY_BUTTON_B); check(app.page == "home", "home"); app.drop_into("playground")
func nav3() -> void:
	app.main.hud.toggle(); joy(JOY_BUTTON_DPAD_DOWN); check(app.nav.on and app.nav.at.text == "RESUME", "the pause panel (%s)" % app.nav.at.text); joy(JOY_BUTTON_A); check(not app.main.hud.panel.visible and app.cat.jump_buf <= 0.0, "A resumes, without a jump")
func t_idle() -> void:
	battle(OS.get_environment("LEVEL") if OS.get_environment("LEVEL") in ["ring", "trucks"] else "roof", 16.0)
	for k in 14: at(9.9 + k, func(): for x in m.fight.men: if x.bot: var b: Brawler = x.bot; print("   %s foe %s d %.2f st %d act '%s' wish %.1f,%.1f wait %.2f pick %.1f holds %s vis %s grounded %s near %.2f faces %.2f" % [x.name, m.fight.men.filter(func(y): return y.cat == b.foe).map(func(y): return y.name), x.cat.com.distance_to(b.foe.com) if b.foe else 0.0, x.cat.state, x.cat.moves.act + str(x.cat.want_kick) + str(b.back_t > 0) + str([b.floor_at(Vector3.RIGHT), b.floor_at(Vector3.LEFT), b.floor_at(Vector3.BACK), b.floor_at(Vector3.FORWARD), b.floor_at(Vector3.ZERO)]) + str(x.cat.want_hand) + str(x.cat.com.snapped(Vector3.ONE * 0.1)), x.cat.wish.x, x.cat.wish.z, b.wait, b.pick_t, b.holds(), x.cat.visible, x.cat.grounded, 0.8 * x.cat.reach, x.cat.facing]))

# ---------------------------------------------------------------- two players on one computer
func t_two() -> void:
	at(0.3, func(): app.opt.game = {"net": 0, "mode": "Playground", "wins": 2, "stage": {}}; app.show_page("play")); at(3.5, func(): check(app.p1 == -1, "player one has the keyboard"); joy(JOY_BUTTON_START); check(app.two != null and app.cat2 != null, "Options: player two walks in")); at(4.2, "in")
	at(7.5, func(): check(app.line.there(app.cat) and app.line.there(app.cat2), "both stand in the row (%s %s)" % [app.cat.com, app.cat2.com]); joy(JOY_BUTTON_Y)); at(7.9, "row"); at(8.0, func(): joy(JOY_BUTTON_START); check(app.two == null and app.cat2 == null, "and leaves"); joy(JOY_BUTTON_START)); at(12.0, func(): app.play_.begin()); at(14.0, "fall"); at(21.0, two_split); at(21.2, "split"); at(32.0, func(): pass)
func two_split() -> void:
	m = app.main; c = app.cat; var s: Seat = m.seat; check(app.mode == "play" and s != null and s.split() and get_viewport().disable_3d, "the screen is split"); check(s.cat.state == RagCat.STAND and s.cat.com.y > 0.3, "player two stands too (%s)" % s.cat.com)
	check(m.mine == -1 and s.device == 0, "keyboard and controller"); joy(JOY_BUTTON_X); check(not c.want_kick, "his buttons are not player one's"); var e := InputEventJoypadButton.new(); e.button_index = JOY_BUTTON_X; e.pressed = true; get_viewport().push_input(e, true); check(s.cat.want_kick and not c.want_kick, "his kick"); e.pressed = false; get_viewport().push_input(e, true)
	var was: Vector3 = s.cat.com; s.cat.wish = Vector3(1, 0, 0); m.played = false; await wait(1.5); check(s.cat.com.x > was.x + 1.0 and absf(c.com.x) < 1.5, "he walks by himself (%.1f)" % (s.cat.com.x - was.x))
	s.cat.place(Vector3(40, -20, 0)); await wait(0.3); check(s.cat.com.y > 0.0 and c.com.y > 0.0, "he falls and comes back"); m.played = true; await shot("play") if shots != "" else null; app.back_to_menu(); await wait(0.5); check(not get_viewport().disable_3d and app.mode == "menu" and app.two != null, "one picture again in the menu"); finish()
func t_twofight() -> void:
	at(0.3, func(): app.two = {"device": 0, "look": 4}; app.drop_into("roof", 1)); at(8.5, "a"); at(9.5, func():
		m = app.main; check(m.fight.men.size() == 4 and m.fight.men[1].name == "Player 2" and not m.seat.split(), "two players and two computer players, one picture"); m.played = false; for x in m.fight.men: if x.name != "Player 2": x.cat.place(Vector3(30, -10, 0)))
	at(10.5, func(): check(m.fight.men[1].won == 1, "player two wins the round")); at(14.0, func(): check(app.page == "end" and app.fight_word == "PLAYER 2 WINS", "and the match (%s)" % app.fight_word)); at(14.5, "end")
# both through a whole puzzle level: player two follows, player one solves it
func t_twooak() -> void: at(0.3, func(): app.two = {"device": 0, "look": 5}; app.drop_into("oak")); at(9.0, func(): m = app.main; c = app.cat; check(m.seat.split(), "split"); m.played = false); at(9.5, func(): m.seat.cat.place(Vector3(0.5, m.room.spots[2][1].y, m.room.spots[2][1].z))); at(10.5, func(): check(m.room.reached >= 1, "player two gets them further (%d)" % m.room.reached)); at(10.6, "x"); at(11.0, func(): app.won(99.0)); at(11.3, func(): check(not get_viewport().disable_3d, "the end is one picture")); at(13.0, "end"); at(13.5, func(): app.again()); at(14.5, func(): check(get_viewport().disable_3d and m.live, "again, split again"))

# ---------------------------------------------------------------- online: two or more copies of the game, started by dev/net.sh
# ROLE=host or join, CODE=a file for the room's code, PEOPLE=how many, ROOMS_URL=the rooms server on this computer
var role := OS.get_environment("ROLE")
var people_ := maxi(2, int(OS.get_environment("PEOPLE")))
func until(f: Callable, secs: float, what: String) -> bool:
	var t0 := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < secs * 1000.0:
		if f.call(): return true
		await get_tree().process_frame
	check(false, "waited for: " + what); return false
func real(secs: float) -> void: await get_tree().create_timer(secs, true, false, true).timeout
func meet(mode: String, stage: String, wins: int) -> bool:
	set_process(false); Engine.max_fps = 60; app.opt.game = {"net": 0, "mode": mode, "wins": wins, "stage": {mode: stage}}; app.show_page("play"); await real(0.5); app.play_.pick_net(1)
	if not await until(func(): return app.net.on, 15.0, "the line"): return false
	var file := OS.get_environment("CODE")
	if role == "host":
		app.play_.make_room(); await until(func(): return app.net.room != null, 5.0, "a room"); var f := FileAccess.open(file, FileAccess.WRITE); f.store_string(app.net.room.code); f.close()
		await until(func(): return app.net.people().size() == people_, 30.0, "the others"); await real(4.0)
		if shots != "": await netshot("room")
		app.play_.begin()
	else:
		await until(func(): return FileAccess.file_exists(file) and FileAccess.get_file_as_string(file).length() == 5, 30.0, "the code"); await real(0.5)
		if shots != "": await netshot("lobby")
		for l in FileAccess.get_file_as_string(file): app.play_.letter(l)
		await until(func(): return app.net.room != null, 5.0, "in the room"); await real(3.0)
		if shots != "": await netshot("guest")
	if not await until(func(): return app.mode == "play" and app.link != null and app.link.all_there() and app.link.fars.values().all(func(f): return f.got), 60.0, "everybody in the level"): return false
	m = app.main; c = app.cat; m.played = false; c.wish = Vector3.ZERO; return true
func far_() -> RagCat: return app.link.cats()[0]
func t_netpuzzle() -> void:
	if not await meet("Puzzle", "oak", 3): finish(); return
	var log_ := FileAccess.open(OS.get_environment("CODE") + "." + role, FileAccess.WRITE); var n := [0]
	get_tree().physics_frame.connect(func(): n[0] += 1; if n[0] % 2 == 0 and is_instance_valid(c) and is_instance_valid(m) and app.link and not app.link.cats().is_empty(): log_.store_line("%.4f %.3f %.3f %.3f %.3f" % [Time.get_unix_time_from_system(), c.com.x, c.com.z, far_().com.x, far_().com.z]))
	var o := far_(); check(c.com.distance_to(o.com) < 4.0, "they stand in the same place (%.1f m)" % c.com.distance_to(o.com))
	# one walks, then the other
	if role == "host": await go(-2.2, 2.0, false, 0.25, 6.0); await real(1.0)
	else: await real(3.5); await go(2.2, 2.0, false, 0.25, 6.0)
	await real(4.5 if role == "host" else 2.0); print("LOG both ", c.com, o.com)
	# the host hits the other one
	if role == "host":
		await go(o.com.x - 0.75, o.com.z, false, 0.15, 6.0); face(o.com.x, o.com.z, 0.0); await real(0.5); var x0 := o.com.x; for k in 3: c.want_hand.R = true; await real(0.06); c.want_hand.R = false; await real(0.7)
		print("LOG his move ", o.com.x - x0); await real(1.5)
	else:
		var x0 := c.com.x; var top := 0.0; var t0 := Time.get_ticks_msec()
		while Time.get_ticks_msec() - t0 < 6500: top = maxf(top, c.shock); await get_tree().physics_frame
		check(top > 8.0, "the blow arrives (%.0f, %s)" % [top, c.last_blow]); print("LOG moved ", c.com.x - x0)
	# and takes hold of him, and walks off with him
	if role == "host":
		await go(o.com.x - 0.6, o.com.z, false, 0.12, 5.0); face(o.com.x, o.com.z, -0.2); await real(0.4); hands(true); await real(0.9); print("LOG hands ", c.hands.L.mode, c.hands.R.mode); check(c.hands.L.mode == "hold" or c.hands.R.mode == "hold", "holds him"); check(not app.link.grips.is_empty(), "and the other one hears of it")
		var was := o.com; c.wish = Vector3(-1, 0, 0); await real(2.0); c.wish = Vector3.ZERO; check(was.x - o.com.x > 0.7, "he comes along (%.2f)" % (was.x - o.com.x)); hands(false); await real(2.0)
	else:
		var x0 := c.com.x; var low := x0; var held := false; var t0 := Time.get_ticks_msec()
		while Time.get_ticks_msec() - t0 < 8500: low = minf(low, c.com.x); held = held or o.hands.L.mode == "hold" or o.hands.R.mode == "hold"; await get_tree().physics_frame
		check(held, "somebody holds me"); check(x0 - low > 0.5, "and pulls me along (%.2f)" % (x0 - low)); check(o.hands.L.mode != "hold" and o.hands.R.mode != "hold", "and lets go")
	await real(1.0); print("LOG end ", c.com, o.com); finish()
func t_netfight() -> void:
	if not await meet("Fight", OS.get_environment("LEVEL") if OS.get_environment("LEVEL") else "roof", 1): finish(); return
	var f: Fight = m.fight; check(f.men.size() == 4, "four on the stage"); var b := Brawler.new(); b.cat = c; b.main = m; b.fight = f; b.kind = "bully"; c.add_child(b); b.setup(); b.fresh(); var was := ""; var t0 := Time.get_ticks_msec()
	while f.phase != "done" and Time.get_ticks_msec() - t0 < 200000:
		await get_tree().physics_frame; var now: String = "%s %d %s" % [f.phase, f.round_, f.men.map(func(x): return "%s%s%d" % [x.name, "-" if x.out else "+", x.won])]
		if shots != "" and f.phase == "on" and f.t > 1.5 and not has_meta("pic"): set_meta("pic", 1); await netshot("fight")
		if now != was: was = now; print("%6.1f %s" % [(Time.get_ticks_msec() - t0) / 1000.0, now])
	check(f.phase == "done", "somebody won"); print("RESULT ", f.men.map(func(x): return x.won)); await real(1.5); check(app.page == "end", "the end page"); await netshot("end") if shots != "" else null
	if role == "host": await real(3.0); app.again()
	check(await until(func(): return f.phase in ["ready", "on"] and f.round_ == 1 and f.score().max() == 0, 12.0, "again"), "and again, together")
	if role == "host": await real(3.0); app.back_to_menu()
	await until(func(): return app.mode == "menu", 12.0, "the menu"); await real(1.0); check(app.page == "play" and app.net.room != null and app.net.people().size() == people_ and not app.net.room.racing, "back in the room together"); finish()
# the host opens doors and moves a block, the other one goes through behind him; then one of them reaches the star
func t_netdoors() -> void:
	if not await meet("Puzzle", "oak", 3): finish(); return
	var r: OakRoom = m.room; var b: RigidBody3D = r.spawned[0][0]
	if role == "host":
		await one(); await two(); check(c.com.z < -20.0, "the host is in the third room"); await real(6.0)
		c.place(r.goal.global_position + Vector3(0, -0.5, 1.5), PI); c.wish = Vector3(0, 0, -1); await until(func(): return app.page == "end", 12.0, "the star"); await real(3.0); print("LOG block ", b.global_position)
		app.next_level(); await until(func(): return app.mode == "play" and app.level == "wind", 60.0, "the next level"); await real(3.0)
	else:
		check(await until(func(): return r.doors[0].up > 0.9, 40.0, "door 1"), "the first door opens here too"); await go(1.4, -6.0); await go(0, -7.4); check(await go(0, -9.5), "through it")
		check(await until(func(): return b.global_position.distance_to(r.plates[0].global_position) < 1.2 and r.doors[1].up > 0.9, 60.0, "the block"), "the block is on the plate here too"); await real(1.5); await go(2.0, -13.0); await go(0, -17.5); check(await go(0, -21.0), "through the second door"); print("LOG block ", b.global_position)
		# a push of his own: the block belongs to him now
		check(app.link.things[0].keep != app.net.id, "the host moves the block"); check(await until(func(): return app.page == "end", 40.0, "the end"), "the level is over for both")
		check(await until(func(): return app.mode == "play" and app.level == "wind" and app.link != null, 60.0, "the next level"), "the next level comes by itself"); await real(3.0)
	check(app.link.cats().size() == 1, "both are there"); finish()
func netshot(n: String) -> void: await shot(n); set_process(false)      # (shot() lets the plan go on)
# WHO=host or join drops off the line in the middle of a fight, without a word; the others go on
func t_netdrop() -> void:
	if not await meet("Fight", "roof", 2): finish(); return
	var f: Fight = m.fight; await until(func(): return f.phase == "on", 20.0, "a round"); await real(1.0)
	if role == OS.get_environment("WHO"): print("done, 0 bad"); OS.kill(OS.get_process_id()); return
	var l: Link = app.link; var host_gone := OS.get_environment("WHO") == "host"
	if host_gone:
		check(await until(func(): return l.boss(), 9.0, "the lead"), "he takes over"); check(f.men.filter(func(x): return x.bot != null).size() == 2, "and the computer players too"); var b: RagCat = f.men[2].cat; var was := b.com; await real(3.0); check(b.far == null and (b.com.distance_to(was) > 0.2 or f.men[2].out), "which move (%.1f m)" % b.com.distance_to(was))
	c.place(Vector3(30, -20, 0)); check(await until(func(): return f.round_ == 2 or f.phase == "done", 40.0, "the next round"), "the rounds go on"); finish()
# the host plays a whole puzzle level, the other one stays at the start: every door that opens there must open here too
func t_netlevel() -> void:
	var id := OS.get_environment("LEVEL"); if not await meet("Puzzle", id, 3): finish(); return
	var open_ := {}; var r: PuzzleRoom = m.room
	get_tree().physics_frame.connect(func(): if is_instance_valid(r): for i in r.doors.size(): if r.doors[i].up > 0.5: open_[i] = true)
	var one := OS.get_environment("ROOM")
	if one != "": # only this room
		if role == "host": r.reached = int(one); c.place(r.spot(), PI); await wait(0.6); await call(id, int(one)); print("RESULT room over at %.0f s" % r.clock)
		else: await real(50.0)
		await real(1.0); finish(); return
	if role == "host":
		await go(0, 1.0)
		for k in {"wind": 7, "moon": 6, "light": 6, "snow": 6, "echo": 6}[id]: await call(id + ("_late" if k > 3 and id in ["wind", "moon"] else ""), k); print("LOG room %d done after %.0f s" % [k + 1, r.clock])
	else: await go(3.2, 3.6, false, 0.3, 4.0)
	check(await until(func(): return app.page == "end", 400.0, "the star"), "the level is over"); var l := open_.keys(); l.sort(); print("RESULT doors ", l); await real(2.0); finish()
func t_fightboxing() -> void: battle("boxing", 400.0)
func t_fightsubway() -> void: battle("subway", 400.0)
func t_filmboxing() -> void: battle("boxing", float(OS.get_environment("SECS")) if OS.has_environment("SECS") else 30.0, 1.0)
func t_filmsubway() -> void: battle("subway", float(OS.get_environment("SECS")) if OS.has_environment("SECS") else 30.0, 1.0)
func t_cardboxing() -> void: cardfight("boxing")
func t_cardsubway() -> void: cardfight("subway")
# the ropes give way and throw him back; the floor outside is out, the edge of the ring is not
func t_ropes() -> void:
	set_process(false)
	app.drop_into("boxing", 2); await wait(8.5); m = app.main; c = app.cat; m.played = false; var r: BoxRoom = m.room; for x in m.fight.men: if x.bot: x.cat.place([Vector3(-2.3, 0, -2.3), Vector3(-2.3, 0, -0.9), Vector3(-0.9, 0, -2.3)][m.fight.men.find(x) - 1]); x.bot.set_physics_process(false); x.cat.wish = Vector3.ZERO
	m.set_process(false)
	for way: Vector3 in [Vector3.RIGHT, Vector3.BACK]:
		c.place(Vector3.ZERO, atan2(way.x, way.z)); await wait(0.5); c.sprint = true; var most := 0.0; var top := 0.0; c.wish = way
		for i in 2 * Engine.physics_ticks_per_second:
			await tick(); top = maxf(top, c.com.dot(way)); if top > BoxRoom.IN - 0.35: c.wish = Vector3.ZERO
			for q in r.ropes: if q[2].dot(way) > 0.9: most = maxf(most, (q[0].position - q[1]).dot(way))
		check(most > 0.10 and most < 1.0, "the ropes give way (%.2f m)" % most); check(c.com.dot(way) < top - 0.15, "and push him back (%.2f to %.2f)" % [top, c.com.dot(way)]); check(not m.fight.men[0].out and c.com.y > 0.2, "still in the ring")
	for i in 3: m.fight.men[i + 1].cat.place([Vector3(-1.5, 0, 0), Vector3(1.5, 0, 0), Vector3(0, 0, -1.5)][i])      # nobody may lean on a rope now
	await wait(1.0); var rest := 0.0; for q in r.ropes: rest = maxf(rest, (q[0].position - q[1]).length())
	if rest >= 0.06: for x in m.fight.men: print("LOG ", x.name, " ", x.cat.com, " state ", x.cat.state)
	check(rest < 0.06, "the ropes hang still again (%.3f)" % rest); c.sprint = false
	c.place(Vector3(BoxRoom.H - 0.15, 0.0, 0)); await wait(0.4); check(not m.fight.men[0].out, "on the edge he is still in"); c.place(Vector3(5.2, -1.05, 0)); await wait(0.3); check(m.fight.men[0].out, "the floor outside is out"); finish()
# the train: knocks out and takes away whoever is on the tracks, and nobody on the platform
func t_train() -> void:
	set_process(false)
	app.drop_into("subway", 2); await wait(8.5); m = app.main; c = app.cat; m.played = false; m.set_process(false); var r: SubwayRoom = m.room; var f: Fight = m.fight; var k := 0
	for x in f.men: if x.bot: x.bot.set_physics_process(false); x.cat.wish = Vector3.ZERO
	# down on the tracks he gets back up with a jump and his hands
	c.place(Vector3(0, SubwayRoom.DEEP, SubwayRoom.TRACK - 0.3), PI); await wait(0.5); c.wish = Vector3(0, 0, -1); await wait(0.5); c.jump(); await wait(0.15); c.aim = Vector3(0, -0.2, -1).normalized(); hands(true); await wait(0.5); c.aim = Vector3(0, -1, -0.3).normalized(); await wait(1.0); hands(false); await wait(0.5); c.wish = Vector3.ZERO; check(c.com.y > 0.3 and absf(c.com.z) < 3.2, "back on the platform (%s)" % c.com)
	var s: float = r.plan(0)[0][0]; var him: RagCat = f.men[1].cat; c.place(Vector3(0, 0, s * 2.5)); him.place(Vector3(0.5, SubwayRoom.DEEP, s * SubwayRoom.TRACK)); var far: RagCat = f.men[2].cat; far.place(Vector3(-3, 0, 0))
	check(await until(func(): return him.state == RagCat.LIMP, 12.0, "the train"), "the train knocks him out"); var x0: float = him.com.x; var t0: float = r.t; check(await until(func(): return f.men[1].out, 3.0, "gone"), "and takes him away (%.1f s, from %.1f)" % [r.t - t0, x0]); await wait(1.5)
	check(c.state == RagCat.STAND and c.com.y > 0.3 and not f.men[0].out, "on the platform nothing happens (%s)" % c.com); check(r.trains.all(func(a): return a[0].position.y < -5.0) or r.t < 8.0, "the train is gone")
	var ways := {}; for i in 40: var p := r.plan(i); for q in p[0]: ways["%d %d" % [q, p[1]]] = true
	check(ways.size() == 4, "both tracks, both ways"); var a := r.news(); var was := r.nose(s, r.t); r.hear(a, 0.0); check(r.nose(s, r.t) == was, "the same train on the other computer"); finish()
# he lands on the stage itself, not beside it, and stands there when the fight begins
func t_landing() -> void:
	set_process(false)
	for id in ["roof", "boxing", "subway"]:
		app.drop_into(id, 2); await wait(8.5); m = app.main; c = app.cat; var r: Stage = m.room
		check(app.mode == "play" and c.com.y > 0.35 and c.com.y < 1.3 and r.safe(c, c.motor.global_position), "%s: he lands on it (%s)" % [id, c.com]); app.back_to_menu(); await wait(1.0)
	finish()
# what the computer players are doing, every second (to find out why a round drags on)
func t_trace() -> void:
	battle(OS.get_environment("LEVEL") if OS.get_environment("LEVEL") else "roof", 120.0)
	for k in 110: at(9.0 + k, func(): if m.fight.phase == "on": for x in m.fight.left(): var b: Brawler = x.bot if x.bot else c.get_children().filter(func(y): return y is Brawler).front(); print("T %5.1f %s %s st %d %s d %.1f edge %.1f grab %.1f holds %d" % [m.fight.t, x.name, x.cat.com.snapped(Vector3.ONE * 0.1), x.cat.state, "foe " + str(m.fight.men.filter(func(y): return y.cat == b.foe).map(func(y): return y.name)), x.cat.com.distance_to(b.foe.com) if b.foe else 0.0, b.edge_far, b.grab_t, int(b.holds())]))

# "play again" in the middle of everything, over and over
func t_again() -> void:
	set_process(false); await wait(0.2); var id := OS.get_environment("LEVEL") if OS.has_environment("LEVEL") else "roof"
	app.drop_into(id, 2); await wait(8.0)
	for k in 12:
		m = app.main; c = app.cat; var b := Brawler.new(); b.cat = c; b.main = m; b.fight = m.fight; b.kind = "bully"; m.played = false; c.add_child(b); b.setup(); b.fresh()
		await wait(6.0 + k % 3 * 2.0); var f: Fight = m.fight; var w := k % 4; if f.men[w].out: w = f.men.find(f.left()[0])
		f.men[w].won = 1
		for x in f.men: if x != f.men[w] and not x.out: f.out(x)
		f.back(f.men[w], m.room.start)      # or he falls off in the same moment, and nobody wins
		await wait(3.2); check(f.phase == "done", "%d ends" % k); await wait(0.3 if k % 2 else 4.0); print("again ", k); app.again(); await wait(0.5)
		check(app.main.fight.men.size() == 4 and app.main.fight.men.all(func(x): return x.won == 0), "%d from the start" % k)
	finish()
