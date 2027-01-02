# FIGHT STAGE: the flat roof of a tall house in a pink town. A brick hut with a flat top and metal stairs, a glass roof, four big fans.
# A low wall runs all around: you have to be thrown over it.
class_name RoofRoom
extends Stage
const X := 8.0                # half the roof
const Z := 5.6
const TOP := 2.35             # the top of the hut
const WALL := 0.36
var blades: Array = []
var t := 0.0

func _init() -> void:
	webs = false; soft = true; fall_y = -7.0; title = "The Rooftop"; toss = 1.7; start = Vector3(0.4, 0, 0.6);
	sky = [Color(0.96, 0.66, 0.80), Color(1.0, 0.86, 0.90), Color(0.98, 0.76, 0.84)]
	corners = [Vector3(-2.6, 0, 1.2), Vector3(4.4, 0, 1.2), Vector3(0.9, 0, -1.6), Vector3(3.0, 0, 3.9)]; middle = Vector3(0.3, 0, 0.2); view = Vector3(0.3, 10.4, 11.6)
func light_up(e: Environment, s: DirectionalLight3D) -> void:
	s.rotation_degrees = Vector3(-58, 28, 0); s.light_color = Color(1.0, 0.93, 0.86); s.light_energy *= 0.92; e.ambient_light_color = Color(0.96, 0.80, 0.86); e.ambient_light_energy = 0.6
	e.fog_enabled = true; e.fog_mode = Environment.FOG_MODE_DEPTH; e.fog_depth_begin = 20.0; e.fog_depth_end = 90.0; e.fog_density = 0.9; e.fog_light_color = Color(1.0, 0.80, 0.87); e.fog_sky_affect = 0.0

