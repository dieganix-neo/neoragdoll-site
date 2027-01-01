# FIGHT STAGE: a boxing ring in a dark hall. The ropes give way and throw you back; whoever touches the floor outside is out.
class_name BoxRoom
extends Stage
const H := 3.75               # half the ring
const IN := 3.45              # where the ropes hang
const FLOOR := -1.05
const HIGH := [0.46, 0.82, 1.18]
var ropes: Array = []         # [body, its place, outwards, along, where it is pressed in (from, to)]
var lines := MultiMesh.new()
const THICK := 0.045

func _init() -> void:
	webs = false; soft = true; fall_y = -7.0; title = "The Boxing Ring"; start = Vector3(0, 0, 1.8); drop = Vector3(0, 15.0, 1.8); toss = 4.4
	sky = [Color(0.03, 0.025, 0.03), Color(0.05, 0.04, 0.045), Color(0.03, 0.025, 0.03)]
	corners = [Vector3(-2.3, 0, 2.3), Vector3(2.3, 0, -2.3), Vector3(2.3, 0, 2.3), Vector3(-2.3, 0, -2.3)]; middle = Vector3.ZERO; view = Vector3(0, 7.6, 8.8)
func light_up(e: Environment, s: DirectionalLight3D) -> void:
	e.ambient_light_color = Color(0.86, 0.72, 0.64); e.ambient_light_energy = 0.42; s.light_color = Color(1.0, 0.90, 0.76); s.rotation_degrees = Vector3(-72, 24, 0); s.light_energy *= 1.05

func build() -> void:
	begin()
	var mat_ := Color(0.98, 0.66, 0.60); var skirt := Color(0.74, 0.34, 0.28); var black := Color(0.12, 0.10, 0.11)
	both(Vector3(0, FLOOR / 2 - 0.02, 0), Vector3(H * 2, -FLOOR - 0.04, H * 2), skirt); b.box(Vector3(0, -0.03, 0), Vector3(H * 2 + 0.1, 0.10, H * 2 + 0.1), mat_); hard(Vector3(0, -0.10, 0), Vector3(H * 2 + 0.1, 0.20, H * 2 + 0.1))
	# a darker band, a ring of stars, and a paw in the middle
	for s: float in [-1.0, 1.0]: b.box(Vector3(0, 0.021, s * (H - 0.45)), Vector3(H * 2 - 0.5, 0.004, 0.07), mat_.darkened(0.25)); b.box(Vector3(s * (H - 0.45), 0.021, 0), Vector3(0.07, 0.004, H * 2 - 0.5), mat_.darkened(0.25))
	var ink := Color(0.26, 0.13, 0.11)
	for i in 16:
		var c := Basis(Vector3.UP, TAU * i / 16) * Vector3(0, 0.026, 1.75)
		for k in 5: var a := TAU * k / 5 + PI; var p := c + Vector3(sin(a), 0, cos(a)) * 0.17; var l := c + Vector3(sin(a - 0.628), 0, cos(a - 0.628)) * 0.07; var r := c + Vector3(sin(a + 0.628), 0, cos(a + 0.628)) * 0.07; b.quad(c, l, p, r, ink, Vector3.UP)
	for p in [[0.0, 0.28, 0.46, 0.36], [-0.56, -0.16, 0.17, 0.22], [-0.20, -0.46, 0.17, 0.24], [0.20, -0.46, 0.17, 0.24], [0.56, -0.16, 0.17, 0.22]]:
		for i in 20: var a := TAU * i / 20; var a2 := TAU * (i + 1) / 20; var c := Vector3(p[0], 0.026, p[1]); b.quad(c, c + Vector3(cos(a) * p[2], 0, sin(a) * p[3]), c + Vector3(cos(a2) * p[2], 0, sin(a2) * p[3]), c, ink, Vector3.UP)
	# posts with pads
	for sx: float in [-1.0, 1.0]: for sz: float in [-1.0, 1.0]:
		var p := Vector3(sx * (H + 0.16), 0, sz * (H + 0.16)); b.can(p + Vector3.UP * 0.17, 0.10, 2.5, black, Basis(), 12); b.can(p + Vector3.UP * -0.55, 0.15, 1.0, black.lightened(0.05), Basis(), 12); hard(p + Vector3.UP * 0.17, Vector3(0.18, 2.5, 0.18))
		for y: float in HIGH: var q := Vector3(sx * (IN - 0.02), y, sz * (IN - 0.02)); b.line(p + Vector3.UP * (y + 0.05), q, 0.05, black); b.can(q, 0.10, 0.24, Color(0.34, 0.33, 0.33), Basis(), 10)
	await breathe()
	hall(black); show_(self, b); await breathe()
	# the ropes: four times three long bars on springs, drawn as a line that bends where somebody leans in
	for k in 4:
		var out_ := Basis(Vector3.UP, PI / 2 * k) * Vector3.BACK; var along := Vector3(out_.z, 0, -out_.x)
		for y: float in HIGH:
			var r := RigidBody3D.new(); r.mass = 9.0; r.gravity_scale = 0.0; r.can_sleep = false; r.collision_layer = 1 | 8; r.collision_mask = 4; r.physics_material_override = fric(0.5); r.set_meta("soft", true)
			r.linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE; r.linear_damp = 0.0; r.lock_rotation = true
			var cs := CollisionShape3D.new(); var s := CapsuleShape3D.new(); s.radius = THICK + 0.01; s.height = IN * 2 - 0.25; cs.shape = s; cs.basis = Basis(out_, PI / 2); r.add_child(cs); r.position = out_ * IN + Vector3.UP * y; add_child(r); ropes.append([r, r.position, out_, along, Vector2.ZERO])
	lines.transform_format = MultiMesh.TRANSFORM_3D; var c := CylinderMesh.new(); c.top_radius = THICK; c.bottom_radius = THICK; c.height = 1.0; c.radial_segments = 8; c.rings = 0; lines.mesh = c; lines.instance_count = ropes.size() * 3
	var mi := MultiMeshInstance3D.new(); mi.multimesh = lines; mi.material_override = mat(Color(0.50, 0.22, 0.19), 0.0, 0.5); mi.extra_cull_margin = 20.0; mi.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; mi.add_to_group("moves"); add_child(mi); draw_ropes()

