# Buttons, floor plates, sliding doors: the parts of a puzzle.
class_name Gadgets
extends RefCounted
# The same colours in every level: a red button opens something for good, a violet one only for a few seconds, a plate or a door
# is orange while it waits and green when it works.
const WAIT := Color(0.95, 0.62, 0.20)
const GOOD := Color(0.36, 0.80, 0.45)
const SHORT := Color(0.66, 0.36, 0.90)

# a big button on a wall. Any hand pushed into it presses it, and it stays in.
class Press extends Node3D:
	signal pressed
	var room: LabRoom
	var on := false
	var cap: AnimatableBody3D
	var feel := Area3D.new()
	var paint: StandardMaterial3D
	var into := 0.0
	var flips := false            # a switch: it comes out again, and every push counts
	var off_t := 0.0
	var own := Color(0.95, 0.30, 0.26)
	var stale := false            # put back while a hand was still on it: that hand has to let go first
	var careful := false          # only a hand that reaches out counts, not somebody brushing past
	var secs := 0.0               # it comes out again by itself after so long
	var left := 0.0
	var ring: MeshInstance3D
	signal out
	func _ready() -> void:
		add_to_group("press_")
		Shapes.put(self, Shapes.can(0.38, 0.36, 0.07, 40), Shapes.flat(Color(0.30, 0.33, 0.40)), Vector3(0, 0, 0.035), Vector3(90, 0, 0))
		cap = AnimatableBody3D.new(); cap.collision_layer = 1 | 16; cap.sync_to_physics = false; add_child(cap)
		paint = Shapes.flat(own, 0.35); paint.emission_enabled = true; paint.emission = own; paint.emission_energy_multiplier = 0.25
		Shapes.put(cap, Shapes.lathe([Vector2(0, 0.0), Vector2(0.28, 0.0), Vector2(0.28, 0.08), Vector2(0.255, 0.11), Vector2(0.0, 0.125)], 36), paint, Vector3.ZERO, Vector3(90, 0, 0))
		var cs := CollisionShape3D.new(); var c := CylinderShape3D.new(); c.radius = 0.28; c.height = 0.12; cs.shape = c; cs.rotation.x = PI / 2; cs.position.z = 0.06; cap.add_child(cs)
		cap.position.z = 0.07
		feel.collision_layer = 0; feel.collision_mask = RagCat.LIMB; feel.monitorable = false; var fs := CollisionShape3D.new(); var b := CylinderShape3D.new(); b.radius = 0.36; b.height = 0.20; fs.shape = b; fs.rotation.x = PI / 2; fs.position.z = 0.24; feel.add_child(fs); add_child(feel)
	func _physics_process(dt: float) -> void:
		var hand := false
		if not on or flips or stale:
			for b in feel.get_overlapping_bodies(): if ("Hand" in b.name or "LowerArm" in b.name) and b.get_meta("who").far == null and (not (flips or careful) or b.get_meta("who").hands[str(b.name).right(1)].mode != "rest"): hand = true      # (a switch wants a push, not somebody brushing past)
		if (not on or flips) and room is PuzzleRoom: for e in room.echoes: if e.pushes(cap.global_position): hand = true
		if stale: stale = hand; hand = false
		if secs > 0.0 and on:
			var was := left; left -= dt; paint.emission_energy_multiplier = 0.25 + 0.9 * absf(sin(left * PI * (1.0 if left > 2.0 else 2.0)))
			if int(was * 2.0) != int(left * 2.0): room.noise.emit(global_position, 0.5 if left > 2.0 else 0.9, "tick")
			if left <= 0.0: back(); out.emit()
		if flips and on:
			off_t = 0.0 if hand else off_t + dt
			if off_t > 0.35: on = false
			into = move_toward(into, 1.0 if hand else 0.0, dt * 7.0); cap.position.z = 0.07 - 0.065 * into; return
		into = move_toward(into, 1.0 if on or hand else 0.0, dt * 7.0); cap.position.z = 0.07 - 0.065 * into
		if hand and into >= 0.99:
			if room.game and room.game.link: room.game.link.press(self)
			push()
	# it is in: by a hand here, or by one on another computer
	func push() -> void:
		if on and not flips and secs == 0.0: return
		on = true; off_t = 0.0; left = secs; into = 1.0
		if not flips: tint(Color(0.36, 0.80, 0.45))
		room.click(global_position); pressed.emit()
	func tint(c: Color) -> void: paint.albedo_color = c; paint.emission = c
	func back() -> void: on = false; into = 0.0; stale = true; paint.emission_energy_multiplier = 0.25; tint(own)

