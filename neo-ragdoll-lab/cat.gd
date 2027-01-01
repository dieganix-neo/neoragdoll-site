# RIG 2: the active ragdoll you see, carried by a hidden heavy ball.
#   Motor   a 25 kg ball at foot level. Walking, running, stopping and jumping are forces on it.
#   Pin     locks the pelvis above the ball and leaves every turning axis free.
#   Limbs   light solid parts. Springs in the joints chase the pose of rig 1 (anim.gd).
# Layers: 1 = world, 2 = the ball (touches 1 only), 3 = limbs (touch 1 and other limbs, never 2),
#         4 = loose things (also on 1), 5 = fixed things (also on 1).
class_name RagCat
extends Node3D

signal got_hit(by: RagCat)     # by is null when a thing hit him
signal thud(where: Vector3, power: float, kind: String)

const TRUNK := ["Hips", "Spine", "Chest", "Neck", "Head"]
const SPRINGY := ["Ear1_L", "Ear2_L", "Ear1_R", "Ear2_R", "Belly"]
enum { STAND, LIMP, RISE }

# SIZE. A giga one is the same body scaled up the way nature does it: lengths times s, weights times s*s*s,
# speeds times the root of s. His own clock runs slower by that root too, so every time in here still fits.
var size := 1.0
var s3 := 1.0                 # weights and forces
var s4 := 1.0                 # muscles and other turning forces
var sv := 1.0                 # speeds and times
var R := 0.20                 # radius of the ball
var pin := 0.244             # pelvis height above the middle of the ball
var MOTOR_KG := 25.0
const G := 12.5               # gravity: a bit more than real, so that he feels heavy
const WALK := 2.4             # metres a second
const RUN := 4.9
const JUMP := 5.85            # take-off speed (1.37 m high)
const AIR := 0.3              # how much steering is left in the air
const WORLD := 1; const BALL := 2; const LIMB := 4; const LOOSE := 8
const KG := {"Hips": 3.0, "Spine": 2.5, "Chest": 3.0, "Neck": 1.0, "Head": 3.0, "UpperArm": 1.4, "LowerArm": 1.1, "Hand": 1.0, "UpperLeg": 1.8, "LowerLeg": 1.4, "Foot": 1.0, "Tail": 0.3}

# settings (the test panel changes these)
var muscle := 1.0
var balance := 1.0
var punch_power := 1.0

# input
var wish := Vector3.ZERO      # which way to go, world space, length 0..1
var sprint := false
var aim := Vector3.FORWARD    # where the camera looks
var want_hand := {"L": false, "R": false}
var want_web := {"L": false, "R": false}      # a web from that hand, as long as it is true
var reel := 0.0               # metres of web still to wind in (minus: to let out)
var reel_now := 0.0           # this tick
var want_jump := false        # jump button is down
var hold_limp := false
var want_kick := false        # tap: kick, hold: lie down; with jump: dropkick or backflip (moves.gd)
var want_duck := false        # tap: headbutt, hold: duck and crawl
var want_sit := false
var want_lift := false        # holding something: over his head. Otherwise he shows off
var hurts := true             # his moves can hurt other players
var moves := Moves.new(self)

var model := "doll"           # doll or neo
var npc := false              # nobody plays him: a Fighter does (fighter.gd)
var tint := Color.WHITE
var worn: Array[Node] = []    # hat, glasses and so on (outfit.gd)
var far: Far                  # played on another computer (far.gd)
var puppet := false           # stands in the menu: no physics, the pose is set by hand
var asleep := false           # far away from everything: costs nothing until somebody comes near
var swing_push := 3.0         # how hard he can swing himself on a rope
var tumbling := false         # falling down the shaft
var guard := false            # fists up, eyes on the other one
var turn_to := INF
# Nobody has health. Every blow is an energy in joules; what the body part passes on to his head is `shock`.
# It fades within seconds. Past 100 he is knocked out. The only way to die is to fall out of the map.
var shock := 0.0
var hurt_t := 9.0             # time since the last real blow
var down_for := 1.4
var sore := {}                # part -> time until the same knock may count again
var rush := Vector3.ZERO      # how he was running a moment ago: two bodies meeting stop each other at once
var last_blow := ""           # for the tests
var aim_point := Vector3.INF  # what the dot in the middle of the screen is on
var anim := CatAnim.new()
var bones := {}               # name -> RigidBody3D
var info := {}                # name -> spring numbers
var joints := {}
var order: Array[String] = []
var rest := {}                # bone head position in the T-pose
var mass := 0.0               # everything, ball included
var limb_mass := 0.0
var motor: RigidBody3D
var skel: Skeleton3D
var face: MeshInstance3D      # mesh with a blink, if there is one
var ghost: Node3D
var ghost_skel: Skeleton3D
var ghost_ball: MeshInstance3D
var rest_basis := {}

var state := STAND
var state_t := 0.0
var tone := 1.0               # how hard the muscles work right now
var facing := 0.0             # yaw he is steering towards
var vel := Vector3.ZERO
var com := Vector3.ZERO
var last_vel := Vector3.ZERO
var grounded := false
var ground_y := 0.0
var ground_n := Vector3.UP
var ground_mu := 1.0
var ground_v := Vector3.ZERO  # speed of whatever he stands on
var ground_o: Object
var air_t := 0.0
var jump_buf := 0.0           # a press just before landing still counts
var jump_cool := 0.0
var fly_t := 9.0              # time since a web last carried him
var hop_t := 9.0              # time since the last take-off
var tilt_t := 0.0
var pull := 0.0               # hanging: 0 = looking up, arms long .. 1 = looking down, arms pull to the waist
var over := false             # chest is above the ledge and he is rolling onto it
var over_y := 0.0
var over_t := 0.0
var over_dir := Vector3.ZERO
var legs := 0.0               # how far the ball is tucked up under him while he climbs
var pinj: Generic6DOFJoint3D
var hands := {}
var rate := 240.0
var spring_state := {}
var blink_t := 2.0
var self_rids: Array[RID] = []
var foot_down := {"L": false, "R": false}
var ghost_shift := Vector3.ZERO
var reach := 1.0              # arm length compared with Neo's
var assist := 0.0
var dbg := ""

class Hand:
	var side: String
	var s: float
	var mode := "rest"        # rest, wind, strike, reach, hold, gun, web
	var web: Web
	var web_was := false
	var gun: Gun
	var t := 0.0
	var tap := false
	var was := false
	var hit := false
	var top := 0.0            # fastest this punch has been
	var near := 0.0
	var foe := false
	var mark := Vector3.INF   # aim assist: what this hand goes for, INF when it just follows the camera
	var joint: Generic6DOFJoint3D
	var body: PhysicsBody3D
	var local := Vector3.ZERO # grip point on the thing
	var grip := Vector3.ZERO  # grip point on the hand
	var sense: Area3D

