# FIGHT STAGE: the flat roof of a tall house. In the middle a vent that blows whoever stands on it up into the air.
class_name RoofRoom
extends LabRoom
const X := 6.0                # half the roof
const Z := 4.6
const VENT := Vector3(0.6, 0, 0.0)
const HALF := 0.95
var t := 0.0
var live := false
var steam := CPUParticles3D.new()
var lid := Node3D.new()
const EVERY := 8.0
const WARN := 1.5
const BLOW := 1.1

func _init() -> void:
	webs = false; soft = true; fall_y = -7.0; title = "The Rooftop"; start = Vector3(0, 0, 3)
	sky = [Color(0.30, 0.50, 0.80), Color(0.80, 0.88, 0.94), Color(0.56, 0.66, 0.76)]
	corners = [Vector3(0, 0, 3), Vector3(4.2, 0, -1.2), Vector3(-3.6, 0, 1.0), Vector3(1.2, 0, -3.2)]; middle = Vector3(0, 0, 0.0); view = Vector3(0, 8.0, 13.2)
func light_up(e: Environment, s: DirectionalLight3D) -> void:
	s.rotation_degrees = Vector3(-46, 36, 0); s.light_color = Color(1.0, 0.93, 0.80); e.fog_enabled = true; e.fog_mode = Environment.FOG_MODE_DEPTH; e.fog_depth_begin = 40.0; e.fog_depth_end = 220.0; e.fog_density = 0.8; e.fog_light_color = Color(0.74, 0.84, 0.92); e.fog_sky_affect = 0.0

func build() -> void:
	var tar := Color(0.50, 0.53, 0.58); var brick := Color(0.74, 0.40, 0.32); var pale := Color(0.88, 0.86, 0.82); var metal := Color(0.70, 0.74, 0.78); var dark := Color(0.20, 0.22, 0.27); var teal := Color(0.24, 0.62, 0.66)
	fixed("box", Vector3(0, -0.5, 0), Vector3(X * 2, 1.0, Z * 2), tar); part(self, "box", Vector3(X * 2 - 0.3, 40, Z * 2 - 0.3), mat(brick, 1.0), Vector3(0, -21.0, 0), Basis(), false)
	part(self, "box", Vector3(X * 2 + 0.24, 0.3, Z * 2 + 0.24), mat(pale), Vector3(0, -0.62, 0), Basis(), false)
	await breathe()
	# low walls in the corners; between them the edge is open
	for sx: float in [-1.0, 1.0]: for sz: float in [-1.0, 1.0]:
		fixed("box", Vector3(sx * (X - 1.1), 0.19, sz * (Z - 0.12)), Vector3(2.2, 0.38, 0.24), pale, Vector3.ZERO, 1.0, 0.0); fixed("box", Vector3(sx * (X - 0.12), 0.19, sz * (Z - 0.9)), Vector3(0.24, 0.38, 1.3), pale, Vector3.ZERO, 1.0, 0.0)
	for i in 14: part(self, "box", Vector3(0.42, 0.012, 0.16), mat(Color(0.98, 0.78, 0.20)), Vector3(-3.4 + i * 0.523, 0.003, Z - 0.1), Basis(), false); part(self, "box", Vector3(0.42, 0.012, 0.16), mat(Color(0.98, 0.78, 0.20)), Vector3(-3.4 + i * 0.523, 0.003, -Z + 0.1), Basis(), false)
	# the stair house, air conditioning, a water tank behind
	fixed("box", Vector3(-4.3, 1.0, -3.0), Vector3(2.4, 2.0, 2.2), brick.lightened(0.10), Vector3.ZERO, 1.0, 0.0); fixed("box", Vector3(-4.3, 2.06, -3.0), Vector3(2.7, 0.14, 2.5), pale, Vector3.ZERO, 1.0, 0.0)
	part(self, "box", Vector3(0.9, 1.6, 0.06), mat(teal), Vector3(-4.3, 0.8, -1.88), Basis(), false); part(self, "ball", Vector3(0.05, 0, 0), mat(metal), Vector3(-3.97, 0.78, -1.82), Basis(), false)
	await breathe()
	fixed("box", Vector3(4.6, 0.42, 2.6), Vector3(1.3, 0.84, 1.0), metal, Vector3.ZERO, 0.9, 0.0); part(self, "can", Vector3(0.36, 0.03, 0), mat(dark), Vector3(4.6, 0.85, 2.6), Basis(), false); for i in 4: part(self, "box", Vector3(1.1, 0.05, 0.02), mat(dark), Vector3(4.6, 0.2 + i * 0.16, 3.105), Basis(), false)
	for c in [[Vector3(-2.6, 0, 3.3), 0.55, 9, Color(0.94, 0.62, 0.26)], [Vector3(-2.0, 0, -3.4), 0.62, 14, teal], [Vector3(3.4, 0, -3.3), 0.5, 7, Color(0.94, 0.62, 0.26)]]: crate(c[0], c[1], c[2], c[3])
	loose("can", Vector3(4.9, 0.45, 0.2), Vector3(0.3, 0.9, 0), 16, Color(0.33, 0.50, 0.78))
	await breathe()
	# the vent
	part(self, "box", Vector3(HALF * 2 + 0.3, 0.02, HALF * 2 + 0.3), mat(Color(0.98, 0.78, 0.20)), VENT + Vector3.UP * 0.002, Basis(), false); part(self, "box", Vector3(HALF * 2, 0.02, HALF * 2), mat(dark), VENT + Vector3.UP * 0.008, Basis(), false)
	lid.position = VENT + Vector3.UP * 0.03; lid.add_to_group("moves"); add_child(lid); for i in 9: part(lid, "box", Vector3(HALF * 2 - 0.1, 0.03, 0.09), mat(metal), Vector3(0, 0, -0.84 + i * 0.21), Basis(), false)
	steam.position = VENT + Vector3.UP * 0.1; steam.emitting = false; steam.amount = 22 if Shapes.few else 60; steam.lifetime = 0.7; steam.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX; steam.emission_box_extents = Vector3(0.75, 0.02, 0.75); steam.direction = Vector3.UP; steam.spread = 7.0; steam.initial_velocity_min = 6.0; steam.initial_velocity_max = 9.0; steam.gravity = Vector3(0, -3, 0); steam.scale_amount_min = 0.5; steam.scale_amount_max = 1.3
	var q := BoxMesh.new(); q.size = Vector3.ONE * 0.16; q.material = Fx.paint(Color(1, 1, 1, 0.55), true); steam.mesh = q; steam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; steam.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; add_child(steam)
	await city()

