# LEVEL 3: two trucks side by side on a motorway. The trucks (nearly) stand still and everything else rushes by, so the
# physics stays steady. The road carries off whoever touches it, and the green signs sweep whoever stands under one.
class_name TruckRoom
extends LabRoom

const FAST := 22.0            # metres a second
const ROAD := -3.9            # the roofs are at 0
const LONG := 80.0            # one piece of land; the same again after that
const APART := 4.6
const BLUE := Color(0.11, 0.25, 0.86)
const RED := Color(0.86, 0.27, 0.26)
static var look: Shader
var stuff: ShaderMaterial     # everything painted by its corners
var print_: ShaderMaterial    # the same with a picture on it
var land := Node3D.new()
var trucks: Array[AnimatableBody3D] = []
var parts: Array = []         # [what, its place at the start]
var road: StaticBody3D
var gate: AnimatableBody3D
var boards: Array = []
var cars: MultiMeshInstance3D
var way := 0.0                # metres driven
var clock := 0.0
var next := 7.0               # seconds to the next sign
var side := 0
var rng := RandomNumberGenerator.new()

func _init() -> void:
	webs = false; soft = true; hop = true; chase = true; fall_y = -14.0; start = Vector3(0, 0, 3); drop = Vector3(0, 13.0, 3); title = "Trucks"
	corners = [Vector3(0, 0, 3), Vector3(APART, 0, -0.8), Vector3(APART, 0, 3), Vector3(0, 0, -0.8)]; middle = Vector3(APART / 2, 0, 1.0); view = Vector3(APART / 2, 6.6, 13.2)
	sky = [Color(0.62, 0.72, 0.86), Color(0.98, 0.86, 0.86), Color(0.90, 0.78, 0.76)]
	rng.randomize()

static func shader_code() -> Shader:
	# far ahead the road bends and climbs: only drawn that way, near the trucks it is straight
	return Warm.code("""shader_type spatial; render_mode world_vertex_coords, cull_disabled;
uniform float bend = 0.0; uniform float rise = 0.0; uniform sampler2D pic : source_color, filter_linear_mipmap_anisotropic; uniform float use_pic = 0.0;
void vertex(){ float d = max(0.0, -VERTEX.z - 14.0); VERTEX.x += d * d * bend; VERTEX.y += d * d * rise; }
void fragment(){ ALBEDO = mix(COLOR.rgb, texture(pic, UV).rgb, use_pic); ROUGHNESS = 0.8; SPECULAR = 0.25; }""")
static func materials() -> Array:
	var a := ShaderMaterial.new(); a.shader = shader_code(); var b := ShaderMaterial.new(); b.shader = a.shader; b.set_shader_parameter("pic", load("res://art/ads.jpg")); b.set_shader_parameter("use_pic", 1.0); return [a, b]

func light_up(e: Environment, s: DirectionalLight3D) -> void:
	e.fog_enabled = true; e.fog_mode = Environment.FOG_MODE_DEPTH; e.fog_depth_begin = 50.0; e.fog_depth_end = 300.0; e.fog_depth_curve = 0.9; e.fog_density = 1.0; e.fog_light_color = Color(0.98, 0.84, 0.85); e.fog_sky_affect = 0.0
	e.ambient_light_color = Color(0.92, 0.88, 0.92); e.ambient_light_energy = 0.72; s.light_energy *= 0.85; s.light_color = Color(1.0, 0.91, 0.78); s.rotation_degrees = Vector3(-42, -48, 0)