func setup(at: Vector3, yaw := 0.0) -> void:
	rate = Engine.physics_ticks_per_second
	s3 = size * size * size; s4 = s3 * size; sv = sqrt(size); R = 0.20 * size; MOTOR_KG = 25.0 * s3
	var s5 := s4 * size
	facing = yaw; add_to_group("who")
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://models/%s_ragdoll.json" % model))
	var scene: Node3D = load("res://models/%s%s" % [model, "_lite.scn" if Shapes.few else ".glb"]).instantiate()
	add_child(scene)
	scene.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	skel = scene.find_child("Skeleton3D", true, false)
	for c in skel.get_children():
		if c is MeshInstance3D:
			c.extra_cull_margin = 4.0
			if npc and model == "doll":
				var paint := StandardMaterial3D.new(); paint.albedo_color = tint; paint.roughness = 0.55; c.material_override = paint
			if model == "neo":
				var fur := ShaderMaterial.new(); fur.shader = load("res://models/neo.gdshader"); c.material_override = fur
			if c.get_blend_shape_count() > 0 and c.find_blend_shape_by_name("Blink") >= 0: face = c
	for i in skel.get_bone_count():
		var n := skel.get_bone_name(i)
		rest[n] = skel.get_bone_global_rest(i).origin * size
		rest_basis[n] = skel.get_bone_global_rest(i).basis.orthonormalized()
	pin = rest.Hips.y + 0.004 * size - R
	reach = (absf(rest.Hand_L.x - rest.UpperArm_L.x) + 0.09 * size) / 0.51
	var turn := Basis(Vector3.UP, yaw)
	var skin := PhysicsMaterial.new(); skin.friction = 0.4
	var slick := PhysicsMaterial.new(); slick.friction = 0.0
	# --- the ball
	motor = RigidBody3D.new(); motor.name = "Motor"; motor.mass = MOTOR_KG; motor.can_sleep = false
	motor.collision_layer = BALL; motor.collision_mask = WORLD | BALL
	var grippy := PhysicsMaterial.new(); grippy.friction = 1.0; motor.physics_material_override = grippy
	var ms := CollisionShape3D.new(); var mb := SphereShape3D.new(); mb.radius = R; ms.shape = mb; motor.add_child(ms)
	motor.linear_damp = 0.0; motor.angular_damp = 0.5; motor.contact_monitor = true; motor.max_contacts_reported = 6
	add_child(motor); motor.global_position = at + Vector3.UP * R; motor.reset_physics_interpolation()
	self_rids.append(motor.get_rid()); mass = MOTOR_KG
	var lift: Vector3 = Vector3.UP * (R + pin - rest.Hips.y)
	for i in skel.get_bone_count():
		var n := skel.get_bone_name(i)
		if n in SPRINGY: continue
		var d: Dictionary = data.bones[n]
		var b := RigidBody3D.new()
		b.name = n
		b.mass = KG[n.get_slice("_", 0).rstrip("12345")] * s3
		b.can_sleep = false
		b.collision_layer = LIMB; b.collision_mask = WORLD | LIMB
		b.physics_material_override = slick if "Leg" in n or "Foot" in n else skin
		b.linear_damp = 0.02; b.angular_damp = 0.3
		b.add_to_group("cat"); b.set_meta("who", self)
		var pa: Vector3 = zup(d.collider.a) * size - rest[n]
		var pb: Vector3 = zup(d.collider.b) * size - rest[n]
		var r: float = d.collider.r * size
		if n.begins_with("Tail"): r *= 0.72
		if n.begins_with("LowerLeg"): r *= 0.7
		var cs := CollisionShape3D.new()
		if d.collider.type == "sphere" or pa.distance_to(pb) < 0.03:
			var sp := SphereShape3D.new(); sp.radius = r; cs.shape = sp
		else:
			var cp := CapsuleShape3D.new(); cp.radius = r; cp.height = pa.distance_to(pb) + 2 * r; cs.shape = cp
			cs.basis = Basis(Quaternion(Vector3.UP, (pb - pa).normalized()))
		cs.position = (pa + pb) / 2
		b.add_child(cs)
		b.center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
		b.center_of_mass = cs.position
		var l: float = pa.distance_to(pb) + 2 * r
		# (a bit of extra turning weight keeps the muscles steady)
		var inr := maxf(b.mass * (0.25 * r * r + l * l / 12.0), 0.012 * s5)
		if n in TRUNK: inr = (0.12 if n == "Neck" else 0.38) * s5
		elif "Leg" in n: inr = maxf(inr, 0.06 * s5)
		elif "Foot" in n: inr = 0.035 * s5
		elif "Arm" in n: inr = maxf(inr, 0.018 * s5)
		elif "Tail" in n: inr = maxf(inr, 0.012 * s5)
		b.inertia = Vector3.ONE * inr
		b.contact_monitor = true
		b.max_contacts_reported = 6
		add_child(b)
		b.global_transform = Transform3D(turn, at + lift + turn * rest[n])
		b.reset_physics_interpolation()
		bones[n] = b; order.append(n); mass += b.mass; limb_mass += b.mass; self_rids.append(b.get_rid())
		info[n] = {"parent": skel.get_bone_name(skel.get_bone_parent(i)) if skel.get_bone_parent(i) >= 0 else "", "inr": inr, "kids": []}
	for n in order:
		if info[n].parent != "": info[info[n].parent].kids.append(n)
	for i in order.size():
		for j in range(i + 1, order.size()):
			if not may_touch(order[i], order[j]):
				bones[order[i]].add_collision_exception_with(bones[order[j]])
	for n in order:
		if info[n].parent != "": make_joint(n)
		make_drive(n)
	for h in [["L", 1.0], ["R", -1.0]]:
		var hd := Hand.new(); hd.side = h[0]; hd.s = h[1]; hands[h[0]] = hd
		hd.sense = Area3D.new(); hd.sense.collision_layer = 0; hd.sense.collision_mask = WORLD | LIMB; hd.sense.monitorable = false; hd.sense.monitoring = false
		var ss := CollisionShape3D.new(); var sb := SphereShape3D.new(); sb.radius = 0.12 * size; ss.shape = sb; hd.sense.add_child(ss)
		hd.sense.position = Vector3(0.09 * hd.s * size, 0, 0); bones["Hand_" + hd.side].add_child(hd.sense)
	for n in SPRINGY:
		spring_state[n] = {"a": Vector3.ZERO, "v": Vector3.ZERO, "last": Vector3.ZERO, "lv": Vector3.ZERO}
	# --- the pin: pelvis locked above the middle of the ball, free to turn
	var pj := Generic6DOFJoint3D.new(); add_child(pj); pj.global_position = motor.global_position
	pinj = pj; pj.node_a = pj.get_path_to(bones.Hips); pj.node_b = pj.get_path_to(motor)
	for k in 3:
		[pj.set_flag_x, pj.set_flag_y, pj.set_flag_z][k].call(Generic6DOFJoint3D.FLAG_ENABLE_LINEAR_LIMIT, true)
		[pj.set_flag_x, pj.set_flag_y, pj.set_flag_z][k].call(Generic6DOFJoint3D.FLAG_ENABLE_ANGULAR_LIMIT, false)
	if not npc: make_ghost()
	anim.update(0.001, 0, Vector3.BACK, 0)

func zup(a: Array) -> Vector3: return Vector3(a[0], a[2], -a[1])

func may_touch(a: String, b: String) -> bool:
	var arm := func(n: String): return n.begins_with("LowerArm") or n.begins_with("Hand")
	var core := func(n: String): return n in ["Hips", "Spine", "Chest", "Head"] or n.begins_with("UpperLeg")
	var low := func(n: String): return n.begins_with("LowerLeg") or n.begins_with("Foot")
	if arm.call(a) and core.call(b) or arm.call(b) and core.call(a): return true
	if a.right(1) != b.right(1) and (arm.call(a) and arm.call(b) or low.call(a) and low.call(b)): return true
	return false

func make_joint(n: String) -> void:
	var p: String = info[n].parent
	var j := Generic6DOFJoint3D.new()
	add_child(j)
	# joint x runs along the bone, joint y is the hinge
	var along: Vector3 = Vector3.UP
	var hinge := Vector3.RIGHT
	if "Arm" in n or "Hand" in n:
		along = Vector3.RIGHT * (1.0 if n.ends_with("L") else -1.0); hinge = Vector3.UP
	elif "Leg" in n: along = Vector3.DOWN
	elif "Foot" in n: along = Vector3.BACK
	elif "Tail" in n: 
		var i := int(n.right(1))
		along = (rest["Tail%d" % mini(i + 1, 5)] - rest["Tail%d" % (mini(i + 1, 5) - 1)]).normalized()
	var z := along.cross(hinge).normalized()
	j.global_transform = Transform3D(bones[n].global_basis * Basis(along, hinge, z), bones[n].global_position)
	j.node_a = j.get_path_to(bones[p]); j.node_b = j.get_path_to(bones[n])
	# twist, bend low, bend high, sideways (degrees)
	var lim := [30., -35., 35., 30.]
	if n.begins_with("UpperArm"): lim = [80., -115., 115., 100.]
	elif n.begins_with("LowerArm"): lim = [60., -125., 125., 15.]
	elif n.begins_with("Hand"): lim = [40., -45., 45., 40.]
	elif n.begins_with("UpperLeg"): lim = [40., -100., 100., 45.]
	elif n.begins_with("LowerLeg"): lim = [10., -120., 120., 8.]
	elif n.begins_with("Foot"): lim = [15., -50., 50., 15.]
	elif n.begins_with("Tail"): lim = [15., -45., 45., 45.]
	# knees and elbows only bend one way
	if n.begins_with("LowerLeg"): lim[1] = -125.; lim[2] = 6.
	if n.begins_with("LowerArm"):
		if n.ends_with("L"): lim[1] = -6.
		else: lim[2] = 6.
		if n.ends_with("L"): lim[2] = 125.
	var ax := [[-lim[0], lim[0]], [lim[1], lim[2]], [-lim[3], lim[3]]]
	for k in 3:
		var f: Callable = [j.set_flag_x, j.set_flag_y, j.set_flag_z][k]
		var s: Callable = [j.set_param_x, j.set_param_y, j.set_param_z][k]
		f.call(Generic6DOFJoint3D.FLAG_ENABLE_LINEAR_LIMIT, true)
		f.call(Generic6DOFJoint3D.FLAG_ENABLE_ANGULAR_LIMIT, true)
		s.call(Generic6DOFJoint3D.PARAM_ANGULAR_LOWER_LIMIT, deg_to_rad(ax[k][0]))
		s.call(Generic6DOFJoint3D.PARAM_ANGULAR_UPPER_LIMIT, deg_to_rad(ax[k][1]))
	joints[n] = j

func subtree(n: String, about: Vector3) -> float:
	var c: Vector3 = rest[n] + bones[n].center_of_mass
	var i: float = info[n].inr + bones[n].mass * c.distance_squared_to(about)
	for k in info[n].kids: i += subtree(k, about)
	return i

func make_drive(n: String) -> void:
	# springs: stiffness in newton metres per radian. Arms are set by what the hands do.
	var p: String = info[n].parent
	info[n].boost = 1.0; info[n].prev = Quaternion.IDENTITY
	if p == "": return
	var w := 18.0
	if "Leg" in n or "Foot" in n: w = 32.0
	elif "Tail" in n: w = 9.0
	w /= sv
	var inert := subtree(n, rest[n])
	var own: float = info[n].inr + bones[n].mass * bones[n].center_of_mass.length_squared()
	for k in info[n].kids: own += bones[k].mass * (rest[k] as Vector3).distance_squared_to(rest[n])
	var pin_: float = info[p].inr + bones[p].mass * (rest[p] + bones[p].center_of_mass - rest[n]).length_squared()
	info[n].axis = (bones[n].center_of_mass as Vector3).normalized()
	info[n].inert = inert
	info[n].top = 0.30 * rate * minf(own, pin_)                       # most damping one tick can take
	info[n].twist = 0.22 * rate * minf(info[n].inr, info[p].inr)
	info[n].k = minf(inert * w * w, info[n].top * w)
	info[n].w = w

# the physics now takes more or fewer steps a second
func retune() -> void:
	var by := Engine.physics_ticks_per_second / rate; rate = Engine.physics_ticks_per_second
	if is_equal_approx(by, 1.0): return
	for n in order:
		if not info[n].has("top"): continue
		info[n].top *= by; info[n].twist *= by
		if not "Arm" in n and not "Hand" in n: info[n].k = minf(info[n].inert * info[n].w * info[n].w, info[n].top * info[n].w)

const ARM_SHARE := {"UpperArm": 1.0, "LowerArm": 0.5, "Hand": 0.18}
func arm_stiffness(side: String, newton: float) -> void:
	for a in ARM_SHARE: info[a + "_" + side].k = newton * ARM_SHARE[a] * s4

