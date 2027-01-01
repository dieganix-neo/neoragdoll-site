# LEVEL 4: Moon Base. New here: gravity. A switch makes everything light or heavy again: he jumps over houses, a great weight
# can be pushed with one hand, plates stop feeling it, and the lift floats up.
class_name MoonRoom
extends PuzzleRoom

const LIGHT := 3.05
const BLUE := Color(0.30, 0.66, 1.0)
const WARM := Color(1.0, 0.58, 0.20)
var light_ := false
var switches: Array[Gadgets.Press] = []
var lift: Gadgets.Lift
var weights: Array[RigidBody3D] = []
var earth: MeshInstance3D

func _init() -> void:
	super(); sky = [Color(0.02, 0.025, 0.075), Color(0.17, 0.13, 0.34), Color(0.07, 0.05, 0.17)]; title = "Moon Base"; fall_y = -10.0
	stone_c = Color(0.70, 0.72, 0.77); trim_c = Color(0.30, 0.34, 0.42); rock_c = Color(0.44, 0.45, 0.50); wood_c = Color(0.92, 0.56, 0.20)
	spots = [[99.0, Vector3(0, 0, 3)], [-9.4, Vector3(0, 4.0, -10.6)], [-21.6, Vector3(0, 4.0, -23.0)], [-46.0, Vector3(0, 4.0, -48.0)], [-60.2, Vector3(0, 12.0, -61.6)], [-90.4, Vector3(0, 12.0, -92.4)]]
	hints = ["Hit the switch, then jump", "Light to push it, heavy to press the plate", "A long way over. Make yourself light", "Light things rise", "One door wants it heavy, the other wants it light", "Glass. It holds nothing heavy"]

func light_up(e: Environment, s: DirectionalLight3D) -> void:
	e.ambient_light_color = Color(0.55, 0.62, 0.86); e.ambient_light_energy = 0.42; s.light_color = Color(1.0, 0.97, 0.92); s.light_energy = 1.05; s.rotation_degrees = Vector3(-38, 48, 0)

# base panels instead of stones
func panels() -> void:
	shader = Warm.code("""shader_type spatial;
uniform vec4 tint : source_color = vec4(1.0); uniform float grid = 1.0; uniform float rough = 0.7;
varying vec3 wp; varying vec3 wn;
void vertex(){ wp = (MODEL_MATRIX * vec4(VERTEX,1.0)).xyz; wn = normalize((MODEL_MATRIX * vec4(NORMAL,0.0)).xyz); }
void fragment(){ vec3 a = abs(wn); vec2 p = a.y > 0.6 ? wp.xz : (a.x > a.z ? wp.zy : wp.xy); vec2 q = p / 2.0; vec2 c = floor(q); vec2 e = (0.5 - abs(fract(q) - 0.5)) * 2.0; vec2 w = fwidth(p) * 1.2;
float d = min(smoothstep(0.006, 0.02 + w.x, e.x), smoothstep(0.006, 0.02 + w.y, e.y)); float far = clamp(1.0 - max(w.x, w.y) * 5.0, 0.0, 1.0); vec2 r = abs(e - 0.13); float dot_ = 1.0 - smoothstep(0.018, 0.026 + w.x, length(r));
ALBEDO = tint.rgb * mix(1.0, mix(0.45, 0.95 + 0.07 * mod(c.x + c.y, 2.0), d) - 0.25 * dot_, grid * far); ROUGHNESS = rough; SPECULAR = 0.3; }""")

# a post with the gravity switch on it
func switch(at: Vector3, to: Node3D = null) -> void:
	if to == null: fixed("box", at + Vector3(0, 0.7, -0.17), Vector3(0.95, 1.4, 0.3), trim_c, Vector3.ZERO, 1.0, 0.0)
	else: part(to, "box", Vector3(0.95, 1.4, 0.3), mat(trim_c), at + Vector3(0, 0.7, -0.17))
	var p := Gadgets.Press.new(); p.room = self; p.flips = true; p.position = at + Vector3(0, 0.95, -0.02); (to if to else self).add_child(p); p.tint(WARM); p.pressed.connect(flip); switches.append(p)

func flip() -> void:
	set_light(not light_); noise.emit(switches[0].global_position if game == null or game.cat == null else game.cat.com, 0.9, "light" if light_ else "heavy")
	if game and light_:
		for c: RagCat in game.players(): if c.grounded: c.push_all(Vector3.UP * 1.1 * Engine.physics_ticks_per_second)
	hint.emit("Light" if light_ else "Heavy")

