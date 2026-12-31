# LEVEL 2: the old garden in the sky. A button, a block for a plate, two ropes, and one last door.
class_name OakRoom
extends LabRoom

const STONE := Color(0.76, 0.69, 0.57)
const TRIM := Color(0.55, 0.49, 0.41)
const WOOD := Color(0.62, 0.42, 0.26)
const TEAL := Color(0.22, 0.62, 0.68)
var kit := Field.new()        # only its materials and leaves
var tufts: Array = []
var press: Gadgets.Press
var plates: Array[Gadgets.Plate] = []
var doors: Array[Gadgets.Door] = []
var goal := Area3D.new()
var clock := 0.0
var done := false
var fresh := 0.0              # just started again: he may still be counted at the goal
var ropes: Array = []
# where he comes back to: [from this z on, place]
const SPOTS := [[99.0, Vector3(0, 0, 3)], [-8.2, Vector3(0, 0, -8.9)], [-20.3, Vector3(0, 0, -21.0)], [-33.6, Vector3(0, -0.6, -34.6)], [-46.6, Vector3(0, 0.6, -47.8)]]
const HINTS := ["Push the red button with your hand", "The plate needs something heavy on it", "Jump, grab the rope, swing across", "One more rope, then pull yourself up", "Two plates, two blocks"]
var reached := 0

func _init() -> void:
	webs = false; soft = true; fall_y = -9.0; start = SPOTS[0][1]; drop = Vector3(0, 13.0, 3); sky = [Color(0.22, 0.50, 0.80), Color(0.78, 0.90, 0.95), Color(0.88, 0.93, 0.96)]
	title = "The Sky Garden"

func spot() -> Vector3: return SPOTS[reached][1]

func thrown() -> String: return "Try again"
func click(at: Vector3) -> void: noise.emit(at, 0.9, "grab")
func slide(at: Vector3) -> void: noise.emit(at, 0.5, "swing")

func stone() -> void:
	shader = Warm.code("""shader_type spatial;
uniform vec4 tint : source_color = vec4(1.0); uniform float grid = 1.0; uniform float rough = 0.9;
varying vec3 wp; varying vec3 wn;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void vertex(){ wp = (MODEL_MATRIX * vec4(VERTEX,1.0)).xyz; wn = normalize((MODEL_MATRIX * vec4(NORMAL,0.0)).xyz); }
void fragment(){ vec3 a = abs(wn); bool flat_ = a.y > 0.6; vec2 p = flat_ ? wp.xz : (a.x > a.z ? wp.zy : wp.xy); vec2 s = flat_ ? vec2(1.2, 1.2) : vec2(1.0, 0.5);
vec2 q = p / s; q.x += flat_ ? 0.0 : 0.5 * mod(floor(q.y), 2.0); vec2 c = floor(q); vec2 e = (0.5 - abs(fract(q) - 0.5)) * s; vec2 w = fwidth(p) * 1.2; float d = min(smoothstep(0.004, 0.018 + w.x, e.x), smoothstep(0.004, 0.018 + w.y, e.y)); float far = clamp(1.0 - max(w.x, w.y) * 6.0, 0.0, 1.0);
ALBEDO = tint.rgb * mix(1.0, mix(0.66, 0.93 + 0.13 * h(c), d), grid * far) * (0.94 + 0.10 * n(p * 5.0)); ROUGHNESS = rough; SPECULAR = 0.2; }""")

func wall(at: Vector3, size: Vector3, green := true) -> void:
	fixed("box", at, size, STONE)
	var top := at.y + size.y / 2
	fixed("box", Vector3(at.x, top + 0.06, at.z), Vector3(size.x + 0.14, 0.14, size.z + 0.14), TRIM, Vector3.ZERO, 1.0, 0.0)
	if green: turf(Vector3(at.x, top + 0.12, at.z), size.x, size.z, 26.0)

# grass on a flat piece
func turf(at: Vector3, x: float, z: float, thick: float) -> void:
	for i in int(x * z * thick): tufts.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * rng.randf_range(0.6, 1.15)), at + Vector3(rng.randf_range(-x, x) / 2, 0, rng.randf_range(-z, z) / 2)))
var rng := RandomNumberGenerator.new()

# a slab of the garden, hanging in the sky: stone on top, rock under it
func island(z1: float, z2: float, y: float, half: float) -> void:
	var mid := (z1 + z2) / 2; var long := absf(z1 - z2)
	fixed("box", Vector3(0, y - 0.5, mid), Vector3(half * 2, 1.0, long), STONE)
	var rock := Shapes.flat(Color(0.55, 0.50, 0.46), 0.95)
	var p := [Vector2(0.0, -1.0), Vector2(0.16, -0.86), Vector2(0.34, -0.60), Vector2(0.62, -0.34), Vector2(0.88, -0.12), Vector2(1.0, 0.0)]
	Shapes.put(self, Shapes.lathe(p, 9), rock, Vector3(0, y - 0.9, mid), Vector3(0, 20, 0), Vector3(half * 1.12, 6.5, long * 0.56))

