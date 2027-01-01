# AN ECHO: a recorder keeps what he does for a few seconds, and then a see-through copy of him does it again.
# It weighs what he weighs, it can push buttons, and where it stops it stands like a post: he can climb on it.
class_name Echo
extends Node3D

const STEP := 1.0 / 30.0
var room: PuzzleRoom
var tint := Color(0.45, 0.65, 1.0)
var secs := 10.0
var takes: Array = []            # [bones, ball, hands out, palms] 30 times a second
var names: Array = []
var mode := "empty"              # empty, record, play, stay
var t := 0.0
var skel: Skeleton3D
var body := RigidBody3D.new()    # its weight
var post := AnimatableBody3D.new()
var rest := {}
var turn := {}
var up_: Dictionary = {}
var shown := 0.0
var palms: Array = []
var out: Array = [false, false]
var mat_: ShaderMaterial
signal ended

static func stuff(c: Color) -> ShaderMaterial:
	var m := ShaderMaterial.new(); m.shader = Warm.code("""shader_type spatial; render_mode cull_back, depth_draw_always, shadows_disabled, unshaded;
uniform vec4 tint : source_color = vec4(0.5, 0.7, 1.0, 1.0); uniform float show = 1.0;
void fragment(){ float f = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 1.8); float b = 0.5 + 0.5 * sin(FRAGCOORD.y * 0.9 - TIME * 5.0);
ALBEDO = mix(tint.rgb * 0.85, vec3(1.0), f * 0.55); ALPHA = clamp(0.42 + 0.5 * f + 0.05 * b, 0.0, 1.0) * show; }"""); m.set_shader_parameter("tint", c); return m

func _ready() -> void:
	body.name = "Motor"; body.mass = 53.0; body.freeze_mode = RigidBody3D.FREEZE_MODE_KINEMATIC; body.freeze = true; body.collision_layer = 0; body.collision_mask = 0
	var cs := CollisionShape3D.new(); var sp := SphereShape3D.new(); sp.radius = 0.2; cs.shape = sp; body.add_child(cs); add_child(body)
	post.sync_to_physics = false; post.collision_layer = 0; post.collision_mask = 0; post.physics_material_override = room.fric(1.0); var c2 := CollisionShape3D.new(); var cy := CylinderShape3D.new(); cy.radius = 0.30; cy.height = 1.2; c2.shape = cy; c2.position.y = 0.6; post.add_child(c2); add_child(post)
	hide()
# the copy of his body, made when it is needed: he may look different by then
func dress(c: RagCat) -> void:
	if skel: skel.owner = null; get_child(-1).queue_free(); skel = null
	var s: Node3D = load("res://models/%s%s" % [c.model, "_lite.scn" if Shapes.few else ".glb"]).instantiate(); add_child(s); s.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	skel = s.find_child("Skeleton3D", true, false); mat_ = stuff(tint)
	for k in skel.get_children(): if k is MeshInstance3D: k.material_override = mat_; k.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; k.extra_cull_margin = 4.0
	rest = c.rest; turn = c.rest_basis; names = c.order

var who: RagCat
func record(c: RagCat) -> void: clear(); who = c; dress(c); mode = "record"; t = 0.0
func finish() -> void:
	if takes.size() < 4: clear(); return
	play(); ended.emit()
func play() -> void:
	if takes.size() < 4 or mode == "record" and false: return
	solid(false); mode = "play"; t = -0.5; show(); body.collision_layer = RagCat.BALL
func clear() -> void: mode = "empty"; takes.clear(); solid(false); hide(); body.collision_layer = 0; body.position = Vector3(0, -80, 0); out = [false, false]
func solid(on: bool) -> void: post.collision_layer = (1 | 16) if on else 0

func _physics_process(dt: float) -> void:
	var c: RagCat = who if is_instance_valid(who) else null
	if c == null or mode == "empty": return
	t += dt
	if mode == "record":
		while takes.size() * STEP <= t:
			takes.append([c.order.map(func(n): return c.bones[n].global_transform), c.motor.global_position, [c.hands.L.mode != "rest", c.hands.R.mode != "rest"], [c.palm(c.hands.L), c.palm(c.hands.R)]])
		if t >= secs: finish()
		return
	var last := (takes.size() - 1) * STEP; var i := clampi(int(maxf(t, 0.0) / STEP), 0, takes.size() - 1)
	body.global_position = takes[i][1]; out = takes[i][2] if t > 0.0 and mode == "play" else [false, false]; palms = takes[i][3]
	if mode == "play" and t >= last: mode = "stay"
	if mode == "stay" and post.collision_layer == 0:
		var p: Vector3 = takes[-1][1] + Vector3.DOWN * 0.2; post.global_position = p
		if c.flat(c.motor.global_position - p).length() > 0.56 or c.motor.global_position.y > p.y + 1.4: solid(true)
