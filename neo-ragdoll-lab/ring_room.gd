# FIGHT STAGE: a round steel deck high above a building site, and a wrecking ball that keeps swinging across it.
# The line it swings along turns slowly, so no place stays safe.
class_name RingRoom
extends LabRoom
const R := 5.6
const LONG := 7.4             # from the hook to the middle of the ball
const BALL := 0.62
const HOOK := Vector3(0, 8.45, 0)
var ball := RigidBody3D.new()
var rope := Node3D.new()
var t := 0.0
var held := true              # hangs to the side until the round starts
var dir := 0.0

func _init() -> void:
	webs = false; soft = true; fall_y = -7.0; title = "The Wrecking Ring"; start = Vector3(0, 0, 3)
	sky = [Color(0.34, 0.52, 0.74), Color(0.96, 0.83, 0.66), Color(0.80, 0.68, 0.58)]
	corners = [Vector3(0, 0, 3), Vector3(0, 0, -3), Vector3(-3.6, 0, 0.6), Vector3(3.6, 0, -0.6)]; middle = Vector3.ZERO; view = Vector3(0, 8.4, 13.6)
func light_up(e: Environment, s: DirectionalLight3D) -> void: e.ambient_light_color = Color(0.86, 0.80, 0.84); s.light_color = Color(1.0, 0.88, 0.70); s.rotation_degrees = Vector3(-48, 40, 0)

func build() -> void:
	var steel := Color(0.36, 0.41, 0.49); var dark := Color(0.20, 0.22, 0.27); var yellow := Color(0.98, 0.76, 0.16); var rust := Color(0.72, 0.36, 0.24)
	# the deck: a can that is exactly as round as it looks
	var deck := fixed("can", Vector3(0, -0.25, 0), Vector3(R, 0.5, 0), steel, Vector3.ZERO, 1.0, 1.0); (deck.get_child(0) as MeshInstance3D).mesh.radial_segments = 64
	await breathe()
	for i in 48: var a := TAU * i / 48; part(self, "box", Vector3(0.56, 0.02, 0.36), mat(yellow if i % 2 else dark), Vector3(sin(a) * (R - 0.22), 0.003 + 0.001 * (i % 2), cos(a) * (R - 0.22)), Basis(Vector3.UP, a), false)
	await breathe()
	Shapes.put(self, Shapes.lathe([Vector2(1.1, -14.0), Vector2(1.1, -3.2), Vector2(1.5, -2.6), Vector2(4.6, -0.55), Vector2(R - 0.1, -0.5)], 32), mat(rust))
	# the crane: out of reach of everybody
	var mast := Vector3(-3.4, 0, -11.0); var b := TruckRoom.Brush.new(); var top := HOOK.y + 1.4; var h := 22.0
	for x: float in [-0.6, 0.6]: for z: float in [-0.6, 0.6]: b.box(mast + Vector3(x, top - h / 2, z), Vector3(0.16, h, 0.16), yellow)
	for i in 14:
		var y := top - 0.4 - i * 1.5
		for s: float in [-1.0, 1.0]: b.line(mast + Vector3(-0.6, y, 0.6 * s), mast + Vector3(0.6, y - 1.5, 0.6 * s), 0.08, yellow); b.line(mast + Vector3(0.6 * s, y, 0.6), mast + Vector3(0.6 * s, y - 1.5, -0.6), 0.08, yellow)
	var to := Vector3(HOOK.x, top, HOOK.z); var d := (to - Vector3(mast.x, top, mast.z)).normalized(); var side := Vector3(d.z, 0, -d.x) * 0.5; var from := Vector3(mast.x, top, mast.z) - d * 5.0; var far := to + d * 1.2
	for s: float in [-1.0, 1.0]: b.line(from + side * s, far + side * s, 0.13, yellow)
	b.line(from + Vector3.UP * 0.9, far + Vector3.UP * 0.9, 0.13, yellow); var n := 13
	for i in n: var p := from.lerp(far, i / float(n)); var q := from.lerp(far, (i + 1.0) / n); b.line(p + side, q + Vector3.UP * 0.9, 0.07, yellow); b.line(p - side, q + Vector3.UP * 0.9, 0.07, yellow); b.line(p + side, q - side, 0.06, yellow)
	b.box(from + d * 0.9 + Vector3.DOWN * 0.7, Vector3(1.5, 1.6, 1.5), dark); b.box(mast + Vector3(0.1, top - 1.5, 1.2), Vector3(1.2, 1.5, 1.2), Color(0.90, 0.92, 0.94)); b.box(mast + Vector3(0.1, top - 1.3, 1.82), Vector3(0.9, 0.8, 0.04), Color(0.16, 0.22, 0.30)); b.box(HOOK + Vector3.UP * 0.8, Vector3(0.5, 1.3, 0.5), dark)
	# girders and floors of the unfinished building around it
	var rng := RandomNumberGenerator.new(); rng.seed = 5
	for k in 15:
		var a := TAU * k / 15 + 0.2; var w := 17.0 + rng.randf() * 16.0; var at := Vector3(sin(a) * w, 0, cos(a) * w); if at.z > 6.0: at.y -= 9.0
		var tall := rng.randi_range(2, 5); var sx := rng.randf_range(2.4, 4.0); var c := rust if k % 3 else Color(0.50, 0.40, 0.42)
		for f in tall:
			var y := at.y - 9.0 + f * 3.0; b.box(Vector3(at.x, y, at.z), Vector3(sx * 2 + 0.5, 0.22, sx * 2 + 0.5), Color(0.58, 0.55, 0.55))
			for x: float in [-sx, sx]: for z: float in [-sx, sx]: b.box(Vector3(at.x + x, y + 1.5, at.z + z), Vector3(0.28, 3.0, 0.28), c)
	var land := MeshInstance3D.new(); land.mesh = b.done(); land.material_override = Shapes.flat(Color.WHITE, 0.9); (land.material_override as StandardMaterial3D).vertex_color_use_as_albedo = true; add_child(land)
	await breathe()
	# far below: sand
	part(self, "box", Vector3(260, 0.2, 260), mat(Color(0.62, 0.47, 0.33)), Vector3(0, -14.0, 0), Basis(), false)
	# the ball
	ball.mass = 220.0; ball.gravity_scale = 0.0; ball.can_sleep = false; ball.linear_damp = 0.0; ball.collision_layer = 1 | 8; ball.collision_mask = 4; ball.lock_rotation = true; ball.add_to_group("no_grab"); ball.linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	part(ball, "ball", Vector3(BALL, 0, 0), mat(Color(0.15, 0.17, 0.22), 0.0, 0.35)); part(ball, "can", Vector3(0.16, 0.24, 0), mat(Color(0.15, 0.17, 0.22)), Vector3(0, BALL, 0), Basis(), false); ball.position = ideal(0.0); add_child(ball)
	rope.position = HOOK; rope.add_to_group("moves"); add_child(rope)
	for i in 24: var l := MeshInstance3D.new(); var tm := TorusMesh.new(); tm.inner_radius = 0.065; tm.outer_radius = 0.125; tm.rings = 10; tm.ring_segments = 6; l.mesh = tm; l.material_override = mat(dark); l.scale = Vector3(1.0, 1.0, 1.55); l.basis = Basis(Vector3.UP, PI / 2 * (i % 2)) * Basis(Vector3.RIGHT, PI / 2) * Basis().scaled(Vector3(1, 1, 1.6)); l.position.y = -0.1 - i * (LONG - BALL) / 24.0; rope.add_child(l)
	set_rope()