# a plate in the floor. It needs something heavy on it, all the time.
class Plate extends Node3D:
	var room: LabRoom
	var on := false
	var need := 12.0
	var wide := 1.16
	var exact := 0.0              # a scale: this many kilos, not one more. He does not count.
	var kilos := 0.0
	var sign_: Label3D
	var cap: MeshInstance3D
	var ring: MeshInstance3D
	var feel := Area3D.new()
	var paint: StandardMaterial3D
	var into := 0.0
	func _ready() -> void:
		paint = Shapes.flat(Color(0.95, 0.62, 0.20), 0.4); paint.emission_enabled = true; paint.emission = paint.albedo_color; paint.emission_energy_multiplier = 0.25
		ring = Shapes.put(self, Shapes.box(wide + 0.2, 0.05, wide + 0.2, 0.02), Shapes.flat(Color(0.30, 0.33, 0.40)), Vector3(0, 0.0, 0)); cap = Shapes.put(self, Shapes.box(wide, 0.09, wide, 0.03), paint, Vector3(0, 0.035, 0))
		feel.collision_layer = 0; feel.collision_mask = RagCat.LOOSE | RagCat.BALL; feel.monitorable = false; var fs := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = Vector3(wide - 0.2, 0.3 if exact == 0.0 else 1.5, wide - 0.2); fs.shape = b; fs.position.y = 0.16 if exact == 0.0 else 0.76; feel.add_child(fs); add_child(feel)
	func _physics_process(dt: float) -> void:
		var kg := 0.0
		for b in feel.get_overlapping_bodies(): if b is RigidBody3D and (exact == 0.0 or b.name != "Motor"): kg += b.mass
		var now := kg * room.pull / RagCat.G >= need if exact == 0.0 else absf(kg - exact) < 0.5
		if sign_ and kg != kilos: sign_.text = "%d / %d kg" % [roundi(kg), roundi(exact)]
		kilos = kg
		if now != on: on = now; room.click(global_position); paint.albedo_color = Color(0.36, 0.80, 0.45) if on else Color(0.95, 0.62, 0.20); paint.emission = paint.albedo_color
		into = move_toward(into, 1.0 if on else 0.0, dt * 6.0); cap.position.y = 0.035 - 0.05 * into

# a slab that slides up into the wall while `open` says so
class Door extends AnimatableBody3D:
	var room: LabRoom
	var open := false
	var size := Vector3(1.8, 2.5, 0.22)
	var lift_ := 0.97
	var up := 0.0
	var home := Vector3.ZERO
	var under := Area3D.new()
	var was := false
	var sign_: StandardMaterial3D
	func _ready() -> void:
		sync_to_physics = false; collision_layer = 1 | 16; home = position
		var cs := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = size; cs.shape = b; add_child(cs)
		var fs := CollisionShape3D.new(); var f := BoxShape3D.new(); f.size = Vector3(size.x - 0.1, 0.5, 0.5); fs.shape = f; under.add_child(fs); under.collision_layer = 0; under.collision_mask = RagCat.LIMB | RagCat.LOOSE | RagCat.BALL; under.monitorable = false; under.position.y = -size.y / 2 - 0.15; add_child(under)
	func _physics_process(dt: float) -> void:
		if open != was:
			was = open; room.slide(global_position)
			if sign_: sign_.albedo_color = GOOD if open else WAIT; sign_.emission = sign_.albedo_color
		if open: up = move_toward(up, 1.0, dt * 1.3)
		elif up > 0.0 and not under.has_overlapping_bodies(): up = move_toward(up, 0.0, dt * 1.9)
		position = home + Vector3.UP * size.y * lift_ * up