# ---------------------------------------------------------------- painting shapes into one mesh
class Brush:
	var st := SurfaceTool.new()
	func _init() -> void: st.begin(Mesh.PRIMITIVE_TRIANGLES)
	func quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color, n := Vector3.ZERO) -> void:
		st.set_color(col.srgb_to_linear()); st.set_normal(n if n != Vector3.ZERO else (c - a).cross(b - a).normalized())
		for v in ([a, b, c, a, c, d] if n == Vector3.ZERO or (c - a).cross(b - a).dot(n) > 0.0 else [a, c, b, a, d, c]): st.add_vertex(v)
	func box(at: Vector3, size: Vector3, col: Color, turn := Basis()) -> void:
		var h := size / 2
		for ax in 3:
			for s: float in [-1.0, 1.0]:
				var n := Vector3.ZERO; n[ax] = s; var u := Vector3.ZERO; u[(ax + 1) % 3] = h[(ax + 1) % 3]; var w := Vector3.ZERO; w[(ax + 2) % 3] = h[(ax + 2) % 3]; var m := n * h[ax]
				quad(at + turn * (m - u - w), at + turn * (m + u - w), at + turn * (m + u + w), at + turn * (m - u + w), col, turn * n)
	func can(at: Vector3, r: float, long: float, col: Color, turn := Basis(), seg := 14) -> void:
		for i in seg:
			var a := TAU * i / seg; var b := TAU * (i + 1) / seg; var p := Vector3(cos(a), 0, sin(a)); var q := Vector3(cos(b), 0, sin(b)); var up := Vector3.UP * long / 2
			quad(at + turn * (p * r - up), at + turn * (q * r - up), at + turn * (q * r + up), at + turn * (p * r + up), col, turn * ((p + q) / 2).normalized())
			for s: float in [-1.0, 1.0]: quad(at + turn * (up * s), at + turn * (p * r + up * s), at + turn * (q * r + up * s), at + turn * (up * s), col.darkened(0.15), turn * Vector3(0, s, 0))
	func line(a: Vector3, b: Vector3, r: float, col: Color) -> void:
		var d := b - a; box((a + b) / 2, Vector3(r, r, d.length()), col, Basis.looking_at(d.normalized(), Vector3.UP if absf(d.normalized().y) < 0.95 else Vector3.RIGHT))
	func done() -> ArrayMesh: return st.commit()

func show_(to: Node3D, me: Mesh, m: Material, shadow := true) -> MeshInstance3D:
	var mi := MeshInstance3D.new(); mi.mesh = me; mi.material_override = m; to.add_child(mi)
	if not shadow: mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi

# ---------------------------------------------------------------- the land
const GRASS := Color(0.66, 0.72, 0.22)
func hill(x: float, z: float) -> float:
	var a := z / LONG * TAU
	if x < -17.0: return ROAD + 0.1 + smoothstep(17.0, 75.0, -x) * (17.0 + 5.0 * sin(a) + 3.0 * sin(a * 2.0 + 1.0))
	if x > 8.0: return ROAD + 0.1 + smoothstep(20.0, 110.0, x) * (13.0 + 5.0 * sin(a + 2.0))
	return ROAD + 0.1
