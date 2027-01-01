# LEVEL 6: Frostbite Peak. New here: fire melts ice, and a snowboard that his feet click into. Pulled off, it is a thing like any other.
class_name SnowRoom
extends PuzzleRoom

var fires: Array[Frost.Fire] = []
var torches: Array[Frost.Torch] = []
var ices: Array[Frost.Ice] = []
var boards: Array[Frost.Board] = []
var cube: Frost.Cube
var basin: Frost.Ice
var cell: Gadgets.Door
var raft: AnimatableBody3D
var water: MeshInstance3D
var deep := 0.0                  # the water in the basin, metres
var drift := 0.0
const Y := -7.6
const POOL := [-87.0, -98.0]     # the basin
const FLOOR_ := Y - 2.8
const FULL := 2.45
const SNOW := Color(0.70, 0.79, 0.92)
# how high the ground is along the way: [z, y]
const WAY := [[9.0, 0.0], [-15.0, 0.0], [-33.0, -7.0], [-39.5, -7.0], [-46.4, Y], [-87.0, Y], [-98.0, FLOOR_], [-109.0, Y], [-127.0, -15.2], [-144.0, -16.4], [-150.0, -16.6], [-170.0, -24.6], [-188.0, -26.0], [-230.0, -26.0]]

func _init() -> void:
	super(); sight = 40.0; fall_y = -60.0; sky = [Color(0.16, 0.30, 0.62), Color(0.98, 0.78, 0.70), Color(0.50, 0.58, 0.76)]; title = "Frostbite Peak"
	stone_c = Color(0.40, 0.48, 0.62); trim_c = Color(0.27, 0.34, 0.48); rock_c = Color(0.48, 0.54, 0.65); wood_c = Color(0.50, 0.34, 0.24)
	spots = [[99.0, Vector3(0, 0, 3)], [-9.6, Vector3(1.2, 0, -10.2)], [-47.2, Vector3(0, Y, -49.0)], [-64.6, Vector3(0, Y, -65.4)], [-82.6, Vector3(0.8, Y, -83.4)], [-102.2, Vector3(1.6, Y, -103.2)]]
	hints = ["Ice does not like fire", "Too far to jump. Step onto the board", "Look down, hold on to the board and pull it off", "Ice is heavy. As long as it is ice", "Ice turns into water. Fire does not like water", "Bring the fire along, then ride"]

func ground_y(z: float) -> float:
	for i in WAY.size() - 1:
		if z > WAY[i + 1][0]: return lerpf(WAY[i][1], WAY[i + 1][1], clampf((z - WAY[i][0]) / (WAY[i + 1][0] - WAY[i][0]), 0.0, 1.0))
	return WAY[-1][1]
func lost(p: Vector3) -> bool: return p.y < ground_y(p.z) - 7.0
func light_up(e: Environment, s: DirectionalLight3D) -> void:
	e.ambient_light_color = Color(0.66, 0.76, 1.0); e.ambient_light_energy = 0.55; s.light_color = Color(1.0, 0.84, 0.70); s.light_energy = 0.72; s.rotation_degrees = Vector3(-46, 34, 0)

# how much fire there is at this box (0 none, 1 a torch right at it)
func warmth(at: Transform3D, size: Vector3) -> float:
	var all: Array = fires.map(func(f): return f.heat()); for q in torches: if q.lit: all.append(q.heat())
	var best := 0.0
	for p: Vector3 in all:
		var l := at.affine_inverse() * p; var d := (l - l.clamp(size * -0.5, size * 0.5)).length(); best = maxf(best, 1.0 - smoothstep(0.7, 1.45, d))
	return best
func wet(p: Vector3) -> bool: return deep > 0.05 and p.z < POOL[0] and p.z > POOL[1] and absf(p.x) < 5.0 and p.y < FLOOR_ + deep
func letgo(b: PhysicsBody3D) -> void: for c: RagCat in game.players(): for h in c.hands.values(): if h.mode == "hold" and h.body == b: c.drop(h)
func clicked_in() -> void: pass

func fire(at: Vector3) -> void: var f := Frost.Fire.new(); f.room = self; f.position = at; add_child(f); fires.append(f)
func torch(at: Vector3, yaw := 0.0) -> void:     # on a small stand, its flame over the edge
	fixed("box", at + Vector3.UP * 0.3, Vector3(0.62, 0.6, 0.40), trim_c, Vector3(0, yaw, 0)).add_to_group("no_grab"); var t := Frost.Torch.new(); t.room = self; t.transform = Transform3D(Basis(Vector3.UP, deg_to_rad(yaw)) * Basis(Vector3.BACK, -PI / 2), at + Vector3.UP * 0.67); add_child(t); torches.append(t)