func build() -> void:
	begin()
	var tar := Color(0.64, 0.60, 0.61); var stone := Color(0.94, 0.83, 0.78); var steel := Color(0.74, 0.79, 0.84); var iron := Color(0.62, 0.64, 0.68); var dark := Color(0.17, 0.16, 0.19)
	both(Vector3(0, -0.5, 0), Vector3(X * 2, 1.0, Z * 2), tar); b.box(Vector3(0, -21.0, 0), Vector3(X * 2 + 0.04, 41.9, Z * 2 + 0.04), Color(0.88, 0.74, 0.74))
	# the wall, in slabs; behind the hut it is the hut itself
	var slabs := func(from: Vector3, to: Vector3, n: int) -> void:
		var d := to - from; for i in n: b.box(from.lerp(to, (i + 0.5) / n) + Vector3.UP * (WALL / 2 - 0.05), Vector3(0.5 if d.x == 0.0 else absf(d.x) / n - 0.03, WALL + 0.1, 0.5 if d.z == 0.0 else absf(d.z) / n - 0.03), stone if i % 2 else stone.lightened(0.04))
		hard((from + to) / 2 + Vector3.UP * (WALL / 2 - 0.05), Vector3(absf(d.x) + 0.5 if d.z == 0.0 else 0.5, WALL + 0.1, absf(d.z) + 0.5 if d.x == 0.0 else 0.5))
	slabs.call(Vector3(-X, 0, Z - 0.25), Vector3(X, 0, Z - 0.25), 8); slabs.call(Vector3(-X + 0.25, 0, -2.1), Vector3(-X + 0.25, 0, Z - 0.5), 4); slabs.call(Vector3(X - 0.25, 0, -Z), Vector3(X - 0.25, 0, Z - 0.5), 6); slabs.call(Vector3(-2.4, 0, -Z + 0.25), Vector3(X, 0, -Z + 0.25), 6)
	await breathe()
	hut(stone, tar, steel, iron); await breathe()
	# the glass roof
	var at := Vector3(4.2, 0, -2.6); var w := Vector3(1.9, 0.42, 1.45); var tip := at + Vector3.UP * 1.25; var glass := Color(0.24, 0.56, 0.60)
	for s: float in [-1.0, 1.0]: b.box(at + Vector3(0, w.y / 2, s * w.z), Vector3(w.x * 2 + 0.3, w.y, 0.3), stone.lightened(0.05)); b.box(at + Vector3(s * w.x, w.y / 2, 0), Vector3(0.3, w.y, w.z * 2 - 0.3), stone.lightened(0.05))
	var c4 := [at + Vector3(-w.x, w.y, w.z), at + Vector3(w.x, w.y, w.z), at + Vector3(w.x, w.y, -w.z), at + Vector3(-w.x, w.y, -w.z)]
	for i in 4:
		var p: Vector3 = c4[i]; var q: Vector3 = c4[(i + 1) % 4]; var m := (p + q) / 2; var g: Color = [glass, glass.lightened(0.12), glass.lightened(0.35), glass.lightened(0.5)][i]
		b.quad(p, m, tip, tip, g); b.quad(m, q, tip, tip, g.lightened(0.10)); b.line(p, tip, 0.15, stone.lightened(0.08)); b.line(m, tip, 0.11, stone.lightened(0.08))
	hull([at + Vector3(-w.x - 0.15, 0, w.z + 0.15), at + Vector3(w.x + 0.15, 0, w.z + 0.15), at + Vector3(w.x + 0.15, 0, -w.z - 0.15), at + Vector3(-w.x - 0.15, 0, -w.z - 0.15), at + Vector3(-w.x - 0.15, w.y, w.z + 0.15), at + Vector3(w.x + 0.15, w.y, w.z + 0.15), at + Vector3(w.x + 0.15, w.y, -w.z - 0.15), at + Vector3(-w.x - 0.15, w.y, -w.z - 0.15), tip])
	# the fans and the pipes between them
	var fans := [Vector3(-5.5, 0, 0.7), Vector3(-5.5, 0, 3.4), Vector3(-2.3, 0, 3.4), Vector3(0.9, 0, 3.4)]
	for p: Vector3 in fans:
		both(p + Vector3.UP * 0.33, Vector3(1.75, 0.66, 1.45), steel); b.can(p + Vector3.UP * 0.69, 0.68, 0.10, iron.lightened(0.1), Basis(), 24); b.can(p + Vector3.UP * 0.745, 0.58, 0.012, dark, Basis(), 24); hard(p + Vector3.UP * 0.70, Vector3(1.05, 0.10, 1.05))
		for r: float in [0.22, 0.40]: for i in 20: var a := TAU * i / 20; var a2 := TAU * (i + 1) / 20; b.line(p + Vector3(cos(a) * r, 0.765, sin(a) * r), p + Vector3(cos(a2) * r, 0.765, sin(a2) * r), 0.018, iron.darkened(0.25))
		var fan := Node3D.new(); fan.position = p + Vector3.UP * 0.785; fan.add_to_group("moves"); add_child(fan); var f := Brush.new(); f.can(Vector3.ZERO, 0.13, 0.05, iron.lightened(0.15), Basis(), 14)
		for i in 8: f.box(Basis(Vector3.UP, TAU * i / 8) * Vector3(0.34, 0, 0), Vector3(0.50, 0.02, 0.045), iron.lightened(0.12), Basis(Vector3.UP, TAU * i / 8))
		show_(fan, f, false).add_to_group("moves"); blades.append(fan)
	both(Vector3(-5.5, 0.24, 2.05), Vector3(0.85, 0.48, 1.3), steel.darkened(0.06)); for x: float in [-3.9, -0.7]: both(Vector3(x, 0.24, 3.4), Vector3(1.5, 0.48, 0.85), steel.darkened(0.06)); for s: float in [-0.6, 0.6]: b.box(Vector3(x + s, 0.25, 3.4), Vector3(0.08, 0.54, 0.91), steel)
	await breathe()
	# the backs of the big advertising boards
	board(Vector3(1.9, 0, -5.35), 4.6, 0.0, iron, dark); board(Vector3(7.75, 0, -3.1), 4.6, -PI / 2, iron, dark)
	show_(self, b); await breathe()
	# a few things to throw
	for p in [[Vector3(6.6, 0.05, 1.6), Vector3(1.35, 0.07, 0.75), 9, Color(0.66, 0.16, 0.15)], [Vector3(2.0, 0.05, -0.1), Vector3(1.1, 0.07, 0.7), 8, Color(0.34, 0.28, 0.30)]]:
		var o := loose("box", p[0], p[1], p[2], p[3]); part(o, "ball" if false else "box", Vector3(p[1].x * 0.34, 0.006, p[1].z * 0.5), mat(Color(0.96, 0.93, 0.90)), Vector3(0.1, 0.037, 0), Basis(), false)
	loose("box", Vector3(6.3, 0.07, 3.4), Vector3(1.9, 0.10, 0.12), 7, iron, 0.6, Vector3(0, 52, 0)); crate(Vector3(-3.6, 0, -0.6), 0.5, 8, Color(0.94, 0.62, 0.26))
	await city()

