# The meadow of the main menu: grass, hills, one big oak, and a trapdoor nobody would notice.
# The trapdoor is the middle of the meadow (0, 0, 0 here). Under it hangs the shaft.
class_name Field
extends Node3D

const HALF := 1.5             # the trapdoor is this far to every side
const DEEP := 48.0            # length of the shaft
const PERIOD := 12.0          # it looks the same again after this much
const HOME := Vector3(-7.5, 0, 0)     # the oak stands to the left of the trapdoor, so the camera turns right to find it
const TREE := HOME + Vector3(0.0, 0, -2.32)
const SOIL := Color(0.36, 0.25, 0.17)
var env := WorldEnvironment.new()
var sun := DirectionalLight3D.new()
var top := Node3D.new()       # everything above ground
var shaft := Node3D.new()
var leaves: Array[Node3D] = []
var open := 0.0               # 0 shut .. 1 wide open
var few := false              # fewer blades for a browser
var nz := FastNoiseLite.new()
var blade: ShaderMaterial
var lid: StaticBody3D
var floor_: StaticBody3D

func high(x: float, z: float) -> float:
	var r := Vector2(x - clampf(x, HOME.x, 0.0), z).length()      # level from the oak to the trapdoor
	var a := smoothstep(5.0, 26.0, r)
	return a * (nz.get_noise_2d(x, z) * 2.2 - 0.25) + smoothstep(34.0, 120.0, r) * (nz.get_noise_2d(x * 0.33 + 60.0, z * 0.33) * 26.0 + 9.0)

const WIND := """uniform float wind = 1.0;
vec3 blow(vec3 w, float k){ float a = sin(TIME * 1.5 + w.x * 0.45 + w.z * 0.30) + 0.5 * sin(TIME * 2.9 + w.x * 1.3 - w.z * 0.8); return vec3(a * 0.55 + 0.4, 0.0, a * 0.25) * k * wind; }
"""
const TURF := """float hh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float nn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }
vec3 turf(vec2 p){ float a = nn(p * 0.16) * 0.6 + nn(p * 0.5) * 0.4; return mix(vec3(0.135, 0.320, 0.062), vec3(0.345, 0.490, 0.105), smoothstep(0.2, 0.85, a)); }
"""

func shader(code: String) -> ShaderMaterial:
	var m := ShaderMaterial.new(); m.shader = Warm.code(code); return m

func _ready() -> void:
	few = few or Shapes.few; nz.seed = 11; nz.frequency = 0.028; nz.fractal_octaves = 3
	add_child(top); add_child(shaft)
	sky(); ground(); grass(); oak(); far_trees(); door(); dig()

func sky() -> void:
	var e := Environment.new(); var s := Sky.new()
	s.sky_material = shader("""shader_type sky;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float fb(vec2 p){ float a = 0.5, r = 0.0; for (int i = 0; i < 5; i++){ r += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return r; }
void sky(){ float y = max(EYEDIR.y, 0.0); vec3 c = mix(vec3(0.66, 0.84, 0.93), vec3(0.13, 0.40, 0.74), pow(y, 0.55));
if (LIGHT0_ENABLED){ float d = max(dot(EYEDIR, LIGHT0_DIRECTION), 0.0); c += vec3(1.0, 0.85, 0.6) * (pow(d, 900.0) * 6.0 + pow(d, 8.0) * 0.12); }
if (EYEDIR.y > 0.015){ vec2 p = EYEDIR.xz / (EYEDIR.y + 0.16) * 1.25 + vec2(3.7, 1.9); float a = fb(p), b = fb(p + LIGHT0_DIRECTION.xz * 0.16); float k = smoothstep(0.50, 0.70, a) * smoothstep(0.015, 0.16, EYEDIR.y);
c = mix(c, mix(vec3(0.80, 0.85, 0.91), vec3(1.05, 1.03, 1.0), clamp(0.62 + (a - b) * 4.0, 0.0, 1.0)), k * 0.88); }
COLOR = c; }""")
	s.radiance_size = Sky.RADIANCE_SIZE_128; s.process_mode = Sky.PROCESS_MODE_QUALITY
	e.sky = s; e.background_mode = Environment.BG_SKY; e.ambient_light_source = Environment.AMBIENT_SOURCE_SKY; e.ambient_light_energy = 0.46
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC; e.tonemap_white = 1.35; e.ssao_enabled = true; e.ssao_radius = 0.7; e.ssao_intensity = 1.5
	e.fog_enabled = true; e.fog_mode = Environment.FOG_MODE_DEPTH; e.fog_depth_begin = 40.0; e.fog_depth_end = 330.0; e.fog_depth_curve = 1.0; e.fog_density = 0.62; e.fog_light_color = Color(0.62, 0.79, 0.90); e.fog_sky_affect = 0.0
	if RenderingServer.get_current_rendering_method() == "gl_compatibility": e.ambient_light_energy = 0.80; e.tonemap_white = 1.6
	env.environment = e; env.add_to_group("air"); add_child(env)
	sun.rotation_degrees = Vector3(-38, 52, 0); sun.light_energy = 0.78 if RenderingServer.get_current_rendering_method() == "gl_compatibility" else 0.92; sun.light_color = Color(1.0, 0.94, 0.82); sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 34.0; Warm.shade(sun, 20.0); sun.set_meta("far", 20.0); sun.add_to_group("sun"); sun.shadow_blur = 2.6; sun.light_angular_distance = 0.0; add_child(sun)