func make_ghost() -> void:
	ghost = load("res://models/%s%s" % [model, "_lite.scn" if Shapes.few else ".glb"]).instantiate()
	add_child(ghost)
	ghost.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	ghost_skel = ghost.find_child("Skeleton3D", true, false)
	var m := ShaderMaterial.new()
	m.shader = Shader.new()
	m.shader.code = """shader_type spatial; render_mode unshaded, cull_back, depth_draw_always;
void fragment(){ float f = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 1.6);
ALBEDO = mix(vec3(0.1,0.55,1.0), vec3(0.7,0.95,1.0), f); ALPHA = 0.16 + 0.75 * f; }"""
	for c in ghost_skel.get_children():
		if c is MeshInstance3D: c.material_override = m; c.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; c.extra_cull_margin = 4.0
	ghost_ball = MeshInstance3D.new(); var sm := SphereMesh.new(); sm.radius = R; sm.height = R * 2; ghost_ball.mesh = sm
	var gm := ShaderMaterial.new(); gm.shader = Shader.new()
	gm.shader.code = """shader_type spatial; render_mode unshaded, cull_back, depth_test_disabled, depth_draw_never;
varying vec3 q; void vertex(){ q = VERTEX; }
void fragment(){ float f = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 2.0); float s = step(0.5, fract(atan(q.y, q.z) / 6.2831853 * 6.0));
ALBEDO = mix(vec3(0.95,0.22,0.02), vec3(1.0,0.5,0.05), s); ALPHA = 0.5 + 0.45 * f; }"""
	ghost_ball.material_override = gm; ghost_ball.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	ghost_ball.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; ghost_ball.visible = false; add_child(ghost_ball)
	ghost.visible = false

# ---------------------------------------------------------------- one physics tick

func _physics_process(dt: float) -> void:
	if bones.is_empty() or puppet or asleep: return
	if far: far.step(dt); return
	var real := dt
	dt /= sv          # his own clock
	hurt_t += dt
	shock *= exp(-real * 0.45)
	knocks(real)
	state_t += dt; jump_cool -= dt; jump_buf -= dt; hop_t += dt; fly_t = 0.0 if webbed() else fly_t + dt
	sense(dt)
	think(dt); moves.think(dt)
	if not webbed(): reel = 0.0
	reel_now = clampf(reel, -Web.REEL * real, Web.REEL * real); reel -= reel_now
	for h in hands.values(): hand_step(h, dt)
	climb(dt)
	pose_rig(dt)
	muscles(real)
	upright()
	# a small step into the punch when the other one stands a little too far away
	var own := wish; var ran := sprint
	for h: Hand in hands.values():
		if h.foe and h.mark != Vector3.INF and h.mode in ["wind", "strike"] and not h.hit:
			var gap := flat(h.mark - com); if gap.length() > 0.62 * size: wish = gap.normalized(); sprint = true
	var near := moves.step_in(); if near != Vector3.ZERO: wish = near; sprint = true
	roll(dt); wish = own; sprint = ran
	leap()
	for h in hands.values(): hand_force(h, dt)
	moves.force(dt)
	last_vel = vel
	if Engine.get_physics_frames() % 24 == get_instance_id() % 24: untangle()

# A hand that went through a thin roof in a hard fall stays stuck under it, and he stands there bent double. Seen from the chest it is
# behind something solid: after a moment that arm (or leg) may pass through things until it is back on his side.
const CHAINS := [["UpperArm_L", "LowerArm_L", "Hand_L"], ["UpperArm_R", "LowerArm_R", "Hand_R"], ["UpperLeg_L", "LowerLeg_L", "Foot_L"], ["UpperLeg_R", "LowerLeg_R", "Foot_R"]]
var stuck := [0, 0, 0, 0]
func untangle() -> void:
	for i in 4:
		var h: Hand = hands.L if i == 0 else hands.R if i == 1 else null
		var calm_ := state == STAND and grounded and (h == null or h.mode == "rest") and moves.act == ""
		var from: Vector3 = bones.Chest.global_position if i < 2 else bones.Hips.global_position
		var hit := ray(from, bones[CHAINS[i][2]].global_position) if calm_ else {}
		var bad: bool = not hit.is_empty() and not hit.collider is RigidBody3D
		if stuck[i] >= 4 and not bad: for n in CHAINS[i]: bones[n].collision_mask = WORLD | LIMB
		stuck[i] = stuck[i] + 1 if bad else 0
		if stuck[i] == 4: for n in CHAINS[i]: bones[n].collision_mask = 0

func still(on: bool) -> void:
	for b in bones.values() + [motor]:
		b.freeze_mode = RigidBody3D.FREEZE_MODE_STATIC; b.freeze = on
		if not on: b.linear_velocity = Vector3.ZERO; b.angular_velocity = Vector3.ZERO; b.sleeping = false

func set_puppet(on: bool) -> void: puppet = on; still(on)
func sleep(on: bool) -> void:
	if on != asleep: asleep = on; still(on)

# puts every part where the pose says, hips at that place
func hold_pose(hips: Transform3D, pose: Dictionary) -> void:
	var glob := {}
	for n in order:
		var pa: String = info[n].parent; var own: Quaternion = pose.get(n, Quaternion.IDENTITY)
		glob[n] = Transform3D(hips.basis * Basis(own), hips.origin) if pa == "" else (glob[pa] as Transform3D) * Transform3D(Basis(own), (rest[n] as Vector3) - rest[pa])
		bones[n].global_transform = glob[n]
	motor.global_position = hips.origin + Vector3.DOWN * pin

# down the shaft he goes, head over heels, until he hits something
func tumble() -> void: tumbling = true; set_state(LIMP); down_for = 99.0

func gravity() -> float: return PhysicsServer3D.area_get_param(get_world_3d().space, PhysicsServer3D.AREA_PARAM_GRAVITY)

func ray(from: Vector3, to: Vector3) -> Dictionary:
	return get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(from, to, WORLD, self_rids))

func sense(dt: float) -> void:
	com = motor.mass * motor.global_position; vel = motor.mass * motor.linear_velocity
	for n in order:
		var b: RigidBody3D = bones[n]
		com += b.mass * (b.global_transform * b.center_of_mass)
		vel += b.mass * b.linear_velocity
	com /= mass; vel /= mass
	# ground check: a short ray straight down from the middle of the ball
	var at := motor.global_position
	var r := ray(at, at + Vector3.DOWN * (R + 0.09 * size))
	var on: bool = not r.is_empty() and r.normal.y > 0.55
	var where: Vector3 = r.position if on else Vector3.ZERO
	var nrm: Vector3 = r.normal if on else Vector3.UP
	var o: Object = r.collider if on else null
	if not on:
		# the ball can rest on an edge with nothing right under its middle
		var st := PhysicsServer3D.body_get_direct_state(motor.get_rid())
		for i in st.get_contact_count():
			if st.get_contact_local_normal(i).y > 0.6:
				on = true; where = st.get_contact_collider_position(i); nrm = st.get_contact_local_normal(i); o = st.get_contact_collider_object(i)
	if hop_t < 0.12: on = false
	if on:
		if not grounded and air_t > 0.18:
			thud.emit(where, clampf(0.25 - last_vel.y * 0.09, 0.3, 1.0), "step")
		ground_n = ground_n.lerp(nrm, 1 - exp(-dt * 40)).normalized()
		ground_y = where.y; ground_o = o
		ground_mu = 1.0; ground_v = Vector3.ZERO
		if o is PhysicsBody3D and o.physics_material_override: ground_mu = minf(1.0, o.physics_material_override.friction)
		if o is RigidBody3D: ground_v = o.linear_velocity + o.angular_velocity.cross(where - o.global_transform * o.center_of_mass)
		elif o and o.has_meta("v"): ground_v = o.get_meta("v")
		air_t = 0.0
	else:
		air_t += dt; ground_v = Vector3.ZERO; ground_n = ground_n.lerp(Vector3.UP, 1 - exp(-dt * 6)).normalized()
		ground_y = minf(ground_y, at.y - R)
		if air_t > 0.1: ground_y = at.y - R
	grounded = on
	for s in ["L", "R"]:
		var d: bool = grounded and anim.planted(anim.phase + (0.0 if s == "L" else 0.5)) > 0.5
		if d and not foot_down[s] and anim.amount > 0.3: thud.emit(bones["Foot_" + s].global_position, 0.16 + flat(vel).length() * 0.06, "step")
		foot_down[s] = d

func hanging() -> bool:
	for h: Hand in hands.values():
		if h.mode != "hold" or not carries(h.body): continue
		# something he can push around only counts when he really hangs on it: otherwise he is just moving it
		if h.body is RigidBody3D and not h.body.is_in_group("hang") and not over and not (air_t > 0.08 and (hop_t < 2.0 or air_t > 0.4)): continue
		if air_t > 0.08 or over: return true
		# feet still on the floor, hands on an edge: he is told to pull himself up
		if (want_jump or aim.y < -0.35) and not (h.body is RigidBody3D) and (h.body.global_transform * h.local).y > motor.global_position.y + 0.40: return true
	return false

# things that can hold him up: anything fixed, very heavy, or hung from above (ropes)
func carries(b: PhysicsBody3D) -> bool:
	return is_instance_valid(b) and (heavy(b) or b.is_in_group("hang"))

func heavy(b: PhysicsBody3D) -> bool:
	return not (b is RigidBody3D) or b.freeze or b.mass > 60.0

func set_state(s: int) -> void:
	state = s; state_t = 0.0; tilt_t = 0.0

func knock_out() -> void:
	if far: return
	if state != LIMP:
		set_state(LIMP)
		# knees go, and whatever way he was moving is the way he falls
		var d := flat(vel) * 0.4 + Vector3(randf_range(-1, 1), 0, randf_range(-1, 1)).normalized()
		d = d.normalized()
		for e in [["Head", 9.0], ["Chest", 11.0], ["Spine", 6.0]]: bones[e[0]].apply_central_impulse(d * e[1] * s3 * sv)
		for h in hands.values():
			if h.mode == "hold": drop(h)
			if h.gun: h.gun.let_go()

