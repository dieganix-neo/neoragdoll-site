# What every puzzle level has in common: walls, gates, blocks, plates, places he comes back to, and the star at the end.
class_name PuzzleRoom
extends LabRoom

var stone_c := Color(0.76, 0.69, 0.57)
var trim_c := Color(0.55, 0.49, 0.41)
var wood_c := Color(0.62, 0.42, 0.26)
var rock_c := Color(0.55, 0.50, 0.46)
var kit := Field.new()        # only its materials and leaves
var tufts: Array = []
var plates: Array[Gadgets.Plate] = []
var doors: Array[Gadgets.Door] = []
var goal := Area3D.new()
var star: Gadgets.Star
var clock := 0.0
var done := false
var fresh := 0.0              # just started again: he may still be counted at the goal
var ropes: Array = []
# where he comes back to: [from this z on, place], and what to say there
var spots: Array = []
var hints: Array = []
var reached := 0

func _init() -> void: webs = false; soft = true; fall_y = -9.0; drop = Vector3(0, 13.0, 3)
func spot() -> Vector3: return spots[reached][1]
func thrown() -> String: return "Try again"
var part_of: Array = []       # which room each place belongs to, where there are more places than rooms
func status() -> String: var n: int = part_of[-1] if part_of else spots.size(); return "Room %d of %d" % [part_of[reached] if part_of else reached + 1, n]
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
	fixed("box", at, size, stone_c)
	var top := at.y + size.y / 2
	fixed("box", Vector3(at.x, top + 0.06, at.z), Vector3(size.x + 0.14, 0.14, size.z + 0.14), trim_c, Vector3.ZERO, 1.0, 0.0)
	if green: turf(Vector3(at.x, top + 0.12, at.z), size.x, size.z, 26.0)

# grass on a flat piece
func turf(at: Vector3, x: float, z: float, thick: float) -> void:
	for i in int(x * z * thick): tufts.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * rng.randf_range(0.6, 1.15)), at + Vector3(rng.randf_range(-x, x) / 2, 0, rng.randf_range(-z, z) / 2)))
var rng := RandomNumberGenerator.new()
# all of the grass, in strips across the level, so that the far ones need not be drawn
func grow() -> void:
	var by := {}
	for t: Transform3D in tufts: var k := floori(t.origin.z / 18.0); if not by.has(k): by[k] = []
	for t: Transform3D in tufts: by[floori(t.origin.z / 18.0)].append(t)
	var blade := Field.tuft(6, 0.155, 0.075, 0.0085, 1)
	for k in by: var mi := kit.many(self, blade, kit.blade_mat(), by[k], false); mi.set_meta("z", k * 18.0 + 9.0)

# a slab of the garden, hanging in the sky: stone on top, rock under it
func island(z1: float, z2: float, y: float, half: float) -> void:
	var mid := (z1 + z2) / 2; var long := absf(z1 - z2)
	fixed("box", Vector3(0, y - 0.5, mid), Vector3(half * 2, 1.0, long), stone_c)
	var rock := Shapes.flat(rock_c, 0.95)
	var p := [Vector2(0.0, -1.0), Vector2(0.16, -0.86), Vector2(0.34, -0.60), Vector2(0.62, -0.34), Vector2(0.88, -0.12), Vector2(1.0, 0.0)]
	Shapes.put(self, Shapes.lathe(p, 9), rock, Vector3(0, y - 0.9, mid), Vector3(0, 20, 0), Vector3(half * 1.12, 6.5, long * 0.56))

