# FIGHT STAGE: a platform under the ground between two tracks. Trains come through: whoever is on the tracks is knocked out and
# pushed away into the tunnel. Which train comes when follows from the clock alone, so it is the same on every computer.
class_name SubwayRoom
extends Stage
const X := 10.5               # half the platform
const Z := 3.15
const DEEP := -0.85           # the tracks
const TRACK := 4.62           # the middle of a track
const SPEED := 17.0
const LONG := 21.0
const EVERY := 8.0
const WARN := 3.0             # in every eight seconds: the light and the horn
const COME := 5.1             # its front leaves the tunnel
const EDGE := 11.6            # further in than this: gone
var trains: Array = []        # [body, far (-1) or near (1)]
var glows: Array = []
var shine: Array = []
var t := 0.0
var live := false
var luck := 0
var said := -1
var hit := {}

func _init() -> void:
	webs = false; soft = true; fall_y = -7.0; title = "The Subway"; start = Vector3(0.6, 0, 0.8); drop = Vector3(0.6, 15.0, 0.8)
	sky = [Color(0.015, 0.015, 0.02), Color(0.02, 0.02, 0.025), Color(0.015, 0.015, 0.02)]
	corners = [Vector3(-3.2, 0, 1.2), Vector3(3.0, 0, 0.9), Vector3(-1.4, 0, -1.5), Vector3(1.6, 0, -1.4)]; middle = Vector3(0, 0, -0.3); view = Vector3(0, 9.6, 15.2)
func light_up(e: Environment, s: DirectionalLight3D) -> void:
	e.ambient_light_color = Color(0.84, 0.82, 0.95); e.ambient_light_energy = 0.46; s.light_color = Color(1.0, 0.95, 0.92); s.rotation_degrees = Vector3(-68, 30, 0); s.light_energy *= 0.95