func ground() -> void:
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	# rings around the square hole: its corners first, then circles further and further out
	var rs := [0.0, 0.6, 1.2, 2.0, 3.0, 4.5, 6.5, 9.0, 12.0, 16.0, 21.0, 27.0, 34.0, 43.0, 54.0, 68.0, 85.0, 106.0, 132.0, 165.0, 210.0, 270.0]; var seg := 144
	for i in rs.size():
		for k in seg + 1:
			var a := TAU * k / seg + PI / 4; var d := Vector2(cos(a), sin(a)); var sq := d * HALF / maxf(absf(d.x), absf(d.y))
			var p := sq + d * float(rs[i]); st.set_smooth_group(0); st.add_vertex(Vector3(p.x, high(p.x, p.y), p.y))
	for i in rs.size() - 1:
		for k in seg:
			var a := i * (seg + 1) + k; var b := a + seg + 1
			for v in [a, a + 1, b, a + 1, b + 1, b]: st.add_index(v)
	st.generate_normals()
	var m := shader("shader_type spatial; render_mode cull_disabled; varying vec3 wp;\n" + TURF + "void vertex(){ wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }\nvoid fragment(){ float d = length(wp.xz); ALBEDO = turf(wp.xz) * mix(0.62, 1.0, smoothstep(4.0, 22.0, d)) * (0.9 + 0.2 * nn(wp.xz * 7.0)); ROUGHNESS = 0.95; SPECULAR = 0.1; }")
	ground_mat = m
	Shapes.put(top, st.commit(), m)
var ground_mat: ShaderMaterial

func blade_mat() -> ShaderMaterial:
	if blade == null: blade = shader("shader_type spatial; render_mode cull_disabled, diffuse_lambert_wrap, specular_disabled;\n" + WIND + TURF + """uniform vec3 shift = vec3(0.0); varying vec3 col;
void vertex(){ vec3 w = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float k = UV.y; vec3 v = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz + blow(w, k * k * 0.075); VERTEX = (inverse(MODEL_MATRIX) * vec4(v, 1.0)).xyz;
NORMAL = normalize((inverse(MODEL_MATRIX) * vec4(0.0, 1.0, 0.0, 0.0)).xyz); col = turf(w.xz) * mix(0.55, 1.22, k) * (0.86 + 0.28 * hh(w.xz * 3.1)); }
void fragment(){ ALBEDO = col; ROUGHNESS = 0.9; NORMAL = normalize((VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz); }""")
	return blade