func hut(stone: Color, tar: Color, steel: Color, iron: Color) -> void:
	var lo := Vector3(-8.15, 0, -5.75); var hi := Vector3(-2.75, TOP, -2.35); var mid := (lo + hi) / 2; var size := hi - lo; var brick := Color(0.97, 0.85, 0.66)
	both(mid, size, brick.darkened(0.22)); var rng := RandomNumberGenerator.new(); rng.seed = 3
	# bricks in front and on the side with the stairs
	for face in 2:
		var long := size.x if face == 0 else size.z; var n := int(long / 0.40); var wide := long / n
		for r in 15:
			for i in n + 1:
				var a := clampf((i - (0.5 if r % 2 else 0.0)) * wide, 0, long); var e := clampf((i + 1 - (0.5 if r % 2 else 0.0)) * wide, 0, long); if e - a < 0.06: continue
				var c := brick.lightened(rng.randf() * 0.10).darkened(rng.randf() * 0.08); var y := r * 0.155 + 0.01; var g := 0.012
				if face == 0: b.quad(Vector3(lo.x + a + g, y, hi.z + 0.012), Vector3(lo.x + e - g, y, hi.z + 0.012), Vector3(lo.x + e - g, y + 0.135, hi.z + 0.012), Vector3(lo.x + a + g, y + 0.135, hi.z + 0.012), c, Vector3.BACK)
				else: b.quad(Vector3(hi.x + 0.012, y, hi.z - a - g), Vector3(hi.x + 0.012, y, hi.z - e + g), Vector3(hi.x + 0.012, y + 0.135, hi.z - e + g), Vector3(hi.x + 0.012, y + 0.135, hi.z - a - g), c, Vector3.RIGHT)
	b.box(Vector3(mid.x, TOP + 0.01, mid.z), Vector3(size.x, 0.03, size.z), tar)
	# its own low wall, open where the stairs come up
	for w in [[Vector3(mid.x, TOP + 0.14, hi.z + 0.02), Vector3(size.x + 0.3, 0.40, 0.42)], [Vector3(mid.x, TOP + 0.14, lo.z), Vector3(size.x + 0.3, 0.40, 0.42)], [Vector3(lo.x, TOP + 0.14, mid.z), Vector3(0.42, 0.40, size.z)], [Vector3(hi.x + 0.02, TOP + 0.14, -3.35), Vector3(0.42, 0.40, 1.7)]]: both(w[0], w[1], stone)
	# red doors, a lamp, a camera
	var z := hi.z + 0.03; var red := Color(0.90, 0.09, 0.08); b.box(Vector3(-5.35, 0.78, z), Vector3(1.50, 1.58, 0.06), Color(0.16, 0.13, 0.14))
	for s: float in [-1.0, 1.0]: b.box(Vector3(-5.35 + s * 0.335, 0.76, z + 0.03), Vector3(0.64, 1.48, 0.05), red); b.box(Vector3(-5.35 + s * 0.09, 0.66, z + 0.08), Vector3(0.10, 0.20, 0.06), iron)
	b.box(Vector3(-7.7, 1.86, z + 0.12), Vector3(0.12, 0.12, 0.3), iron); b.box(Vector3(-7.62, 1.80, z + 0.34), Vector3(0.20, 0.18, 0.40), Color(0.90, 0.91, 0.93), Basis(Vector3.UP, 0.5) * Basis(Vector3.RIGHT, 0.35))
	# the stairs: up along the front wall to a landing, then back along the side
	var h := 0.80; var x0 := -2.55; var x1 := -1.20
	both(Vector3((x0 + x1) / 2, h - 0.06, -1.75), Vector3(x1 - x0 + 0.05, 0.12, 1.2), steel); hard(Vector3((x0 + x1) / 2, h / 2 - 0.1, -1.75), Vector3(x1 - x0 - 0.1, h - 0.1, 1.0))
	stairs(Vector3(-4.05, 0.0, -1.75), Vector3(x0, h, -1.75), 1.1, 6, steel); stairs(Vector3((x0 + x1) / 2, h, -2.35), Vector3((x0 + x1) / 2, TOP + 0.02, -4.55), 1.3, 11, steel)
	both(Vector3((x0 + x1) / 2 - 0.1, TOP - 0.04, -5.1), Vector3(x1 - x0 + 0.25, 0.12, 1.15), steel); hard(Vector3((x0 + x1) / 2, TOP / 2 - 0.1, -5.1), Vector3(x1 - x0, TOP - 0.1, 1.0))
	for x: float in [x0 + 0.08, x1 - 0.08]: for zz: float in [-1.25, -2.28]: b.box(Vector3(x, h / 2 - 0.05, zz), Vector3(0.10, h, 0.10), iron)
	for zz: float in [-4.6, -5.6]: b.box(Vector3(x1 - 0.08, TOP / 2, zz), Vector3(0.10, TOP, 0.10), iron)
	# the dish
	var d := Vector3(-7.0, TOP, -4.7); for a in 3: b.line(d + Basis(Vector3.UP, TAU * a / 3) * Vector3(0.55, 0.03, 0), d + Vector3(0, 1.15, 0), 0.07, steel.darkened(0.15))
	var tilt := Transform3D(Basis(Vector3.UP, -0.5) * Basis(Vector3.RIGHT, -0.9), d + Vector3(-0.1, 1.45, 0)); var prev := []
	for k in 4:
		var r := 0.26 * (k + 0.2); var ring_ := []; for i in 17: var a := TAU * i / 16; ring_.append(tilt * Vector3(cos(a) * r, r * r * 0.35, sin(a) * r))
		if k > 0: for i in 16: b.quad(prev[i], prev[i + 1], ring_[i + 1], ring_[i], steel.lightened(0.15 - 0.05 * k))
		prev = ring_
	b.line(tilt.origin, tilt * Vector3(0, 0.55, 0), 0.05, iron); hard(d + Vector3(0, 0.6, 0), Vector3(0.5, 1.2, 0.5))