func ground() -> ArrayMesh:
	var b := Brush.new(); var tar := Color(0.53, 0.515, 0.53); var kerb := Color(0.80, 0.78, 0.75); var n := 20; var up := Vector3.UP
	for i in n:
		var z0 := -LONG * i / n; var z1 := -LONG * (i + 1) / n
		var flat_ := func(x0: float, x1: float, y: float, c: Color) -> void: b.quad(Vector3(x0, y, z0), Vector3(x1, y, z0), Vector3(x1, y, z1), Vector3(x0, y, z1), c, up)
		flat_.call(-2.6, 7.2, ROAD, tar); flat_.call(-15.8, -6.2, ROAD, tar); flat_.call(-5.9, -2.9, ROAD + 0.12, GRASS)
		for x: float in [-16.1, -6.2, -2.9, 7.2]:
			flat_.call(x, x + 0.3, ROAD + 0.14, kerb.darkened(0.06 * (i % 2)))
			for s: float in [x, x + 0.3]: b.quad(Vector3(s, ROAD, z0), Vector3(s, ROAD + 0.14, z0), Vector3(s, ROAD + 0.14, z1), Vector3(s, ROAD, z1), kerb.darkened(0.25), Vector3(-1 if s == x else 1, 0, 0))
		if i % 2 == 0: for x: float in [2.3, -11.0]: b.quad(Vector3(x - 0.09, ROAD + 0.012, z0), Vector3(x + 0.09, ROAD + 0.012, z0), Vector3(x + 0.09, ROAD + 0.012, z0 - 2.6), Vector3(x - 0.09, ROAD + 0.012, z0 - 2.6), Color(0.96, 0.95, 0.93), up)
		for xs in [[-16.1, -20.0, -27.0, -36.0, -48.0, -62.0, -80.0, -130.0], [7.5, 12.0, 20.0, 30.0, 42.0, 58.0, 80.0, 110.0, 160.0]]:
			for k in xs.size() - 1:
				var x0: float = xs[k]; var x1: float = xs[k + 1]; b.st.set_color(Color.WHITE)
				for v in ([[x0, z0], [x1, z1], [x1, z0], [x0, z0], [x0, z1], [x1, z1]] if x1 > x0 else [[x0, z0], [x1, z0], [x1, z1], [x0, z0], [x1, z1], [x0, z1]]):
					var h := hill(v[0], v[1]); var e := 0.5; b.st.set_normal(Vector3(hill(v[0] - e, v[1]) - hill(v[0] + e, v[1]), 2 * e, hill(v[0], v[1] - e) - hill(v[0], v[1] + e)).normalized())
					b.st.set_color(GRASS.lerp(Color(0.56, 0.66, 0.20), 0.5 + 0.5 * sin(v[1] / LONG * TAU * 2.0 + float(v[0]) * 0.11)).srgb_to_linear()); b.st.add_vertex(Vector3(v[0], h, v[1]))
	# power lines
	var wood := Color(0.52, 0.28, 0.20); var gap := LONG / 2
	for i in 2:
		var at := Vector3(17.0, ROAD, -gap * (i + 0.5)); b.can(at + up * 4.6, 0.15, 9.4, wood, Basis(), 8); b.box(at + up * 8.6, Vector3(3.6, 0.2, 0.2), wood)
		for s: float in [-1.0, 1.0]: b.line(at + Vector3(s * 1.2, 8.5, 0), at + Vector3(0, 7.5, 0), 0.12, wood)
		for x: float in [-1.6, 0.0, 1.6]:
			b.can(at + Vector3(x, 8.82, 0), 0.07, 0.24, Color(0.85, 0.85, 0.86), Basis(), 6); var p := at + Vector3(x, 8.95, 0)
			for k in 8: var t := (k + 1.0) / 8.0; var q := at + Vector3(x, 8.95 - 4.0 * 1.0 * t * (1.0 - t), -gap * t); b.line(p, q, 0.05, Color(0.10, 0.09, 0.10)); p = q
	return b.done()

