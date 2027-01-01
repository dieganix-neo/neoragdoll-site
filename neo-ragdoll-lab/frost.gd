# Fire, ice and snowboards: the parts of the snow level.
class_name Frost
extends RefCounted

static func ice_mat(a := 0.62) -> StandardMaterial3D:
	var m := StandardMaterial3D.new(); m.albedo_color = Color(0.60, 0.86, 1.0, a); m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; m.roughness = 0.12; m.metallic_specular = 0.8; m.cull_mode = BaseMaterial3D.CULL_BACK
	m.emission_enabled = true; m.emission = Color(0.20, 0.48, 0.70); m.emission_energy_multiplier = 0.25; return m
static func water_mat() -> StandardMaterial3D:
	var m := ice_mat(0.66); m.albedo_color = Color(0.12, 0.46, 0.70, 0.72); m.emission_energy_multiplier = 0.12; return m

# a flame that flickers
class Flame extends Node3D:
	var t := 0.0
	var lit := true
	var k := 1.0
	func _ready() -> void:
		add_to_group("moves")
		for q in [[Color(1.0, 0.45, 0.10), 1.0, 1.1], [Color(1.0, 0.85, 0.35), 0.55, 1.5]]:
			var m := Shapes.flat(q[0]); m.emission_enabled = true; m.emission = q[0]; m.emission_energy_multiplier = q[2]
			var mi := Shapes.put(self, Shapes.lathe([Vector2(0.0, 0.0), Vector2(0.20, 0.06), Vector2(0.18, 0.20), Vector2(0.07, 0.42), Vector2(0.0, 0.60)], 8), m, Vector3.ZERO, Vector3.ZERO, Vector3.ONE * q[1]); mi.add_to_group("moves"); mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	func _process(dt: float) -> void:
		t += dt; visible = lit
		if lit: global_basis = Basis(Vector3.UP, t * 2.0).scaled(Vector3(1.0 + 0.10 * sin(t * 13.0), 1.0 + 0.16 * sin(t * 17.0 + 1.0), 1.0 + 0.10 * cos(t * 11.0)) * k)

# a bowl of fire that never goes out. It lights a torch.
class Fire extends StaticBody3D:
	var room: SnowRoom
	var flame := Flame.new()
	func _ready() -> void:
		collision_layer = 1 | 16; add_to_group("no_grab"); var cs := CollisionShape3D.new(); var c := CylinderShape3D.new(); c.radius = 0.34; c.height = 0.55; cs.shape = c; cs.position.y = 0.275; add_child(cs)
		var iron := Shapes.flat(Color(0.22, 0.24, 0.29), 0.5)
		Shapes.put(self, Shapes.can(0.16, 0.26, 0.36, 12), iron, Vector3(0, 0.18, 0)); Shapes.put(self, Shapes.can(0.40, 0.24, 0.20, 16), iron, Vector3(0, 0.45, 0)); flame.k = 1.25; flame.position.y = 0.52; add_child(flame)
	func heat() -> Vector3: return global_position + Vector3.UP * 0.75