# a tuft of bent blades; UV.y is 0 at the root and 1 at the tip
static func tuft(n: int, tall: float, spread: float, wide: float, sd: int) -> ArrayMesh:
	var rng := RandomNumberGenerator.new(); rng.seed = sd; var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in n:
		var at := Vector3(rng.randf_range(-spread, spread), 0, rng.randf_range(-spread, spread)); var a := rng.randf() * TAU; var side := Vector3(cos(a), 0, sin(a)) * wide * rng.randf_range(0.7, 1.2); var bend := Vector3(-sin(a), 0, cos(a)) * tall * rng.randf_range(0.15, 0.5); var t := tall * rng.randf_range(0.6, 1.1)
		var p := [[at - side, 0.0], [at + side, 0.0], [at - side * 0.75 + bend * 0.28 + Vector3.UP * t * 0.55, 0.55], [at + side * 0.75 + bend * 0.28 + Vector3.UP * t * 0.55, 0.55], [at + bend + Vector3.UP * t, 1.0]]
		for v in [0, 1, 2, 1, 3, 2, 2, 3, 4]: st.set_uv(Vector2(0, p[v][1])); st.set_normal(Vector3.UP); st.add_vertex(p[v][0])
	st.index(); return st.commit()

func many(to: Node3D, mesh: Mesh, m: Material, list: Array, shade := true) -> MultiMeshInstance3D:
	var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = mesh; mm.instance_count = list.size()
	for i in list.size(): mm.set_instance_transform(i, list[i])
	var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.material_override = m; to.add_child(mi)
	if not shade: mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi

func grass() -> void:
	var rng := RandomNumberGenerator.new(); rng.seed = 3
	var near := []; var mid := []; var lids := [[], []]
	var n1 := 3800 if few else 11000; var n2 := 2600 if few else 9000
	for i in n1 + n2:
		var r := sqrt(rng.randf()) * 8.5 if i < n1 else 8.5 + 26.0 * pow(rng.randf(), 0.8); var a := rng.randf() * TAU; var x := cos(a) * r; var z := sin(a) * r + (0.6 if i < n1 else 0.0)
		if i < n1: x = x * 0.8 + (HOME.x if i % 2 else -0.6)
		if Vector2(x - TREE.x, z - TREE.z).length() < 0.62: continue
		var k := rng.randf_range(0.75, 1.3) * (1.0 if i < n1 else 1.5 + r * 0.03)
		var t := Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(k, k * rng.randf_range(0.8, 1.2), k)), Vector3(x, high(x, z) - 0.01, z))
		if absf(x) < HALF and absf(z) < HALF: (lids[0] if x < 0 else lids[1]).append(t)
		else: (near if i < n1 else mid).append(t)
	for g: Node in [many(top, tuft(6, 0.155, 0.075, 0.0075, 1), blade_mat(), near, false), many(top, tuft(6, 0.17, 0.14, 0.013, 2), blade_mat(), mid, false)]:
		g.add_to_group("blades")
		if few: g.set_meta("thin", 1)
	for s in 2: set_meta("lid%d" % s, lids[s])
	# flowers
	for f in [[Color(0.97, 0.97, 0.94), 5, 90], [Color(0.99, 0.80, 0.25), 6, 70], [Color(0.86, 0.52, 0.74), 7, 40]]:
		var list := []
		for i in int(f[2]) / (2 if few else 1):
			var r := 2.6 + 15.0 * pow(rng.randf(), 1.2); var a := rng.randf() * TAU; var x := cos(a) * r; var z := sin(a) * r
			list.append(Transform3D(Basis(Vector3.UP, a * 7.0).scaled(Vector3.ONE * rng.randf_range(0.8, 1.25)), Vector3(x, high(x, z), z)))
		many(top, flower(f[0], f[1]), null, list, false)

func flower(c: Color, petals: int) -> ArrayMesh:
	var am := ArrayMesh.new(); var parts := [[Shapes.can(0.003, 0.003, 0.17, 5), Transform3D(Basis(), Vector3(0, 0.085, 0)), Color(0.30, 0.48, 0.16)], [Shapes.ball(0.011, 8), Transform3D(Basis(), Vector3(0, 0.174, 0)), Color(0.98, 0.74, 0.20) if c.g > 0.9 else c.darkened(0.25)]]
	for i in petals: parts.append([Shapes.ball(1.0, 8), Transform3D(Basis(Vector3.UP, TAU * i / petals) * Basis(Vector3.BACK, 0.25), Vector3.ZERO) * Transform3D(Basis.from_scale(Vector3(0.017, 0.004, 0.010)), Vector3(0.022, 0.170, 0)), c])
	var by := {}
	for p in parts:
		if not by.has(p[2]): by[p[2]] = SurfaceTool.new(); by[p[2]].begin(Mesh.PRIMITIVE_TRIANGLES)
		by[p[2]].append_from(p[0], 0, p[1])
	for k in by: by[k].commit(am); am.surface_set_material(am.get_surface_count() - 1, Shapes.flat(k, 0.8))
	return am