# a fan. Whatever is in its column of air floats up to `high` metres above it and hangs there.
class Fan extends Node3D:
	var room: PuzzleRoom
	var on := true
	var half := 1.3
	var high := 5.5
	var power := 0.0
	var blades := Node3D.new()
	var air: MeshInstance3D
	var hum := AudioStreamPlayer3D.new()
	static func stuff() -> ShaderMaterial:
		var m := ShaderMaterial.new(); m.shader = Warm.code("""shader_type spatial; render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;
uniform float high = 5.0; uniform float power = 1.0; varying float a;
void vertex(){ float y = fract(UV2.x + TIME * (0.9 + 0.5 * UV2.y) * 4.2 / high); VERTEX.y = y * high + VERTEX.y * (0.6 + UV2.y); a = smoothstep(0.0, 0.15, y) * smoothstep(1.0, 0.6, y) * power; }
void fragment(){ ALBEDO = vec3(1.0); ALPHA = a * 0.85 * (1.0 - abs(UV.x * 2.0 - 1.0)); }"""); return m
	func _ready() -> void:
		blades.add_to_group("moves"); var steel := Shapes.flat(Color(0.26, 0.30, 0.36), 0.5); var s := half * 2.0
		Shapes.put(self, Shapes.box(s, 0.02, s, 0.0), Shapes.flat(Color(0.09, 0.10, 0.12)), Vector3(0, 0.005, 0))
		var gold := Shapes.flat(Color(0.95, 0.68, 0.22), 0.5)
		for q: float in [-1.0, 1.0]: Shapes.put(self, Shapes.box(s + 0.2, 0.08, 0.16, 0.02), gold, Vector3(0, 0.03, q * half)); Shapes.put(self, Shapes.box(0.16, 0.08, s + 0.2, 0.02), gold, Vector3(q * half, 0.03, 0))
		for i in 5: Shapes.put(self, Shapes.box(s, 0.02, 0.05, 0.0), steel, Vector3(0, 0.06, (i - 2) * s / 5.0))
		add_child(blades); blades.position.y = 0.03
		var bl := SurfaceTool.new(); bl.begin(Mesh.PRIMITIVE_TRIANGLES)
		for i in 5: var turn := Basis(Vector3.UP, TAU * i / 5); bl.append_from(Shapes.box(half * 0.85, 0.02, 0.34, 0.0), 0, Transform3D(turn, turn * Vector3(half * 0.48, 0, 0)))
		Shapes.put(blades, bl.commit(), Shapes.flat(Color(0.80, 0.84, 0.88), 0.4))
		var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES); var rng := RandomNumberGenerator.new(); rng.seed = 7
		for i in 40:
			var at := Vector3(rng.randf_range(-half, half), 0, rng.randf_range(-half, half)) * 0.92; var u2 := Vector2(rng.randf(), rng.randf())
			for turn in 2:
				var d := Vector3(0.034, 0, 0) if turn == 0 else Vector3(0, 0, 0.034)
				for v in [[-1, 0], [1, 1], [1, 0], [-1, 0], [-1, 1], [1, 1]]: st.set_uv(Vector2(v[0] * 0.5 + 0.5, v[1])); st.set_uv2(u2); st.add_vertex(at + d * v[0] + Vector3.UP * v[1] * 0.75)
		air = MeshInstance3D.new(); air.add_to_group("moves"); air.mesh = st.commit(); air.material_override = stuff(); air.material_override.set_shader_parameter("high", high + 0.6); air.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; air.extra_cull_margin = maxf(high, 11.0); add_child(air)
		power = 1.0 if on else 0.0
		hum.stream = load("res://sounds/wind.wav"); hum.unit_size = 3.0; hum.max_distance = 22.0; hum.volume_db = -60.0; hum.position.y = 1.0; add_child(hum)
	var goal := 0.0               # a height it is on its way to
	func _process(dt: float) -> void:
		if goal > 0.0 and high != goal: high = move_toward(high, goal, dt * 3.0); air.material_override.set_shader_parameter("high", high + 0.6)
		power = move_toward(power, 1.0 if on else 0.0, dt * 1.4); blades.rotation.y += dt * 17.0 * power
		air.visible = power > 0.02; air.material_override.set_shader_parameter("power", power)
		var loud: bool = power > 0.05 and room.game != null and room.game.live
		if loud and not hum.playing: hum.play()
		elif not loud and hum.playing: hum.stop()
		hum.volume_db = linear_to_db(maxf(0.001, power * 0.5))
	# how the air pushes something at `at`, moving at `v`: INF when it is not in the column
	func push(at: Vector3, v: Vector3, more := 0.1) -> float:
		var o := at - global_position
		if absf(o.x) > half + more or absf(o.z) > half + more or o.y < -0.3 or o.y > high + 1.5: return INF
		return (room.pull + clampf((6.0 * clampf((high - o.y) / 1.5, -1.0, 1.0) - v.y) * 5.0, -9.0, 13.0)) * power
	var t := 0.0
	func _physics_process(dt: float) -> void:
		t += dt
		if power < 0.05: return
		for s in room.spawned:
			var b: RigidBody3D = s[0]; var a := push(b.global_position, b.linear_velocity, 0.1 if b.global_position.y - global_position.y < 0.7 else 0.6)      # what flies stays in the wind
			if a != INF: b.sleeping = false; b.apply_central_force(Vector3.UP * a * b.mass - Vector3(b.linear_velocity.x, 0, b.linear_velocity.z) * b.mass * 3.0 - (b.global_position - global_position) * Vector3(1, 0, 1) * b.mass * 14.0)
		if room.game: for c: RagCat in room.game.players(): if not c.puppet: lift(c)
	func lift(c: RagCat) -> void:
		var a := push(c.motor.global_position, c.vel)
		if a == INF: return
		c.push_all(Vector3.UP * a); c.fly_t = 0.0      # (carried: he lands softer, as after a web)
		# the wind plays with his arms and head
		for n in ["LowerArm_L", "LowerArm_R", "Head"]: (c.bones[n] as RigidBody3D).apply_central_force(Vector3(sin(t * 7.0 + n.length()), 1.6, cos(t * 6.0 + n.unicode_at(n.length() - 1))) * 5.0 * power)