# the town below, all in one mesh with painted windows
func city() -> void:
	var b := TruckRoom.Brush.new(); var rng := RandomNumberGenerator.new(); rng.seed = 12; var tints := [Color(0.80, 0.74, 0.66), Color(0.66, 0.48, 0.42), Color(0.60, 0.66, 0.74), Color(0.84, 0.82, 0.78), Color(0.52, 0.58, 0.66), Color(0.76, 0.62, 0.50)]
	for ix in range(-5, 6):
		for iz in range(-7, 4):
			if absi(ix) <= 0 and iz in [-1, 0]: continue
			var at := Vector3(ix * 15.0 + rng.randf_range(-1.5, 1.5), 0, iz * 14.0 + rng.randf_range(-1.5, 1.5)); var w := rng.randf_range(8.0, 11.0); var d := rng.randf_range(8.0, 11.0)
			var top := rng.randf_range(-16.0, -4.0) if iz > -2 else rng.randf_range(-12.0, 1.0) + maxf(0.0, -iz - 3.0) * 1.6
			if absi(ix) <= 1 and iz >= -1: top = minf(top, -6.5)
			var c: Color = tints[rng.randi() % tints.size()]; var low := -44.0; b.box(Vector3(at.x, (top + low) / 2, at.z), Vector3(w, top - low, d), c); b.box(Vector3(at.x, top + 0.1, at.z), Vector3(w + 0.5, 0.5, d + 0.5), c.lightened(0.25)); b.box(Vector3(at.x + w * 0.2, top + 1.0, at.z - d * 0.15), Vector3(2.4, 1.6, 2.4), c.darkened(0.15))
			var glass := Color(0.26, 0.34, 0.44)
			for f in mini(7, int((top - low) / 2.6)):
				var y := top - 1.9 - f * 2.5
				for k in 4: b.box(Vector3(at.x - w / 2 + w * (k + 0.5) / 4, y, at.z + d / 2), Vector3(w * 0.15, 1.35, 0.08), glass if rng.randf() > 0.12 else Color(0.98, 0.88, 0.58))
				if ix != 0: for k in 3: b.box(Vector3(at.x - signf(ix) * w / 2, y, at.z - d / 2 + d * (k + 0.5) / 3), Vector3(0.08, 1.35, d * 0.18), glass)
		await breathe()
	var mi := MeshInstance3D.new(); mi.mesh = b.done(); var m := Shapes.flat(Color.WHITE, 0.9); m.vertex_color_use_as_albedo = true; mi.material_override = m; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(mi)

func go() -> void: live = true
func news() -> Array: return [snappedf(t, 0.001), 1 if live else 0]
func hear(a: Array, late: float) -> void:
	if a.size() < 2: return
	live = int(a[1]) == 1; if live and absf(float(a[0]) + late - t) > 0.05: t = fmod(float(a[0]) + late, EVERY)
func reset() -> void: super(); t = 0.0; live = false; steam.emitting = false
func inside(p: Vector3) -> bool: return absf(p.x - VENT.x) < HALF + 0.15 and absf(p.z - VENT.z) < HALF + 0.15
func _physics_process(dt: float) -> void:
	super(dt)
	if not live or game == null: return
	var was := t; t = fmod(t + dt, EVERY); var rest := EVERY - BLOW - WARN
	if was < rest and t >= rest: noise.emit(VENT, 0.7, "grab")
	lid.position.y = 0.03 + (0.02 * absf(sin(t * 47.0)) if t > rest else 0.0)
	var on := t > rest + WARN; if on != steam.emitting: steam.emitting = on; if on: noise.emit(VENT, 1.0, "swing"); 
	if not on: return
	for c: RagCat in get_tree().get_nodes_in_group("who"):
		if c.puppet or c.asleep or not c.visible or not inside(c.com) or c.com.y > 3.4: continue
		var out_ := c.flat(c.com - middle); c.push_all_by((Vector3.UP * 46.0 + out_.normalized() * 9.0) * dt * (1.0 - c.com.y / 5.0))
	for s in spawned: var p: Vector3 = s[0].global_position; if inside(p) and p.y < 3.0: s[0].apply_central_force(Vector3.UP * s[0].mass * 30.0)

func flee(c: RagCat) -> Vector3:
	var rest := EVERY - BLOW - WARN
	if not live or t < rest or not inside(c.com): return Vector3.ZERO
	var d := c.flat(c.com - VENT); return d.normalized() if d.length() > 0.05 else Vector3.RIGHT