func bark() -> ShaderMaterial:
	return shader("""shader_type spatial;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float n(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(vec2(mod(i.x, w), i.y)), h(vec2(mod(i.x + 1.0, w), i.y)), f.x), mix(h(vec2(mod(i.x, w), i.y + 1.0)), h(vec2(mod(i.x + 1.0, w), i.y + 1.0)), f.x), f.y); }
void fragment(){ float v = UV.y * 26.0; float w = n(vec2(UV.x * 9.0, v * 0.7), 9.0) * 1.3; float a = abs(n(vec2(UV.x * 34.0 + w, v * 0.30), 34.0) * 2.0 - 1.0); float b = abs(n(vec2(UV.x * 60.0 + w * 1.7, v * 0.75 + 9.0), 60.0) * 2.0 - 1.0); float k = smoothstep(0.02, 0.42, a) * smoothstep(-0.12, 0.40, b);
ALBEDO = mix(vec3(0.085, 0.055, 0.036), vec3(0.330, 0.235, 0.155), k) * (0.75 + 0.5 * n(vec2(UV.x * 6.0, v * 0.35), 6.0)) * (0.85 + 0.3 * n(vec2(UV.x * 90.0, v * 6.0), 90.0)); ROUGHNESS = 0.95; SPECULAR = 0.1; }""")

func leaf_mat() -> ShaderMaterial:
	var m := shader("shader_type spatial; render_mode cull_disabled, diffuse_lambert_wrap, specular_disabled;\n" + WIND + """uniform sampler2D tex : source_color, filter_linear_mipmap_anisotropic; varying vec3 up; varying float br;
void vertex(){ vec3 w = MODEL_MATRIX[3].xyz; vec3 v = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz + blow(w * 0.7, 0.045); VERTEX = (inverse(MODEL_MATRIX) * vec4(v, 1.0)).xyz; up = INSTANCE_CUSTOM.xyz * 2.0 - 1.0; br = INSTANCE_CUSTOM.w; }
void fragment(){ vec4 t = texture(tex, UV); ALBEDO = t.rgb * t.rgb * mix(0.75, 2.0, br) * vec3(1.0, 0.95, 0.8); ALPHA = t.a; ALPHA_SCISSOR_THRESHOLD = 0.42; NORMAL = normalize((VIEW_MATRIX * vec4(up, 0.0)).xyz); ROUGHNESS = 0.9; BACKLIGHT = vec3(0.16, 0.22, 0.05); }""")
	m.set_shader_parameter("tex", load("res://art/leaves.png")); return m