func along() -> Vector3: return Vector3(cos(dir), 0, sin(dir))
func ideal(s: float) -> Vector3:
	var a := 0.88 * cos(s * sqrt(RagCat.G / LONG) * 0.94); return HOOK + along() * sin(a) * LONG + Vector3.DOWN * cos(a) * LONG
func go() -> void: held = false
func news() -> Array: return [snappedf(t, 0.001), snappedf(dir, 0.001), 1 if held else 0]
func hear(a: Array, late: float) -> void:
	if a.size() < 3: return
	held = int(a[2]) == 1; var now := float(a[0]) + (0.0 if held else late)
	if absf(now - t) > 0.05 or held: t = now
	dir = float(a[1]) + (0.0 if held else late * 0.11)
func reset() -> void: super(); t = 0.0; held = true; dir = randf() * PI; ball.position = ideal(0.0); ball.linear_velocity = Vector3.ZERO; ball.reset_physics_interpolation()
func _physics_process(dt: float) -> void:
	if not ball.is_inside_tree(): return
	if not held: t += dt; dir += dt * 0.11
	ball.linear_velocity = (ideal(t + (0.0 if held else dt)) - ball.position) / dt
func _process(_dt: float) -> void: if rope.is_inside_tree(): set_rope()
func set_rope() -> void:
	var d := (ball.get_global_transform_interpolated().origin if ball.is_inside_tree() else ideal(0.0)) - HOOK; rope.basis = Basis(Quaternion(Vector3.DOWN, d.normalized()))

func flee(c: RagCat) -> Vector3:
	if held: return Vector3.ZERO
	var a := along(); var s := Vector3(a.z, 0, -a.x); var p := Vector3(c.com.x, 0, c.com.z); var off := p.dot(s)
	if absf(off) > 1.25: return Vector3.ZERO
	# will it be here within a second?
	for k in 5:
		var b := ideal(t + 0.2 + k * 0.2); if b.y < 2.4 and absf(b.dot(a) - p.dot(a)) < 1.2: return s * (signf(off) if off != 0.0 else 1.0)
	return Vector3.ZERO