func set_light(on: bool) -> void:
	light_ = on; pull = LIGHT if on else RagCat.G; PhysicsServer3D.area_set_param(get_world_3d().space, PhysicsServer3D.AREA_PARAM_GRAVITY, pull)
	for p in switches: p.tint(BLUE if on else WARM)
	for b in weights: b.sleeping = false; b.physics_material_override.friction = 0.15 if on else 1.0; b.linear_damp = 1.3 if on else 0.1; b.angular_damp = 1.3 if on else 0.1
	if lift: lift.up = on

func glow(c: Color, k := 1.0) -> StandardMaterial3D: var m := Shapes.flat(c, 0.5); m.emission_enabled = true; m.emission = c; m.emission_energy_multiplier = k; return m

# a slab of the moon: grey dust on top, rock under it, a few craters
func moon(z1: float, z2: float, y: float, half: float, dust := true) -> void:
	island(z1, z2, y, half) if not dust else ground(z1, z2, y, half)
func ground(z1: float, z2: float, y: float, half: float) -> void:
	var mid := (z1 + z2) / 2; var long := absf(z1 - z2); fixed("box", Vector3(0, y - 0.5, mid), Vector3(half * 2, 1.0, long), Color(0.58, 0.59, 0.63), Vector3.ZERO, 1.0, 0.0); rock(Vector3(0, y - 0.9, mid), half, long)
	for i in int(half * long / 9.0):
		var r := rng.randf_range(0.25, 0.8); crater(Vector3(rng.randf_range(-half + r, half - r), y + 0.002, rng.randf_range(minf(z1, z2) + r * 1.3, maxf(z1, z2) - r * 1.3)), r)
func rock(at: Vector3, half: float, long: float) -> void:
	Shapes.put(self, Shapes.lathe([Vector2(0.0, -1.0), Vector2(0.16, -0.86), Vector2(0.34, -0.60), Vector2(0.62, -0.34), Vector2(0.88, -0.12), Vector2(1.0, 0.0)], 9), Shapes.flat(rock_c, 0.95), at, Vector3(0, 20, 0), Vector3(half * 1.12, 6.5, long * 0.56))
func crater(at: Vector3, r: float) -> void:
	Shapes.put(self, Shapes.lathe([Vector2(1.18, 0.0), Vector2(1.0, 0.05), Vector2(0.82, 0.012)], 20), Shapes.flat(Color(0.66, 0.67, 0.71), 0.95), at, Vector3.ZERO, Vector3(r, 0.7, r)); Shapes.put(self, Shapes.can(0.84, 0.84, 0.012, 20), Shapes.flat(Color(0.42, 0.43, 0.48), 0.95), at, Vector3.ZERO, Vector3(r, 1, r))

func heavy_block(at: Vector3) -> RigidBody3D:
	var b := loose("box", at + Vector3.UP * 0.5, Vector3.ONE, 150, Color(0.34, 0.38, 0.47), 1.0); weights.append(b)
	for i in 4: tag(b, "150 kg", Basis(Vector3.UP, PI / 2 * i) * Vector3(0, 0, 0.504), Vector3(0, 90 * i, 0), 0.0028)
	for y: float in [-0.44, 0.44]: Shapes.put(b, Shapes.box(1.02, 0.09, 1.02, 0.02), Shapes.flat(wood_c, 0.6), Vector3(0, y, 0))
	return b

func lamps(a: Vector3, b: Vector3) -> void: Shapes.put(self, Shapes.box(maxf(0.07, absf(a.x - b.x)), maxf(0.07, absf(a.y - b.y)), maxf(0.07, absf(a.z - b.z)), 0.0), glow(BLUE, 1.3), (a + b) / 2)

func dome(at: Vector3, r: float) -> void:
	Shapes.put(self, Shapes.lathe([Vector2(1.08, -0.1), Vector2(1.08, 0.12), Vector2(1.0, 0.12), Vector2(0.97, 0.36), Vector2(0.80, 0.66), Vector2(0.5, 0.88), Vector2(0.0, 0.98)], 28), Shapes.flat(Color(0.86, 0.88, 0.92), 0.5), at, Vector3.ZERO, Vector3.ONE * r)
	for i in 6: var d := Basis(Vector3.UP, TAU * i / 6) * Vector3(0, 0, 0.99 * r); Shapes.put(self, Shapes.box(0.22 * r, 0.12 * r, 0.05 * r, 0.0), glow(Color(1.0, 0.80, 0.42), 1.2), at + d + Vector3.UP * 0.24 * r, Vector3(0, 60 * i, 0))

