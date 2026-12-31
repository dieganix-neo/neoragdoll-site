# Buttons, floor plates, sliding doors: the parts of a puzzle.
class_name Gadgets
extends RefCounted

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
	func _ready() -> void:
		Shapes.put(self, Shapes.can(0.38, 0.36, 0.07, 40), Shapes.flat(Color(0.30, 0.33, 0.40)), Vector3(0, 0, 0.035), Vector3(90, 0, 0))
		cap = AnimatableBody3D.new(); cap.collision_layer = 1 | 16; cap.sync_to_physics = false; add_child(cap)
		paint = Shapes.flat(Color(0.95, 0.30, 0.26), 0.35); paint.emission_enabled = true; paint.emission = Color(0.95, 0.30, 0.26); paint.emission_energy_multiplier = 0.25
		Shapes.put(cap, Shapes.lathe([Vector2(0, 0.0), Vector2(0.28, 0.0), Vector2(0.28, 0.08), Vector2(0.255, 0.11), Vector2(0.0, 0.125)], 36), paint, Vector3.ZERO, Vector3(90, 0, 0))
		var cs := CollisionShape3D.new(); var c := CylinderShape3D.new(); c.radius = 0.28; c.height = 0.12; cs.shape = c; cs.rotation.x = PI / 2; cs.position.z = 0.06; cap.add_child(cs)
		cap.position.z = 0.07
		feel.collision_layer = 0; feel.collision_mask = RagCat.LIMB; feel.monitorable = false; var fs := CollisionShape3D.new(); var b := CylinderShape3D.new(); b.radius = 0.36; b.height = 0.20; fs.shape = b; fs.rotation.x = PI / 2; fs.position.z = 0.24; feel.add_child(fs); add_child(feel)
	func _physics_process(dt: float) -> void:
		var hand := false
		if not on or flips:
			for b in feel.get_overlapping_bodies(): if ("Hand" in b.name or "LowerArm" in b.name) and (not flips or b.get_meta("who").hands[str(b.name).right(1)].mode != "rest"): hand = true      # (a switch wants a push, not somebody brushing past)
		if flips and on:
			off_t = 0.0 if hand else off_t + dt
			if off_t > 0.35: on = false
			into = move_toward(into, 1.0 if hand else 0.0, dt * 7.0); cap.position.z = 0.07 - 0.065 * into; return
		into = move_toward(into, 1.0 if on or hand else 0.0, dt * 7.0); cap.position.z = 0.07 - 0.065 * into
		if hand and into >= 0.99:
			on = true; off_t = 0.0
			if not flips: tint(Color(0.36, 0.80, 0.45))
			room.click(global_position); pressed.emit()
	func tint(c: Color) -> void: paint.albedo_color = c; paint.emission = c
	func back() -> void: on = false; into = 0.0; tint(Color(0.95, 0.30, 0.26))

# a plate in the floor. It needs something heavy on it, all the time.
class Plate extends Node3D:
	var room: LabRoom
	var on := false
	var need := 12.0
	var cap: MeshInstance3D
	var ring: MeshInstance3D
	var feel := Area3D.new()
	var paint: StandardMaterial3D
	var into := 0.0
	func _ready() -> void:
		paint = Shapes.flat(Color(0.95, 0.62, 0.20), 0.4); paint.emission_enabled = true; paint.emission = paint.albedo_color; paint.emission_energy_multiplier = 0.25
		ring = Shapes.put(self, Shapes.box(1.36, 0.05, 1.36, 0.02), Shapes.flat(Color(0.30, 0.33, 0.40)), Vector3(0, 0.0, 0)); cap = Shapes.put(self, Shapes.box(1.16, 0.09, 1.16, 0.03), paint, Vector3(0, 0.035, 0))
		feel.collision_layer = 0; feel.collision_mask = RagCat.LOOSE | RagCat.BALL; feel.monitorable = false; var fs := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = Vector3(0.95, 0.3, 0.95); fs.shape = b; fs.position.y = 0.16; feel.add_child(fs); add_child(feel)
	func _physics_process(dt: float) -> void:
		var kg := 0.0
		for b in feel.get_overlapping_bodies(): if b is RigidBody3D: kg += b.mass
		var now := kg * room.pull / 9.8 >= need
		if now != on: on = now; room.click(global_position); paint.albedo_color = Color(0.36, 0.80, 0.45) if on else Color(0.95, 0.62, 0.20); paint.emission = paint.albedo_color
		into = move_toward(into, 1.0 if on else 0.0, dt * 6.0); cap.position.y = 0.035 - 0.05 * into

# a slab that slides up into the wall while `open` says so
class Door extends AnimatableBody3D:
	var room: LabRoom
	var open := false
	var size := Vector3(1.8, 2.5, 0.22)
	var up := 0.0
	var home := Vector3.ZERO
	var under := Area3D.new()
	var was := false
	func _ready() -> void:
		sync_to_physics = false; collision_layer = 1 | 16; home = position
		var cs := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = size; cs.shape = b; add_child(cs)
		var fs := CollisionShape3D.new(); var f := BoxShape3D.new(); f.size = Vector3(size.x - 0.1, 0.5, 0.5); fs.shape = f; under.add_child(fs); under.collision_layer = 0; under.collision_mask = RagCat.LIMB | RagCat.LOOSE | RagCat.BALL; under.monitorable = false; under.position.y = -size.y / 2 - 0.15; add_child(under)
	func _physics_process(dt: float) -> void:
		if open != was: was = open; room.slide(global_position)
		if open: up = move_toward(up, 1.0, dt * 1.3)
		elif up > 0.0 and not under.has_overlapping_bodies(): up = move_toward(up, 0.0, dt * 1.9)
		position = home + Vector3.UP * size.y * 0.97 * up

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
		air = MeshInstance3D.new(); air.add_to_group("moves"); air.mesh = st.commit(); air.material_override = stuff(); air.material_override.set_shader_parameter("high", high + 0.6); air.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; air.extra_cull_margin = high; add_child(air)
		power = 1.0 if on else 0.0
		hum.stream = load("res://sounds/wind.wav"); hum.unit_size = 3.0; hum.max_distance = 22.0; hum.volume_db = -60.0; hum.position.y = 1.0; add_child(hum)
	func _process(dt: float) -> void:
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
		if room.game == null or room.game.cat == null or room.game.cat.puppet: return
		var c: RagCat = room.game.cat; var a := push(c.motor.global_position, c.vel)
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