func scenery() -> void:
	land.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; add_child(land)
	var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = ground(); mm.instance_count = 6
	for i in 6: mm.set_instance_transform(i, Transform3D(Basis(), Vector3(0, 0, LONG * (1 - i))))
	var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.material_override = stuff; mi.extra_cull_margin = 900.0; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; land.add_child(mi)
	await breathe()
	# the big boards beside the road
	var leg := Brush.new()
	for s: float in [-4.0, 4.0]: leg.box(Vector3(s, 1.0, -0.4), Vector3(0.4, 8.0, 0.4), Color(0.30, 0.27, 0.34))
	leg.box(Vector3(0, 7.0, -0.2), Vector3(12.6, 6.6, 0.3), Color(0.24, 0.22, 0.28))
	var frame := leg.done()
	for i in 3:
		var n := Node3D.new(); n.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; add_child(n); boards.append(n)
		show_(n, frame, stuff, false).extra_cull_margin = 300.0; show_(n, sheet(12.0, 6.0, i), print_, false).extra_cull_margin = 300.0; n.get_child(1).position = Vector3(0, 7.0, 0.0)
	# traffic coming the other way: only to look at
	var c := Brush.new(); c.box(Vector3(0, 0.62, 0), Vector3(1.8, 0.62, 4.2), Color(1, 1, 1)); c.box(Vector3(0, 1.15, 0.2), Vector3(1.55, 0.56, 2.2), Color(0.18, 0.20, 0.26)); c.box(Vector3(0, 1.45, 0.2), Vector3(1.5, 0.06, 2.0), Color(1, 1, 1))
	for x: float in [-0.85, 0.85]: for z: float in [-1.3, 1.3]: c.can(Vector3(x, 0.34, z), 0.34, 0.22, Color(0.10, 0.10, 0.11), Basis(Vector3.BACK, PI / 2), 12)
	for x: float in [-0.6, 0.6]: c.box(Vector3(x, 0.7, 2.11), Vector3(0.36, 0.18, 0.04), Color(1, 0.96, 0.80))
	var cm := MultiMesh.new(); cm.transform_format = MultiMesh.TRANSFORM_3D; cm.use_colors = true; cm.mesh = c.done(); cm.instance_count = 5
	for i in 5: cm.set_instance_color(i, [Color(0.90, 0.66, 0.16), Color(0.92, 0.92, 0.92), Color(0.75, 0.16, 0.14), Color(0.24, 0.48, 0.66), Color(0.30, 0.55, 0.36)][i].srgb_to_linear())
	cars = MultiMeshInstance3D.new(); cars.multimesh = cm; cars.material_override = stuff; cars.extra_cull_margin = 900.0; cars.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; cars.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; add_child(cars)
	await breathe()

# a flat picture: number i of the four in art/ads.jpg
static func sheet(w: float, h: float, i: int) -> ArrayMesh:
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES); st.set_normal(Vector3.BACK); st.set_color(Color.WHITE); var o := Vector2(i % 2, i / 2) / 2.0
	for v in [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]: st.set_uv(o + Vector2(v[0], 1 - v[1]) * 0.496 + Vector2(0.002, 0.002)); st.add_vertex(Vector3((v[0] - 0.5) * w, (v[1] - 0.5) * h, 0))
	return st.commit()