func build() -> void:
	begin()
	var red := Color(0.84, 0.28, 0.38); var black := Color(0.24, 0.24, 0.26); var yellow := Color(1.0, 0.84, 0.30); var wall := Color(0.55, 0.54, 0.56); var pale := Color(0.80, 0.77, 0.78)
	# the platform: tiles, brightest under the lamps
	hard(Vector3(0, DEEP / 2 - 0.5, 0), Vector3(X * 2 + 4, -DEEP + 1.0, Z * 2)); b.box(Vector3(0, DEEP / 2 - 0.1, 0), Vector3(X * 2 + 4, -DEEP + 0.14, Z * 2 - 0.2), black)
	var n := 30; var step := X * 2 / n; var g := 0.014
	for i in n:
		for k in 7:
			var z0 := -Z + 0.62 + k * 0.72; var p := Vector3(-X + (i + 0.5) * step, 0, z0 + 0.36); var c := Color(0.74, 0.71, 0.79).lerp(Color(0.95, 0.92, 0.97), light(p))
			b.quad(Vector3(p.x - step / 2 + g, 0.002, z0 + g), Vector3(p.x + step / 2 - g, 0.002, z0 + g), Vector3(p.x + step / 2 - g, 0.002, z0 + 0.72 - g), Vector3(p.x - step / 2 + g, 0.002, z0 + 0.72 - g), c, Vector3.UP)
	b.box(Vector3(0, -0.02, 0), Vector3(X * 2, 0.03, Z * 2 - 1.2), Color(0.36, 0.33, 0.40))
	for s: float in [-1.0, 1.0]:
		for i in 26: b.box(Vector3(-X + (i + 0.5) * X * 2 / 26, -0.045, s * (Z - 0.30)), Vector3(X * 2 / 26 - 0.03, 0.10, 0.62), yellow.darkened(0.06 * (i % 2)))
		if s > 0: for i in 7: b.box(Vector3(-9 + i * 3.0, DEEP / 2 - 0.05, Z - 0.06), Vector3(2.5, 0.06, 0.08), black.lightened(0.12)); b.box(Vector3(-9 + i * 3.0, DEEP / 2 - 0.22, Z - 0.06), Vector3(2.5, 0.06, 0.08), black.lightened(0.12))
		# the track: stones, sleepers, rails
		b.box(Vector3(0, DEEP - 0.12, s * TRACK), Vector3(34, 0.16, 3.0), Color(0.20, 0.20, 0.22)); hard(Vector3(0, DEEP - 0.5, s * TRACK), Vector3(40, 1.0, 3.1))
		for i in 40: b.box(Vector3(-16 + i * 0.82, DEEP - 0.03, s * TRACK), Vector3(0.30, 0.09, 2.2), Color(0.64, 0.61, 0.59).darkened(0.1 * (i % 3)))
		for r: float in [-0.75, 0.75]: b.box(Vector3(0, DEEP + 0.06, s * TRACK + r), Vector3(34, 0.10, 0.09), Color(0.58, 0.62, 0.68)); b.box(Vector3(0, DEEP + 0.015, s * TRACK + r), Vector3(34, 0.05, 0.2), black.lightened(0.1))
	await breathe()
	# the long wall behind, in panels that lean over
	hard(Vector3(0, 2.0, -TRACK - 1.85), Vector3(40, 7.0, 0.5)); hard(Vector3(0, 2.0, TRACK + 1.85), Vector3(40, 7.0, 0.5))
	for i in 9:
		var x := -10.7 + i * 2.67; var prev := Vector3(x, DEEP, -TRACK - 1.6)
		for k in 7: var a := k / 6.0; var q := Vector3(x, DEEP + 5.6 * a, -TRACK - 1.6 + 1.5 * a * a); if k > 0: b.quad(prev + Vector3.LEFT * 1.31, prev + Vector3.RIGHT * 1.31, q + Vector3.RIGHT * 1.31, q + Vector3.LEFT * 1.31, wall.lightened(0.10 - 0.05 * absf(a - 0.4)).darkened(0.1 * absf(x) / 10.0)); prev = q
	b.box(Vector3(0, DEEP + 2.3, -TRACK - 1.9), Vector3(26, 6.3, 0.2), black); b.box(Vector3(0, DEEP + 0.35, -TRACK - 1.5), Vector3(24, 0.5, 0.12), black.lightened(0.07)); b.box(Vector3(0, DEEP + 0.75, -TRACK - 1.5), Vector3(24, 0.08, 0.16), black.lightened(0.14))
	# the two ends
	for s: float in [-1.0, 1.0]:
		var x := s * (X + 0.25); both(Vector3(x, 2.2, 0), Vector3(0.5, 4.4, Z * 2 - 0.1), pale.darkened(0.10)); b.box(Vector3(x - s * 0.27, 0.16, 0), Vector3(0.06, 0.32, Z * 2 - 0.1), Color(0.94, 0.93, 0.94))
		b.box(Vector3(x, 3.7, -TRACK - 0.1), Vector3(0.5, 2.0, 3.2), pale.darkened(0.3)); hard(Vector3(x, 4.2, -TRACK), Vector3(0.5, 3.2, 3.2)); hard(Vector3(x, 4.4, TRACK), Vector3(0.5, 3.6, 3.2))
		for z: float in [-TRACK, TRACK]:
			for k in 9: var a := PI * k / 8.0; var q := Vector3(x - s * 0.22, 1.55 + sin(a) * 1.1, z + cos(a) * 1.5); b.box(q, Vector3(0.14, 0.52, 0.26), Color(0.30, 0.29, 0.32), Basis(Vector3.RIGHT, -a + PI))if z < 0 else null
			b.box(Vector3(s * (X + 3.6), 1.0, z), Vector3(0.2, 4.4, 3.2), Color(0.02, 0.02, 0.025)); b.box(Vector3(s * (X + 2.0), 1.0, z - 1.6), Vector3(3.4, 4.0, 0.1), Color(0.03, 0.03, 0.035))
	hard(Vector3(-X - 0.25, 7, 0), Vector3(0.5, 6, 20)); hard(Vector3(X + 0.25, 7, 0), Vector3(0.5, 6, 20))
	# a door, a camera
	b.box(Vector3(-X + 0.02, 0.86, 1.3), Vector3(0.06, 1.86, 1.16), black); b.box(Vector3(-X + 0.06, 0.84, 1.3), Vector3(0.06, 1.72, 1.0), Color(0.82, 0.07, 0.08)); b.box(Vector3(-X + 0.11, 0.80, 1.65), Vector3(0.06, 0.16, 0.10), black)
	b.box(Vector3(-X + 0.2, 2.6, -2.5), Vector3(0.4, 0.08, 0.08), black); b.box(Vector3(-X + 0.5, 2.54, -2.4), Vector3(0.44, 0.2, 0.2), pale.lightened(0.2), Basis(Vector3.UP, -0.5))
	await breathe()
	pillars_(red, black); steps(black, red); show_(self, b); await breathe()
	things(); await breathe()
	for s: float in [-1.0, 1.0]: trains.append([train(s), s])