# a wall across with a doorway in the middle
func gate(z: float, y: float, half: float, high := 4.6) -> Gadgets.Door:
	var side := half - 0.95
	for s: float in [-1.0, 1.0]: wall(Vector3(s * (0.95 + side / 2), y + high / 2, z), Vector3(side, high, 0.6))
	fixed("box", Vector3(0, y + 2.5 + (high - 2.5) / 2, z + 0.21), Vector3(1.94, high - 2.5, 0.18), STONE); fixed("box", Vector3(0, y + 2.5 + (high - 2.5) / 2, z - 0.21), Vector3(1.94, high - 2.5, 0.18), STONE)
	fixed("box", Vector3(0, y + high + 0.06, z), Vector3(2.0, 0.14, 0.74), TRIM, Vector3.ZERO, 1.0, 0.0)
	for s: float in [-1.0, 1.0]: Shapes.put(self, Shapes.box(0.14, 2.56, 0.74, 0.03), Shapes.flat(TRIM), Vector3(s * 0.99, y + 1.28, z))
	Shapes.put(self, Shapes.box(2.12, 0.16, 0.74, 0.03), Shapes.flat(TRIM), Vector3(0, y + 2.58, z))
	var d := Gadgets.Door.new(); d.room = self; d.position = Vector3(0, y + 1.25, z); add_child(d); doors.append(d)
	for i in 5: Shapes.put(d, Shapes.box(0.352, 2.49, 0.15, 0.03), Shapes.flat(WOOD.lightened(0.05 * (i % 2)), 0.8), Vector3(-0.72 + 0.36 * i, 0, 0))
	for q: float in [-0.75, 0.75]: Shapes.put(d, Shapes.box(1.8, 0.16, 0.20, 0.02), Shapes.flat(Color(0.28, 0.31, 0.38), 0.5), Vector3(0, q, 0))
	return d

func plate(at: Vector3) -> Gadgets.Plate:
	var p := Gadgets.Plate.new(); p.room = self; p.position = at; add_child(p); plates.append(p); return p

func block(at: Vector3) -> RigidBody3D:
	var b := loose("box", at + Vector3.UP * 0.36, Vector3.ONE * 0.72, 18, Color(0.93, 0.70, 0.34), 0.5)
	var m := Shapes.flat(Color(0.62, 0.42, 0.20), 0.8)
	for i in 12:
		var ax := i / 4; var s := Vector3(0.09, 0.09, 0.09); s[ax] = 0.745; var o := Vector3.ZERO; o[(ax + 1) % 3] = 0.33 * (1 if i % 2 else -1); o[(ax + 2) % 3] = 0.33 * (1 if i % 4 > 1 else -1)
		Shapes.put(b, Shapes.box(s.x, s.y, s.z, 0.02), m, o)
	return b

func rope(z: float, top: float, low: float) -> void:
	for s: float in [-1.0, 1.0]: fixed("box", Vector3(s * 3.4, top / 2 - 8.0, z), Vector3(0.42, top + 16.3, 0.42), STONE, Vector3.ZERO, 1.0, 1.0); fixed("box", Vector3(s * 3.4, top + 0.2, z), Vector3(0.62, 0.20, 0.62), TRIM, Vector3.ZERO, 1.0, 0.0)
	var beam := fixed("box", Vector3(0, top + 0.02, z), Vector3(7.0, 0.26, 0.26), WOOD, Vector3.ZERO, 1.0, 0.0)
	var n := roundi((top - low) / 0.42)
	var knot := chain(Vector3(0, top - 0.1, z), n, 0.42, 0.045, 0.6, beam, Color(0.84, 0.68, 0.44)); part(knot, "ball", Vector3(0.13, 0, 0), mat(Color(0.93, 0.42, 0.36)), Vector3(0, -0.22, 0)); ropes.append(knot)

func tree(at: Vector3, k: float) -> void:
	var t := Node3D.new(); t.position = at; t.scale = Vector3.ONE * k; t.rotation.y = at.x + at.z; add_child(t)
	Shapes.put(t, Shapes.tube([Vector3(0, -0.2, 0), Vector3(0.02, 0.9, 0), Vector3(-0.05, 1.9, 0.03), Vector3(0.02, 2.6, 0)], [0.24, 0.16, 0.13, 0.07], 12, 0.06), kit.bark())
	var tips := []
	for i in 9: tips.append(Vector3(sin(i * 2.4) * 0.85, 2.3 + 0.9 * fmod(i * 0.61, 1.0), cos(i * 2.4) * 0.85))
	kit.crown(t, tips, Vector3(0, 2.6, 0), 190, 0.85, 4)