func ice(at: Vector3, size: Vector3, secs := 2.6, holds: RigidBody3D = null) -> Frost.Ice: var i := Frost.Ice.new(); i.room = self; i.size = size; i.secs = secs; i.holds = holds; i.position = at; add_child(i); ices.append(i); return i
func snowboard(at: Vector3, yaw := 0.0) -> Frost.Board: var b := Frost.Board.new(); b.room = self; b.position = at; b.rotation.y = yaw; add_child(b); boards.append(b); return b

# walls wear snow here, not grass
func wall(at: Vector3, size: Vector3, green := true) -> void:
	super(at, size, false)
	if green: cap(Vector3(at.x, at.y + size.y / 2 + 0.12, at.z), size.x, size.z)
func cap(at: Vector3, x: float, z: float) -> void: Shapes.put(self, Shapes.box(x + 0.10, 0.22, z + 0.10, 0.10), Shapes.flat(SNOW, 0.95), at + Vector3.UP * 0.06)
func snow_floor(z1: float, z2: float, y: float, half: float) -> void: Shapes.put(self, Shapes.box(half * 2, 0.06, absf(z1 - z2), 0.02), Shapes.flat(SNOW, 0.95), Vector3(0, y - 0.018, (z1 + z2) / 2))
func pine(at: Vector3, k := 1.0) -> void:
	Shapes.put(self, Shapes.can(0.09 * k, 0.14 * k, 0.8 * k, 8), Shapes.flat(wood_c, 0.9), at + Vector3.UP * 0.4 * k)
	for i in 3: var r := (0.95 - 0.24 * i) * k; var y := (0.85 + 0.62 * i) * k; Shapes.put(self, Shapes.can(0.02, r, 0.95 * k, 10), Shapes.flat(Color(0.16, 0.38, 0.36), 0.95), at + Vector3.UP * y); Shapes.put(self, Shapes.can(0.01, r * 0.66, 0.62 * k, 10), Shapes.flat(SNOW, 0.95), at + Vector3.UP * (y + 0.19 * k))
func drift_at(at: Vector3, w: float) -> void: Shapes.put(self, Shapes.ball(1.0, 16), Shapes.flat(SNOW, 0.95), at, Vector3.ZERO, Vector3(w, w * 0.32, w * 0.8))

# a piste through these points [z, y], with snow banks beside it
func piste(pts: Array, half: float) -> void:
	for i in pts.size() - 1:
		var a := Vector3(0, pts[i][1], pts[i][0]); var b := Vector3(0, pts[i + 1][1], pts[i + 1][0]); var d := b - a; var long := d.length(); var tilt := rad_to_deg(asin(d.y / long)); var up := Vector3(0, -d.z, d.y).normalized()
		var s := fixed("box", (a + b) / 2 - up * 0.5, Vector3(half * 2, 1.0, long + 0.06), SNOW, Vector3(tilt, 0, 0), 1.0, 0.0); s.set_meta("snow", 1)
		for q: float in [-1.0, 1.0]: fixed("box", (a + b) / 2 + up * 0.10 + Vector3(q * (half + 0.1), 0, 0), Vector3(0.5, 0.8, long + 0.10), SNOW, Vector3(tilt, 0, 0), 0.2, 0.0)
		Shapes.put(self, Shapes.box(half * 1.5, 1.6, long * 0.9, 0.5), Shapes.flat(rock_c, 0.95), (a + b) / 2 - up * 1.5, Vector3(tilt, 0, 0))
func flag(at: Vector3, c: Color) -> void: Shapes.put(self, Shapes.can(0.025, 0.025, 1.5, 6), Shapes.flat(Color(0.25, 0.28, 0.35)), at + Vector3.UP * 0.75); Shapes.put(self, Shapes.box(0.42, 0.30, 0.02, 0.0), Shapes.flat(c), at + Vector3(0.22, 1.32, 0))