# the hall: rows of red seats in the dark, stairs, railings, a bright way in
func hall(black: Color) -> void:
	var dim := func(c: Color, p: Vector3) -> Color: return c.darkened(clampf(inverse_lerp(5.0, 15.0, Vector2(p.x, p.z).length()), 0.0, 0.88))
	hard(Vector3(0, FLOOR - 0.5, 0), Vector3(40, 1, 40)); var floor_ := Color(0.88, 0.83, 0.75)
	for ix in range(-13, 13): for iz in range(-13, 9):
		var p := Vector3(ix + 0.5, FLOOR, iz + 0.5); var f := func(x: int, z: int) -> Color: return dim.call(floor_, Vector3(x, 0, z))
		b.st.set_normal(Vector3.UP)
		for v: Vector2i in [Vector2i(ix, iz), Vector2i(ix + 1, iz), Vector2i(ix + 1, iz + 1), Vector2i(ix, iz), Vector2i(ix + 1, iz + 1), Vector2i(ix, iz + 1)]: b.st.set_color((f.call(v.x, v.y) as Color).srgb_to_linear()); b.st.add_vertex(Vector3(v.x, p.y, v.y))
	var seat := Color(0.86, 0.30, 0.26)
	for side in 3:      # left, right, behind
		var turn_ := Basis(Vector3.UP, [PI / 2, -PI / 2, 0.0][side])
		for row in 5:
			var z := -8.0 - row * 1.15; var y := FLOOR + 0.30 + row * 0.48; var m := turn_ * Vector3(0, (y + FLOOR) / 2 - 0.2, z); var shade: Color = dim.call(Color(0.46, 0.41, 0.37), m * 0.95)
			if side == 2: for s: float in [-1.0, 1.0]: b.box(m + Vector3(s * 7.7, 0, 0), Vector3(10.6, y - FLOOR + 0.4, 1.15), shade)
			else: b.box(m, Vector3(26, y - FLOOR + 0.4, 1.15), shade, turn_)
			for i in range(-9, 10):
				var x := i * 0.92; if absf(x) < (2.5 if side == 2 else 0.0) or i in [-5, 5]: continue
				var p := turn_ * Vector3(x, y, z); var c: Color = dim.call(seat, p * 0.86); b.box(p + Vector3.UP * 0.30, Vector3(0.62, 0.12, 0.55), c, turn_); b.box(p + turn_ * Vector3(0, 0.66, -0.26), Vector3(0.64, 0.72, 0.12), c.lightened(0.04), turn_ * Basis(Vector3.RIGHT, -0.15)); b.box(p + Vector3.UP * 0.12, Vector3(0.14, 0.3, 0.2), c.darkened(0.6), turn_)
			for i: float in [-5.0, 5.0]: for k in 2: var p := turn_ * Vector3(i * 0.92, y - 0.24 + k * 0.24, z + 0.38 - k * 0.5); b.box(p, Vector3(0.9, 0.24, 0.55), dim.call(Color(0.72, 0.66, 0.56), p), turn_)
		# railings in front of the first row
		for i in range(-3, 4):
			if side == 2 and absi(i) < 2: continue
			var p := turn_ * Vector3(i * 2.0, FLOOR, -6.5); var c: Color = dim.call(Color(0.26, 0.25, 0.26), p); var a := turn_ * Vector3(0.86, 0, 0)
			b.line(p - a + Vector3.UP * 0.95, p + a + Vector3.UP * 0.95, 0.06, c); b.line(p - a + Vector3.UP * 0.22, p + a + Vector3.UP * 0.22, 0.05, c)
			for k in 8: b.line(p - a + a * k / 3.5 + Vector3.UP * 0.22, p - a + a * k / 3.5 + Vector3.UP * 0.95, 0.03, c)
			for s: float in [-1.0, 1.0]: b.line(p + a * s, p + a * s + Vector3.UP * 0.97, 0.06, c); b.line(p + a * s + turn_ * Vector3(0, 0.03, -0.3), p + a * s + turn_ * Vector3(0, 0.03, 0.3), 0.06, c)
		hard(turn_ * Vector3(0, FLOOR + 2.0, -7.4), Vector3(26, 6, 0.6), turn_)
	# the way in, lit
	var glow := Color(1.0, 0.95, 0.80); b.box(Vector3(0, FLOOR + 0.02, -10.4), Vector3(4.2, 0.04, 7.0), Color(0.98, 0.90, 0.74))
	for s: float in [-1.0, 1.0]: b.box(Vector3(s * 2.25, FLOOR + 1.1, -10.6), Vector3(0.24, 2.4, 6.4), Color(0.66, 0.59, 0.48)); for i in 3: b.box(Vector3(s * 1.5, FLOOR + 0.06, -8.6 - i * 1.7), Vector3(0.5, 0.05, 0.5), glow)
	b.box(Vector3(0, FLOOR + 1.7, -13.9), Vector3(4.4, 3.6, 0.2), glow); b.box(Vector3(0, FLOOR + 3.6, -13.7), Vector3(5.4, 0.4, 0.5), black)
	# lattice towers for the lights
	for s: float in [-1.0, 1.0]: for z: float in [-6.9, 5.4]:
		var at := Vector3(s * (4.9 if z < 0 else 7.6), FLOOR, z); var w := 0.26
		for x: float in [-w, w]: for zz: float in [-w, w]: b.line(at + Vector3(x, 0, zz), at + Vector3(x, 9, zz), 0.06, black)
		for i in 12: b.line(at + Vector3(-w, i * 0.75, w), at + Vector3(w, (i + 1) * 0.75, w), 0.045, black); b.line(at + Vector3(s * -w, i * 0.75, w), at + Vector3(s * -w, (i + 1) * 0.75, -w), 0.045, black)
	hard(Vector3(0, FLOOR + 2, 7.6), Vector3(26, 6, 0.4))

