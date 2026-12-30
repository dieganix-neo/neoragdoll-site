# The mind of a character that nobody plays. It presses the same buttons you do: which way to go, where to look, which hand.
#   target   stands there and takes it
#   fighter  leaves you alone until you hit him, then fights back
#   bully    comes for you as soon as you get close
class_name Fighter
extends Node

var cat: RagCat
var main: Node3D
var kind := "fighter"
var home := Vector3.ZERO
var home_yaw := 0.0
var angry := false
var wait := 0.6               # time to the next punch
var press := 0.0              # how long the button stays down
var hand := "L"
var side := 1.0
var side_t := 0.0
var back_t := 0.0
var hop_t := 0.0
var saw_wind := false
var bar: MeshInstance3D
var bar_mat: ShaderMaterial

func setup() -> void:
	cat.got_hit.connect(on_hit)
	bar = MeshInstance3D.new(); var q := QuadMesh.new(); q.size = Vector2(0.62, 0.075); bar.mesh = q
	bar_mat = ShaderMaterial.new(); bar_mat.shader = Shader.new()
	bar_mat.shader.code = """shader_type spatial; render_mode unshaded, cull_disabled, shadows_disabled;
uniform float hp = 1.0;
void vertex(){ MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0], INV_VIEW_MATRIX[1], INV_VIEW_MATRIX[2], MODEL_MATRIX[3]); }
void fragment(){ vec2 p = (UV - 0.5) * vec2(0.62, 0.075); vec2 d = abs(p) - vec2(0.31, 0.0375) + 0.0375;
if (length(max(d, 0.0)) > 0.0375) discard;
vec2 e = abs(p) - vec2(0.30, 0.0275) + 0.0275; bool in_ = length(max(e, 0.0)) < 0.0275 && UV.x < hp * 0.968 + 0.016;
ALBEDO = in_ ? mix(vec3(0.85, 0.08, 0.05), vec3(0.12, 0.62, 0.25), smoothstep(0.25, 0.7, hp)) : vec3(0.02, 0.03, 0.05); }"""
	bar.material_override = bar_mat; bar.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	bar.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; bar.visible = false; add_child(bar)

func on_hit(from: RagCat) -> void:
	wait = maxf(wait, randf_range(0.25, 0.45))
	if kind != "target" and from == main.cat: angry = true

func go_home() -> void:
	angry = false; wait = 0.6; press = 0.0; back_t = 0.0; cat.hp = 100.0
	cat.want_hand.L = false; cat.want_hand.R = false; cat.place(home, home_yaw)

func _process(_dt: float) -> void:
	bar.visible = cat.hp < 99.5
	bar_mat.set_shader_parameter("hp", clampf(cat.hp / 100.0, 0.0, 1.0))
	bar.global_position = cat.bones.Head.get_global_transform_interpolated().origin + Vector3.UP * 0.62

func _physics_process(dt: float) -> void:
	var me: RagCat = cat
	var foe: RagCat = main.cat
	if me.com.y < -8.0: go_home()
	if foe == null or foe.bones.is_empty(): return
	var gap := me.flat(foe.com - me.com)
	var d := gap.length()
	var to := gap / maxf(d, 0.01)
	me.wish = Vector3.ZERO; me.sprint = false; me.guard = false
	me.want_hand.L = false; me.want_hand.R = false
	var ahead := Basis(Vector3.UP, me.facing).z
	if me.state != RagCat.STAND: me.aim = ahead; press = 0.0; return
	if kind == "bully" and d < 5.5 and foe.state == RagCat.STAND: angry = true
	if angry and d > 13.0: angry = false
	if kind == "target" or not angry:
		# back to his spot, then turn round to face the way he started
		var way := me.flat(home - me.motor.global_position)
		if way.length() > 0.45: me.wish = way.normalized() * minf(1.0, way.length()); me.aim = me.wish.normalized()
		else:
			me.aim = Basis(Vector3.UP, home_yaw).z; me.turn_to = home_yaw
		return
	var eye: Vector3 = (foe.bones.Head.global_position * 0.55 + foe.bones.Chest.global_position * 0.45) if side > 0.0 else foe.bones.Chest.global_position
	me.aim = (eye - me.bones.Chest.global_position - Vector3.UP * 0.12).normalized()
	me.guard = true
	if foe.state != RagCat.STAND:
		# you are down: he backs off and throws his arms up
		if d < 1.9: me.wish = -to * 0.8
		else: me.guard = false; me.aim = (to + Vector3.UP * 3.0).normalized(); me.want_hand.L = true; me.want_hand.R = true
		wait = 0.9
		return
	side_t -= dt; back_t -= dt; hop_t -= dt; wait -= dt; press -= dt
	if side_t <= 0.0: side_t = randf_range(0.6, 1.6); side = [-1.0, 1.0][randi() % 2]
	# sees your fist go back: sometimes he steps out of the way
	var wind := false
	for h in foe.hands.values(): if h.mode == "wind": wind = true
	if wind and not saw_wind and d < 1.5 and randf() < 0.35: back_t = 0.32
	saw_wind = wind
	var across := Vector3(to.z, 0, -to.x) * side
	var near := 0.80 * me.reach
	if back_t > 0.0: me.wish = (-to + across * 0.5).normalized()
	elif d > near + 0.35: me.wish = to; me.sprint = d > 4.5
	elif d < near - 0.20: me.wish = -to * 0.6
	else: me.wish = across * 0.30 + to * clampf((d - near) * 2.0, -0.4, 0.4)
	if wait <= 0.0 and d < near + 0.22 and back_t <= 0.0 and absf(wrapf(atan2(to.x, to.z) - me.facing, -PI, PI)) < 0.5:
		hand = "R" if hand == "L" else "L"; press = 0.05
		# quick one-two, or a longer breather and a step back
		if randf() < 0.45: wait = 0.34
		else:
			wait = randf_range(0.7, 1.25)
			if randf() < 0.5: hop_t = 0.30
	if press > 0.0: me.want_hand[hand] = true
	if hop_t > 0.0 and hop_t < 0.05: back_t = randf_range(0.2, 0.4); hop_t = 0.0