# a platform that floats up when things weigh little, and sinks back when they weigh a lot
class Lift extends AnimatableBody3D:
	var room: LabRoom
	var up := false
	var rise := 8.0
	var speed := 0.0
	var home := Vector3.ZERO
	var under := Area3D.new()
	var size := Vector3(3.2, 0.3, 3.2)
	func _ready() -> void:
		sync_to_physics = false; collision_layer = 1 | 16; home = position; set_meta("v", Vector3.ZERO); var cs := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = size; cs.shape = b; add_child(cs)
		var g := StandardMaterial3D.new(); physics_material_override = room.fric(1.0)
		g.albedo_color = Color(0.40, 0.72, 0.98); g.emission_enabled = true; g.emission = g.albedo_color; g.emission_energy_multiplier = 0.9
		Shapes.put(self, Shapes.box(size.x, size.y, size.z, 0.05), Shapes.flat(Color(0.84, 0.86, 0.90), 0.6)); for q: float in [-1.0, 1.0]: Shapes.put(self, Shapes.box(size.x + 0.04, 0.08, 0.10, 0.01), g, Vector3(0, 0, q * size.z / 2)); Shapes.put(self, Shapes.box(0.10, 0.08, size.z + 0.04, 0.01), g, Vector3(q * size.x / 2, 0, 0))
		Shapes.put(self, Shapes.can(0.5, 0.9, 0.35, 24), g, Vector3(0, -0.3, 0))
		var fs := CollisionShape3D.new(); var f := BoxShape3D.new(); f.size = Vector3(size.x - 0.2, 1.1, size.z - 0.2); fs.shape = f; under.add_child(fs); under.position.y = -0.8; under.collision_layer = 0; under.collision_mask = RagCat.BALL | RagCat.LIMB | RagCat.LOOSE; under.monitorable = false; add_child(under)
	func _physics_process(dt: float) -> void:
		var to := home.y + (rise if up else 0.0); var gap := to - position.y; var want := clampf(gap * 2.0, -3.4, 3.0)
		if want < 0.0 and under.has_overlapping_bodies(): want = 0.0
		speed = move_toward(speed, want, dt * 4.0); if absf(gap) < 0.004 and absf(speed) < 0.05: speed = 0.0
		position.y += speed * dt; set_meta("v", Vector3(0, speed, 0))
	func back() -> void: up = false; speed = 0.0; position = home; reset_physics_interpolation()