# a wall across with a doorway in the middle
func gate(z: float, y: float, half: float, high := 4.6) -> Gadgets.Door:
	var side := half - 0.95
	for s: float in [-1.0, 1.0]: wall(Vector3(s * (0.95 + side / 2), y + high / 2, z), Vector3(side, high, 0.6))
	fixed("box", Vector3(0, y + 2.5 + (high - 2.5) / 2, z + 0.21), Vector3(1.94, high - 2.5, 0.18), stone_c); fixed("box", Vector3(0, y + 2.5 + (high - 2.5) / 2, z - 0.21), Vector3(1.94, high - 2.5, 0.18), stone_c)
	fixed("box", Vector3(0, y + high + 0.06, z), Vector3(2.0, 0.14, 0.74), trim_c, Vector3.ZERO, 1.0, 0.0)
	for s: float in [-1.0, 1.0]: Shapes.put(self, Shapes.box(0.14, 2.56, 0.74, 0.03), Shapes.flat(trim_c), Vector3(s * 0.99, y + 1.28, z))
	Shapes.put(self, Shapes.box(2.12, 0.16, 0.74, 0.03), Shapes.flat(trim_c), Vector3(0, y + 2.58, z))
	var d := Gadgets.Door.new(); d.room = self; d.position = Vector3(0, y + 1.25, z); add_child(d); doors.append(d)
	# a light over every door: orange while it is shut, green when it is open, like the plates
	d.sign_ = Shapes.flat(Gadgets.WAIT, 0.4); d.sign_.emission_enabled = true; d.sign_.emission = Gadgets.WAIT; d.sign_.emission_energy_multiplier = 0.6
	var l := Shapes.put(self, Shapes.box(0.90, 0.16, 0.90, 0.04), d.sign_, Vector3(0, y + 2.84, z)); l.add_to_group("moves"); l.set_meta("z", z); l.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for i in 5: Shapes.put(d, Shapes.box(0.352, 2.49, 0.15, 0.03), Shapes.flat(wood_c.lightened(0.05 * (i % 2)), 0.8), Vector3(-0.72 + 0.36 * i, 0, 0))
	for q: float in [-0.75, 0.75]: Shapes.put(d, Shapes.box(1.8, 0.16, 0.20, 0.02), Shapes.flat(Color(0.28, 0.31, 0.38), 0.5), Vector3(0, q, 0))
	return d

# a door without the wall around it
func small_door(at: Vector3, yaw := 0.0) -> Gadgets.Door:
	var d := Gadgets.Door.new(); d.room = self; d.position = at + Vector3.UP * 1.25; d.rotation.y = yaw; add_child(d)
	for i in 5: Shapes.put(d, Shapes.box(0.352, 2.49, 0.15, 0.03), Shapes.flat(wood_c.lightened(0.05 * (i % 2)), 0.8), Vector3(-0.72 + 0.36 * i, 0, 0))
	return d

func plate(at: Vector3, wide := 1.5, exact := 0.0) -> Gadgets.Plate:
	var p := Gadgets.Plate.new(); p.room = self; p.position = at; p.wide = wide; p.exact = exact; add_child(p); plates.append(p); return p

func button(at: Vector3, c := Color(0.95, 0.30, 0.26), secs := 0.0) -> Gadgets.Press:
	var p := Gadgets.Press.new(); p.room = self; p.own = c if secs == 0.0 else Gadgets.SHORT; p.secs = secs; p.careful = secs > 0.0; p.position = at; add_child(p); buttons.append(p); return p
var buttons: Array[Gadgets.Press] = []
var echoes: Array = []        # (only The Echo has them)

# a block with its weight on it
func weight(at: Vector3, kg: int, c: Color) -> RigidBody3D:
	var s := 0.44 + kg * 0.009; var b := loose("box", at + Vector3.UP * s / 2, Vector3.ONE * s, kg, c, 0.5)
	for i in 4: tag(b, "%d" % kg, Basis(Vector3.UP, PI / 2 * i) * Vector3(0, 0, s / 2 + 0.004), Vector3(0, 90 * i, 0), 0.0036)
	tag(b, "%d" % kg, Vector3(0, s / 2 + 0.004, 0), Vector3(-90, 0, 0), 0.0036); return b

# a room: floor, two side walls, and a gate at the far end
func hall(z1: float, z2: float, y: float, half := 5.0, high := 4.6, green := true) -> Gadgets.Door:
	island(z1, z2, y, half + 0.6); var mid := (z1 + z2) / 2
	for s: float in [-1.0, 1.0]: wall(Vector3(s * (half + 0.3), y + high / 2, mid), Vector3(0.6, high, absf(z1 - z2)), green)
	return gate(z2 + 0.3, y, half, high)

func block(at: Vector3, w := 0.72) -> RigidBody3D:
	var b := loose("box", at + Vector3.UP * w / 2, Vector3.ONE * w, 18, Color(0.93, 0.70, 0.34), 0.5)
	var m := Shapes.flat(Color(0.62, 0.42, 0.20), 0.8); var off := w / 2 - 0.03
	for i in 12:
		var ax := i / 4; var s := Vector3(0.09, 0.09, 0.09); s[ax] = w + 0.025; var o := Vector3.ZERO; o[(ax + 1) % 3] = off * (1 if i % 2 else -1); o[(ax + 2) % 3] = off * (1 if i % 4 > 1 else -1)
		Shapes.put(b, Shapes.box(s.x, s.y, s.z, 0.02), m, o)
	return b