# seen from behind: a dark panel on posts with slanting legs. The panel faces the town
func board(at: Vector3, long: float, yaw: float, iron: Color, dark: Color) -> void:
	var tb := Basis(Vector3.UP, yaw); var go_ := func(p: Vector3) -> Vector3: return at + tb * p
	both(go_.call(Vector3(0, 1.75, 0)), Vector3(long, 1.9, 0.10), Color(0.46, 0.41, 0.43), tb)
	for i in 3: b.box(go_.call(Vector3(0, 0.95 + i * 0.8, 0.08)), Vector3(long, 0.07, 0.07), Color(0.36, 0.33, 0.35), tb)
	for i in 9: b.box(go_.call(Vector3((i - 4) * long / 9.0, 1.75, 0.06)), Vector3(0.02, 1.9, 0.02), Color(0.34, 0.31, 0.33), tb)
	for s: float in [-0.40, 0.0, 0.40]:
		b.box(go_.call(Vector3(s * long, 1.35, 0.17)), Vector3(0.12, 2.75, 0.12), iron, tb); b.line(go_.call(Vector3(s * long, 1.1, 0.17)), go_.call(Vector3(s * long, 0.03, 0.85)), 0.11, iron); b.line(go_.call(Vector3(s * long, 0.03, 0.1)), go_.call(Vector3(s * long, 0.03, 0.9)), 0.10, iron)
	hull([go_.call(Vector3(-long / 2, 1.2, 0.1)), go_.call(Vector3(long / 2, 1.2, 0.1)), go_.call(Vector3(-long / 2, 0, 0.1)), go_.call(Vector3(long / 2, 0, 0.1)), go_.call(Vector3(-long / 2, 0, 0.55)), go_.call(Vector3(long / 2, 0, 0.55))])