# the star at the end of a level
class Star extends Node3D:
	var t := 0.0
	static func shape() -> ArrayMesh:
		var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES); var p := []
		for i in 10: var a := TAU * i / 10.0; var r := 0.52 if i % 2 == 0 else 0.25; p.append(Vector3(sin(a) * r, cos(a) * r, 0))
		st.set_smooth_group(-1)
		for s: float in [-1.0, 1.0]:
			for i in 10:
				var l := [Vector3(0, 0, 0.17 * s), p[i], p[(i + 1) % 10]]
				if s < 0.0: l = [l[0], l[2], l[1]]
				for v in l: st.add_vertex(v)
		st.generate_normals(); return st.commit()
	func _ready() -> void:
		add_to_group("moves"); var m := Shapes.flat(Color(1.0, 0.78, 0.16), 0.35); m.emission_enabled = true; m.emission = Color(1.0, 0.62, 0.08); m.emission_energy_multiplier = 0.45; Shapes.put(self, shape(), m)
	func _process(dt: float) -> void: t += dt; rotation.y = t * 1.8; get_child(0).position.y = 0.09 * sin(t * 2.6)
	func burst() -> void: var w := create_tween(); w.tween_property(self, "scale", Vector3.ONE * 1.7, 0.07); w.tween_property(self, "scale", Vector3.ONE * 0.001, 0.08); w.tween_callback(hide)
	func back() -> void: show(); scale = Vector3.ONE

# four buttons that only work in the right order
class Order extends RefCounted:
	var room: PuzzleRoom
	var keys: Array[Press] = []
	var at := 0
	var open := false
	func add(p: Press) -> void: p.careful = true; keys.append(p); p.pressed.connect(hit.bind(keys.size() - 1))
	func hit(i: int) -> void:
		if open: return
		if i == at: at += 1; open = at == keys.size(); room.noise.emit(keys[i].global_position, 0.9, "good"); return
		room.noise.emit(keys[i].global_position, 0.9, "bad"); back()
	func back() -> void: at = 0; open = false; for k in keys: k.back()

# glass in the floor: it holds while things weigh little
class Glass extends StaticBody3D:
	var room: LabRoom
	var size := Vector3(1.5, 0.12, 2.0)
	var strain := 0.0
	var gone := 0.0
	var pane: MeshInstance3D
	var feel := Area3D.new()
	static func stuff() -> StandardMaterial3D: var m := StandardMaterial3D.new(); m.albedo_color = Color(0.45, 0.80, 1.0, 0.34); m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; m.roughness = 0.1; m.metallic_specular = 0.6; return m
	func _ready() -> void:
		collision_layer = 1; physics_material_override = room.fric(1.0); var cs := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = size; cs.shape = b; add_child(cs)
		pane = Shapes.put(self, Shapes.box(size.x - 0.05, size.y, size.z - 0.05, 0.0), stuff()); pane.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; pane.add_to_group("moves")
		var fs := CollisionShape3D.new(); var f := BoxShape3D.new(); f.size = Vector3(size.x, 0.2, size.z); fs.shape = f; feel.add_child(fs); feel.position.y = 0.14; feel.collision_layer = 0; feel.collision_mask = RagCat.BALL | RagCat.LOOSE; feel.monitorable = false; add_child(feel)
	func _physics_process(dt: float) -> void:
		if gone > 0.0:
			gone -= dt
			if gone <= 0.0: mend()
			return
		strain = strain + dt if room.pull > 5.0 and feel.has_overlapping_bodies() else 0.0
		pane.position.y = 0.012 * sin(strain * 90.0) if strain > 0.0 else 0.0
		if strain > 0.22: gone = 3.5; pane.visible = false; collision_layer = 0; room.noise.emit(global_position, 1.0, "glass"); shards()
	func mend() -> void: gone = 0.0; strain = 0.0; pane.visible = true; pane.position.y = 0.0; collision_layer = 1
	func shards() -> void:
		for i in 7: Fx.blob(room, global_position + Vector3(randf_range(-0.5, 0.5) * size.x, 0, randf_range(-0.5, 0.5) * size.z), Color(0.7, 0.92, 1.0, 0.8), true, 0.10, 0.02, 0.5, -1.6)