func think(dt: float) -> void:
	var up: float = bones.Hips.global_basis.y.y
	match state:
		STAND:
			tilt_t = tilt_t + dt if up < 0.35 and moves.w < 0.3 and not hanging() and not over else 0.0
			if tilt_t > 0.6 and balance > 0.3: set_state(LIMP)
			# a hard bang: a long fall, or hit by something heavy
			# (only the speed he loses in the bang counts: landing off a swing he runs on)
			var bang := last_vel - vel
			if not hanging() and bang.length() > 3.0 * sv and hop_t > 0.2 and last_vel.dot(bang.normalized()) > (10.2 if fly_t > 2.0 else 15.8) * sv: set_state(LIMP)
		LIMP:
			if not hold_limp and state_t > down_for and (vel.length() < 0.8 * sv or state_t > down_for + 2.6): set_state(RISE); down_for = 1.4; shock = minf(shock, 25.0)
		RISE:
			if state_t > 0.9: set_state(STAND)
	if hold_limp and state != LIMP: set_state(LIMP)
	# knocked out: balance and movement drop to nothing, that's all it takes
	var goal := 1.0
	if state == LIMP: goal = 0.10 if tumbling else 0.02
	elif hurt_t < 0.16: goal = 0.45       # a blow loosens him for a moment
	elif state == RISE: goal = smoothstep(0.0, 0.7, state_t)
	elif shock > 30.0: goal = lerpf(1.0, 0.62, clampf((shock - 30.0) / 70.0, 0.0, 1.0))      # groggy
	tone = lerpf(tone, goal, 1 - exp(-dt * (30.0 if goal < tone else 10.0)))

func jump() -> void: jump_buf = 0.13

func flat(v: Vector3) -> Vector3: return Vector3(v.x, 0, v.z)

# ---------------------------------------------------------------- the ball: walking, running, stopping

func top_speed() -> float: var v := moves.speed(); return (v if v >= 0.0 else RUN if sprint else WALK) * sv

func roll(_dt: float) -> void:
	motor.angular_damp = 0.5
	if state != STAND or over:
		if state != STAND: motor.angular_damp = 4.0
		return
	if board: return      # (it does the driving)
	# pushing a crate: the ball must not roll up its side
	if hop_t > 0.6 and motor.linear_velocity.y > 0.05 and ground_n.y > 0.97 and not hanging():
		for h: Hand in hands.values():
			if h.mode == "hold" and h.body is RigidBody3D and not h.body.is_in_group("hang"):
				motor.apply_central_force(Vector3.DOWN * mass * minf(motor.linear_velocity.y * 40.0, 18.0)); break
	var g := gravity()
	var moving := wish.length() > 0.05
	var want := wish * top_speed()
	var v := motor.linear_velocity - ground_v
	if grounded:
		# along the slope, not into it
		var along := want.slide(ground_n)
		if along.length() > 0.01: along = along.normalized() * want.length()
		var a := (along - v.slide(ground_n)) * (11.0 if moving else 9.0) / sv
		var most := minf(15.0 if moving else 13.0, ground_mu * maxf(g, 3.0) * 1.7)   # no grip, no push: ice
		a = a.limit_length(most)
		# hold still on a slope he can stand on
		if ground_n.y > 0.72 and ground_mu > 0.3: a -= (Vector3.DOWN * g).slide(ground_n)
		motor.apply_central_force(a * mass)
		if not moving and ground_mu > 0.3: motor.angular_damp = 30.0
		if ground_o is RigidBody3D and is_instance_valid(ground_o) and not ground_o.freeze:
			var f := (-a * mass).limit_length(ground_o.mass * 12.0)
			ground_o.apply_force(f, motor.global_position + Vector3.DOWN * R - ground_o.global_position)
	elif moving and not hanging():
		var a := (want - flat(v)) * 9.0 / sv
		var push := a.limit_length(15.0 * AIR * (1.6 if webbed() else 1.0))
		# steering must not slow him down when he is already going that way, only bend his path
		if flat(v).length() > want.length() and push.dot(flat(v)) < 0.0 and want.dot(flat(v)) > 0.0: push = push.slide(flat(v).normalized())
		motor.apply_central_force(push * MOTOR_KG)
		for n in order: bones[n].apply_central_force(push * bones[n].mass)

# ---------------------------------------------------------------- balance and turning

func lean_goal(n: String) -> Quaternion:
	var q: Quaternion = anim.pose.Hips
	if n != "Hips": q = q * (anim.pose.Spine as Quaternion)
	if n == "Chest": q = q * (anim.pose.Chest as Quaternion)
	return q

func upright() -> void:
	if state == LIMP or moves.act == "flip": return
	var grip := balance * tone
	if over: grip *= 0.9
	elif hanging(): grip *= lerpf(0.4, 0.7, pull)
	elif not grounded: grip *= 0.8
	var yaw := Basis(Vector3.UP, facing)
	var busy := 0.35 if hands.L.mode in ["wind", "strike"] or hands.R.mode in ["wind", "strike"] else 1.0
	# name, stay-up spring, its damping, turning spring, its damping
	for e in [["Hips", 480.0, 34.0, 95.0, 11.0], ["Spine", 260.0, 18.0, 60.0, 7.0 ], ["Chest", 200.0, 14.0, 0.0, 0.0]]:
		var b: RigidBody3D = bones[e[0]]
		var up := b.global_basis.y
		var goal := yaw * (lean_goal(e[0]) * Vector3.UP)
		var ax := up.cross(goal)
		var ang := up.angle_to(goal)
		var err := ax.normalized() * minf(ang, 0.9) if ax.length() > 1e-4 else Vector3.ZERO
		var w := b.angular_velocity
		var spin := Vector3.UP * w.y
		var t: Vector3 = (err * e[1] - (w - spin) * e[2] * sv) * s4
		# yaw: a spring that twists him round to where he wants to go
		var fw := flat(b.global_basis.z)
		if fw.length() > 0.2:
			var off := wrapf(facing - atan2(fw.x, fw.z), -PI, PI)
			t += Vector3.UP * (clampf(off, -1.3, 1.3) * e[3] * busy * tone - w.y * e[4] * sv) * s4 / maxf(grip, 0.05) * minf(grip, 1.0)
		b.apply_torque(t * grip)
	# the head looks first, the body follows
	var hd: RigidBody3D = bones.Head
	var hf := flat(hd.global_basis.z)
	if hf.length() > 0.2 and wish.length() > 0.1 and not guard:
		var off := wrapf(atan2(wish.x, wish.z) - atan2(hf.x, hf.z), -PI, PI)
		hd.apply_torque(Vector3.UP * clampf(off, -1.0, 1.0) * 14.0 * tone * s4)

# ---------------------------------------------------------------- jumping

func leap() -> void:
	if jump_buf <= 0.0 or state != STAND or jump_cool > 0.0 or over: return
	var up := JUMP * sv
	if not (grounded or air_t < 0.09): return
	jump_buf = 0.0; jump_cool = 0.22; hop_t = 0.0; grounded = false; air_t = maxf(air_t, 0.1)
	# one kick for the ball and one for the body, each scaled to its weight, so the pin never yanks
	var dv := maxf(0.0, up - maxf(vel.y - ground_v.y, 0.0))
	motor.apply_central_impulse(Vector3.UP * MOTOR_KG * dv)
	for n in order: bones[n].apply_central_impulse(Vector3.UP * bones[n].mass * dv)
	if ground_o is RigidBody3D and is_instance_valid(ground_o): ground_o.apply_impulse(Vector3.DOWN * minf(mass * dv, ground_o.mass * 4.0), motor.global_position - ground_o.global_position)
	thud.emit(com, 0.4, "jump")

# ---------------------------------------------------------------- hanging, pulling up, rolling over the edge
# Nothing here is a canned move. Looking down (or holding jump) makes the glued arms pull towards the waist,
# so the body goes up. Forward then lifts the legs and pushes the hips over the edge.

func ledge_ahead() -> Array:
	# [height of the top, way onto it] when both hands hold something with a top he can get onto
	var mid := Vector3.ZERO; var n := 0
	for h in hands.values():
		if h.mode != "hold" and want_hand[h.side]: continue      # reaching for it but missed: the other one will do
		if h.mode != "hold" or not is_instance_valid(h.body) or not heavy(h.body): return []
		mid += h.body.global_transform * h.local; n += 1
	if n == 0: return []
	mid /= n
	var d := flat(mid - motor.global_position)
	if d.length() < 0.06: d = Basis(Vector3.UP, facing).z
	d = d.normalized()
	for k: float in [0.12, 0.25]:
		var p := mid + d * k
		var r := ray(p + Vector3.UP * 0.55, p + Vector3.DOWN * 0.15)
		if not r.is_empty() and r.normal.y > 0.75: return [(r.position as Vector3).y, d]
	return []

func grip_mid() -> Vector3:
	var m := Vector3.ZERO; var c := 0.0
	for h: Hand in hands.values(): if h.mode == "hold": m += h.body.global_transform * h.local; c += 1.0
	return m / maxf(c, 1.0)

func climb(dt: float) -> void:
	var goal := 0.0
	var hung := hanging()
	var was := over
	over = false
	tuck_ball(0.28 if was and state == STAND else moves.sink() if state == STAND else 0.0, dt)
	if state == STAND and hung: goal = 1.0 if want_jump else 1.0 - smoothstep(-0.45, 0.30, aim.y)
	pull = lerpf(pull, goal, 1 - exp(-dt * 12))
	if state != STAND: return
	var held := 0; var above := 0.0
	for h: Hand in hands.values():
		if h.mode == "hold" and carries(h.body): held += 1; above += shoulder(h).y - (h.body.global_transform * h.local).y
	var g := gravity()
	var low := motor.global_position.y - R
	if was: over_t = 0.35
	over_t -= dt
	if held == 0:
		# let go a little early: what is left of the push carries him over
		if over_t > 0.0 and low > over_y - 0.22 and low < over_y + 0.02 and wish.dot(over_dir) > 0.1: roll_over(low, g)
		return
	above /= held
	# forward force on the hips and the ball: swings him when he hangs
	if not grounded and wish.length() > 0.05:
		var a := wish * swing_push
		motor.apply_central_force(a * mass * 0.7); bones.Hips.apply_central_force(a * mass * 0.3)
	if held < 2 and not (want_hand.L and want_hand.R) or pull < 0.5 or above < 0.28 * reach or wish.length() < 0.2: return
	var top := ledge_ahead()
	if top.is_empty() or wish.dot(top[1]) < 0.1 or low > top[0] - 0.03 and flat(motor.global_position - grip_mid()).dot(top[1]) > 0.06: return
	over = true; over_dir = top[1]; over_y = top[0]
	roll_over(low, g)