# ---------------------------------------------------------------- a truck: hollow container, open towards the other one, doors ajar
func truck(x: float, c: Color, inner: float) -> AnimatableBody3D:
	var t := AnimatableBody3D.new(); t.sync_to_physics = false; t.collision_layer = 1 | 16; t.physics_material_override = fric(1.0); t.position = Vector3(x, 0, 0); t.set_meta("v", Vector3.ZERO); add_child(t); trucks.append(t); parts.append([t, t.position])
	var b := Brush.new(); var dark := c.darkened(0.28); var pale := c.lightened(0.16); var steel := Color(0.80, 0.82, 0.86); var grey := Color(0.60, 0.63, 0.68)
	var hard := func(at: Vector3, size: Vector3, turn := Basis()) -> void: var cs := CollisionShape3D.new(); var s := BoxShape3D.new(); s.size = size; cs.shape = s; cs.transform = Transform3D(turn, at); t.add_child(cs)
	var both := func(at: Vector3, size: Vector3, col: Color, turn := Basis()) -> void: b.box(at, size, col, turn); hard.call(at, size, turn)
	# roof with ribs
	both.call(Vector3(0, -0.07, 1), Vector3(2.6, 0.14, 8.0), pale)
	for i in 17: b.box(Vector3(0, 0.006, -2.76 + i * 0.47), Vector3(2.3, 0.02, 0.20), pale.darkened(0.12))
	for s: float in [-1.0, 1.0]: b.box(Vector3(s * 1.24, 0.0, 1), Vector3(0.14, 0.09, 8.04), dark); b.box(Vector3(0, 0.0, 1 + s * 3.95), Vector3(2.6, 0.09, 0.14), dark)
	for s: float in [-1.0, 1.0]: for q: float in [-1.0, 1.0]: b.box(Vector3(s * 1.24, -1.3, 1 + q * 3.94), Vector3(0.18, 2.72, 0.18), dark)
	# floor and front
	both.call(Vector3(0, -2.6, 1), Vector3(2.6, 0.2, 8.0), Color(0.78, 0.60, 0.26)); both.call(Vector3(0, -1.3, -2.95), Vector3(2.6, 2.5, 0.12), c)
	# the outer wall, and the inner one with a doorway
	both.call(Vector3(-inner * 1.24, -1.3, 1), Vector3(0.1, 2.5, 8.0), c)
	for i in 19: b.box(Vector3(-inner * 1.31, -1.3, -2.8 + i * 0.42), Vector3(0.05, 2.3, 0.2), dark)
	for w: Array in [[-1.75, 2.5], [3.85, 2.3]]:
		both.call(Vector3(inner * 1.24, -1.3, w[0]), Vector3(0.1, 2.5, w[1]), c)
		for i in 5: b.box(Vector3(inner * 1.31, -1.3, w[0] - 0.84 + i * 0.42), Vector3(0.05, 2.3, 0.2), dark)
	for z: float in [-0.42, 2.62]: b.can(Vector3(inner * 1.40, -1.3, z), 0.045, 2.4, steel, Basis(), 8); for y: float in [-0.4, -1.3, -2.2]: b.box(Vector3(inner * 1.38, y, z), Vector3(0.12, 0.14, 0.16), dark)
	# back doors, a little open
	for s: float in [-1.0, 1.0]:
		var turn := Basis(Vector3.UP, s * (0.55 if s > 0 else 0.35)); var hinge := Vector3(s * 1.24, -1.3, 5.02); var mid := hinge + turn * Vector3(-s * 0.60, 0, 0); both.call(mid, Vector3(1.2, 2.44, 0.09), c, turn)
		for y: float in [-0.62, 0.62]: b.box(mid + turn * Vector3(0, y, 0.05), Vector3(0.96, 0.96, 0.03), dark, turn)
		for q: float in [-0.22, 0.22]: b.can(mid + turn * Vector3(q, 0, 0.12), 0.036, 2.36, steel, turn, 8); for y: float in [-1.0, 0.0, 1.0]: b.box(mid + turn * Vector3(q, y, 0.1), Vector3(0.13, 0.13, 0.08), dark, turn)
	# the cab in front, exhaust pipes, mirrors, wheels
	both.call(Vector3(0, -2.05, -4.0), Vector3(2.3, 2.3, 1.7), grey); both.call(Vector3(0, -2.55, -5.4), Vector3(2.0, 1.3, 1.4), grey.darkened(0.08)); b.box(Vector3(0, -1.5, -4.84), Vector3(2.0, 0.8, 0.06), Color(0.12, 0.15, 0.20))
	for s: float in [-1.0, 1.0]:
		b.can(Vector3(s * 1.0, -1.2, -3.12), 0.11, 3.5, steel, Basis(), 12); b.can(Vector3(s * 1.0, 0.53, -3.12), 0.075, 0.06, Color(0.2, 0.2, 0.22), Basis(), 10); hard.call(Vector3(s * 1.0, -1.2, -3.12), Vector3(0.2, 3.5, 0.2))
		b.box(Vector3(s * 1.45, -1.55, -4.6), Vector3(0.20, 0.46, 0.12), Color(0.07, 0.07, 0.08)); b.box(Vector3(s * 1.25, -1.45, -4.6), Vector3(0.4, 0.05, 0.05), Color(0.07, 0.07, 0.08))
		b.box(Vector3(s * 1.0, -2.85, 1.2), Vector3(0.2, 0.3, 7.4), Color(0.80, 0.80, 0.82))
		for z: float in [-5.3, -3.5, 2.3, 3.3, 4.3]: b.can(Vector3(s * 1.0, ROAD + 0.5, z), 0.5, 0.42, Color(0.10, 0.10, 0.11), Basis(Vector3.BACK, PI / 2), 16); b.can(Vector3(s * 1.0, ROAD + 0.5, z), 0.24, 0.46, steel, Basis(Vector3.BACK, PI / 2), 10)
	show_(t, b.done(), stuff); return t