func safe(_c: RagCat, p: Vector3) -> bool: return absf(p.x) < IN - 0.25 and absf(p.z) < IN - 0.25
func out(c: RagCat) -> bool: return lost(c.com) or (absf(c.com.x) > H - 0.2 or absf(c.com.z) > H - 0.2) and low(c) < FLOOR + 0.20
func way_up(c: RagCat) -> Vector3: return -c.flat(c.com).normalized() if absf(c.com.x) > IN + 0.1 or absf(c.com.z) > IN + 0.1 else Vector3.ZERO
func thrown() -> String: return "You touched the floor"
func reset() -> void:
	super()
	for r in ropes: r[0].position = r[1]; r[0].linear_velocity = Vector3.ZERO
func _physics_process(_dt: float) -> void:
	for r in ropes:
		var d: Vector3 = r[0].position - r[1]; var x: float = d.length(); if x > 1.1: r[0].position = r[1] + d * (1.1 / x); d = r[0].position - r[1]; x = 1.1
		r[0].apply_central_force(-d * (1300.0 + 5200.0 * x * x) - r[0].linear_velocity * 26.0)
func _process(_dt: float) -> void: if lines.instance_count: draw_ropes()
func draw_ropes() -> void:
	var i := 0; var who := get_tree().get_nodes_in_group("who")
	for r in ropes:
		var at: Vector3 = r[0].get_global_transform_interpolated().origin if r[0].is_inside_tree() else r[1]; var d: Vector3 = at - r[1]; var span := Vector2(99, -99)
		if d.length() > 0.012:
			for c: RagCat in who:
				if c.puppet or not c.visible or (c.com - at).dot(r[2]) > 1.3 or (c.com - at).dot(r[2]) < -1.3: continue
				for n in c.order:
					var p: Vector3 = c.bones[n].global_position - at; var s: float = p.dot(r[3]); if (p - r[3] * s).length() < 0.30: span.x = minf(span.x, s); span.y = maxf(span.y, s)
		if span.x > span.y: span = r[4]
		else: r[4] = span
		var e := IN - 0.1; var a: Vector3 = r[1] - r[3] * e; var z: Vector3 = r[1] + r[3] * e; var p1: Vector3 = at + r[3] * clampf(span.x - 0.12, -e + 0.1, e - 0.1); var p2: Vector3 = at + r[3] * clampf(span.y + 0.12, -e + 0.12, e - 0.05)
		for l in [[a, p1], [p1, p2], [p2, z]]:
			var v: Vector3 = l[1] - l[0]; lines.set_instance_transform(i, Transform3D(Basis(Quaternion(Vector3.UP, v.normalized())).scaled_local(Vector3(1, v.length() + 0.02, 1)), (l[0] + l[1]) / 2)); i += 1