func roll_over(low: float, g: float) -> void:
	var vy := 1.9 if low < over_y + 0.03 else 0.0
	push_all(Vector3.UP * clampf(g + (vy - vel.y) * 16.0, 0.0, g + 20.0) + (over_dir * (0.6 if low < over_y - 0.03 else 2.4) - flat(vel)).limit_length(1.5) * 12.0)

# lifting the legs: the ball slides up towards the pelvis, and back down when he stands up
func tuck_ball(to: float, dt: float) -> void:
	var v := move_toward(legs, to, dt * (1.2 if to > legs else 0.9))
	if v == legs: return
	legs = v
	pinj.set_param_y(Generic6DOFJoint3D.PARAM_LINEAR_UPPER_LIMIT, legs); pinj.set_param_y(Generic6DOFJoint3D.PARAM_LINEAR_LOWER_LIMIT, legs)

# the top edge of a wall the hand is touching, if it is within reach just above
func lip(at: Vector3, n: Vector3) -> Vector3:
	var out := flat(n)
	if out.length() < 0.6: return Vector3.INF
	var e := at - out.normalized() * 0.05 + Vector3.UP * 0.36
	var r := ray(e, e + Vector3.DOWN * 0.34)
	return r.position if not r.is_empty() and r.normal.y > 0.75 else Vector3.INF

func push_all(a: Vector3) -> void:
	motor.apply_central_force(a * MOTOR_KG)
	for n in order: bones[n].apply_central_force(a * bones[n].mass)

func trunk_push(f: Vector3) -> void:
	var m := 0.0
	for n in TRUNK: m += bones[n].mass
	for n in TRUNK: bones[n].apply_central_force(f * bones[n].mass / m)

# ---------------------------------------------------------------- rig 1's pose

func pose_rig(dt: float) -> void:
	var busy: bool = hands.L.mode != "rest" or hands.R.mode != "rest"
	var want := facing
	if turn_to != INF: want = turn_to; turn_to = INF
	if moves.act in Moves.BUSY: want = atan2(moves.way.x, moves.way.z)
	elif busy or guard: want = atan2(aim.x, aim.z)
	elif wish.length() > 0.1: want = atan2(wish.x, wish.z)
	for h: Hand in hands.values():
		if h.mark != Vector3.INF and h.mode in ["wind", "strike"]: var to := flat(h.mark - com); want = atan2(to.x, to.z)
	if over: want = atan2(over_dir.x, over_dir.z)
	if board: want = board.way + PI / 2
	var hips_yaw := atan2(bones.Hips.global_basis.z.x, bones.Hips.global_basis.z.z)
	if moves.w > 0.3 and state == STAND: hips_yaw = facing      # lying down or upside down his front is no compass
	if state == LIMP: facing = hips_yaw; want = facing
	var diff := wrapf(want - facing, -PI, PI)
	var turn := clampf(diff * 14.0, -13.0, 13.0)
	facing = wrapf(facing + turn * dt, -PI, PI)
	var lag := wrapf(facing - hips_yaw, -PI, PI)
	if absf(lag) > 1.2: facing = wrapf(hips_yaw + signf(lag) * 1.2, -PI, PI)
	# the legs swing as fast as the ball really rolls
	var mv := flat(motor.linear_velocity - ground_v)
	var sp := mv.length() / sv
	var dir := Basis(Vector3.UP, -facing) * mv.normalized() if sp > 0.25 else Vector3.BACK
	if wish.length() < 0.05: sp = maxf(0.0, sp - 0.3)
	if board: sp = 0.0
	# in the air the knees tuck up, and stretch out again just before the floor
	var tuck := 0.0
	if air_t > 0.05 and not hanging():
		var fall := maxf(0.0, -vel.y) * 0.13 * sv + 0.05 * size
		var at := motor.global_position
		tuck = 1.0 if vel.y > 0.0 or ray(at, at + Vector3.DOWN * (R + fall)).is_empty() else 0.0
	elif hanging(): tuck = 0.2 + 0.5 * pull * minf(1.0, wish.length())
	anim.air = lerpf(anim.air, tuck, 1 - exp(-dt * 16))
	anim.curl = lerpf(anim.curl, 1.0 if state == RISE and state_t < 0.3 or over else 0.0, 1 - exp(-dt * 12))
	anim.crouch = lerpf(anim.crouch, 0.55 if board else 0.0, 1 - exp(-dt * 10))
	anim.update(dt, sp if air_t < 0.1 else 0.0, dir, turn if absf(diff) > 0.12 and grounded else 0.0)
	var look := Basis(Vector3.UP, -facing) * aim
	var ly := clampf(atan2(look.x, look.z), -1.0, 1.0) if look.z > -0.3 else 0.0
	var lp := clampf(-asin(clampf(look.y, -1, 1)), -0.5, 0.6)
	if state == STAND:
		if wish.length() > 0.1 and not busy: ly *= 0.3
		anim.pose.Neck = anim.pose.Neck * Quaternion(Vector3.UP, ly * 0.35) * Quaternion(Vector3.RIGHT, lp * 0.3)
		anim.pose.Head = anim.pose.Head * Quaternion(Vector3.UP, ly * 0.45) * Quaternion(Vector3.RIGHT, lp * 0.45)
		# spine assist: while a hand is out, back and head bend the way the camera looks
		var out := 0.0
		for h in hands.values(): if h.mode in ["reach", "hold"] or size > 1.5 and h.mode == "strike": out = 1.0      # (a giga one bends down to hit)
		assist = lerpf(assist, out * (-aim.y), 1 - exp(-dt * 9))
		var bend := rad_to_deg(assist) * ((1.28 if grounded else 0.80) if assist > 0.0 else 0.38)
		if over: bend = 14.0
		anim.pose.Spine = anim.pose.Spine * CatAnim.q(bend * 0.45)
		anim.pose.Chest = anim.pose.Chest * CatAnim.q(bend * 0.55)
	else: assist = 0.0
	moves.apply(dt)
	arms_pose()

func arm_dir(h: Hand) -> Vector3:
	if h.mark != Vector3.INF and h.mode in ["wind", "strike", "reach"]: return Basis(Vector3.UP, -facing) * (h.mark - shoulder(h)).normalized()
	if h.mode == "hold" and moves.lifting(): return Vector3(-0.10 * h.s, 0.96, 0.26)
	# straight along the camera's look, in his own axes, a little towards the middle
	var a := Basis(Vector3.UP, -facing) * aim
	a.y = clampf(a.y, -0.97, 0.985)
	var f := flat(a).normalized() * sqrt(maxf(0.0, 1.0 - a.y * a.y))
	return (Vector3(f.x - 0.10 * h.s, a.y, f.z)).normalized()

func arms_pose() -> void:
	var twist := 0.0
	for h: Hand in hands.values():
		var free := h.mode in ["rest", "wind"] and hanging()      # the other hand holds him: this one comes off the edge
		if h.mode == "rest" and not free:
			if guard and state == STAND:
				var gi: Quaternion = (anim.pose.Hips * anim.pose.Spine * anim.pose.Chest).inverse()
				anim.pose["UpperArm_" + h.side] = Quaternion(Vector3(h.s, 0, 0), (gi * Vector3(h.s * 0.42, -0.62, 0.66).normalized()).normalized()) * CatAnim.q(20.0 * h.s, 0, 0)
				anim.pose["LowerArm_" + h.side] = CatAnim.q(0, -100.0 * h.s, 0)
			continue
		var rest_dir := Vector3(h.s, 0, 0)
		var d := arm_dir(h)
		var bend := 6.0
		if free: d = (d + Vector3.UP * 0.5).normalized(); bend = 40.0
		elif h.mode == "wind":
			d = Vector3(h.s * 0.55, 0.25 if h.foe else -0.55, -0.55).normalized(); bend = 105.0; twist -= 24.0 * h.s
		elif h.mode == "strike": twist += 34.0 * h.s; bend = 2.0
		elif h.web: d = Basis(Vector3.UP, -facing) * (h.web.tip + h.web.dir * 0.5 - shoulder(h)).normalized()      # the arm follows the rope
		var inv: Quaternion = (anim.pose.Hips * anim.pose.Spine * anim.pose.Chest).inverse()
		var qd: Quaternion
		if h.mode == "hold" and hanging():
			# glued: the arm folds to fit between the shoulder and the hand
			var to: Vector3 = h.body.global_transform * h.local - shoulder(h)
			bend = clampf(rad_to_deg(2.0 * acos(clampf(to.length() / (0.51 * reach), 0.0, 1.0))), 4.0, 115.0)
			var cq := (bones.Chest as RigidBody3D).global_basis.get_rotation_quaternion().inverse()
			qd = Quaternion(rest_dir, (cq * to).normalized()) * CatAnim.q(0, bend * 0.5 * h.s, 0)
		else: qd = Quaternion(rest_dir, (inv * d).normalized())
		anim.pose["UpperArm_" + h.side] = qd
		anim.pose["LowerArm_" + h.side] = CatAnim.q(0, -bend * h.s, 0)
		anim.pose["Hand_" + h.side] = CatAnim.q(0, 0, 0 if h.mode == "strike" else 14.0 * h.s)
	if twist != 0.0:
		# left fist forward = body turns to the right
		anim.pose.Spine = CatAnim.q(0, -twist * 0.45, 0) * anim.pose.Spine
		anim.pose.Chest = CatAnim.q(0, -twist * 0.55, 0) * anim.pose.Chest
		anim.pose.Neck = CatAnim.q(0, twist * 0.45, 0) * anim.pose.Neck
		anim.pose.Head = CatAnim.q(0, twist * 0.45, 0) * anim.pose.Head