func oak() -> void:
	var t := Node3D.new(); t.position = TREE; top.add_child(t); var m := bark()
	var rng := RandomNumberGenerator.new(); rng.seed = 8
	# trunk: straight where he leans, flared at the foot
	var pts := []; var rad := []
	for i in 15:
		var y := -0.25 + 3.7 * i / 14.0; pts.append(Vector3(0.05 * sin(y * 1.3) * smoothstep(1.3, 2.4, y), y, -0.10 * smoothstep(1.2, 3.4, y))); rad.append(0.50 + 0.34 * exp(-maxf(y, 0.0) * 4.2) - 0.035 * y + 0.10 * smoothstep(2.5, 3.5, y))
	Shapes.put(t, Shapes.tube(pts, rad, 36, 0.10, 2), m)
	for a: float in [0.12, -0.75, -1.5, -2.4, 3.0]:      # roots, none towards the trapdoor
		var d := Vector3(cos(a), 0, sin(a)); var q := []; var w := []
		for i in 8: var k := i / 7.0; q.append(d * (0.45 + 1.0 * k) + Vector3(-d.z, 0, d.x) * sin(k * 4.0 + a) * 0.12 + Vector3.UP * (0.22 * pow(1.0 - k, 2.2) - 0.07 * k - 0.01)); w.append(lerpf(0.15, 0.035, k))
		Shapes.put(t, Shapes.tube(q, w, 14, 0.05, 4), m)
	# branches
	var tips := []
	for i in 9:
		var a := TAU * i / 9.0 + rng.randf_range(-0.2, 0.2); var up := rng.randf_range(0.35, 0.95) if i % 3 else 1.5; var long := rng.randf_range(2.6, 3.6) if i % 3 else 2.7; var from := Vector3(0, rng.randf_range(2.75, 3.3), -0.08)
		var d := Vector3(cos(a), up, sin(a)).normalized(); var q := []; var w := []; var p := from
		for k in 9: q.append(p); w.append(lerpf(0.24, 0.045, pow(k / 8.0, 0.8))); d = (d + Vector3(rng.randf_range(-0.22, 0.22), rng.randf_range(-0.10, 0.16), rng.randf_range(-0.22, 0.22))).normalized(); p += d * long / 8.0
		Shapes.put(t, Shapes.tube(q, w, 12, 0.08, 5 + i), m); tips.append(q[8]); tips.append(q[6])
		for s in 2:
			var b: Vector3 = q[4 + s]; var e := (d + Vector3(rng.randf_range(-1, 1), rng.randf_range(0.0, 0.9), rng.randf_range(-1, 1))).normalized(); var r2 := [b]; var w2 := [0.085]
			for k in 4: b += e * 0.42; e = (e + Vector3(0, 0.12, 0)).normalized(); r2.append(b); w2.append(0.085 - 0.018 * (k + 1))
			Shapes.put(t, Shapes.tube(r2, w2, 8), m); tips.append(b)
	crown(t, tips, Vector3(0, 4.9, -0.1), 760 if few else 2100, 1.02, 17)

# leaf cards on lumps around the branch ends, lit as if the whole crown were one soft ball
func crown(t: Node3D, tips: Array, mid: Vector3, n: int, card: float, sd: int) -> MultiMeshInstance3D:
	var rng := RandomNumberGenerator.new(); rng.seed = sd
	var q := QuadMesh.new(); q.size = Vector2(card, card)
	var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_custom_data = true; mm.mesh = q; mm.instance_count = n
	for i in n:
		var c: Vector3 = tips[i % tips.size()]; var d := Vector3(rng.randfn(), rng.randfn() * 0.8 + 0.15, rng.randfn()).normalized(); var r := rng.randf_range(0.55, 1.18)
		var p := c + d * r; var out := (p - mid).normalized(); out = (out * 0.6 + d * 0.75 + Vector3.UP * 0.15).normalized()
		var b := Basis.looking_at((d + Vector3(rng.randfn(), rng.randfn(), rng.randfn()) * 0.45).normalized(), Vector3.UP if absf(d.y) < 0.95 else Vector3.RIGHT) * Basis(Vector3.BACK, rng.randf() * TAU)
		mm.set_instance_transform(i, Transform3D(b.scaled(Vector3.ONE * rng.randf_range(0.7, 1.15)), p))
		mm.set_instance_custom_data(i, Color(out.x * 0.5 + 0.5, out.y * 0.5 + 0.5, out.z * 0.5 + 0.5, clampf((p.y - mid.y) * 0.16 + (r - 0.5) * 0.5 + 0.45 + rng.randf_range(-0.12, 0.12), 0.0, 1.0)))
	var mi := MultiMeshInstance3D.new(); mi.multimesh = mm
	if leafy == null: leafy = leaf_mat()
	mi.material_override = leafy; t.add_child(mi); return mi
var leafy: ShaderMaterial