func build() -> void:
	stone(); rng.seed = 21
	# --- 1. a wall of ice in the doorway, and a torch
	hall(7.6, -9.0, 0.0); wall(Vector3(0, 2.3, 7.3), Vector3(10.0, 4.6, 0.6)); snow_floor(7.0, -8.3, 0.0, 5.0); await breathe()
	fire(Vector3(-3.0, 0, 1.0)); torch(Vector3(-3.0, 0, -0.4)); ice(Vector3(0, 0, -8.7), Vector3(1.86, 2.46, 0.70)); pine(Vector3(3.9, 0, 5.4), 1.1); pine(Vector3(-4.1, 0, 5.8), 0.9); drift_at(Vector3(4.6, 0, -5.6), 1.0); await breathe()
	# --- 2. the board and the gap
	island(-9.0, -15.0, 0.0, 4.0); snow_floor(-9.0, -15.0, 0.0, 4.0); snowboard(Vector3(0, 0.06, -12.8)); for s: float in [-1.0, 1.0]: wall(Vector3(s * 3.9, 0.45, -12.0), Vector3(0.5, 0.9, 6.0))
	await breathe(); piste([[-15.0, 0.0], [-17.0, -0.45], [-31.0, -6.1], [-33.5, -6.8], [-35.5, -6.95], [-37.3, -6.65], [-39.5, -5.95]], 3.2); await breathe()
	for s: float in [-1.0, 1.0]: for k in 3: flag(Vector3(s * 3.3, [-1.6, -4.4, -6.3][k], [-20.0, -27.0, -38.5][k]), Color(0.93, 0.30, 0.28))
	# --- 3. off with the board: it is the only weight here
	hall(-46.4, -64.0, Y); snow_floor(-46.4, -63.3, Y, 5.0); await breathe(); plate(Vector3(3.0, Y, -58.4), 1.7); pine(Vector3(-4.0, Y, -61.0), 1.0); drift_at(Vector3(-4.6, Y, -52.0), 1.0); await breathe()
	# --- 4. the block of ice holds the doors, the torch is for the ice behind them
	hall(-64.0, -82.0, Y); snow_floor(-64.0, -81.3, Y, 5.0); await breathe()
	wall(Vector3(1.3, Y + 2.3, -74.0), Vector3(0.6, 4.6, 5.2)); wall(Vector3(3.3, Y + 2.3, -76.3), Vector3(3.4, 4.6, 0.6)); wall(Vector3(3.3, Y + 3.55, -71.7), Vector3(3.4, 2.1, 0.6)); wall(Vector3(1.98, Y + 1.25, -71.7), Vector3(0.76, 2.5, 0.6), false); wall(Vector3(4.6, Y + 1.25, -71.7), Vector3(0.8, 2.5, 0.6), false)
	cell = small_door(Vector3(3.28, Y, -71.7)); cell.lift_ = 0.80; fire(Vector3(4.3, Y, -75.2)); torch(Vector3(3.0, Y, -75.3)); plate(Vector3(-0.9, Y, -75.6), 1.5); await breathe()
	cube = Frost.Cube.new(); cube.room = self; cube.position = Vector3(-3.4, Y + 0.36, -68.6); add_child(cube); ice(Vector3(0, Y, -82.5), Vector3(1.86, 2.46, 0.70)); pine(Vector3(-4.1, Y, -79.6), 0.9); await breathe()
	# --- 5. a basin: the ice in it is the water that lifts the raft
	fixed("box", Vector3(0, Y - 2.0, -84.5), Vector3(11.2, 4.0, 5.0), stone_c); snow_floor(-82.0, -87.0, Y, 5.0); island(-87.0, -98.0, FLOOR_, 5.6); fixed("box", Vector3(0, Y - 2.0, -100.0), Vector3(11.2, 4.0, 4.0), stone_c); snow_floor(-98.0, -101.4, Y, 5.0); await breathe()
	for s: float in [-1.0, 1.0]: wall(Vector3(s * 5.3, Y + 0.9, -92.0), Vector3(0.6, 7.4, 20.0))
	for z: float in [-86.85, -98.15]: fixed("box", Vector3(0, FLOOR_ + 1.4, z), Vector3(10.0, 2.79, 0.3), stone_c)
	gate(-101.7, Y, 5.0); ice(Vector3(0, Y, -101.7), Vector3(1.86, 2.46, 0.70)); fixed("box", Vector3(-4.2, FLOOR_ + 0.75, -87.8), Vector3(1.6, 1.5, 1.6), stone_c); await breathe()
	fire(Vector3(3.9, Y, -84.0)); torch(Vector3(2.6, Y, -83.6)); basin = ice(Vector3(0, FLOOR_, -90.6), Vector3(3.6, 2.1, 3.4), 6.0)
	raft = AnimatableBody3D.new(); raft.sync_to_physics = false; raft.collision_layer = 1 | 16; raft.physics_material_override = fric(1.0); raft.set_meta("v", Vector3.ZERO); raft.position = Vector3(0, FLOOR_ + 0.16, -94.4); add_child(raft)
	for i in 6: part(raft, "box", Vector3(0.42, 0.26, 2.5), mat(wood_c.lightened(0.10 * (i % 2))), Vector3(-1.1 + 0.44 * i, 0, 0), Basis(), false)
	for z: float in [-0.8, 0.8]: part(raft, "box", Vector3(2.7, 0.10, 0.22), mat(wood_c.darkened(0.25)), Vector3(0, 0.12, z), Basis(), false)
	var rc := CollisionShape3D.new(); var rb := BoxShape3D.new(); rb.size = Vector3(2.64, 0.30, 2.5); rc.shape = rb; raft.add_child(rc)
	water = Shapes.put(self, Shapes.box(10.0, 1.0, absf(POOL[0] - POOL[1]) - 0.3, 0.0), Frost.water_mat(), Vector3(0, FLOOR_, (POOL[0] + POOL[1]) / 2)); water.add_to_group("moves"); water.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; water.visible = false; await breathe()
	# --- 6. a board in the ice, and the long way down
	island(-102.0, -109.0, Y, 4.0); snow_floor(-102.0, -109.0, Y, 4.0); for s: float in [-1.0, 1.0]: wall(Vector3(s * 3.9, Y + 0.45, -105.8), Vector3(0.5, 0.9, 6.4))
	ice(Vector3(0, Y, -106.4), Vector3(1.0, 0.75, 1.9), 3.2, snowboard(Vector3(0, Y + 0.2, -106.4))); await breathe()
	piste([[-109.0, Y], [-111.0, -8.05], [-126.0, -14.5], [-128.5, -15.2], [-130.5, -15.4], [-132.5, -15.1], [-135.0, -14.35]], 3.4); await breathe()
	piste([[-143.0, -16.2], [-150.0, -16.7], [-152.0, -17.2], [-167.0, -23.6], [-169.5, -24.3], [-171.5, -24.5], [-173.5, -24.2], [-176.0, -23.4]], 3.8); await breathe()
	for s: float in [-1.0, 1.0]: for q in [[-114.0, -9.3], [-121.0, -12.3], [-134.5, -14.4]]: flag(Vector3(s * 3.5, q[1], q[0]), Color(0.98, 0.72, 0.20))
	for s: float in [-1.0, 1.0]: for q in [[-146.0, -16.4], [-155.0, -18.5], [-162.0, -21.5], [-175.5, -23.5]]: flag(Vector3(s * 3.9, q[1], q[0]), Color(0.30, 0.55, 0.95))
	for q in [[-1.5, -156.5], [1.7, -161.5]]: var y := lerpf(-17.2, -23.6, (absf(q[1]) - 152.0) / 15.0); fixed("can", Vector3(q[0], y + 0.5, q[1]), Vector3(0.10, 1.6, 0), wood_c, Vector3.ZERO, 0.2, 0.0); pine(Vector3(q[0], y - 0.1, q[1]), 1.0)
	island(-184.0, -212.0, -26.0, 5.6); snow_floor(-184.0, -212.0, -26.0, 5.6); fixed("box", Vector3(0, -25.3, -211.6), Vector3(11.0, 1.4, 0.8), SNOW, Vector3.ZERO, 1.0, 0.0); for s: float in [-1.0, 1.0]: fixed("box", Vector3(s * 5.4, -25.6, -198.0), Vector3(0.5, 0.8, 27.6), SNOW, Vector3.ZERO, 0.2, 0.0); pine(Vector3(s * 4.6, -26.0, -206.0), 1.3)
	finish_at(Vector3(0, -25.0, -202.0), Vector3(10, 2.4, 6)); await breathe()
	for p in [[-20, 3, -6, 4.0], [21, -4, -30, 4.6], [-22, -8, -56, 4.2], [20, -5, -78, 4.0], [-19, -9, -104, 4.4], [21, -16, -128, 4.8], [-21, -20, -152, 4.4], [20, -28, -180, 4.6], [-20, -27, -204, 4.0]]:
		var at := Vector3(p[0], p[1], p[2]); var r: float = p[3]; Shapes.put(self, Shapes.lathe([Vector2(0.0, -1.3), Vector2(0.2, -0.95), Vector2(0.5, -0.5), Vector2(0.9, -0.12), Vector2(1.0, 0.0), Vector2(0.0, 0.03)], 9), Shapes.flat(rock_c, 0.95), at, Vector3.ZERO, Vector3.ONE * r); drift_at(at, r * 0.96)
		for i in 4: pine(at + Basis(Vector3.UP, TAU * i / 4 + r) * Vector3(0, r * 0.2, r * 0.5), 0.9 + 0.35 * (i % 3))
		await breathe()
	for d in [doors[0], doors[3]]: d.hide()
	flakes(); clouds()