func pushes(at: Vector3) -> bool:
	if mode != "play": return false
	for k in 2: if out[k] and (palms[k] as Vector3).distance_to(at) < 0.50: return true
	return false

func _process(dt: float) -> void:
	if mode not in ["play", "stay"] or skel == null: shown = 0.0; return
	shown = move_toward(shown, 1.0, dt * 3.0); mat_.set_shader_parameter("show", shown)
	var f := clampf(t / STEP, 0.0, takes.size() - 1.001); var a: Array = takes[int(f)][0]; var b: Array = takes[mini(int(f) + 1, takes.size() - 1)][0]; var k := f - int(f); var inv := skel.global_transform.affine_inverse(); up_.clear()
	for i in names.size(): up_[names[i]] = (a[i] as Transform3D).interpolate_with(b[i], k)
	for i in skel.get_bone_count():
		var n := skel.get_bone_name(i)
		if not up_.has(n): var p := skel.get_bone_name(skel.get_bone_parent(i)); up_[n] = (up_[p] as Transform3D) * Transform3D(Basis(), rest[n] - rest[p])
		var q: Transform3D = up_[n]; skel.set_bone_global_pose(i, inv * Transform3D(q.basis * (turn[n] as Basis), q.origin))

# the post with two buttons: one keeps what he does next, the other one shows it again
class Desk extends Node3D:
	var room: PuzzleRoom
	var echo := Echo.new()
	var tint := Color(0.45, 0.65, 1.0)
	var secs := 10.0
	var rec := Gadgets.Press.new()
	var again := Gadgets.Press.new()
	var num := Label3D.new()
	func _ready() -> void:
		var dark := Shapes.flat(Color(0.20, 0.18, 0.28), 0.6); var s := StaticBody3D.new(); s.collision_layer = 1 | 16; var cs := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = Vector3(1.5, 1.34, 0.30); cs.shape = b; cs.position.y = 0.67; s.add_child(cs); add_child(s)
		Shapes.put(s, Shapes.box(1.5, 1.34, 0.30, 0.06), dark, Vector3(0, 0.67, 0)); var glow := Shapes.flat(tint); glow.emission_enabled = true; glow.emission = tint; glow.emission_energy_multiplier = 0.6; Shapes.put(s, Shapes.box(1.54, 0.05, 0.34, 0.02), glow, Vector3(0, 1.36, 0))
		rec.room = room; rec.own = tint; rec.flips = true; rec.position = Vector3(-0.36, 0.92, 0.15); add_child(rec); rec.pressed.connect(push)
		again.room = room; again.own = Color(0.92, 0.92, 0.95); again.flips = true; again.position = Vector3(0.40, 0.92, 0.15); again.scale = Vector3.ONE * 0.72; add_child(again); again.pressed.connect(func(): if echo.mode in ["play", "stay"]: echo.play(); room.noise.emit(global_position, 0.8, "light"))
		for q in [["RECORD", -0.36], ["AGAIN", 0.40]]: room.tag(self, q[0], Vector3(q[1], 0.40, 0.156), Vector3.ZERO, 0.0014)
		num.font_size = 128; num.pixel_size = 0.0036; num.outline_size = 0; num.shaded = false; num.position = Vector3(0, 1.72, 0); num.billboard = BaseMaterial3D.BILLBOARD_ENABLED; num.modulate = tint.lightened(0.4); add_child(num)
		echo.room = room; echo.tint = tint; echo.secs = secs; room.add_child(echo); room.echoes.append(echo); echo.ended.connect(func(): room.noise.emit(global_position, 1.0, "light"))
	func push() -> void:
		if echo.mode == "record" and echo.t > 0.8: echo.finish()
		elif echo.mode != "record": echo.record(room.game.closest(rec.global_position)); room.noise.emit(global_position, 1.0, "good"); room.hint.emit("Recording")
	var was := -1
	func _process(_dt: float) -> void:
		var n := ceili(echo.secs - echo.t) if echo.mode == "record" else -1
		if n != was: was = n; num.text = str(n) if n >= 0 else ""; if n >= 0 and n <= 3: room.noise.emit(global_position, 0.8, "tick")
	func back() -> void: echo.clear(); rec.back(); again.back()