func light(p: Vector3) -> float:
	var k := 0.0
	for l: Vector3 in [Vector3(-5.4, 0, 0), Vector3(0.6, 0, 0.3), Vector3(5.6, 0, 0.6)]: k = maxf(k, 1.0 - smoothstep(0.6, 4.6, Vector2(p.x - l.x, (p.z - l.z) * 1.3).length()))
	return k

func pillars_(red: Color, black: Color) -> void:
	for x: float in [-6.4, 0.0, 6.4]:
		for z: float in [-Z + 0.62, Z - 0.62]:
			var h := 4.5; hard(Vector3(x, h / 2, z), Vector3(0.44, h, 0.40)); b.box(Vector3(x, 0.05, z), Vector3(0.78, 0.10, 0.70), red.darkened(0.15)); b.box(Vector3(x, 0.14, z), Vector3(0.62, 0.10, 0.54), red.darkened(0.05))
			for s: float in [-1.0, 1.0]: b.box(Vector3(x, h / 2, z + s * 0.17), Vector3(0.44, h, 0.07), red)
			b.box(Vector3(x, h / 2, z), Vector3(0.09, h, 0.30), red.darkened(0.35)); b.box(Vector3(x, h + 0.02, z), Vector3(0.5, 0.06, 0.46), black)
		if x != 0.0: b.box(Vector3(x, 4.2, 0), Vector3(0.26, 0.34, Z * 2 - 1.5), red)
	# lamps on two rods
	for x: float in [-5.2, 5.4]:
		for s: float in [-0.35, 0.35]: b.line(Vector3(x + s, 4.6, -0.2), Vector3(x + s, 3.35, -0.2), 0.035, black)
		b.box(Vector3(x, 3.28, -0.2), Vector3(1.5, 0.20, 0.38), black); b.box(Vector3(x, 3.16, -0.2), Vector3(1.36, 0.05, 0.28), Color(1, 1, 1))

# up to a gallery along the right wall, with a red door
func steps(black: Color, _red: Color) -> void:
	var y := 1.95; var grey := Color(0.76, 0.74, 0.80); var z := -1.05; var x0 := 4.5; var x1 := 8.3
	stairs(Vector3(x0, 0, z), Vector3(x1, y, z), 1.5, 12, grey, false)
	both(Vector3((x1 + X) / 2, y - 0.09, -0.35), Vector3(X - x1 + 0.05, 0.18, 2.95), black.lightened(0.05)); b.box(Vector3((x1 + X) / 2, y + 0.006, -0.35), Vector3(X - x1 - 0.06, 0.014, 2.8), grey.lightened(0.12))
	for s: float in [-0.80, 0.80]:
		b.quad(Vector3(x0, 0, z + s), Vector3(x1, 0.0, z + s), Vector3(x1, y, z + s), Vector3(x0, 0.0, z + s), black)
		b.line(Vector3(x0, 0.72, z + s), Vector3(x1, y + 0.72, z + s), 0.07, black); b.line(Vector3(x0, 0.40, z + s), Vector3(x1, y + 0.40, z + s), 0.05, black)
		for i in 5: var a := i / 4.0; b.line(Vector3(lerpf(x0, x1, a), y * a, z + s), Vector3(lerpf(x0, x1, a), y * a + 0.74, z + s), 0.06, black)
	for e in [[Vector3(x1, y, -0.25), Vector3(x1, y, 1.1)], [Vector3(x1, y, 1.1), Vector3(X, y, 1.1)], [Vector3(x1, y, -1.82), Vector3(X, y, -1.82)]]:
		for h: float in [0.40, 0.72]: b.line(e[0] + Vector3.UP * h, e[1] + Vector3.UP * h, 0.06, black)
		for i in 3: var p: Vector3 = (e[0] as Vector3).lerp(e[1], i / 2.0); b.line(p, p + Vector3.UP * 0.74, 0.07, black)
		var d: Vector3 = e[1] - e[0]; hard((e[0] + e[1]) / 2 + Vector3.UP * 0.37, Vector3(maxf(0.08, absf(d.x)), 0.74, maxf(0.08, absf(d.z))))
	b.box(Vector3(x1 + 0.15, y / 2, 1.0), Vector3(0.14, y, 0.14), black)
	b.box(Vector3(X - 0.02, y + 1.0, -0.3), Vector3(0.06, 2.0, 1.7), black); b.box(Vector3(X - 0.06, y + 0.98, -0.3), Vector3(0.06, 1.86, 1.54), Color(0.82, 0.07, 0.08)); b.box(Vector3(X - 0.11, y + 0.8, 0.2), Vector3(0.06, 0.1, 0.24), black)