# ---------------------------------------------------------------- the sign across the road, hanging over one of the two lanes
func sign_() -> void:
	gate = AnimatableBody3D.new(); gate.sync_to_physics = false; gate.collision_layer = 1 | 16; gate.add_to_group("no_grab"); gate.position = Vector3(0, -60, 200); add_child(gate)
	var b := Brush.new(); var iron := Color(0.32, 0.27, 0.40)
	for x: float in [-4.4, 9.0]:
		b.box(Vector3(x, -0.4, 0), Vector3(0.24, 7.2, 0.24), iron); b.box(Vector3(x, ROAD + 0.35, 0), Vector3(0.6, 0.7, 0.6), Color(0.86, 0.85, 0.84)); var cs := CollisionShape3D.new(); var s := BoxShape3D.new(); s.size = Vector3(0.24, 7.2, 0.24); cs.shape = s; cs.position = Vector3(x, -0.4, 0); gate.add_child(cs)
	for y: float in [3.1, 1.2]: b.box(Vector3(2.3, y, -0.05), Vector3(13.4, 0.16, 0.16), iron)
	var hc := CollisionShape3D.new(); var hs := BoxShape3D.new(); hs.size = Vector3(13.4, 0.16, 0.16); hc.shape = hs; hc.position = Vector3(2.3, 3.1, -0.05); gate.add_child(hc)
	show_(gate, b.done(), stuff)
	var plate := CollisionShape3D.new(); var ps := BoxShape3D.new(); ps.size = Vector3(3.7, 2.5, 0.2); plate.shape = ps; plate.name = "Plate"; gate.add_child(plate)
	var p := Brush.new(); p.box(Vector3.ZERO, Vector3(3.7, 2.5, 0.14), Color(0.92, 0.93, 0.92)); show_(plate, p.done(), stuff); show_(plate, sheet(3.5, 2.3, 3), print_, false).position.z = 0.08

func build() -> void:
	var m := materials(); stuff = m[0]; print_ = m[1]
	await scenery()
	truck(0.0, BLUE, 1.0); await breathe(); truck(APART, RED, -1.0); await breathe(); sign_()
	road = StaticBody3D.new(); road.collision_layer = 1 | 16; road.constant_linear_velocity = Vector3(0, 0, FAST); road.set_meta("v", Vector3(0, 0, FAST)); road.add_to_group("no_grab"); road.physics_material_override = fric(1.0)
	var cs := CollisionShape3D.new(); var bs := BoxShape3D.new(); bs.size = Vector3(60, 1, 120); cs.shape = bs; cs.position = Vector3(0, ROAD - 0.5, 20); road.add_child(cs); add_child(road); reset()

func pack() -> void: pass

# ---------------------------------------------------------------- driving
func _process(dt: float) -> void:
	if boards.size() < 3: return
	way += FAST * dt; land.position.z = fmod(way, LONG)
	var bend := 0.0011 * sin(way * 0.0021) + 0.0005 * sin(way * 0.0053); var up := 0.00016 * sin(way * 0.0031)
	for m in [stuff, print_]: m.set_shader_parameter("bend", bend); m.set_shader_parameter("rise", up)
	for i in 3:
		var z := fmod(way + i * 130.0, 390.0) - 350.0; var left := i % 2 == 0; boards[i].position = Vector3(-24.0 if left else 25.0, ROAD + (1.6 if left else 0.6), z); boards[i].rotation.y = 0.32 if left else -0.32
	if cars: for i in 5: var z := fmod(way * 1.85 + i * 97.0 + 31.0 * (i % 2), 485.0) - 400.0; cars.multimesh.set_instance_transform(i, Transform3D(Basis(), Vector3(-8.6 if i % 2 else -13.3, ROAD, z)))