static func turn_vec(q: Quaternion) -> Vector3:
	if q.w < 0: q = -q
	var v := Vector3(q.x, q.y, q.z)
	var s := v.length()
	return v * 2.0 if s < 1e-5 else v / s * 2.0 * atan2(s, q.w)

func muscles(dt: float) -> void:
	for n in order:
		var d: Dictionary = info[n]
		if d.parent == "": continue
		var b: RigidBody3D = bones[n]
		var p: RigidBody3D = bones[d.parent]
		var pq := p.global_basis.get_rotation_quaternion()
		var want: Quaternion = pq * (anim.pose[n] as Quaternion)
		var err := turn_vec(want * b.global_basis.get_rotation_quaternion().inverse())
		# speed at which rig 1 is turning this joint
		var feed: Vector3 = pq * (turn_vec(anim.pose[n] * (d.prev as Quaternion).inverse()) / dt).limit_length(18.0 / sv)
		d.prev = anim.pose[n]
		var str_: float = tone * muscle
		var k: float = d.k * str_
		var kd: float = minf(1.3 * sqrt(k * d.inert) + 0.05, d.top)
		var kt: float = minf(kd, d.twist)
		var slip: Vector3 = b.angular_velocity - p.angular_velocity - feed * minf(str_, 1.0)
		# twisting along the bone and bending it are two different strengths
		var ax: Vector3 = b.global_basis * d.axis
		var et := ax * err.dot(ax); var st := ax * slip.dot(ax)
		var t: Vector3 = (err - et) * k - (slip - st) * kd + et * minf(k, kt * d.w) - st * kt
		b.apply_torque(t)
		p.apply_torque(-t)

# ---------------------------------------------------------------- hands

func hand_step(h: Hand, dt: float) -> void:
	h.t += dt; seek(h)
	var down: bool = want_hand[h.side] and state == STAND
	var body: RigidBody3D = bones["Hand_" + h.side]
	var web: bool = want_web[h.side] and state == STAND
	if web and not h.web_was and h.mode in ["rest", "wind", "strike", "reach"]: h.mode = "web"; h.t = 0.0; h.web = Web.shoot(self, h)
	h.web_was = web
	if h.web:
		if web and h.web.alive(): h.web.step(dt * sv)
		else: cut(h)
	match h.mode:
		"rest":
			if down and not h.was: h.mode = "wind"; h.t = 0.0; h.tap = false
		"wind":
			h.hit = false
			if not down: h.tap = true
			if h.tap and h.t > (0.13 if h.foe else 0.09): h.mode = "strike"; h.t = 0.0; h.hit = false; h.top = 0.0; jab(h, body)
			elif not h.tap and h.t > (0.19 if grounded else 0.16 if hanging() else 0.05): h.mode = "reach"; h.t = 0.0
		"strike":
			if not h.hit:
				if h.foe and h.mark != Vector3.INF:      # the fist is steered onto the head
					var way := h.mark - palm(h)
					if way.y > 0.2 * size: way -= flat(h.mark - com).normalized() * 0.4 * size      # up first, then in
					var v := way.normalized() * minf(8.0, way.length() * 24.0) * sv
					body.apply_central_force(((v - body.linear_velocity) * body.mass * 45.0).limit_length(260.0 * s3))
				try_hit(h, body)
			if h.t > (0.34 if h.foe and not h.hit else 0.24): h.mode = "wind" if down and not h.was else "rest"; h.t = 0.0; h.tap = false
		"reach":
			if not down: h.mode = "rest"
			else: try_grab(h, body)
		"hold":
			if not down or not is_instance_valid(h.body): drop(h)
		"gun":
			if down and not h.was: h.gun.pull_trigger()
	h.was = down
	# idle arms dangle, a punch or a reach makes them stiff
	var stiff := lerpf(15.0, 9.0, anim.run)
	if guard: stiff = 45.0
	if moves.act != "": stiff = 75.0 if moves.act in ["taunt", "crawl", "flip"] else 40.0
	match h.mode:
		"wind": stiff = 90.0
		"strike": stiff = 120.0
		"reach": stiff = 80.0
		"gun": stiff = 100.0
		"web": stiff = 80.0
		"hold": stiff = 35.0 if hanging() else 60.0
	arm_stiffness(h.side, stiff)
	var on: bool = h.mode == "reach"
	if h.sense.monitoring != on: h.sense.monitoring = on

# AIM ASSIST, a light one. A fist goes for the nearest head, a hand for the button, block, rope or edge that is right there,
# but only for what he is looking at anyway, and only within arm's reach.
var helped := true
var board: Frost.Board      # his feet are in a snowboard
func seek(h: Hand) -> void:
	if npc or not helped or state != STAND or h.mode in ["rest", "hold", "gun", "web"] or hanging(): h.mark = Vector3.INF; return
	if h.mode == "strike" and h.mark != Vector3.INF: return        # the fist is on its way
	if h.mode == "reach" and Engine.get_physics_frames() % 4 != 0: return
	if board and h.mode == "reach" and aim.y < -0.3: h.mark = board.global_transform * Vector3(0, 0.06, clampf((board.global_transform.affine_inverse() * shoulder(h)).z * 1.4, -0.6, 0.6)); return
	h.mark = Vector3.INF; h.foe = false; var from := shoulder(h); var best := 1.0
	var look := flat(aim).normalized()
	if h.mode != "reach":
		for o in get_tree().get_nodes_in_group("who"):
			var he := o as RagCat
			if he == self or he.state == LIMP or he.puppet: continue
			var head: Vector3 = he.bones.Head.global_position; var way := flat(head - com)
			if way.length() > 1.45 * size or absf(head.y - from.y) > 0.7 * size: continue
			var miss := acos(clampf(way.normalized().dot(look), -1.0, 1.0)) / 0.95 * 0.6 + way.length() / (1.45 * size) * 0.4
			if miss < best and way.normalized().dot(look) > 0.58: best = miss; h.mark = head
		if h.mark != Vector3.INF: h.foe = true; return
	for o: Node3D in get_tree().get_nodes_in_group("press_"):
		if not o.is_inside_tree() or o.on and not o.flips: continue
		var p: Vector3 = o.global_position + o.global_basis.z * 0.05; var d := p - from
		if d.length() > 1.05 or flat(d).normalized().dot(look) < 0.55 or o.global_basis.z.dot(d) > 0.0: continue
		if d.length() < best: best = d.length(); h.mark = p
	if h.mark != Vector3.INF or h.mode != "reach": return
	# something loose to take hold of: close to the line he is looking along
	var q := PhysicsShapeQueryParameters3D.new(); var sp := SphereShape3D.new(); sp.radius = 0.5 * reach; q.shape = sp; q.exclude = self_rids; q.collision_mask = LOOSE | LIMB
	q.transform.origin = from + aim * 0.45 * reach; best = 0.72
	for r in get_world_3d().direct_space_state.intersect_shape(q, 12):
		var o := r.collider as PhysicsBody3D
		if o == null or o.is_in_group("no_grab"): continue
		var see := get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(from, o.global_position, WORLD | LIMB, self_rids))
		if see.is_empty() or see.collider != o: continue
		var d: Vector3 = see.position - from
		if d.length() > 0.66 * reach: continue
		var dot := d.normalized().dot(aim)
		if dot > best: best = dot; h.mark = see.position

func jab(h: Hand, body: RigidBody3D) -> void:
	# the punch: a forward kick straight into the fist, and the kick back into the chest
	var j := world_dir(h) * 9.0 * punch_power * s3 * sv
	if h.foe and h.mark != Vector3.INF and grounded and not npc:
		var gap := flat(h.mark - com); push_all_by(gap.normalized() * clampf((gap.length() - 0.62 * size) * 3.0, 0.0, 1.8))
	body.apply_central_impulse(j); bones.Chest.apply_central_impulse(-j * 0.5); bones.Hips.apply_central_impulse(-j * 0.5)
	thud.emit(body.global_position, 0.5, "swing")

func push_all_by(dv: Vector3) -> void:      # a change of speed for the whole of him
	motor.apply_central_impulse(dv * motor.mass)
	for n in order: bones[n].apply_central_impulse(dv * bones[n].mass)

func palm(h: Hand) -> Vector3:
	return bones["Hand_" + h.side].global_transform * Vector3(0.09 * h.s * size, 0, 0)

func shoulder(h: Hand) -> Vector3:
	return bones["UpperArm_" + h.side].global_position

func world_dir(h: Hand) -> Vector3:
	return Basis(Vector3.UP, facing) * arm_dir(h)