func build() -> void:
	stone(); rng.seed = 4
	# --- 1. the button
	island(7.6, -7.3, 0.0, 5.6)
	for s: float in [-1.0, 1.0]: wall(Vector3(s * 5.3, 2.3, 0), Vector3(0.6, 4.6, 14.6))
	wall(Vector3(0, 2.3, 7.3), Vector3(10.0, 4.6, 0.6)); gate(-7.3, 0.0, 5.0)
	press = Gadgets.Press.new(); press.room = self; press.position = Vector3(1.75, 0.95, -7.0); add_child(press); press.pressed.connect(func(): doors[0].open = true)
	await breathe()
	for p in [Vector3(-3.7, 0, -5.4), Vector3(3.9, 0, 5.6)]: bed(p, 1.7); tree(p + Vector3.UP * 0.45, 1.0); await breathe()
	bed(Vector3(-3.9, 0, 5.6), 1.7)
	# --- 2. the block and the plate
	island(-7.7, -19.6, 0.0, 5.6)
	for s: float in [-1.0, 1.0]: wall(Vector3(s * 5.3, 2.3, -13.45), Vector3(0.6, 4.6, 11.7))
	gate(-19.3, 0.0, 5.0); await breathe()
	plate(Vector3(-2.7, 0.0, -15.6)); block(Vector3(2.9, 0, -11.4)); bed(Vector3(3.9, 0, -17.6), 1.7); tree(Vector3(3.9, 0.45, -17.6), 0.9); bed(Vector3(-3.9, 0, -9.0), 1.7)
	await breathe()
	# --- 3. the ropes
	island(-19.6, -24.0, 0.0, 3.4); rope(-28.3, 8.6, 1.15); await breathe()
	island(-32.9, -37.0, -0.6, 3.4); bed(Vector3(-2.6, -0.6, -36.0), 1.3); tree(Vector3(-2.6, -0.15, -36.0), 0.8); rope(-40.8, 8.0, 0.75); await breathe()
	# --- 4. two plates, and the last door
	island(-44.8, -59.0, 0.6, 5.6)
	for s: float in [-1.0, 1.0]: wall(Vector3(s * 5.3, 2.9, -53.1), Vector3(0.6, 4.6, 11.3))
	gate(-58.7, 0.6, 5.0); await breathe()
	plate(Vector3(-2.6, 0.6, -55.6)); plate(Vector3(2.6, 0.6, -55.6)); block(Vector3(-3.3, 0.6, -50.2))
	fixed("box", Vector3(3.55, 0.6 + 0.75, -50.2), Vector3(2.9, 1.5, 2.9), STONE); turf(Vector3(4.6, 2.1, -50.2), 0.6, 2.8, 26.0); block(Vector3(3.3, 2.1, -50.2)); await breathe()
	# --- the end: a round lawn with a tree, and light behind the door
	fixed("can", Vector3(0, 0.1, -63.4), Vector3(4.6, 1.0, 0), Color(0.36, 0.58, 0.24), Vector3.ZERO, 1.0, 0.0)
	Shapes.put(self, Shapes.lathe([Vector2(0.0, -1.0), Vector2(0.2, -0.8), Vector2(0.5, -0.4), Vector2(0.9, -0.08), Vector2(1.0, 0.0)], 11), Shapes.flat(Color(0.55, 0.50, 0.46), 0.95), Vector3(0, -0.35, -63.4), Vector3.ZERO, Vector3(4.6, 5.0, 4.6))
	for i in 700: var a := rng.randf() * TAU; var r := sqrt(rng.randf()) * 4.5; if absf(cos(a) * r) > 0.8 or sin(a) * r < 0.0: tufts.append(Transform3D(Basis(Vector3.UP, a * 5.0).scaled(Vector3.ONE * rng.randf_range(0.7, 1.2)), Vector3(cos(a) * r, 0.6, -63.4 + sin(a) * r)))
	fixed("box", Vector3(0, 0.58, -60.2), Vector3(1.6, 0.06, 2.4), TRIM, Vector3.ZERO, 1.0, 0.0); tree(Vector3(-2.2, 0.6, -65.4), 1.3); tree(Vector3(2.7, 0.6, -64.6), 0.9)
	await breathe()
	goal.collision_layer = 0; goal.collision_mask = RagCat.BALL; goal.monitorable = false; var gs := CollisionShape3D.new(); var gb := BoxShape3D.new(); gb.size = Vector3(4, 2, 3); gs.shape = gb; goal.position = Vector3(0, 1.6, -61.6); goal.add_child(gs); add_child(goal)
	# --- far around: smaller islands and clouds
	for p in [[-19, -4, -14, 3.0], [22, 2, -30, 3.6], [-24, 3, -47, 3.4], [20, -5, -62, 3.0], [17, 4, 4, 2.6], [-15, 1, 14, 2.4]]:
		var at := Vector3(p[0], p[1], p[2]); var r: float = p[3]
		Shapes.put(self, Shapes.lathe([Vector2(0.0, -1.25), Vector2(0.2, -0.95), Vector2(0.45, -0.5), Vector2(0.85, -0.12), Vector2(1.0, 0.0)], 10), Shapes.flat(Color(0.55, 0.50, 0.46), 0.95), at, Vector3.ZERO, Vector3.ONE * r); Shapes.put(self, Shapes.lathe([Vector2(1.0, -0.02), Vector2(1.03, 0.03), Vector2(0.8, 0.09), Vector2(0, 0.13)], 26), Shapes.flat(Color(0.33, 0.55, 0.22), 0.95), at, Vector3.ZERO, Vector3.ONE * r); tree(at + Vector3(0.3, 0.12 * r, 0), r * 0.42)
	await breathe(); clouds()
	kit.many(self, Field.tuft(6, 0.155, 0.075, 0.0085, 1), kit.blade_mat(), tufts, false)