# ---------------------------------------------------------------- light
# a mirror on a turntable. Every push of its button turns it a quarter round. `half` lets half of the light through.
class Mirror extends Node3D:
	var room: PuzzleRoom
	var half := false
	var state := 0                # 0: normal (1, 0, -1), 1: normal (1, 0, 1)
	var first := 0
	var yaw := 0.0
	var top := Node3D.new()
	var press := Press.new()
	const HIGH := 0.45
	static func stuff(clear: bool) -> StandardMaterial3D:
		var g := StandardMaterial3D.new(); g.albedo_color = Color(0.80, 0.90, 0.98) if not clear else Color(0.62, 0.86, 1.0, 0.45); g.roughness = 0.12; g.metallic_specular = 0.9
		if clear: g.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		return g
	func _ready() -> void:
		add_to_group("mirror_"); var dark := Shapes.flat(Color(0.20, 0.23, 0.30), 0.6); var gold := Shapes.flat(Color(0.93, 0.70, 0.28), 0.4)
		Shapes.put(self, Shapes.can(0.58, 0.54, 0.10, 32), dark, Vector3(0, 0.05, 0)); top.add_to_group("moves"); add_child(top); top.position.y = HIGH
		var glass := stuff(half)
		Shapes.put(top, Shapes.box(0.92, 0.56, 0.05, 0.0), glass); for y: float in [-0.30, 0.30]: Shapes.put(top, Shapes.box(1.0, 0.07, 0.10, 0.01), gold, Vector3(0, y, 0))
		for x: float in [-0.48, 0.48]: Shapes.put(top, Shapes.box(0.07, 0.62, 0.10, 0.01), gold, Vector3(x, 0, 0))
		var b := StaticBody3D.new(); b.collision_layer = 1; b.set_meta("mirror", self); b.add_to_group("no_grab"); var cs := CollisionShape3D.new(); var c := CylinderShape3D.new(); c.radius = 0.42; c.height = 0.86; cs.shape = c; b.add_child(cs); b.position.y = 0.43; add_child(b)
		# the button stands beside it, out of the way of the light
		room.fixed("box", position + Vector3(0.66, 0.52, 0.60), Vector3(0.24, 1.04, 0.16), Color(0.20, 0.23, 0.30), Vector3.ZERO, 1.0, 0.0)
		press.room = room; press.flips = true; press.own = Color(0.62, 0.86, 1.0) if half else Color(0.98, 0.78, 0.30); press.position = Vector3(0.66, 0.92, 0.66); add_child(press); press.pressed.connect(turn)
		first = state; yaw = goal(); top.rotation.y = yaw
	func goal() -> float: return PI / 4 if state == 1 else 3.0 * PI / 4
	func turn() -> void: state = 1 - state; room.slide(global_position)
	func bend(d: Vector3) -> Vector3: return Vector3(d.z, 0, d.x) if state == 0 else Vector3(-d.z, 0, -d.x)
	func _process(dt: float) -> void: yaw = move_toward(yaw, goal(), dt * 7.0); top.rotation.y = yaw
	func back() -> void: state = first

# an eye in a wall: awake while light falls on it, and for a moment after
class Eye extends StaticBody3D:
	var room: PuzzleRoom
	var red := false              # this one has to stay asleep
	var lit := 0.0
	var on := false
	var paint: StandardMaterial3D
	var lid: MeshInstance3D
	func _ready() -> void:
		collision_layer = 1; set_meta("eye", self); add_to_group("no_grab"); var cs := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = Vector3(0.9, 0.9, 0.12); cs.shape = b; add_child(cs)
		var c := Color(0.90, 0.22, 0.20) if red else Color(0.30, 0.85, 0.50)
		Shapes.put(self, Shapes.can(0.45, 0.42, 0.10, 32), Shapes.flat(Color(0.20, 0.23, 0.30), 0.6), Vector3(0, 0, 0.02), Vector3(90, 0, 0)); Shapes.put(self, Shapes.can(0.38, 0.38, 0.03, 32), Shapes.flat(c.darkened(0.45), 0.6), Vector3(0, 0, 0.075), Vector3(90, 0, 0))
		paint = Shapes.flat(c, 0.4); paint.emission_enabled = true; paint.emission = c; paint.emission_energy_multiplier = 0.0; lid = Shapes.put(self, Shapes.ball(0.26, 20), paint, Vector3(0, 0, 0.09), Vector3.ZERO, Vector3(1, 0.12, 0.35)); lid.add_to_group("moves")
	func _physics_process(dt: float) -> void:
		lit -= dt; var now := lit > 0.0
		if now != on: on = now; room.noise.emit(global_position, 0.7, ("bad" if red else "good") if on else "grab")
		paint.emission_energy_multiplier = move_toward(paint.emission_energy_multiplier, 1.4 if on else 0.0, dt * 6.0); lid.scale.y = move_toward(lid.scale.y, 1.0 if on else 0.12, dt * 6.0)