func rope(z: float, top: float, low: float) -> void:
	for s: float in [-1.0, 1.0]: fixed("box", Vector3(s * 3.4, top / 2 - 8.0, z), Vector3(0.42, top + 16.3, 0.42), stone_c, Vector3.ZERO, 1.0, 1.0); fixed("box", Vector3(s * 3.4, top + 0.2, z), Vector3(0.62, 0.20, 0.62), trim_c, Vector3.ZERO, 1.0, 0.0)
	var beam := fixed("box", Vector3(0, top + 0.02, z), Vector3(7.0, 0.26, 0.26), wood_c, Vector3.ZERO, 1.0, 0.0)
	var n := roundi((top - low) / 0.42)
	var knot := chain(Vector3(0, top - 0.1, z), n, 0.42, 0.045, 0.6, beam, Color(0.84, 0.68, 0.44)); part(knot, "ball", Vector3(0.13, 0, 0), mat(Color(0.93, 0.42, 0.36)), Vector3(0, -0.22, 0)); ropes.append(knot)

func tree(at: Vector3, k: float) -> void:
	var t := Node3D.new(); t.position = at; t.scale = Vector3.ONE * k; t.rotation.y = at.x + at.z; add_child(t)
	Shapes.put(t, Shapes.tube([Vector3(0, -0.2, 0), Vector3(0.02, 0.9, 0), Vector3(-0.05, 1.9, 0.03), Vector3(0.02, 2.6, 0)], [0.24, 0.16, 0.13, 0.07], 12, 0.06), kit.bark())
	var tips := []
	for i in 9: tips.append(Vector3(sin(i * 2.4) * 0.85, 2.3 + 0.9 * fmod(i * 0.61, 1.0), cos(i * 2.4) * 0.85))
	kit.crown(t, tips, Vector3(0, 2.6, 0), 190, 0.85, 4)

# a raised bed of flowers and grass
func bed(at: Vector3, w: float) -> void:
	fixed("box", at + Vector3.UP * 0.22, Vector3(w, 0.44, w), trim_c, Vector3.ZERO, 1.0, 0.0); turf(at + Vector3.UP * 0.43, w - 0.2, w - 0.2, 60.0)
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


# the end: a star over the place he has to reach
func finish_at(at: Vector3, size: Vector3) -> void:
	goal.collision_layer = 0; goal.collision_mask = RagCat.BALL; goal.monitorable = false; var gs := CollisionShape3D.new(); var gb := BoxShape3D.new(); gb.size = size; gs.shape = gb; goal.position = at; goal.add_child(gs); add_child(goal)
	star = Gadgets.Star.new(); star.position = at + Vector3(0, 1.5, -0.6); add_child(star)

func _exit_tree() -> void: kit.free()
func wire() -> void: pass     # what opens what

# a tablet draws only the things of the rooms around him
var sight := 46.0
func near(zs: Array) -> void:
	for k in get_children():
		if k.has_meta("z"): var mid: float = k.get_meta("z"); k.visible = zs.any(func(z): return mid < z + 26.0 and mid > z - sight - 9.0); continue
		if k is RigidBody3D or k is AnimatableBody3D or k is Gadgets.Press or k is Gadgets.Plate or k is Gadgets.Fan or k is Gadgets.Mirror or k is Gadgets.Eye or k is Gadgets.Glass: var at: float = k.global_position.z; k.visible = zs.any(func(z): return at < z + 22.0 and at > z - sight)

# the walls keep nobody's block: one that is gone comes back
func _physics_process(dt: float) -> void:
	if star == null: return
	if not done: clock += dt
	fresh -= dt; wire()
	if Shapes.few and Engine.get_physics_frames() % 30 == 7 and game and game.cat: near(game.players().map(func(c): return c.com.z))
	if Engine.get_physics_frames() % 30 == 0:
		for s in spawned:
			var b: RigidBody3D = s[0]
			if b.global_position.y < fall_y + 1.0 and not b.is_in_group("hang"): b.linear_velocity = Vector3.ZERO; b.angular_velocity = Vector3.ZERO; b.transform = s[1]; b.reset_physics_interpolation()
	if not done and fresh <= 0.0 and goal.get_overlapping_bodies().any(func(b): return not b.has_meta("who") or b.get_meta("who").far == null):
		done = true; star.burst()
		if game and game.link: game.link.tell(["w", snappedf(clock, 0.01)])
		won.emit(clock)

# called with where he stands: remembers the furthest place he got to
func track(at: Vector3, stands: bool) -> void:
	var r := reached
	for i in spots.size(): if i > reached and at.z < spots[i][0] and stands: r = i
	if r != reached: reached = r; hint.emit(hints[r])

func reset() -> void:
	super(); for b in buttons: b.back()
	reached = 0; clock = 0.0; done = false; fresh = 0.5; if star: star.back()