func stars() -> void:
	var l := []
	for i in 420:
		var d := Vector3(rng.randfn(), rng.randfn(), rng.randfn()).normalized(); if d.y < -0.5: d.y = -d.y
		l.append(Transform3D(Basis.looking_at(d, Vector3.UP if absf(d.y) < 0.98 else Vector3.RIGHT).scaled(Vector3.ONE * rng.randf_range(0.5, 1.5) * (2.0 if i % 23 == 0 else 1.0)), d * 380.0 + Vector3(0, 0, -30)))
	var q := QuadMesh.new(); q.size = Vector2(1.5, 1.5); kit.many(self, q, star_mat(), l, false)
static func star_mat() -> StandardMaterial3D: var m := StandardMaterial3D.new(); m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; m.albedo_color = Color(0.95, 0.97, 1.0); m.cull_mode = BaseMaterial3D.CULL_DISABLED; return m
static func earth_mat() -> ShaderMaterial:
	var m := ShaderMaterial.new(); m.shader = Warm.code("""shader_type spatial; render_mode unshaded;
varying vec3 p; varying vec3 n;
float h(vec3 q){ return fract(sin(dot(q, vec3(127.1, 311.7, 74.7))) * 43758.5); }
float v(vec3 q){ vec3 i = floor(q), f = fract(q); f = f*f*(3.0-2.0*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 q){ return v(q) * 0.55 + v(q * 2.1) * 0.28 + v(q * 4.3) * 0.17; }
void vertex(){ p = NORMAL; n = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz); }
void fragment(){ float land = smoothstep(0.52, 0.55, fb(p * 2.3 + 3.0)); vec3 c = mix(vec3(0.03, 0.16, 0.46), mix(vec3(0.10, 0.30, 0.10), vec3(0.42, 0.34, 0.18), smoothstep(0.4, 0.7, v(p * 5.0))), land); c = mix(c, vec3(0.92), smoothstep(0.82, 0.90, abs(p.y) + 0.1 * v(p * 7.0)));
c = mix(c, vec3(0.95), smoothstep(0.52, 0.72, fb(p * vec3(3.0, 6.0, 3.0) + 11.0)) * 0.85); float l = clamp(dot(n, normalize(vec3(0.6, 0.5, 0.62))) * 1.5 + 0.25, 0.02, 1.0); float rim = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 2.5); ALBEDO = c * l + vec3(0.18, 0.42, 0.9) * rim * l; }"""); return m