func hand_force(h: Hand, _dt: float) -> void:
	var body: RigidBody3D = bones["Hand_" + h.side]
	if h.mode == "strike" and h.t < 0.12 and not h.hit:
		var to := shoulder(h) + world_dir(h) * 0.72 * reach - body.global_position
		var f := to.normalized() * 190.0 * s3 * punch_power * minf(1.0, to.length() * 6.0 / size)
		body.apply_central_force(f); bones.Chest.apply_central_force(-f)
	elif h.web:
		var f: Vector3 = ((shoulder(h) + (h.web.tip + h.web.dir * 0.5 - shoulder(h)).normalized() * 0.47 * reach - body.global_position) * 260.0 - (body.linear_velocity - bones.Chest.linear_velocity) * 9.0).limit_length(90.0) * tone
		body.apply_central_force(f); bones.Chest.apply_central_force(-f)
	elif h.mode in ["reach", "gun"] or h.mode in ["rest", "wind"] and hanging():
		var to := shoulder(h) + world_dir(h) * (0.47 if h.mode == "reach" else 0.43 if h.mode == "gun" else 0.36) * reach - body.global_position
		var f: Vector3 = to * 260.0 * size * size - (body.linear_velocity - bones.Chest.linear_velocity) * 9.0 * size * size * sv
		f = f.limit_length(90.0 * s3) * tone
		# something loose is close: let the paw drift onto it
		var near := feel(body, h, 0.20 * size, LOOSE | LIMB) if grounded else feel(body, h, 0.24, WORLD)
		var spot: Vector3 = near.get("point", Vector3.ZERO)
		if h.mode != "reach": near = {}; f += Vector3.UP * (h.gun.mass * 6.0 if h.gun else 14.0 * s3)
		elif grounded and near.is_empty():
			# a wall with its top edge just above the hand: slip up onto the edge
			var wall := feel(body, h, 0.10, 16)
			if not wall.is_empty() and lip(wall.point, wall.normal) != Vector3.INF: near = wall
		if not near.is_empty():
			var top := lip(spot, near.normal)
			if top != Vector3.INF: spot = top
		if not near.is_empty(): f += (spot - palm(h)).normalized() * (45.0 if grounded else 85.0) * s3 * tone
		body.apply_central_force(f); bones.Chest.apply_central_force(-f)
	elif h.mode == "hold":
		var at: Vector3 = h.body.global_transform * h.local
		var wd := world_dir(h)
		var want := shoulder(h) + wd * 0.50 * reach
		if hanging() and carries(h.body):
			# looking up he just hangs on his arms; looking down pulls the shoulders up past the hands
			if pull > 0.03 and not over:
				var n := maxf(1.0, holders(null))
				var up := at.y + lerpf(-0.45, 0.66, pull) * reach - shoulder(h).y
				var lift := mass * (gravity() + (clampf(up * 7.0, -1.5, 2.3) - vel.y) * 12.0) / n
				lift = clampf(lift, 0.0, 790.0 * minf(muscle, 2.0)) * minf(1.0, pull * 2.5) * tone
				var flat_to := flat(at - shoulder(h)) - Basis(Vector3.UP, facing).z * 0.16
				var side := (flat_to * mass * 25.0 - flat(vel) * mass * 5.0).limit_length(240.0) * minf(1.0, pull * 2.5) * tone / n
				var a := (Vector3.UP * lift + side) / mass
				push_all(a)
				if h.body is RigidBody3D: h.body.apply_force(-a * mass, at - h.body.global_position)
			return
		var free: float = h.body.mass if h.body is RigidBody3D and not h.body.freeze else 1e6
		if h.body.has_meta("who"): free = ((h.body.get_meta("who") as RagCat).mass if moves.lifting() else 14.0 * (h.body.get_meta("who") as RagCat).s3)      # holding on to somebody
		var me := mass * 0.8
		var red := me * free / (me + free)
		var ov := Vector3.ZERO
		if h.body is RigidBody3D: ov = h.body.linear_velocity + h.body.angular_velocity.cross(at - h.body.global_transform * h.body.center_of_mass)
		var f: Vector3 = red * ((want - at) * 130.0 / size - (ov - vel) * 15.0 / sv)
		if free < 1e5: f.y += minf(free, 90.0 * s3 if moves.lifting() else 14.0) * G * 0.9 / maxf(1.0, holders(h.body))
		# arms pull hard, but only so hard
		f = f.limit_length((800.0 if moves.lifting() else 470.0) * s3 * minf(muscle, 2.0)) * tone
		if heavy(h.body) and grounded: f = f.limit_length(60.0 if not (h.body is RigidBody3D) else 230.0 * s3)
		# leaning on something loose must not lift him off his feet
		if not heavy(h.body) or grounded: f.y = maxf(f.y, -70.0 * s3)
		if h.body is RigidBody3D: h.body.apply_force(f, at - h.body.global_position)
		trunk_push(-f)

func holders(b: PhysicsBody3D) -> float:
	var c := 0.0
	for h in hands.values():
		if h.mode == "hold" and (h.body == b or b == null and carries(h.body)): c += 1.0
	return c

func try_hit(h: Hand, body: RigidBody3D) -> void:
	h.top = maxf(h.top, (body.linear_velocity - motor.linear_velocity).dot(world_dir(h)))
	if h.t < 0.015: return
	var hit := feel(body, h, 0.03 * size, WORLD | LIMB)
	if hit.is_empty(): return
	# a fist that starts right against him has to get going first
	if h.top < 5.0 * sv and h.t < 0.09: return
	if h.foe and h.t < 0.2 and h.mark.y - palm(h).y > 0.2 * size: return      # still on its way up to the head
	h.hit = true
	var o: Object = instance_from_id(hit.collider_id)
	var dir := (world_dir(h) + Vector3.UP * 0.12).normalized()
	# the fist's own weight and a bit of the arm behind it, at the speed it is really going
	var fast := maxf(0.0, h.top + (motor.linear_velocity - (o.linear_velocity if o is RigidBody3D and o.has_meta("who") else Vector3.ZERO)).dot(dir))
	var j := maxf(2.0, fast) * 6.5 * s3
	if o is RigidBody3D and o.has_meta("who"):
		var he: RagCat = o.get_meta("who")
		# no more push than the lighter one of the two can take
		j = clampf(j, 14.0, 60.0 * s3 if he.size >= size else he.mass * 4.5)
		he.blow(o, hit.point, dir * j, energy(FIST_KG * s3, o, fast), self)
	elif o is RigidBody3D and not o.freeze:
		j = minf(j, o.mass * 9.0 * punch_power)
		o.apply_impulse(dir * j, hit.point - o.global_position)
	for n in TRUNK: bones[n].apply_central_impulse(-dir * minf(j * 0.4, 12.0 * s3) * bones[n].mass / limb_mass)
	thud.emit(hit.point, clampf(0.5 + j / 80.0, 0.5, 1.3), "punch")

# ---------------------------------------------------------------- blows

const FIST_KG := 3.0          # a fist with the arm and shoulder behind it
# how much of him is really behind a part when it is hit, and how much of a blow there reaches his head
static func behind(n: String) -> float: return 5.0 if n in ["Head", "Neck"] else 20.0 if n in TRUNK else 3.0
static func harm(n: String) -> float: return 2.0 if n in ["Head", "Neck"] else 0.5 if n in TRUNK else 0.10

# joules that go into the two bodies when they meet at this speed
static func energy(kg: float, part: RigidBody3D, speed: float) -> float:
	var me: float = behind(part.name) * (part.get_meta("who") as RagCat).s3
	return 0.5 * (kg * me / (kg + me)) * speed * speed

# anything that bangs into him, or that he bangs into: a crate, a wall, a wrecking ball, somebody's knee
func knocks(dt: float) -> void:
	rush = rush.move_toward(Vector3.ZERO, dt * 12.0)
	if motor.linear_velocity.length() > rush.length(): rush = flat(motor.linear_velocity)
	for n in sore.keys():
		sore[n] -= dt
		if sore[n] <= 0.0: sore.erase(n)
	for n: String in order:
		var b: RigidBody3D = bones[n]
		if b.get_contact_count() == 0 or sore.has(n): continue
		if hitting(n) or moves.safe(n): continue
		var st := PhysicsServer3D.body_get_direct_state(b.get_rid())
		for i in st.get_contact_count():
			var speed := (st.get_contact_collider_velocity_at_position(i) - st.get_contact_local_velocity_at_position(i)).dot(st.get_contact_local_normal(i))
			if speed < 1.8: continue
			var o: Object = st.get_contact_collider_object(i)
			if o == null or holding(o) or o.has_meta("soft"): continue
			if o.has_meta("who") and o.get_meta("who") == self: continue       # his own arm brushing past his hip
			var kg := 1e5; var by: RagCat = null
			if o is RigidBody3D and o.has_meta("who"):
				by = o.get_meta("who"); kg = behind(o.name) * by.s3
				if by.far and (by.moves.act != "" or by.hitting(o.name)): continue      # his blows come from his own computer
				# whoever brings the speed does the hitting: only what the other one brings hurts him, never his own fist or run
				speed = minf(speed, (st.get_contact_collider_velocity_at_position(i) - motor.linear_velocity).dot(st.get_contact_local_normal(i)))
				speed = minf(speed, by.push_speed(st.get_contact_local_normal(i)) + by.swing_speed(o, st.get_contact_local_normal(i)))
				if maxf(0.0, rush.dot(-st.get_contact_local_normal(i))) >= speed: continue      # he ran into the other one, not the other way round
			elif o is RigidBody3D and not o.freeze: kg = o.mass
			# running into something that stands still is only a bump
			if not (o is RigidBody3D) or o.freeze: speed -= 4.0 * sv
			elif not o.has_meta("who") and st.get_contact_collider_velocity_at_position(i).length() < 1.5: speed -= 3.0
			if speed < 1.8: continue
			var e := energy(kg, b, speed)
			if not (o is RigidBody3D) or o.freeze: e /= size * size      # a big one falls harder, but he is built for it
			sore[n] = 0.12
			if e * harm(n) < (4.0 if by == null else 12.0): continue      # (a loose arm flopping against him is nothing)
			blow(b, st.get_contact_collider_position(i), Vector3.ZERO, e, by)
			thud.emit(b.global_position, clampf(0.3 + e / 160.0, 0.3, 1.2), "punch")
			break

# the arm that is throwing a punch, or has just landed one, is not being hit
func hitting(n: String) -> bool:
	if not ("Hand" in n or "Arm" in n): return false
	var h: Hand = hands[n.right(1)]
	return h.mode in ["wind", "strike"] or h.top > 0.0 and h.mode == "rest" and h.t < 0.3

# how fast he is coming along n: his whole body, and on top of that the part that hits
func push_speed(n: Vector3) -> float: return maxf(0.0, flat(motor.linear_velocity).dot(n))
func swing_speed(part: RigidBody3D, n: Vector3) -> float: return maxf(0.0, (part.linear_velocity - motor.linear_velocity).dot(n))

func holding(o: Object) -> bool:
	for h: Hand in hands.values(): if h.mode == "hold" and h.body == o or h.web and h.web.stuck and h.web.body == o: return true
	return false