# falling snow: small squares around the camera, moved by the graphics chip
static func flake_mat() -> ShaderMaterial:
	var m := ShaderMaterial.new(); m.shader = Warm.code("""shader_type spatial; render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;
void vertex(){ vec3 b = vec3(26.0, 14.0, 26.0); vec3 p = MODEL_MATRIX[3].xyz; float s = fract(p.x * 7.31 + p.z * 3.17); p += vec3(sin(TIME * 0.9 + s * 40.0) * 0.6 + TIME * 0.7, -TIME * (1.1 + s * 0.8), cos(TIME * 0.7 + s * 30.0) * 0.6);
vec3 c = CAMERA_POSITION_WORLD; p = c + mod(p - c, b) - b * 0.5; float r = 0.016 + 0.016 * s;
vec3 q = INV_VIEW_MATRIX[0].xyz * VERTEX.x + INV_VIEW_MATRIX[1].xyz * VERTEX.y; POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(p + q * r, 1.0); }
void fragment(){ vec2 d = UV - 0.5; ALBEDO = vec3(1.0); ALPHA = 0.85 * (1.0 - smoothstep(0.3, 0.5, length(d))); }"""); return m
func flakes() -> void:
	var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; var q := QuadMesh.new(); q.size = Vector2(2, 2); mm.mesh = q; mm.instance_count = 260 if Shapes.few else 700
	for i in mm.instance_count: mm.set_instance_transform(i, Transform3D(Basis(), Vector3(rng.randf() * 26.0, rng.randf() * 14.0, rng.randf() * 26.0)))
	var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.material_override = flake_mat(); mi.custom_aabb = AABB(Vector3(-400, -400, -600), Vector3(800, 800, 1200)); mi.add_to_group("moves"); add_child(mi)