# a stick with a flame on it, to carry around
class Torch extends RigidBody3D:
	var room: SnowRoom
	var flame := Flame.new()
	var lit := true
	func _ready() -> void:
		mass = 3.0; collision_layer = 1 | 8; collision_mask = 1 | 4; physics_material_override = room.fric(0.9); angular_damp = 2.0; inertia = Vector3(0.12, 0.05, 0.12)
		var cs := CollisionShape3D.new(); var c := CapsuleShape3D.new(); c.radius = 0.06; c.height = 0.86; cs.shape = c; add_child(cs)
		Shapes.put(self, Shapes.can(0.055, 0.042, 0.78, 12), Shapes.flat(Color(0.46, 0.30, 0.18), 0.9)); Shapes.put(self, Shapes.can(0.085, 0.07, 0.16, 12), Shapes.flat(Color(0.25, 0.20, 0.18), 0.9), Vector3(0, 0.40, 0))
		flame.k = 0.62; flame.position.y = 0.46; add_child(flame); room.watch(self)
	func heat() -> Vector3: return global_transform * Vector3(0, 0.55, 0)
	func _physics_process(dt: float) -> void:
		var tip := heat()
		if lit and room.wet(tip): lit = false; flame.lit = false; room.noise.emit(tip, 0.9, "hiss")
		if not lit: for f in room.fires: if f.heat().distance_to(tip) < 0.95: lit = true; flame.lit = true; room.noise.emit(tip, 0.8, "grab")
		# in a hand the flame points up and away
		if room.game: for c: RagCat in room.game.players(): point(c)
	func point(c: RagCat) -> void:
		for h: RagCat.Hand in c.hands.values():
			if h.mode != "hold" or h.body != self: continue
			var to := (Vector3.UP * 0.9 + Basis(Vector3.UP, c.facing).z * 0.75).normalized(); var up := global_basis.y
			apply_torque(up.cross(to) * 9.0 - angular_velocity * 1.1)
	func back() -> void: lit = true; flame.lit = true

# ice: fire close by melts it, and what is inside comes free
class Ice extends AnimatableBody3D:
	var room: SnowRoom
	var size := Vector3.ONE
	var secs := 2.6                # so long a torch needs
	var left := 1.0
	var holds: RigidBody3D
	var mi: MeshInstance3D
	var cs := CollisionShape3D.new()
	var pool: MeshInstance3D
	var ground := 0.0              # the floor under it
	signal gone
	func _ready() -> void:
		sync_to_physics = false; collision_layer = 1; add_to_group("no_grab"); physics_material_override = room.fric(0.15); ground = position.y
		var b := BoxShape3D.new(); cs.shape = b; add_child(cs); mi = Shapes.put(self, Shapes.box(1, 1, 1, 0.05), Frost.ice_mat(), Vector3.ZERO); mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; mi.add_to_group("moves")
		pool = Shapes.put(self, Shapes.can(0.5, 0.5, 0.012, 24), Frost.water_mat(), Vector3(0, 0.008, 0)); pool.add_to_group("moves"); pool.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; fit()
		if holds: holds.freeze = true; holds.add_to_group("no_grab")
	func fit() -> void:
		var s := Vector3(size.x * lerpf(0.72, 1.0, left), maxf(0.02, size.y * left), size.z * lerpf(0.72, 1.0, left))
		(cs.shape as BoxShape3D).size = s; cs.position.y = s.y / 2; mi.scale = s; mi.position.y = s.y / 2
		var w := minf(1.0, (1.0 - left) * 1.6); pool.visible = w > 0.02; pool.scale = Vector3(size.x * 1.25 * w, 1, maxf(size.z, 0.9) * 1.25 * w) + Vector3.ONE * 0.001
	func _physics_process(dt: float) -> void:
		if left <= 0.0: return
		var near := room.warmth(global_transform.translated_local(Vector3(0, size.y / 2, 0)), size)
		if near <= 0.0: return
		var was := left; left = maxf(0.0, left - dt * near / secs); fit()
		if int(was * 8.0) != int(left * 8.0): room.noise.emit(global_position, 0.45, "hiss")
		if left < 0.10:
			left = 0.0; fit(); cs.disabled = true; mi.visible = false; room.noise.emit(global_position, 0.9, "good"); gone.emit()
			if holds: free_it()
	func free_it() -> void: holds.freeze = false; holds.sleeping = false; holds.remove_from_group("no_grab")
	func back() -> void:
		left = 1.0; cs.disabled = false; mi.visible = true; fit()
		if holds: holds.freeze = true; holds.add_to_group("no_grab")

