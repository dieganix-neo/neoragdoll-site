# The moment he makes it: time nearly stops, the star bursts, confetti, the camera swings round to his face, he throws his arms
# up and jumps, and the words slam in. Then the buttons.
class_name Finish
extends Node3D
var app: Node
var cat: RagCat
var cam: Camera3D
var t := 0.0                  # real seconds
var from := Transform3D()
var side := 0.0               # where the camera starts its turn
var shake := 0.0
var beat := 0
var focus := Vector3.ZERO

static func paper() -> StandardMaterial3D:
	var m := StandardMaterial3D.new(); m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; m.vertex_color_use_as_albedo = true; m.cull_mode = BaseMaterial3D.CULL_DISABLED; return m

func start(a: Node, mine := true) -> void:
	app = a; cat = app.cat if app.main.fight == null else app.main.fight.men[app.main.fight.winner].cat; cam = app.main.cam; from = cam.global_transform; focus = cat.com; Engine.time_scale = 0.22
	var d := cam.global_position - cat.com; side = atan2(d.x, d.z)
	app.sounds.play(cat.com, 1.0, "win" if mine else "pop"); app.sounds.play(cat.com, 0.8, "pop"); buzz(1.0, 0.35)
	var star: Vector3 = app.main.room.star.global_position if app.main.fight == null else cat.com + Vector3.UP * 1.4; confetti(star, Vector3.UP, 60, 5.0, 180.0); if app.main.fight == null: Fx.blob(self, star, Color(1.0, 0.93, 0.65, 0.9), true, 0.3, 2.2, 0.16)

func buzz(k: float, s: float) -> void:
	Input.start_joy_vibration(0, k * 0.6, k, s); if OS.has_feature("mobile") or OS.has_feature("web_android"): Input.vibrate_handheld(int(s * 200))

func confetti(at: Vector3, way: Vector3, n: int, fast: float, spread: float) -> void:
	var p := CPUParticles3D.new(); p.one_shot = true; p.explosiveness = 0.94; p.amount = n; p.lifetime = 4.5; p.direction = way; p.spread = spread; p.initial_velocity_min = fast * 0.45; p.initial_velocity_max = fast
	var weak: float = app.main.room.pull / RagCat.G; p.gravity = Vector3(0, -4.2 * maxf(weak, 0.35), 0); p.damping_min = 1.4; p.damping_max = 2.6; p.particle_flag_rotate_y = true; p.angle_min = 0.0; p.angle_max = 360.0; p.angular_velocity_min = -420.0; p.angular_velocity_max = 420.0; p.scale_amount_min = 0.7; p.scale_amount_max = 1.4
	var g := Gradient.new(); g.interpolation_mode = Gradient.GRADIENT_INTERPOLATE_CONSTANT; g.offsets = [0.0, 0.2, 0.4, 0.6, 0.8]; g.colors = [Color(0.98, 0.30, 0.32), Color(1.0, 0.80, 0.16), Color(0.20, 0.72, 0.98), Color(0.34, 0.85, 0.45), Color(0.98, 0.98, 1.0)]; p.color_initial_ramp = g
	var c := Curve.new(); c.add_point(Vector2(0, 1)); c.add_point(Vector2(0.8, 1)); c.add_point(Vector2(1, 0)); p.scale_amount_curve = c
	var q := QuadMesh.new(); q.size = Vector2(0.075, 0.12); q.material = paper(); q.center_offset = Vector3(0.03, 0, 0); p.mesh = q; p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; p.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; add_child(p); p.global_position = at; p.emitting = true

# he comes in running: without this he could sail over the end while he jumps for joy
func _physics_process(_dt: float) -> void:
	if is_instance_valid(cat) and t < 5.0: cat.push_all(-Vector3(cat.vel.x, 0, cat.vel.z) * 5.0)

func _process(dt: float) -> void:
	if not is_instance_valid(cat) or not is_instance_valid(cam): return
	var real := dt / maxf(Engine.time_scale, 0.001); t += real
	Engine.time_scale = lerpf(0.22, 1.0, smoothstep(0.35, 0.8, t))
	# --- the camera: round to his face, then slowly on
	var chest: Vector3 = cat.bones.Chest.get_global_transform_interpolated().origin; focus = focus.lerp(chest + Vector3.UP * 0.25, 1 - exp(-real * 7.0))
	var k := smoothstep(0.0, 1.5, t); var turn := side + (PI + 0.45) * k + 0.05 * maxf(0.0, t - 1.5)
	var back := lerpf(Vector2(from.origin.x - focus.x, from.origin.z - focus.z).length(), 3.7, k); var at := focus + Vector3(sin(turn) * back, lerpf(from.origin.y - focus.y, 0.15, k), cos(turn) * back)
	var see := cam.get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(focus, at, 16)); if not see.is_empty(): at = focus.lerp(see.position, 0.92)
	shake = maxf(0.0, shake - real * 2.6); var j := shake * shake * 0.10; at += Vector3(sin(t * 71.0), sin(t * 83.0 + 1.0), 0) * j
	cam.global_transform = Transform3D(Basis(), at).looking_at(focus + Vector3.DOWN * 0.05); cam.fov = lerpf(cam.fov, 52.0, 1 - exp(-real * 3.0))
	# --- him: arms up, facing the camera, jumping for joy
	var to := cam.global_position - cat.com; to.y = 0.0; var f := to.normalized(); var up := t > 0.25
	cat.wish = Vector3.ZERO; cat.want_hand.L = up; cat.want_hand.R = up; cat.aim = (f * (0.42 + 0.18 * sin(t * 9.0)) + Vector3.UP).normalized()
	if t > 0.9 and t < 5.0 and cat.grounded: cat.jump()
	while beat < CUES.size() and t >= CUES[beat][0]: call(CUES[beat][1]); beat += 1

const CUES := [[0.55, "cannons"], [0.95, "slam"], [1.45, "stamp"], [2.0, "cannons"]]
func cannons() -> void:
	var r := cam.global_basis.x; r.y = 0.0; r = r.normalized()
	for s: float in [-1.0, 1.0]: confetti(cat.com + r * s * 2.0 + Vector3.DOWN * 0.5, (Vector3.UP * 1.5 - r * s * 0.45).normalized(), 55, 8.5, 24.0)
	app.sounds.play(cat.com, 0.9, "pop"); buzz(0.5, 0.15)
func slam() -> void: shake = 1.0; app.sounds.play(cat.com, 0.8, "punch"); buzz(0.9, 0.2)
func stamp() -> void: if app.end_better and app.main.fight == null: shake = 0.6; app.sounds.play(cat.com, 0.7, "punch")
func stop() -> void: Engine.time_scale = 1.0; if is_instance_valid(cat): cat.want_hand.L = false; cat.want_hand.R = false