func _physics_process(dt: float) -> void:
	if game == null or gate == null or trucks.size() < 2: return
	if game.live: clock += dt
	# the trucks drift a little, so the gap between them is never quite the same
	var t := clock
	for i in 2:
		var to: Vector3 = parts[i][1] + (Vector3(0.12 * sin(t * 0.7), 0, 0.25 * sin(t * 0.31)) if i == 0 else Vector3(0.42 * sin(t * 0.43), 0, 1.1 * sin(t * 0.27)))
		trucks[i].set_meta("v", (to - trucks[i].position) / dt); trucks[i].position = to
	# the signs
	if gate.position.z < 60.0:
		gate.position.z += FAST * dt
	elif game.live:
		next -= dt if game.link == null or game.link.boss() else 0.0      # (online the host sends them)
		if next <= 0.0:
			side = 1 - side if rng.randf() < 0.65 else side; next = maxf(1.0, 3.5 - clock * 0.02) if game.fight == null else rng.randf_range(5.0, 8.0)
			if game.fight: game.fight.bar.news("Sign on the %s: lie down or change trucks" % ["left", "right"][side])
			gate.get_node("Plate").position = Vector3(APART * side, 1.72, 0.06); gate.position = Vector3(0, 0, -130.0); gate.reset_physics_interpolation()
			if game.link: game.link.now()
	# a sign at 80 km/h: whoever stands up straight on that side is swept off
	var sheet_: Vector3 = gate.position + (gate.get_node("Plate") as Node3D).position
	for c: RagCat in game.players() + game.others.map(func(f): return f.cat):
		if c and c.state == RagCat.STAND and c.motor.global_position.y < ROAD + 0.5 and not c.puppet and not c.asleep: c.knock_out(); c.down_for = 6.0      # the road takes whoever touches it
		if c and absf(c.com.z - sheet_.z) < 0.45 and absf(c.com.x - sheet_.x) < 2.0 and c.com.y > (0.42 if game.fight else 0.1) and c.com.y < 3.0 and c.hurt_t > 0.4 and not c.asleep: c.blow(c.bones.Chest, c.com, Vector3(0, 0.12, 1.0) * c.mass * 9.0, 500.0, null); noise.emit(c.com, 1.0, "punch")

func news() -> Array: return [snappedf(clock, 0.001), snappedf(gate.position.z, 0.01), side, snappedf(next, 0.01)]
func hear(a: Array, late: float) -> void:
	if a.size() < 4 or gate == null: return
	if absf(float(a[0]) + late - clock) > 0.05: clock = float(a[0]) + late
	next = float(a[3]); var z := float(a[1]); if z >= 60.0: return
	var fresh := gate.position.z >= 60.0; side = clampi(int(a[2]), 0, 1); z += FAST * late
	if fresh and game.fight: game.fight.bar.news("Sign on the %s: lie down or change trucks" % ["left", "right"][side])
	gate.get_node("Plate").position = Vector3(APART * side, 1.72, 0.06)
	if fresh or absf(z - gate.position.z) > 1.5: gate.position = Vector3(0, 0, z); gate.reset_physics_interpolation()
func lost(p: Vector3) -> bool: return p.y < fall_y or p.y < -1.6 and (p.z > 24.0 or absf(p.x) > 24.0)
# in a fight whoever is off the roofs is out, also inside a container
func out(c: RagCat) -> bool: return lost(c.com) or c.com.y < -1.75
func flee(c: RagCat) -> Vector3:
	var s := (sheet_z() - c.com.z) / -FAST; return Vector3.DOWN if s > -0.15 and s < 0.9 and absf(c.com.x - APART * side) < 2.1 else Vector3.ZERO
func sheet_z() -> float: return gate.position.z if gate else 999.0
func spot() -> Vector3: return trucks[0].position + Vector3(0, 0, 1.0) if trucks.size() > 0 else start
func thrown() -> String:
	var s := clock; clock = 0.0; next = 5.0; ridden.emit(s); return "You held on for %s" % time(s)
static func time(s: float) -> String: return "%d:%02d" % [int(s) / 60, int(s) % 60]
func status() -> String: return time(clock)
func reset() -> void: super(); clock = 0.0; next = 7.0; if gate: gate.position = Vector3(0, -60, 200); gate.reset_physics_interpolation()