# a loose block of ice: heavy while it is whole, and a new one freezes when it is gone
class Cube extends RigidBody3D:
	var room: SnowRoom
	var left := 1.0
	var secs := 3.0
	const S := 0.72
	var mi: MeshInstance3D
	var cs := CollisionShape3D.new()
	var t := 0.0
	var home := Transform3D()
	func _ready() -> void:
		mass = 22.0; collision_layer = 1 | 8; collision_mask = 1 | 4; physics_material_override = room.fric(0.5); var b := BoxShape3D.new(); cs.shape = b; add_child(cs); home = transform
		mi = Shapes.put(self, Shapes.box(1, 1, 1, 0.06), Frost.ice_mat(0.72), Vector3.ZERO); mi.add_to_group("moves"); fit(); room.watch(self)
	func fit() -> void: var s := S * lerpf(0.35, 1.0, left); (cs.shape as BoxShape3D).size = Vector3.ONE * s; mi.scale = Vector3.ONE * s; mass = maxf(1.0, 22.0 * left)
	func _physics_process(dt: float) -> void:
		if left <= 0.0:
			t -= dt
			if t <= 0.0: back()
			return
		var near := room.warmth(global_transform, (cs.shape as BoxShape3D).size)
		if near <= 0.0: return
		var was := left; left = maxf(0.0, left - dt * near / secs); fit(); sleeping = false
		if int(was * 6.0) != int(left * 6.0): room.noise.emit(global_position, 0.45, "hiss")
		if left < 0.12: left = 0.0; t = 2.5; visible = false; room.letgo(self); freeze = true; cs.disabled = true; global_position = home.origin + Vector3.DOWN * 3.0; room.noise.emit(room.game.cat.com, 0.8, "bad")
	func back() -> void: left = 1.0; fit(); freeze = false; cs.disabled = false; visible = true; transform = home; linear_velocity = Vector3.ZERO; angular_velocity = Vector3.ZERO; reset_physics_interpolation(); room.noise.emit(global_position, 0.6, "glass")