func build() -> void:
	panels(); rng.seed = 5
	# --- 1. the switch, and a wall nobody can climb
	moon(7.6, -9.0, 0.0, 5.6); for i in 9: Shapes.put(self, Shapes.lathe([Vector2(0.0, -0.3), Vector2(0.8, -0.1), Vector2(0.95, 0.25), Vector2(0.55, 0.7), Vector2(0.0, 0.85)], 6), Shapes.flat(rock_c, 0.95), Vector3((-1.0 if i % 2 else 1.0) * rng.randf_range(4.7, 5.3), 0, 6.5 - i * 1.7), Vector3(0, i * 50, 0), Vector3.ONE * rng.randf_range(0.6, 1.2))
	switch(Vector3(1.9, 0, -5.2)); await breathe()
	# --- 2. the weight and the plate, under a glass roof
	fixed("box", Vector3(0, 1.5, -15.3), Vector3(11.2, 5.0, 12.6), stone_c); rock(Vector3(0, -0.9, -15.3), 5.6, 12.6); lamps(Vector3(-5.6, 3.86, -8.98), Vector3(5.6, 3.86, -8.98)); await breathe()
	for s: float in [-1.0, 1.0]: wall(Vector3(s * 5.3, 7.5, -15.4), Vector3(0.6, 7.0, 12.0), false); lamps(Vector3(s * 4.98, 6.4, -9.6), Vector3(s * 4.98, 6.4, -21.0))
	gate(-21.3, 4.0, 5.0, 7.0); roof(-8.4, -21.6, 11.0); switch(Vector3(3.2, 4.0, -20.4)); heavy_block(Vector3(2.8, 4.0, -13.2)); plate(Vector3(-1.9, 4.0, -16.6)).need = 80.0; await breathe()
	# --- 3. the long way over
	ground(-21.6, -25.6, 4.0, 3.6); switch(Vector3(2.5, 4.0, -23.6)); await breathe()
	ground(-34.0, -37.4, 3.4, 2.4); await breathe()
	# --- 4. the lift
	ground(-46.0, -60.0, 4.0, 5.6); switch(Vector3(3.2, 4.0, -53.6)); await breathe()
	fixed("box", Vector3(0, 6.0, -65.2), Vector3(11.2, 12.0, 10.4), stone_c); rock(Vector3(0, 0.1, -65.2), 5.6, 10.4); lamps(Vector3(-5.6, 11.86, -59.98), Vector3(5.6, 11.86, -59.98)); for s: float in [-2.0, 2.0]: lamps(Vector3(s, 4.0, -59.97), Vector3(s, 11.8, -59.97))
	lift = Gadgets.Lift.new(); lift.room = self; lift.position = Vector3(0, 3.88, -58.2); lift.rise = 7.97; add_child(lift); switch(Vector3(1.05, 0.15, -1.1), lift); await breathe()
	# --- 5. two doors, one after the other. The first opens when it is heavy, the second when it is light.
	fixed("box", Vector3(0, 9.5, -80.0), Vector3(11.2, 5.0, 20.0), stone_c); rock(Vector3(0, 7.1, -80.0), 5.6, 20.0); await breathe()
	for s: float in [-1.0, 1.0]: wall(Vector3(s * 5.3, 15.5, -76.4), Vector3(0.6, 7.0, 27.0), false); lamps(Vector3(s * 4.98, 14.4, -63.4), Vector3(s * 4.98, 14.4, -89.6))
	gate(-82.0, 12.0, 5.0, 7.0); gate(-89.7, 12.0, 5.0, 7.0); roof(-62.4, -90.0, 19.0); await breathe()
	switch(Vector3(3.4, 12.0, -66.0)); switch(Vector3(3.2, 12.0, -88.4)); heavy_block(Vector3(-3.0, 12.0, -68.0)); plate(Vector3(2.4, 12.0, -78.4)).need = 80.0
	floaty = balloon(Vector3(3.2, 12.0, -72.4)); part(self, "box", Vector3(1.5, 0.02, 1.5), mat(BLUE), Vector3(-2.7, 12.005, -77.0), Basis(), false); part(self, "box", Vector3(1.3, 0.024, 1.3), mat(Color(0.60, 0.62, 0.68)), Vector3(-2.7, 12.006, -77.0), Basis(), false)
	var o := fixed("box", Vector3(-2.7, 15.65, -77.0), Vector3(1.9, 0.3, 1.9), trim_c, Vector3.ZERO, 1.0, 0.0); o.collision_layer = 1; var a := fixed("box", Vector3(-4.3, 15.65, -77.0), Vector3(1.5, 0.22, 0.4), trim_c, Vector3.ZERO, 1.0, 0.0); a.collision_layer = 1
	plate(Vector3(-2.7, 15.5, -77.0), 1.5).rotation.x = PI; plates[-1].need = 0.5; await breathe()
	# --- 6. glass over nothing, and the weight has to come along
	ground(-90.0, -98.0, 12.0, 5.0); switch(Vector3(3.4, 12.0, -94.4)); heavy_block(Vector3(-2.4, 12.0, -94.6))
	for i in 6:
		for k in 3:
			var g := Gadgets.Glass.new(); g.room = self; g.position = Vector3((k - 1) * 1.6, 11.94, -99.0 - 2.0 * i); g.size = Vector3(1.6, 0.12, 2.0); add_child(g); panes.append(g)
	for s: float in [-2.45, 2.45]: fixed("box", Vector3(s, 12.02, -104.0), Vector3(0.10, 0.5, 12.0), trim_c, Vector3.ZERO, 1.0, 0.0)
	await breathe(); ground(-110.0, -121.0, 12.0, 5.6); for s: float in [-1.0, 1.0]: wall(Vector3(s * 5.3, 15.5, -115.6), Vector3(0.6, 7.0, 10.8), false)
	gate(-120.7, 12.0, 5.0, 7.0); roof(-110.6, -121.0, 19.0); switch(Vector3(3.4, 12.0, -119.4)); plate(Vector3(-2.4, 12.0, -116.0)).need = 80.0; await breathe()
	# --- the end
	ground(-121.0, -131.0, 12.0, 4.6); for s: float in [-1.0, 1.0]: Shapes.put(self, Shapes.can(0.05, 0.05, 2.4, 8), Shapes.flat(trim_c), Vector3(s * 3.4, 13.2, -129.4)); Shapes.put(self, Shapes.ball(0.17), glow(BLUE, 1.3), Vector3(s * 3.4, 14.5, -129.4))
	finish_at(Vector3(0, 13.0, -125.6), Vector3(4.6, 2, 3)); await breathe()
	# --- around it
	for p in [[-24, -3, -14, 4.5], [25, 1, -34, 5.0], [-26, 4, -56, 4.6], [26, 6, -78, 5.2], [-27, 9, -96, 5.0], [25, 10, -122, 4.6], [-18, 2, 12, 3.4]]:
		var at := Vector3(p[0], p[1], p[2]); var r: float = p[3]; Shapes.put(self, Shapes.lathe([Vector2(0.0, -1.25), Vector2(0.2, -0.95), Vector2(0.45, -0.5), Vector2(0.85, -0.12), Vector2(1.0, 0.0), Vector2(0.8, 0.06), Vector2(0.0, 0.09)], 11), Shapes.flat(rock_c, 0.95), at, Vector3.ZERO, Vector3.ONE * r); dome(at + Vector3(0, 0.08 * r, 0), r * 0.42); crater(at + Vector3(0.62 * r, 0.075 * r, 0.3 * r), r * 0.14); await breathe()
	earth = MeshInstance3D.new(); earth.mesh = Shapes.ball(1.0, 48) if not Shapes.few else SphereMesh.new(); earth.scale = Vector3.ONE * (46.0 if not Shapes.few else 92.0); earth.material_override = earth_mat(); earth.add_to_group("moves"); earth.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; earth.position = Vector3(-130, 84, -330); add_child(earth); stars()