func things() -> void:
	# two machines that fall over, a bin, cones around a puddle
	for p in [[Vector3(-9.85, 0, -0.75), Color(0.86, 0.11, 0.08), "FISH"], [Vector3(-9.85, 0, -1.72), Color(0.10, 0.55, 0.80), "MILK"]]:
		var o := loose("box", p[0] + Vector3.UP * 0.86, Vector3(0.72, 1.70, 0.86), 45, Color(0.14, 0.14, 0.16), 0.6); part(o, "box", Vector3(0.05, 1.42, 0.72), mat(p[1]), Vector3(0.35, 0.06, 0), Basis(), false); part(o, "box", Vector3(0.05, 0.16, 0.44), mat(Color(0.05, 0.05, 0.06)), Vector3(0.37, -0.55, -0.06), Basis(), false)
		var l := Label3D.new(); l.text = p[2]; l.font_size = 96; l.pixel_size = 0.0045; l.outline_size = 0; l.modulate = Color.WHITE; l.position = Vector3(0.385, 0.12, 0); l.basis = Basis(Vector3.UP, PI / 2) * Basis(Vector3.BACK, PI / 2); l.shaded = false; l.double_sided = false; o.add_child(l)
	var bin := loose("can", Vector3(-9.7, 0.36, 0.15), Vector3(0.30, 0.70, 0), 8, Color(0.17, 0.17, 0.19)); part(bin, "can", Vector3(0.325, 0.10, 0), mat(Color(0.66, 0.16, 0.12)), Vector3(0, 0.24, 0), Basis(), false)
	var wet := StaticBody3D.new(); wet.collision_layer = 1 | 16; wet.physics_material_override = fric(0.06); wet.position = Vector3(-2.5, 0, -0.9); add_child(wet); var cs := CollisionShape3D.new(); var s := CylinderShape3D.new(); s.radius = 1.02; s.height = 0.02; cs.shape = s; cs.position.y = -0.003; wet.add_child(cs)
	var q := Brush.new(); var blue := Color(0.60, 0.77, 0.93); var r := func(x: float) -> Vector3: return Vector3(cos(x), 0, sin(x) * 0.86) * (1.05 + 0.13 * sin(x * 3.0 + 1.0) + 0.07 * sin(x * 5.0))
	for i in 28: var a := TAU * i / 28; var a2 := TAU * (i + 1) / 28; q.quad(Vector3.UP * 0.011, Vector3.UP * 0.011 + r.call(a), Vector3.UP * 0.011 + r.call(a2), Vector3.UP * 0.011, blue, Vector3.UP)
	show_(wet, q, false)
	for p: Vector3 in [Vector3(-3.9, 0, -0.2), Vector3(-2.3, 0, -2.05), Vector3(-1.15, 0, -1.3), Vector3(-2.2, 0, 0.35)]:
		var o := RigidBody3D.new(); o.collision_layer = 1 | 8; o.collision_mask = 1 | 4; o.mass = 2.5; o.physics_material_override = fric(0.7); var k := CollisionShape3D.new(); var h := ConvexPolygonShape3D.new(); var pts := PackedVector3Array()
		for i in 8: var d := Vector3(cos(TAU * i / 8), 0, sin(TAU * i / 8)); pts.append(d * 0.17 + Vector3.UP * 0.05); pts.append(d * 0.045 + Vector3.UP * 0.52)
		for x: float in [-0.21, 0.21]: for z: float in [-0.21, 0.21]: pts.append(Vector3(x, 0, z)); pts.append(Vector3(x, 0.05, z))
		h.points = pts; k.shape = h; o.add_child(k); var orange := Color(1.0, 0.52, 0.20); var m := Brush.new(); m.box(Vector3.UP * 0.025, Vector3(0.44, 0.05, 0.44), Color(0.14, 0.14, 0.15))
		var y := 0.05
		for z in [[0.17, 0.135, 0.13, orange], [0.135, 0.085, 0.18, Color(0.96, 0.96, 0.96)], [0.085, 0.045, 0.16, orange]]:
			for i in 14: var a := TAU * i / 14; var a2 := TAU * (i + 1) / 14; var d := Vector3(cos(a), 0, sin(a)); var e := Vector3(cos(a2), 0, sin(a2)); m.quad(d * z[0] + Vector3.UP * y, e * z[0] + Vector3.UP * y, e * z[1] + Vector3.UP * (y + z[2]), d * z[1] + Vector3.UP * (y + z[2]), z[3], ((d + e) / 2 + Vector3.UP * 0.25).normalized())
			y += z[2]
		m.can(Vector3.UP * 0.52, 0.045, 0.01, orange, Basis(), 10); show_(o, m); o.position = p; o.center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM; o.center_of_mass = Vector3(0, 0.13, 0); add_child(o); watch(o)