# A SNOWBOARD. He steps on it and his feet click in; then he glides. It comes off only when a hand takes hold of it and pulls.
class Board extends RigidBody3D:
	var room: SnowRoom
	var rider: RagCat
	var way := 0.0                 # where the nose points
	var rest_t := 0.0              # just taken off: the feet leave it alone for a while
	var tug := 0.0
	var hint_t := 0.0
	var hum := AudioStreamPlayer3D.new()
	var home := Transform3D()
	var grip: PhysicsMaterial
	var slick: PhysicsMaterial
	const LONG := 1.5
	func _ready() -> void:
		mass = 14.0; collision_layer = 1 | 8; collision_mask = 1 | 4; physics_material_override = room.fric(0.35); slick = room.fric(0.0); home = transform; freeze_mode = RigidBody3D.FREEZE_MODE_KINEMATIC
		var cs := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = Vector3(0.36, 0.07, LONG); cs.shape = b; add_child(cs)
		var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES); st.set_smooth_group(-1); var n := 20; var top := []; var low := []
		for i in n + 1:
			var z := (float(i) / n - 0.5) * LONG; var e := absf(z) / (LONG / 2); var w := 0.185 * sqrt(maxf(0.0, 1.0 - pow(e, 7.0))) * (0.86 + 0.14 * e); var y := 0.11 * pow(maxf(0.0, (e - 0.70) / 0.30), 1.6); top.append([w, y + 0.025, z]); low.append([w, y - 0.02, z])
		for i in n:
			for q in [[top, 1.0], [low, -1.0]]:
				var a: Array = q[0][i]; var c: Array = q[0][i + 1]; var v := [Vector3(-a[0], a[1], a[2]), Vector3(a[0], a[1], a[2]), Vector3(c[0], c[1], c[2]), Vector3(-c[0], c[1], c[2])]
				for k in ([0, 1, 2, 0, 2, 3] if q[1] > 0 else [0, 2, 1, 0, 3, 2]): st.add_vertex(v[k])
			for s: float in [-1.0, 1.0]:
				var v := [Vector3(s * top[i][0], top[i][1], top[i][2]), Vector3(s * top[i + 1][0], top[i + 1][1], top[i + 1][2]), Vector3(s * low[i + 1][0], low[i + 1][1], low[i + 1][2]), Vector3(s * low[i][0], low[i][1], low[i][2])]
				for k in ([0, 2, 1, 0, 3, 2] if s > 0 else [0, 1, 2, 0, 2, 3]): st.add_vertex(v[k])
		st.generate_normals(); var red := Shapes.flat(Color(0.93, 0.30, 0.28), 0.3); red.cull_mode = BaseMaterial3D.CULL_DISABLED; Shapes.put(self, st.commit(), red)
		var gold := Shapes.flat(Color(1.0, 0.78, 0.22), 0.5); var dark := Shapes.flat(Color(0.16, 0.18, 0.24), 0.7)
		for s: float in [-1.0, 1.0]: Shapes.put(self, Shapes.box(0.30, 0.02, 0.07, 0.0), gold, Vector3(0, 0.022, s * 0.48)); Shapes.put(self, Shapes.box(0.30, 0.035, 0.17, 0.01), dark, Vector3(0, 0.045, s * 0.24)); Shapes.put(self, Shapes.box(0.05, 0.10, 0.17, 0.01), dark, Vector3(-0.14, 0.08, s * 0.24))
		hum.stream = load("res://sounds/wind.wav"); hum.unit_size = 4.0; hum.volume_db = -60.0; hum.pitch_scale = 1.5; add_child(hum); room.watch(self)
	func _physics_process(dt: float) -> void:
		rest_t -= dt
		if room.game == null or not room.game.live: return
		if rider == null: for c: RagCat in room.game.players(): if rider == null: step_on(c)
		if rider: glide(rider, dt)
	func step_on(c: RagCat) -> void:
		if rest_t <= 0.0 and not freeze and c.board == null and c.state == RagCat.STAND and c.grounded and c.ground_o == self and global_basis.y.y > 0.8 and c.hop_t > 0.15 and not c.hands.values().any(func(h): return h.body == self): on(c)
	func glide(c: RagCat, dt: float) -> void:
		if c.state != RagCat.STAND: off(false); return
		if c.motor.global_position.distance_to(global_position) > 1.4: off(false); back(); return      # he fell down and starts again
		ride(c, dt); hands(c, dt)
		var v := c.flat(c.vel).length(); var loud := clampf(v / 9.0, 0.0, 1.0) * (1.0 if c.grounded else 0.25)
		if loud > 0.05 and not hum.playing: hum.play()
		hum.volume_db = linear_to_db(maxf(0.001, loud * 0.7))
	func on(c: RagCat) -> void:
		rider = c; c.board = self; freeze = true; collision_layer = 0; collision_mask = 0; tug = 0.0
		var f := global_basis.z; var v := c.flat(c.vel)
		way = atan2(f.x, f.z)
		# the nose is the end that points where he is going (or downhill)
		var go := v if v.length() > 0.4 else Basis(Vector3.UP, c.facing).z
		if go.dot(Vector3(sin(way), 0, cos(way))) < 0.0: way = wrapf(way + PI, -PI, PI)
		grip = c.motor.physics_material_override; c.motor.physics_material_override = slick
		room.noise.emit(global_position, 1.0, "grab"); room.noise.emit(global_position, 0.7, "tick"); room.clicked_in()
	# the feet let go of it
	func off(pop: bool) -> void:
		var c := rider; rider = null; c.board = null; c.motor.physics_material_override = grip; freeze = false; collision_layer = 1 | 8; collision_mask = 1 | 4; rest_t = 1.6; hum.stop()
		linear_velocity = c.vel; angular_velocity = Vector3.ZERO; sleeping = false
		if pop: room.noise.emit(global_position, 1.0, "pop")
	func back() -> void:
		if rider: off(false)
		linear_velocity = Vector3.ZERO; angular_velocity = Vector3.ZERO; transform = home; reset_physics_interpolation()
	func nose() -> Vector3: return Vector3(sin(way), 0, cos(way))
	# the glide: along the board almost for free, across it the edge bites
	func ride(c: RagCat, dt: float) -> void:
		var v := c.motor.linear_velocity - c.ground_v; var n := c.ground_n if c.grounded else Vector3.UP; var w := c.wish
		var fl := c.flat(v); var along := nose().slide(n).normalized(); var a := Vector3.ZERO
		if fl.length() > 1.2:      # the nose follows the way he goes, and the stick turns it
			var goal := atan2(fl.x, fl.z)
			if w.length() > 0.1 and w.dot(fl.normalized()) > -0.35: goal += clampf(wrapf(atan2(w.x, w.z) - goal, -PI, PI), -0.9, 0.9)
			way = wrapf(way + clampf(wrapf(goal - way, -PI, PI) * 6.0, -3.2, 3.2) * dt, -PI, PI)
		elif w.length() > 0.1: way = wrapf(way + clampf(wrapf(atan2(w.x, w.z) - way, -PI, PI) * 5.0, -2.6, 2.6) * dt, -PI, PI)
		if c.grounded:
			var side := n.cross(along).normalized(); var vs := v.dot(side); var va := v.dot(along)
			a -= side * clampf(vs * 7.0, -11.0, 11.0)
			var turn := along * absf(vs) * 5.0 * dt      # a turn keeps most of his speed
			a += turn
			if w.length() > 0.1:
				var d := w.dot(along)
				if d < -0.35 and va > 0.6: a -= along * 7.5            # across the hill: he brakes
				elif along.y < -0.08: a += along * maxf(0.0, d) * 2.6  # he crouches and goes for it
				elif va < 2.0: a += along * maxf(0.0, d) * 3.4         # one foot pushes on the flat
			elif va < 1.0 and n.y > 0.985: a -= along * va * 2.0
			a -= along * va * absf(va) * 0.006
		else: a += w * 2.2
		c.push_all(a); c.fly_t = 0.0; c.motor.angular_damp = 1.0
		# the board lies under the ball, and his feet are in the bindings
		var up := (global_basis.y.lerp(n, 1.0 - exp(-dt * 16.0))).normalized(); var f := nose().slide(up).normalized()
		var basis_ := Basis(up.cross(f).normalized(), up, f)
		global_transform = Transform3D(basis_, c.motor.global_position - up * (c.R - 0.035) + basis_ * Vector3(0.0, 0.05 * minf(1.0, tug * 3.0) * absf(sin(tug * 40.0)), 0.0))
		for s: float in [-1.0, 1.0]:
			var foot: RigidBody3D = c.bones["Foot_L" if s > 0.0 else "Foot_R"]; var to := global_transform * Vector3(-0.02, 0.09, s * 0.24)
			foot.apply_central_force(((to - foot.global_position) * 520.0 - (foot.linear_velocity - c.vel) * 16.0).limit_length(160.0))
	func hands(c: RagCat, dt: float) -> void:
		var pulls := 0
		for h: RagCat.Hand in c.hands.values():
			if h.mode != "reach" or c.aim.y > -0.30: continue
			var l := global_transform.affine_inverse() * c.palm(h); l.z -= clampf(l.z, -LONG / 2, LONG / 2); l.x -= clampf(l.x, -0.18, 0.18)
			if l.length() < 0.34: pulls += 1
		if pulls == 0: tug = maxf(0.0, tug - dt * 2.0); return
		var was := tug; tug += dt
		if int(was * 8.0) != int(tug * 8.0): room.noise.emit(global_position, 0.5, "tick")
		if tug > 0.5:
			off(true)
			c.push_all_by(Vector3.UP * 1.6 - c.flat(c.vel) * 0.5)
			for h: RagCat.Hand in c.hands.values(): if h.mode == "reach" and h.body == null: c.glue(h, self, c.palm(h)); break