# a raised bed of flowers and grass
func bed(at: Vector3, w: float) -> void:
	fixed("box", at + Vector3.UP * 0.22, Vector3(w, 0.44, w), TRIM, Vector3.ZERO, 1.0, 0.0); turf(at + Vector3.UP * 0.43, w - 0.2, w - 0.2, 60.0)
	var l := []
	for i in 9: l.append(Transform3D(Basis(Vector3.UP, i * 1.7).scaled(Vector3.ONE * 1.2), at + Vector3(rng.randf_range(-0.4, 0.4) * w, 0.45, rng.randf_range(-0.4, 0.4) * w)))
	kit.many(self, kit.flower([Color(0.97, 0.97, 0.94), Color(0.99, 0.80, 0.25), Color(0.90, 0.52, 0.70)][int(absf(at.z)) % 3], 6), null, l, false)

func clouds() -> void:
	var l := []
	for i in 34:
		var a := rng.randf() * TAU; var r := rng.randf_range(45.0, 120.0); var at := Vector3(cos(a) * r, rng.randf_range(-34.0, -14.0), -28.0 + sin(a) * r); var k := rng.randf_range(3.0, 7.5)
		for j in 6: l.append(Transform3D(Basis.from_scale(Vector3(1.0, 0.62, 1.0) * k * rng.randf_range(0.5, 1.0)), at + Vector3(rng.randf_range(-1.5, 1.5) * k, rng.randf_range(-0.15, 0.35) * k, rng.randf_range(-0.7, 0.7) * k)))
	var m := Shapes.flat(Color(1, 1, 1), 1.0); m.emission_enabled = true; m.emission = Color(0.32, 0.36, 0.42); m.cull_mode = BaseMaterial3D.CULL_BACK
	kit.many(self, Shapes.ball(1.0, 16), m, l, false)

func _exit_tree() -> void: kit.free()

# the walls keep nobody's block: one that is gone comes back
func _physics_process(dt: float) -> void:
	if doors.size() < 3 or not goal.is_inside_tree(): return
	if not done: clock += dt
	fresh -= dt
	doors[1].open = plates[0].on; doors[2].open = plates[1].on and plates[2].on
	if Engine.get_physics_frames() % 30 == 0:
		for s in spawned:
			var b: RigidBody3D = s[0]
			if b.global_position.y < -8.0 and not b.is_in_group("hang"): b.linear_velocity = Vector3.ZERO; b.angular_velocity = Vector3.ZERO; b.transform = s[1]; b.reset_physics_interpolation()
	if not done and fresh <= 0.0 and goal.has_overlapping_bodies(): done = true; won.emit(clock)

# called with where he stands: remembers the furthest place he got to
func track(at: Vector3, stands: bool) -> void:
	var r := reached
	for i in SPOTS.size(): if i > reached and at.z < SPOTS[i][0] and stands: r = i
	if r != reached: reached = r; hint.emit(HINTS[r])

func reset() -> void:
	super(); reached = 0; clock = 0.0; done = false; fresh = 0.5; press.back(); doors[0].open = false