# where the light comes from, and the way it takes
class Lamp extends Node3D:
	var room: PuzzleRoom
	var way := Vector3.RIGHT
	var on := true
	var bars: Array[MeshInstance3D] = []
	var pieces: Array = []        # [from, to]
	static func stuff(core: bool) -> StandardMaterial3D: var m := Fx.paint(Color(1.0, 0.93, 0.62, 0.95) if core else Color(1.0, 0.78, 0.30, 0.22), true); m.cull_mode = BaseMaterial3D.CULL_BACK; return m
	func _ready() -> void:
		var dark := Shapes.flat(Color(0.20, 0.23, 0.30), 0.6); Shapes.put(self, Shapes.box(0.7, 0.8, 0.7, 0.04), dark); var m := Shapes.flat(Color(1.0, 0.86, 0.45)); m.emission_enabled = true; m.emission = m.albedo_color; m.emission_energy_multiplier = 1.3
		Shapes.put(self, Shapes.box(0.36, 0.36, 0.72, 0.02) if absf(way.z) > 0.5 else Shapes.box(0.72, 0.36, 0.36, 0.02), m)
	func _physics_process(_dt: float) -> void:
		if Engine.get_physics_frames() % 2 == 0: trace()
	func trace() -> void:
		pieces.clear(); var todo := [[global_position + way * 0.37, way, RID()]]; var seen := {}; var space := get_world_3d().direct_space_state
		while not todo.is_empty() and on and pieces.size() < 24:
			var q: Array = todo.pop_back(); var a: Vector3 = q[0]; var d: Vector3 = q[1]; var ex: Array[RID] = []
			if q[2] != RID(): ex.append(q[2])
			var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(a, a + d * 60.0, RagCat.WORLD | RagCat.BALL | RagCat.LIMB, ex))
			if hit.is_empty(): pieces.append([a, a + d * 60.0]); continue
			var o: Object = hit.collider
			if o.has_meta("mirror"):
				var m: Mirror = o.get_meta("mirror"); var mid := m.global_position; mid.y = a.y; pieces.append([a, mid]); var key := "%s%s" % [m.get_instance_id(), d]
				if seen.has(key): continue
				seen[key] = true; todo.append([mid, m.bend(d), o.get_rid()])
				if m.half: todo.append([mid, d, o.get_rid()])
			else:
				pieces.append([a, hit.position])
				if o.has_meta("eye"): o.get_meta("eye").lit = 0.7 if not o.get_meta("eye").red else 0.25
		show_()
	func show_() -> void:
		while bars.size() < pieces.size() * 2:
			var mi := MeshInstance3D.new(); mi.mesh = BOX; mi.material_override = CORE if bars.size() % 2 == 0 else HALO; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; mi.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; mi.top_level = true; mi.add_to_group("moves"); add_child(mi); bars.append(mi)
		for i in bars.size():
			var b := bars[i]; b.visible = i / 2 < pieces.size()
			if not b.visible: continue
			var p: Array = pieces[i / 2]; var long: float = (p[1] - p[0]).length(); var w := 0.055 if i % 2 == 0 else 0.17; b.global_transform = Transform3D(Basis.from_scale(Vector3(maxf(w, absf(p[1].x - p[0].x)), w, maxf(w, absf(p[1].z - p[0].z)))), (p[0] + p[1]) / 2) if long > 0.0 else Transform3D()
	static var BOX: Mesh = BoxMesh.new()
	static var CORE := stuff(true)
	static var HALO := stuff(false)
