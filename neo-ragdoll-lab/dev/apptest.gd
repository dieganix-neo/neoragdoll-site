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
	at(1.0, "home"); at(1.1, func(): app.show_page("levels")); at(3.0, "levels"); at(3.1, func(): app.show_page("options")); at(4.5, "options"); at(4.6, func(): app.edit_pad()); at(4.8, "pad"); at(4.9, func():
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
	await wait(0.6); check(c.grounded and c.com.y > 0.2 and c.com.y < 1.2, "stands on the roof (%.2f)" % c.com.y); var from: float = c.com.z - r.trucks[0].position.z; await wait(3.0); check(absf(c.com.z - r.trucks[0].position.z - from) < 0.15 and c.state == RagCat.STAND, "the truck takes him along")
	await go(-0.6, 1.5); face(5, 1.5); c.wish = Vector3(1, 0, 0); c.sprint = false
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
func garden(room: int, id := "oak") -> void:
	set_process(false); app.drop_into(id)
	while app.mode != "play": await tick()
	m = app.main; c = app.cat; m.played = false
	if room > 0: m.room.reached = room; c.place(m.room.spot(), PI); await wait(0.6)
func block_to(b: RigidBody3D, to: Vector3) -> bool:
	# behind the block as seen from the plate, hold it, walk
	for k in 4:
		var d := to - b.global_position; d.y = 0
		if b.global_position.y > to.y + 1.0: return true      # the wind has it
		if d.length() < 0.42: hands(false); return true
		d = d.normalized(); var p := b.global_position - d * 1.25; await go(p.x, p.z, false, 0.2, 5.0)
		face(b.global_position.x, b.global_position.z, -0.45); await wait(0.3); hands(true); await wait(0.25)
		for i in Engine.physics_ticks_per_second * 7:
			var e := to - b.global_position; e.y = 0
			if e.length() < 0.25 or b.global_position.y > to.y + 1.0: break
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
func four() -> void: check(await swing(-40.8, -37.0, -44.8, 0.6), "3 over the second rope and up")
func five() -> void:
	var pl: Array = m.room.plates; var bl := []; for s in m.room.spawned: if not s[0].is_in_group("hang"): bl.append(s[0])
	check(not m.room.doors[2].open, "4 door is shut"); check(await block_to(bl[1], pl[1].global_position), "4 first block"); await wait(0.3); check(pl[1].on and not m.room.doors[2].open, "4 one is not enough")
	# up on the ledge: jump, grab, pull up
	for k in 3:
		if c.motor.global_position.y < 2.0: await go(3.3, -46.9); face(3.3, -50.0, 0.0); await wait(0.3); hands(true); c.wish = Vector3(0, 0, -1); await wait(0.25); c.jump(); await wait(0.6); m.pitch = -1.0; await wait(1.6); hands(false); c.wish = Vector3.ZERO; await wait(0.8)
	check(c.motor.global_position.y > 2.0, "4 up on the ledge (%.1f)" % c.motor.global_position.y); var b: RigidBody3D = bl[2]
	c.wish = Vector3.ZERO; var p := b.global_position + Vector3(1.0, 0, 0.55); await go(p.x, p.z, false, 0.25, 3.0); print("LOG him ", c.com, " block ", b.global_position)
	face(b.global_position.x - 1.0, b.global_position.z, -0.4); hands(true)
	for i in Engine.physics_ticks_per_second * 5:
		c.wish = Vector3(-1, 0, 0); await tick()
		if b.global_position.y < 1.6: break
	hands(false); await wait(1.2); check(b.global_position.y < 1.2, "4 the block is down (%s)" % b.global_position)
	if c.motor.global_position.y > 1.6: await go(1.0, -50.0, false, 0.4, 3.0)
	check(await block_to(b, pl[2].global_position), "4 second block"); await wait(1.3); check(m.room.doors[2].up > 0.9, "4 the last door opens"); await go(0, -56.5); await go(0, -61.8); await wait(0.3); check(m.room.done and app.page == "end", "the end (%.1f s)" % m.room.clock)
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
			check(b.global_position.y > 10.4, "4 the block floats up (%.1f)" % b.global_position.y); check(r.doors[0].up > 0.9, "4 the door opens"); await go(0, -51.0); await go(0, -57.0); await wait(0.3); await cheer()
func hover(z: float) -> void:
	for i in Engine.physics_ticks_per_second * 3: c.wish = Vector3(clampf(-c.com.x, -1, 1), 0, clampf(z + 0.4 - c.com.z - c.vel.z * 0.3, -1, 1)); c.sprint = false; await tick()
	print("LOG hover ", c.com)
func cross(z: float, most: float) -> void:
	c.wish = Vector3(0, 0, -1); c.sprint = true; var t0 := 0.0
	while c.com.z > z and t0 < most and c.com.y > 3.0: await tick(); t0 += 1.0 / Engine.physics_ticks_per_second
	print("LOG crossed ", c.com)
func flip(p: Gadgets.Press) -> void: # walks up to a switch and pushes it
	var at: Vector3 = p.global_position; var was: bool = m.room.light_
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
			await go(1.05, -56.0); await flip(r.switches[4]); await wait(5.0); check(c.com.y > 12.0, "4 light: it takes him up (%s)" % c.com); await go(-0.6, -58.0); await go(-0.6, -61.0); await go(0, -65.0); await wait(0.3); await cheer()
func leap_to(z: float) -> void:
	c.wish = Vector3(0, 0, -1); c.sprint = true; await wait(0.25); var edge := -25.2 if z > -40.0 else -37.0
	while c.motor.global_position.z > edge: await tick()
	c.jump(); await wait(0.3); var t0 := 0.0
	while not c.grounded and t0 < 8.0: c.wish = Vector3(0, 0, clampf((z - c.com.z) * 0.5 - c.vel.z * 0.35, -1, 1)); await tick(); t0 += 1.0 / Engine.physics_ticks_per_second
	c.wish = Vector3.ZERO; await wait(0.8)
func t_wind() -> void: # all of it, then the bar to the next level
	await garden(0, "wind"); for k in 4: await wind(k)
	app.next_level(); await wait(1.0); check(app.level == "moon" and app.mode == "fall" and app.finish == null, "on to the next level"); finish()
func t_moon() -> void:
	await garden(0, "moon"); for k in 4: await moon(k)
	check(not app.pages.end.get_node("Bars/Nextlevel").visible, "nothing after this one"); app.again(); await wait(0.5); check(not m.room.light_ and m.live and m.hud.visible and c.com.z > 2.0, "again, and heavy"); app.back_to_menu(); await wait(0.3); check(is_equal_approx(PhysicsServer3D.area_get_param(app.get_world_3d().space, PhysicsServer3D.AREA_PARAM_GRAVITY), 9.8), "gravity is back in the menu"); finish()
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
	await cheer(); app.again(); await wait(0.5); check(c.com.z > 2.0 and not m.room.doors[0].open and m.live, "again from the start"); finish()
func t_countwind() -> void: at(0.5, func(): app.drop_into("wind")); at(8.6, func(): count_up(app, "wind"))