# tall pale houses all around, half lost in the pink air
func city() -> void:
	var q := Brush.new(); var rng := RandomNumberGenerator.new(); rng.seed = 12
	for ix in range(-4, 5):
		for iz in range(-5, 3):
			if absi(ix) <= 1 and iz in [-1, 0, 1] and not (absi(ix) == 1 and iz == -1): continue
			var at := Vector3(ix * 19.0 + rng.randf_range(-1.5, 1.5), 0, iz * 17.0 - 4.0 + rng.randf_range(-1.5, 1.5)); var w := rng.randf_range(11.0, 14.5); var d := rng.randf_range(10.0, 13.0); var top := rng.randf_range(3.0, 16.0) if iz < 0 else rng.randf_range(-16.0, -7.0)
			if ix == 0 and iz == -2: top = 9.0
			var c := Color(0.95, 0.80, 0.80).lerp(Color(0.97, 0.72, 0.81), rng.randf() * 0.7); var low_ := -46.0
			q.box(Vector3(at.x, (top + low_) / 2, at.z), Vector3(w, top - low_, d), c); q.box(Vector3(at.x, top + 0.1, at.z), Vector3(w + 0.5, 0.5, d + 0.5), c.lightened(0.2))
			for f in mini(9, int((top - low_) / 3.0)):
				var y := top - 2.4 - f * 3.0
				for k in 5:
					var p := Vector3(at.x - w / 2 + w * (k + 0.5) / 5, y, at.z + d / 2); q.box(p, Vector3(1.35, 1.75, 0.10), c.lightened(0.25)); q.box(p, Vector3(1.0, 1.4, 0.18), Color(0.76, 0.48, 0.62))
				if ix != 0: for k in 4: var p := Vector3(at.x - signf(ix) * w / 2, y, at.z - d / 2 + d * (k + 0.5) / 4); q.box(p, Vector3(0.10, 1.75, 1.35), c.lightened(0.25)); q.box(p, Vector3(0.18, 1.4, 1.0), Color(0.76, 0.48, 0.62))
		await breathe()
	show_(self, q, false)

# behind the boards nobody falls down: that is no edge
func safe(c: RagCat, p: Vector3) -> bool: return p.z < -Z + 0.6 and p.x > -0.6 and p.x < 4.4 or p.x > X - 0.6 and p.z > -5.6 and p.z < -0.6 or super(c, p)
func way_out(p: Vector3) -> Vector3:
	var best := Vector3.BACK; var d := Z - p.z
	if p.z > -0.4 and X - p.x < d: best = Vector3.RIGHT; d = X - p.x
	if p.z > -1.8 and p.x + X < d: best = Vector3.LEFT
	return best

func _process(dt: float) -> void: t += dt; for i in blades.size(): blades[i].rotation.y = t * (2.2 if i % 2 else -2.6)