# a train of three cars. The near one is half see-through, so you still see who stands behind it
func train(s: float) -> AnimatableBody3D:
	var a := AnimatableBody3D.new(); a.sync_to_physics = false; a.collision_layer = 1 | 16; a.collision_mask = 0; a.add_to_group("no_grab"); a.physics_material_override = fric(0.4)
	var cs := CollisionShape3D.new(); var sh := BoxShape3D.new(); sh.size = Vector3(LONG, 2.35, 2.5); cs.shape = sh; cs.position = Vector3(0, DEEP + 0.25 + 1.17, 0); a.add_child(cs)
	var q := Brush.new(); var steel := Color(0.74, 0.77, 0.82); var dark := Color(0.13, 0.14, 0.17); var band := Color(0.86, 0.14, 0.18) if s < 0 else Color(0.12, 0.42, 0.80); var lit := Color(1.0, 0.95, 0.74); var base_ := DEEP + 0.25
	for i in 3:
		var x := (i - 1) * 7.0; q.box(Vector3(x, base_ + 1.15, 0), Vector3(6.8, 2.1, 2.44), steel); q.box(Vector3(x, base_ + 2.25, 0), Vector3(6.7, 0.18, 2.0), steel.darkened(0.25)); q.box(Vector3(x, base_ + 0.06, 0), Vector3(6.4, 0.3, 2.1), dark)
		for f: float in [-1.0, 1.0]:
			q.box(Vector3(x, base_ + 0.62, f * 1.225), Vector3(6.8, 0.30, 0.04), band)
			for k: float in [-2.5, -0.85, 0.85, 2.5]: q.box(Vector3(x + k, base_ + 1.45, f * 1.225), Vector3(0.95, 0.72, 0.05), lit)
			for k: float in [-1.68, 1.68]: q.box(Vector3(x + k, base_ + 1.05, f * 1.23), Vector3(0.62, 1.66, 0.05), steel.darkened(0.12)); q.box(Vector3(x + k, base_ + 1.45, f * 1.24), Vector3(0.40, 0.66, 0.05), lit.darkened(0.1))
		q.box(Vector3(x + 3.5, base_ + 1.1, 0), Vector3(0.3, 1.9, 1.8), dark)
	for f: float in [-1.0, 1.0]:
		var x := f * (LONG / 2 - 0.08); q.box(Vector3(x, base_ + 1.5, 0), Vector3(0.14, 0.86, 1.9), dark); q.box(Vector3(x, base_ + 0.62, 0), Vector3(0.13, 0.34, 2.46), band); q.box(Vector3(x, base_ + 2.1, 0), Vector3(0.16, 0.2, 1.0), lit)
		for z: float in [-0.85, 0.85]: q.can(Vector3(x + f * 0.03, base_ + 0.62, z), 0.15, 0.10, Color(1, 1, 0.9), Basis(Vector3.BACK, PI / 2), 12)
	show_(a, q, s < 0, 1.0 if s < 0 else 0.42); a.position = Vector3(0, -30, s * TRACK); add_child(a)
	# the light it throws ahead: at the mouth of the tunnel, and along the wall behind the far track
	for e: float in [-1.0, 1.0]:
		var g := MeshInstance3D.new(); var qm := QuadMesh.new(); qm.size = Vector2(3.0, 3.2); g.mesh = qm; g.material_override = Fx.paint(Color(1.0, 0.86, 0.36, 0.0), true).duplicate(); g.position = Vector3(e * (X + 0.02), 0.7, s * TRACK); g.rotation.y = -e * PI / 2; g.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; g.add_to_group("moves"); g.visible = false; add_child(g); glows.append([g, s, e])
	return a