# glass, so the light and the stars come in. The camera ignores it.
func roof(z1: float, z2: float, y: float) -> void:
	var mid := (z1 + z2) / 2; var long := absf(z1 - z2); var b := fixed("box", Vector3(0, y + 0.1, mid), Vector3(11.2, 0.16, long), stone_c); b.collision_layer = 1; var g: MeshInstance3D = b.get_child(0); g.material_override = Fx.paint(Color(0.55, 0.78, 1.0, 0.16)); g.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for i in 5: Shapes.put(self, Shapes.box(11.2, 0.2, 0.16, 0.02), Shapes.flat(trim_c), Vector3(0, y + 0.1, z1 + (z2 - z1) * i / 4.0))
	for x: float in [-1.9, 1.9]: Shapes.put(self, Shapes.box(0.12, 0.18, long, 0.02), Shapes.flat(trim_c), Vector3(x, y + 0.1, mid))

func _process(dt: float) -> void: if earth: earth.rotate_y(dt * 0.02)
# a tank full of something lighter than anything: when things weigh little, it goes up
var floaty: RigidBody3D
var panes: Array = []
func balloon(at: Vector3) -> RigidBody3D:
	var b := loose("box", at + Vector3.UP * 0.4, Vector3.ONE * 0.8, 10, Color(0.36, 0.72, 0.98), 0.6); b.linear_damp = 0.4; b.angular_damp = 2.0; b.can_sleep = false
	for y: float in [-0.36, 0.36]: Shapes.put(b, Shapes.box(0.83, 0.07, 0.83, 0.02), Shapes.flat(Color(0.92, 0.94, 0.97), 0.5), Vector3(0, y, 0))
	Shapes.put(b, Shapes.can(0.04, 0.2, 0.2, 16), Shapes.flat(Color(0.92, 0.94, 0.97), 0.5), Vector3(0, 0, 0)); for i in 4: var d := Basis(Vector3.UP, PI / 2 * i); Shapes.put(b, Shapes.box(0.08, 0.34, 0.02, 0.0), glow(Color.WHITE, 0.6), d * Vector3(0, -0.02, 0.405), Vector3(0, 90 * i, 0)); for s: float in [-1.0, 1.0]: Shapes.put(b, Shapes.box(0.07, 0.24, 0.02, 0.0), glow(Color.WHITE, 0.6), d * Vector3(s * 0.08, 0.09, 0.405), Vector3(0, 90 * i, s * 45))
	return b
func _physics_process(dt: float) -> void:
	super(dt)
	if floaty and light_: floaty.sleeping = false; floaty.apply_central_force(Vector3.UP * floaty.mass * (LIGHT + 1.6 - floaty.linear_velocity.y * 0.6))

func wire() -> void: doors[0].open = plates[0].on; doors[1].open = plates[1].on; doors[2].open = plates[2].on; doors[3].open = plates[3].on
func status() -> String: return super() + ("   Light" if light_ else "   Heavy")
func reset() -> void: super(); set_light(false); lift.back(); for g in panes: g.mend()