func far_trees() -> void:
	var tips := []
	for i in 14: tips.append(Vector3(sin(i * 2.4) * 2.2 * (0.4 + 0.6 * fmod(i * 0.37, 1.0)), 3.6 + 2.4 * fmod(i * 0.61, 1.0), cos(i * 2.4) * 2.2 * (0.4 + 0.6 * fmod(i * 0.37, 1.0))))
	var trunk := Shapes.tube([Vector3(0, -0.6, 0), Vector3(0, 1.5, 0), Vector3(0.1, 4.0, 0)], [0.46, 0.34, 0.2], 10); var bm := bark(); var first: MultiMeshInstance3D = null
	for p in [[-30, -44, 1.5], [-22, -52, 1.2], [-40, -36, 1.7], [18, -58, 1.5], [30, -46, 1.3], [36, -52, 1.8], [-9, -80, 1.7], [6, -88, 1.5], [52, -30, 1.6], [-58, -20, 1.6], [-50, -66, 1.8], [44, -80, 2.0], [-26, 34, 1.4], [30, 38, 1.5]]:
		var t := Node3D.new(); t.position = Vector3(p[0], high(p[0], p[1]), p[1]); t.rotation.y = float(p[0]); t.scale = Vector3.ONE * float(p[2]); top.add_child(t)
		Shapes.put(t, trunk, bm).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		if first == null: first = crown(t, tips, Vector3(0, 4.6, 0), 110, 2.3, 3); first.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		else: var c := MultiMeshInstance3D.new(); c.multimesh = first.multimesh; c.material_override = leafy; c.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; t.add_child(c)

func soil() -> ShaderMaterial:
	return shader("""shader_type spatial; varying vec3 lp; varying vec3 ln;
float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5); }
float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); vec2 e = vec2(0.0, 1.0); return mix(mix(mix(h(i), h(i+e.yxx), f.x), mix(h(i+e.xyx), h(i+e.yyx), f.x), f.y), mix(mix(h(i+e.xxy), h(i+e.yxy), f.x), mix(h(i+e.xyy), h(i+e.yyy), f.x), f.y), f.z); }
void vertex(){ lp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment(){ vec3 p = lp * 2.2; float a = n(p) * 0.6 + n(p * 3.1) * 0.4; float s = sin(lp.y * 1.0472 + n(lp * 0.9) * 1.6) * 0.5 + 0.5; ALBEDO = mix(vec3(0.20, 0.135, 0.09), vec3(0.42, 0.29, 0.18), a) * mix(0.75, 1.12, s); ROUGHNESS = 1.0; SPECULAR = 0.0; }""")

# two halves of the meadow's floor on hinges at the left and right
func door() -> void:
	var sm := soil(); lid = StaticBody3D.new(); lid.collision_layer = 1 | 16; add_child(lid)
	var cs := CollisionShape3D.new(); var bs := BoxShape3D.new(); bs.size = Vector3(HALF * 2, 0.4, HALF * 2); cs.shape = bs; cs.position.y = -0.2; lid.add_child(cs)
	# the meadow around it, where people walk up
	floor_ = StaticBody3D.new(); floor_.collision_layer = 1 | 16; add_child(floor_); var far := 14.0; var w := (far - HALF) / 2.0
	for b in [[Vector3(HALF + w, 0, 0), Vector3(w * 2, 0.4, far * 2)], [Vector3(-HALF - w, 0, 0), Vector3(w * 2, 0.4, far * 2)], [Vector3(0, 0, HALF + w), Vector3(HALF * 2, 0.4, w * 2)], [Vector3(0, 0, -HALF - w), Vector3(HALF * 2, 0.4, w * 2)]]:
		cs = CollisionShape3D.new(); bs = BoxShape3D.new(); bs.size = b[1]; cs.shape = bs; cs.position = b[0] + Vector3.DOWN * 0.2; floor_.add_child(cs)
	for s in 2:
		var sg := -1.0 if s == 0 else 1.0; var hinge := Node3D.new(); hinge.position = Vector3(sg * HALF, 0, 0); add_child(hinge); leaves.append(hinge)
		var plate := Node3D.new(); plate.position.x = -sg * HALF; hinge.add_child(plate)
		Shapes.put(plate, Shapes.box(HALF - 0.004, 0.16, HALF * 2 - 0.008, 0.004), sm, Vector3(sg * HALF / 2, -0.083, 0)); Shapes.put(plate, Shapes.box(HALF - 0.12, 0.05, 0.12, 0.004), Shapes.flat(Color(0.50, 0.34, 0.20)), Vector3(sg * HALF / 2, -0.185, -0.9)); Shapes.put(plate, Shapes.box(HALF - 0.12, 0.05, 0.12, 0.004), Shapes.flat(Color(0.50, 0.34, 0.20)), Vector3(sg * HALF / 2, -0.185, 0.9))
		var pm := PlaneMesh.new(); pm.size = Vector2(HALF, HALF * 2); Shapes.put(plate, pm, ground_mat, Vector3(sg * HALF / 2, 0.0, 0))
		many(plate, tuft(6, 0.155, 0.075, 0.0075, 1), blade_mat(), get_meta("lid%d" % s), false)