# number k: [which tracks, from which side]
func plan(k: int) -> Array:
	var r := RandomNumberGenerator.new(); r.seed = k * 7919 + luck * 104729 + 17; var a := r.randi(); var both_ := k > 3 or k > 0 and a % 4 == 0      # after half a minute both tracks, every time
	return [[-1.0, 1.0] if both_ else [-1.0 if (a >> 4) % 2 else 1.0], -1.0 if (a >> 7) % 2 else 1.0]
# the nose of the train on this track (1 near, -1 far), its way; x = 99 when there is none
func nose(s: float, at: float) -> Array:
	var k := int(at / EVERY); var u := at - k * EVERY; var p := plan(k)
	if not s in p[0]: return [99.0, 1.0]
	var d: float = p[1] * (1.0 if s > 0 or p[0].size() == 1 else -1.0); return [d * (-(X + 1.0) + SPEED * (u - COME)), d]
func go() -> void: live = true
func news() -> Array: return [snappedf(t, 0.001), luck, 1 if live else 0]
func hear(a: Array, late: float) -> void:
	if a.size() < 3: return
	luck = int(a[1]); live = int(a[2]) == 1; var now := float(a[0]) + (late if live else 0.0)
	if absf(now - t) > 0.05: t = now
func reset() -> void:
	super(); t = 0.0; live = false; luck = randi() % 1000; said = -1; hit.clear()
	for a in trains: a[0].position.y = -30.0; a[0].reset_physics_interpolation()
	for g in glows: g[0].visible = false

func _physics_process(dt: float) -> void:
	super(dt)
	if game == null or trains.size() < 2: return
	if live: t += dt
	var k := int(t / EVERY); var u := t - k * EVERY
	for a in trains:
		var n := nose(a[1], t); var body: AnimatableBody3D = a[0]; var d: float = n[1]; var x: float = n[0] * d      # how far it has come, seen along its own way
		var here := live and x < 90.0 and x > -(X + 3.0) and x < X + LONG + 4.0
		if not here:
			if body.position.y > -5.0: body.position.y = -30.0; body.reset_physics_interpolation()
			continue
		var to := Vector3(n[0] - d * LONG / 2, 0, a[1] * TRACK); var fresh := body.position.y < -5.0; body.position = to
		if fresh: body.reset_physics_interpolation()
		for c: RagCat in get_tree().get_nodes_in_group("who"):
			if c.puppet or c.asleep or c.far or not c.visible or absf(c.com.z - a[1] * TRACK) > 1.42 or c.com.y > DEEP + 2.5: continue
			var gap: float = (c.com.x - n[0]) * d
			if gap > 0.55 or gap < -2.5: continue
			if hit.get(c, -9.0) < t - 3.0 or c.state == RagCat.STAND: hit[c] = t; c.knock_out(); noise.emit(c.com, 1.1, "heavy"); noise.emit(c.com, 1.0, "punch")
			c.down_for = maxf(c.down_for, 4.0); c.push_all_by(Vector3(d * maxf(0.0, SPEED + 1.0 - c.vel.x * d) * minf(1.0, dt * 30.0), 1.2 * dt * 20.0, 0))
	# the warning
	if live and u > WARN and said != k:
		said = k; var p := plan(k); for s: float in p[0]: noise.emit(Vector3(-nose(s, t)[1] * X, 1, s * TRACK), 1.1, "horn")
	elif live and u > COME - 0.9 and said == k and u < COME: said = k + 100000; noise.emit(Vector3(0, 0, 3), 1.2, "train")
	elif u < WARN and said >= 100000: said = k - 1
func _process(_dt: float) -> void:
	var u := fmod(t, EVERY)
	for g in glows:
		var n := nose(g[1], t); var near: bool = live and n[0] < 90.0 and g[2] == -n[1] and u > WARN - 0.6 and u < COME + 0.25; g[0].visible = near
		if near: (g[0].material_override as StandardMaterial3D).albedo_color.a = clampf((u - WARN + 0.6) / 2.4, 0.0, 1.0) * (0.75 + 0.25 * sin(u * 16.0)) * 0.9

func off(p: Vector3) -> bool: return absf(p.z) > Z and p.y < 1.5
func safe(_c: RagCat, p: Vector3) -> bool: return absf(p.z) < Z - 0.1 and absf(p.x) < X - 0.3
func way_up(c: RagCat) -> Vector3: return Vector3(0, 0, -signf(c.com.z)) if absf(c.com.z) > Z + 0.05 else Vector3.ZERO
func out(c: RagCat) -> bool: return lost(c.com) or absf(c.com.x) > EDGE
func thrown() -> String: return "The train took you away"