func wire() -> void:
	doors[0].open = true; doors[1].open = plates[0].on; doors[2].open = plates[1].on; cell.open = plates[1].on; doors[3].open = true

func _physics_process(dt: float) -> void:
	super(dt)
	if star == null: return
	# what fell off the mountain is put back
	if Engine.get_physics_frames() % 30 == 3:
		for s in spawned:
			var b: RigidBody3D = s[0]
			if not b.freeze and b.global_position.y < ground_y(b.global_position.z) - 6.0: b.linear_velocity = Vector3.ZERO; b.angular_velocity = Vector3.ZERO; b.transform = s[1]; b.reset_physics_interpolation(); if b is Frost.Torch: b.back()
	# the basin: the more of its ice is gone, the higher the water
	var was := deep; deep = move_toward(deep, FULL * (1.0 - basin.left), dt * 0.9); var top := FLOOR_ + deep
	water.visible = deep > 0.02; water.scale.y = maxf(0.01, deep); water.position.y = FLOOR_ + deep / 2
	var old := raft.position; var y := maxf(FLOOR_ + 0.16, top + 0.10)
	if deep > FULL - 0.05: drift += dt      # a full basin: the raft goes to and fro
	raft.position = Vector3(0, y, -92.5 - 3.95 * clampf(1.35 * cos(drift * 0.42 - 1.207), -1.0, 1.0)); raft.set_meta("v", (raft.position - old) / dt)
	if deep < 0.05: return
	for s in spawned:
		var b: RigidBody3D = s[0]
		if not b.freeze and wet(b.global_position - Vector3.UP * 0.1): b.sleeping = false; b.apply_central_force(Vector3.UP * b.mass * RagCat.G * 1.25 - b.linear_velocity * b.mass * 2.2); b.apply_torque(-b.angular_velocity * 0.4)
	if game: for c: RagCat in game.players(): if not c.puppet and not c.asleep: swim(c, top)
func swim(c: RagCat, top: float) -> void:
	var m := c.motor.global_position
	if not wet(m): return
	# he swims: held up to the chest, slowed down, and off the top he can jump out
	var under := clampf((top - m.y) / 0.55, 0.0, 1.6); c.push_all(Vector3.UP * (RagCat.G * under - c.vel.y * 3.0) - c.flat(c.vel) * 1.6 + c.wish * 5.5); c.fly_t = 0.0
	if top - m.y < 0.75: c.air_t = minf(c.air_t, 0.08)
func reset() -> void:
	for b in boards: b.back()
	super(); for i in ices: i.back()
	for t in torches: t.back()
	cube.back(); deep = 0.0; drift = 0.0