func swing(to: float) -> void:
	open = to
	for s in 2: leaves[s].rotation.z = (1.0 if s == 0 else -1.0) * -to * 1.62 * (1.0 if s == 0 else 1.0)
	lid.collision_layer = 0 if to > 0.0 else 1 | 16

# the way down: earth, roots and stones, the same again every 12 metres, so nobody can tell how far it goes
func dig() -> void:
	shaft.visible = false; var sm := soil(); var rng := RandomNumberGenerator.new(); rng.seed = 21
	var body := StaticBody3D.new(); body.collision_layer = 0; shaft.add_child(body); shaft.set_meta("body", body)
	for s in 4:
		var a := s * PI / 2; var cs := CollisionShape3D.new(); var bs := BoxShape3D.new(); bs.size = Vector3(HALF * 2 + 1.0, DEEP, 0.5); cs.shape = bs; cs.transform = Transform3D(Basis(Vector3.UP, a), Basis(Vector3.UP, a) * Vector3(0, -DEEP / 2, -HALF - 0.25)); body.add_child(cs)
		var pm := PlaneMesh.new(); pm.size = Vector2(HALF * 2, DEEP); pm.orientation = PlaneMesh.FACE_Z; var mi := Shapes.put(shaft, pm, sm, cs.position + Basis(Vector3.UP, a) * Vector3(0, 0, 0.25)); mi.basis = Basis(Vector3.UP, a)
	var rocks := []; var wood := []; var gems := []
	for i in 46:
		var a := (i % 4) * PI / 2; var b := Basis(Vector3.UP, a); var y := -rng.randf() * PERIOD; var x := rng.randf_range(-1.35, 1.35)
		var tr := Transform3D(b * Basis.from_euler(Vector3(rng.randf(), rng.randf(), rng.randf()) * 3.0).scaled(Vector3(1.0, 0.7, 0.85) * rng.randf_range(0.07, 0.21)), b * Vector3(x, y, -HALF))
		if i % 7 == 0: gems.append(Transform3D(b * Basis.from_euler(Vector3(0.6 + rng.randf() * 0.5, 0, rng.randf_range(-0.7, 0.7))).scaled(Vector3(0.06, 0.24, 0.06)), b * Vector3(x, y, -HALF + 0.03)))
		else: rocks.append(tr)
	for i in 9:
		var a := (i % 4) * PI / 2; var b := Basis(Vector3.UP, a); var y := -rng.randf() * PERIOD; var x := rng.randf_range(-1.0, 1.0); var q := []; var w := []
		for k in 7: q.append(b * Vector3(x + 0.28 * sin(k * 0.9 + i) , y - 0.22 * k, -HALF - 0.06 + 0.24 * sin(PI * k / 6.0))); w.append(lerpf(0.045, 0.012, k / 6.0))
		wood.append(Shapes.tube(q, w, 7))
	var all := func(l: Array) -> Array:
		var o := []
		for t: Transform3D in l: for k in 4: o.append(t.translated(Vector3.DOWN * PERIOD * k))
		return o
	many(shaft, Shapes.ball(1.0, 10), Shapes.flat(Color(0.33, 0.30, 0.27), 0.95), all.call(rocks), false)
	var gm := Shapes.flat(Color(0.35, 0.85, 0.95), 0.2); gm.emission_enabled = true; gm.emission = Color(0.20, 0.75, 0.95); gm.emission_energy_multiplier = 1.6; many(shaft, Shapes.ball(1.0, 6), gm, all.call(gems), false)
	for w in wood: for k in 4: Shapes.put(shaft, w, Shapes.flat(Color(0.40, 0.29, 0.19), 0.95), Vector3.DOWN * PERIOD * k)

func reveal() -> void: shaft.visible = true; shaft.get_meta("body").collision_layer = 1 | 16