# push: what it does to the part it hits (zero when the physics already did it). joule: how much energy went in.
func blow(part: RigidBody3D, at: Vector3, push: Vector3, joule: float, by: RagCat, carry := 0.6) -> void:
	if far: far.blown(part, at, push, joule, by, carry); return
	if asleep: sleep(false)
	if tumbling: return
	var n := String(part.name)
	var add := joule * harm(n) / (size * size)      # a giga one shrugs off what would floor you
	last_blow = "%s %.0f J, shock %.0f + %.0f%s" % [n, joule, shock, add, " push" if push != Vector3.ZERO else ""]
	shock = minf(shock + add, 400.0); sore[n] = 0.12
	if size < 1.5 or add > 12.0: hurt_t = 0.0
	var out := state == STAND and shock >= 100.0
	if push != Vector3.ZERO:
		part.apply_impulse(push.limit_length(part.mass * 11.0) * (1.3 if out else 1.0), at - part.global_position)
		var shove := push / mass * carry * (2.6 if out else 1.6)
		motor.apply_central_impulse(flat(shove) * MOTOR_KG)
		for t in TRUNK: bones[t].apply_central_impulse((shove + Vector3.UP * (0.9 if out else 0.0)) * bones[t].mass)
	if out:
		# a harder blow keeps him down for longer
		down_for = clampf(1.2 + shock / 90.0, 2.0, 5.0)
		vel = push / mass if push != Vector3.ZERO else vel
		knock_out()
	elif state == LIMP: down_for = maxf(down_for, minf(state_t + 1.2, 8.0))
	got_hit.emit(by)

func feel(body: RigidBody3D, h: Hand, extra: float, mask := WORLD) -> Dictionary:
	var qy := PhysicsShapeQueryParameters3D.new()
	var sp := SphereShape3D.new(); sp.radius = 0.067 * size + extra
	qy.shape = sp
	qy.transform = Transform3D(Basis(), palm(h))
	qy.exclude = self_rids
	qy.collision_mask = mask
	var r := get_world_3d().direct_space_state.get_rest_info(qy)
	return r

func try_grab(h: Hand, body: RigidBody3D) -> void:
	# a gun close to the open hand jumps into it
	if not npc:
		var best: Gun = null; var gap := 0.32
		for g: Gun in get_tree().get_nodes_in_group("gun"):
			if g.holder == null and g.near_hand(palm(h)) < gap: gap = g.near_hand(palm(h)); best = g
		if best: best.take(self, h); return
	var near := false
	for x in h.sense.get_overlapping_bodies(): if not (x.get_rid() in self_rids): near = true
	if not near: return
	var r := feel(body, h, 0.035 * size, WORLD | LIMB)
	if r.is_empty(): return
	var o: Object = instance_from_id(r.collider_id)
	if not (o is PhysicsBody3D) or o.is_in_group("no_grab"): return
	if o is Gun:
		if o.holder == null: o.take(self, h)
		return
	# a hand that lands just under an edge gets a moment to slip onto it
	if not (o is RigidBody3D):
		var top := lip(r.point, r.normal)
		if top != Vector3.INF and top.y > (r.point as Vector3).y + 0.05:
			h.near += get_physics_process_delta_time()
			if h.near < 0.18: return
	if board and aim.y < -0.3: return      # down there he only wants the board
	h.near = 0.0
	glue(h, o, r.point)

func glue(h: Hand, o: PhysicsBody3D, at: Vector3) -> void:
	var body: RigidBody3D = bones["Hand_" + h.side]
	h.body = o
	h.local = o.global_transform.affine_inverse() * at
	for part in ["Hand_", "LowerArm_"]: (o as PhysicsBody3D).add_collision_exception_with(bones[part + h.side])
	# glue: the spot is locked, turning around it is stiffly damped, and it has no breaking point
	var j := Generic6DOFJoint3D.new()
	add_child(j)
	j.global_position = at
	for k in 3:
		var fl: Callable = [j.set_flag_x, j.set_flag_y, j.set_flag_z][k]
		var pr: Callable = [j.set_param_x, j.set_param_y, j.set_param_z][k]
		fl.call(Generic6DOFJoint3D.FLAG_ENABLE_LINEAR_LIMIT, true); fl.call(Generic6DOFJoint3D.FLAG_ENABLE_ANGULAR_LIMIT, false)
		fl.call(Generic6DOFJoint3D.FLAG_ENABLE_MOTOR, true)
		pr.call(Generic6DOFJoint3D.PARAM_ANGULAR_MOTOR_TARGET_VELOCITY, 0.0); pr.call(Generic6DOFJoint3D.PARAM_ANGULAR_DRIVE_TORQUE_LIMIT, 1.5)
	j.node_a = j.get_path_to(body); j.node_b = j.get_path_to(o)
	h.joint = j; h.mode = "hold"; h.t = 0.0
	if o is RigidBody3D: o.sleeping = false
	thud.emit(at, 0.5, "grab")

func cut(h: Hand) -> void:
	if h.web: h.web.queue_free()
	h.web = null
	if h.mode == "web": h.mode = "rest"; h.t = 0.0; h.was = true

func webbed() -> bool:
	for h: Hand in hands.values(): if h.web and h.web.stuck: return true
	return false

func drop(h: Hand) -> void:
	if is_instance_valid(h.joint): h.joint.queue_free()
	h.joint = null
	if is_instance_valid(h.body):
		var o := h.body; var arm := [bones["Hand_" + h.side], bones["LowerArm_" + h.side]]
		var again := h
		get_tree().create_timer(0.25).timeout.connect(func():
			if is_instance_valid(o) and again.body != o:
				for b in arm: if is_instance_valid(b): o.remove_collision_exception_with(b))
	h.body = null
	h.mode = "rest"; h.t = 0.0

func place(at: Vector3, yaw := 0.0) -> void:
	tumbling = false
	for h in hands.values():
		if h.mode == "hold": drop(h)
		if h.web: cut(h)
	fly_t = 9.0; sore.clear()
	var turn := Basis(Vector3.UP, yaw)
	motor.global_position = at + Vector3.UP * R; motor.linear_velocity = Vector3.ZERO; motor.angular_velocity = Vector3.ZERO; motor.reset_physics_interpolation()
	var lift: Vector3 = Vector3.UP * (R + pin - rest.Hips.y)
	for n in order:
		var b: RigidBody3D = bones[n]
		b.global_transform = Transform3D(turn, at + lift + turn * rest[n])
		b.linear_velocity = Vector3.ZERO; b.angular_velocity = Vector3.ZERO
		b.reset_physics_interpolation()
	facing = yaw; ground_y = at.y; tone = 1.0; pull = 0.0; over = false; tuck_ball(0.0, 9.0); jump_buf = 0.0; last_vel = Vector3.ZERO
	shock = 0.0; hurt_t = 9.0; down_for = 1.4
	set_state(STAND)

# ---------------------------------------------------------------- drawing

func _process(dt: float) -> void:
	if bones.is_empty(): return
	var inv := skel.global_transform.affine_inverse()
	for i in skel.get_bone_count():
		var n := skel.get_bone_name(i)
		var t: Transform3D
		if n in bones:
			t = bones[n].get_global_transform_interpolated()
			t.basis = t.basis * (rest_basis[n] as Basis)
		else: t = wobble(n, i, dt)
		t.basis = t.basis * Basis.from_scale(Vector3.ONE * size); skel.set_bone_global_pose(i, inv * t)
	blink_t -= dt
	if face:
		face.set("blend_shapes/Blink", 1.0 if state == LIMP else clampf(1.0 - absf(blink_t) / 0.07, 0, 1))
		face.set("blend_shapes/Happy", 0.35)
	if blink_t < -0.1: blink_t = randf_range(1.8, 5.0)
	if ghost: ghost_ball.visible = ghost.visible
	if ghost and ghost.visible:
		ghost_ball.global_transform = motor.get_global_transform_interpolated()
		draw_ghost()

func wobble(n: String, i: int, dt: float) -> Transform3D:
	var pn := skel.get_bone_name(skel.get_bone_parent(i))
	var pt := skel.global_transform * skel.get_bone_global_pose(skel.get_bone_parent(i))
	var pr := Transform3D(pt.basis.orthonormalized() * (rest_basis[pn] as Basis).inverse(), pt.origin)
	var at: Vector3 = pr * (rest[n] - rest[pn])
	var s: Dictionary = spring_state[n]
	if dt > 0.0:
		var v: Vector3 = (at - s.last) / dt if s.last != Vector3.ZERO else Vector3.ZERO
		v = v.limit_length(12.0)
		var a: Vector3 = ((v - s.lv) / dt).limit_length(90.0)
		s.last = at; s.lv = s.lv.lerp(v, 0.5)
		var pull: Vector3 = pr.basis.inverse() * -a
		var arm := Vector3.UP if n != "Belly" else Vector3.BACK
		var steps := maxi(1, ceili(dt / 0.006)); var h := dt / steps
		for k in steps:
			s.v += (arm.cross(pull) * (0.9 if n != "Belly" else 0.5) - s.a * 420.0 - s.v * 11.0) * h
			s.a = (s.a + s.v * h).limit_length(0.6)
	var ax: Vector3 = s.a
	var qr := Basis(Quaternion(ax.normalized(), ax.length())) if ax.length() > 1e-4 else Basis()
	return Transform3D(pr.basis * qr * (rest_basis[n] as Basis), at)

func draw_ghost() -> void:
	var yaw := Quaternion(Vector3.UP, facing)
	var glob := {}
	var gp := motor.get_global_transform_interpolated().origin
	var hips_y: float = gp.y + pin
	var inv := ghost_skel.global_transform.affine_inverse()
	for i in ghost_skel.get_bone_count():
		var n := ghost_skel.get_bone_name(i)
		var p := ghost_skel.get_bone_parent(i)
		var qn: Quaternion = anim.pose.get(n, Quaternion.IDENTITY)
		if p < 0: glob[n] = Transform3D(Basis(yaw * qn), Vector3(gp.x, hips_y, gp.z))
		else:
			var pn := ghost_skel.get_bone_name(p)
			var pt: Transform3D = glob[pn]
			glob[n] = Transform3D(pt.basis * Basis(qn), pt * ((rest[n] as Vector3) - rest[pn]))
		var t: Transform3D = glob[n]
		ghost_skel.set_bone_global_pose(i, inv * Transform3D(t.basis * (rest_basis[n] as Basis), t.origin + ghost_shift))

