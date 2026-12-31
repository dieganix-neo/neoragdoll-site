# The three guns. They lie on the rack as real things; in a hand they point where you look.
# A bullet carries real energy (half its mass times its speed squared) and RagCat.blow() decides what that does.
class_name Gun
extends RigidBody3D

const KINDS := {
	# kg of the gun, bullets a shot, grams, metres a second, spread, seconds between shots, push of a shot, kick back
	"pistol": {"kg": 1.2, "n": 1, "g": 10.0, "v": 185.0, "spread": 0.004, "wait": 0.16, "push": 11.0, "kick": 2.2, "muzzle": Vector3(0, 0.055, 0.24)},
	"shotgun": {"kg": 3.2, "n": 9, "g": 3.5, "v": 300.0, "spread": 0.045, "wait": 0.75, "push": 9.0, "kick": 9.0, "muzzle": Vector3(0, 0.05, 0.62)},
	"rocket": {"kg": 5.0, "n": 0, "g": 0.0, "v": 26.0, "spread": 0.0, "wait": 0.9, "push": 0.0, "kick": 6.0, "muzzle": Vector3(0, 0.07, 0.55)}}
var kind := "pistol"
var spec: Dictionary
var room: LabRoom
var home: Transform3D
var ready_in := 0.0
var holder: RagCat
var hand: RagCat.Hand
var kick := 0.0

static func make(k: String, r: LabRoom) -> Gun:
	var g := Gun.new(); g.kind = k; g.spec = KINDS[k]; g.room = r; g.name = "Gun_" + k
	g.mass = g.spec.kg; g.collision_layer = 1 | 8; g.collision_mask = 1 | 4; g.physics_material_override = r.fric(0.7)
	var dark := r.mat(Color(0.12, 0.14, 0.19), 0.0, 0.45); var steel := r.mat(Color(0.34, 0.39, 0.47), 0.0, 0.4)
	var b := func(size: Vector3, m: Material, at: Vector3, rot := Basis(), solid := false) -> void: r.part(g, "box", size, m, at, rot, solid)
	var c := func(size: Vector3, m: Material, at: Vector3, solid := false) -> void: r.part(g, "can", size, m, at, Basis(Vector3.RIGHT, PI / 2), solid)
	match k:
		"pistol":
			var sun := r.mat(Color(0.98, 0.72, 0.26))
			b.call(Vector3(0.042, 0.055, 0.27), steel, Vector3(0, 0.055, 0.10), Basis(), true); b.call(Vector3(0.038, 0.03, 0.22), dark, Vector3(0, 0.02, 0.09))
			b.call(Vector3(0.038, 0.13, 0.06), sun, Vector3(0, -0.035, 0), Basis(Vector3.RIGHT, 0.2), true); c.call(Vector3(0.012, 0.03, 0), dark, Vector3(0, 0.058, 0.24))
			b.call(Vector3(0.01, 0.014, 0.02), dark, Vector3(0, 0.087, 0.21)); b.call(Vector3(0.012, 0.03, 0.06), dark, Vector3(0, -0.012, 0.075))
		"shotgun":
			var wood := r.mat(Color(0.74, 0.42, 0.24))
			c.call(Vector3(0.021, 0.56, 0), dark, Vector3(0, 0.055, 0.34)); c.call(Vector3(0.018, 0.46, 0), steel, Vector3(0, 0.015, 0.30))
			b.call(Vector3(0.05, 0.085, 0.22), steel, Vector3(0, 0.03, 0.02)); b.call(Vector3(0.052, 0.055, 0.17), wood, Vector3(0, 0.012, 0.32))
			b.call(Vector3(0.045, 0.09, 0.28), wood, Vector3(0, -0.02, -0.20), Basis(Vector3.RIGHT, -0.18)); b.call(Vector3(0.05, 0.09, 0.95), dark, Vector3(0, 0.03, 0.14), Basis(), true)
			g.get_child(g.get_child_count() - 2).visible = false
		"rocket":
			var coral := r.mat(Color(0.93, 0.42, 0.38)); var green := r.mat(Color(0.30, 0.46, 0.40))
			c.call(Vector3(0.062, 1.0, 0), green, Vector3(0, 0.08, 0.05), true); c.call(Vector3(0.078, 0.10, 0), coral, Vector3(0, 0.08, 0.52)); c.call(Vector3(0.078, 0.08, 0), dark, Vector3(0, 0.08, -0.45))
			c.call(Vector3(0.05, 1.012, 0), dark, Vector3(0, 0.08, 0.055)); b.call(Vector3(0.036, 0.13, 0.05), dark, Vector3(0, -0.035, 0)); b.call(Vector3(0.036, 0.10, 0.05), dark, Vector3(0, -0.02, 0.22)); b.call(Vector3(0.02, 0.06, 0.08), dark, Vector3(0.0, 0.165, 0.10))
	g.add_to_group("gun"); g.add_to_group("prop")
	return g

func take(who: RagCat, h: RagCat.Hand) -> void:
	if holder: let_go()
	if h.mode == "hold": who.drop(h)
	if h.gun: h.gun.let_go()
	holder = who; hand = h; h.gun = self; h.mode = "gun"; h.t = 0.0; h.was = true; ready_in = 0.12
	freeze = true; collision_layer = 0; collision_mask = 0; visible = true
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	who.thud.emit(who.palm(h), 0.5, "grab"); sit()

# how far the hand is from the gun, anywhere along it
func near_hand(p: Vector3) -> float:
	var f := global_basis.z; var c := global_position
	return p.distance_to(c + f * clampf((p - c).dot(f), -0.2, float(spec.muzzle.z)))

func let_go() -> void:
	if not holder: return
	var v: Vector3 = holder.bones["Hand_" + hand.side].linear_velocity
	hand.gun = null; hand.mode = "rest"; hand.t = 0.0; hand.was = true
	var was := holder; holder = null; hand = null
	freeze = false; collision_layer = 1 | 8; collision_mask = 1 | 4
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_INHERIT; reset_physics_interpolation()
	linear_velocity = v + Vector3.UP * 1.2; angular_velocity = Vector3(randf_range(-3, 3), randf_range(-3, 3), 0)
	# it falls clear of him before it can touch him again
	for b in was.bones.values(): add_collision_exception_with(b)
	var ids: Array = was.bones.values().map(func(b): return b.get_instance_id())
	get_tree().create_timer(0.5).timeout.connect(func():
		for i in ids: if is_instance_id_valid(i): remove_collision_exception_with(instance_from_id(i)))

func go_home() -> void:
	let_go(); transform = home; linear_velocity = Vector3.ZERO; angular_velocity = Vector3.ZERO; reset_physics_interpolation()

# in the hand: grip in the palm, barrel along the arm, a little pulled towards the dot in the middle of the screen
func sit() -> void:
	var b: RigidBody3D = holder.bones["Hand_" + hand.side]
	var t := b.get_global_transform_interpolated() if is_inside_tree() else b.global_transform
	var arm := (t.basis.x * hand.s).normalized()
	var at := t * Vector3(0.10 * hand.s, 0.0, 0)
	var goal := (holder.aim_point - at).normalized() if holder.aim_point != Vector3.INF else holder.aim
	var f := arm.slerp(goal, 0.8).normalized() if arm.dot(goal) > 0.3 else arm
	var up := Vector3.UP if absf(f.y) < 0.98 else t.basis.y
	var bs := Basis.looking_at(-f, up)
	global_transform = Transform3D(bs * Basis(Vector3.RIGHT, -kick * 0.35), at + bs * Vector3(0, 0.0, -kick * 0.05))

func _process(dt: float) -> void:
	kick = lerpf(kick, 0.0, 1 - exp(-dt * 14))
	if holder and is_instance_valid(holder): sit()

func _physics_process(dt: float) -> void: ready_in -= dt

func pull_trigger() -> void:
	if ready_in > 0.0: return
	ready_in = spec.wait; kick = 1.0 if kind != "pistol" else 0.6
	var me := holder
	var hb: RigidBody3D = me.bones["Hand_" + hand.side]
	var from := global_transform * (spec.muzzle as Vector3)
	# a barrel poked through a wall must not shoot past it
	var sh := me.shoulder(hand)
	var block := me.ray(sh, from)
	if not block.is_empty(): from = block.position + block.normal * 0.02
	var to := me.aim_point if me.aim_point != Vector3.INF else from + me.aim * 100.0
	var dir := (to - from).normalized()
	if dir.dot(me.aim) < 0.5: dir = me.aim
	# what goes forward pushes back: hand, chest and the ball that carries him
	hb.apply_central_impulse(-dir * minf(spec.kick, 4.0) + Vector3.UP * spec.kick * 0.25)
	me.bones.Chest.apply_central_impulse(-dir * spec.kick); me.motor.apply_central_impulse(-dir * spec.kick * (1.0 if me.grounded else 2.0))
	Fx.flash(room, from, 1.0 if kind == "pistol" else 1.7)
	me.thud.emit(from, 0.8, kind)
	if kind == "rocket": Rocket.fire(room, from, dir, me); return
	for i in int(spec.n):
		var side := dir.cross(Vector3.UP).normalized() if absf(dir.y) < 0.99 else Vector3.RIGHT
		var a := randf() * TAU; var r := sqrt(randf()) * float(spec.spread)
		bullet(from, (dir + (side * cos(a) + side.cross(dir) * sin(a)) * r).normalized(), me)

func bullet(from: Vector3, dir: Vector3, me: RagCat) -> void:
	var qy := PhysicsRayQueryParameters3D.create(from, from + dir * 140.0, 1 | 4, me.self_rids)
	var hit := get_world_3d().direct_space_state.intersect_ray(qy)
	var end: Vector3 = hit.position if not hit.is_empty() else from + dir * 70.0
	Fx.tracer(room, from, end)
	if hit.is_empty(): return
	var kg: float = spec.g / 1000.0
	var joule: float = 0.5 * kg * spec.v * spec.v
	var shove: Vector3 = dir * kg * spec.v * spec.push * me.punch_power
	var o: Object = hit.collider
	if o is RigidBody3D and o.has_meta("who"): (o.get_meta("who") as RagCat).blow(o, hit.position, shove, joule * me.punch_power, me, 1.0)
	elif o is RigidBody3D and not o.freeze: o.apply_impulse(shove.limit_length(o.mass * 12.0), hit.position - o.global_position)
	Fx.hole(o, hit.position, hit.normal); Fx.puff(room, hit.position + hit.normal * 0.03, 0.10)

# ----------------------------------------------------------------
class Rocket extends Node3D:
	var v: Vector3
	var me: RagCat
	var room: LabRoom
	var life := 4.0
	var trail := 0.0
	static func fire(r: LabRoom, from: Vector3, dir: Vector3, who: RagCat) -> void:
		var k := Rocket.new(); k.v = dir * 26.0; k.me = who; k.room = r; r.add_child(k); k.add_to_group("rocket")
		k.look_at_from_position(from, from + dir, Vector3.UP if absf(dir.y) < 0.98 else Vector3.RIGHT)
		var turn := Basis(Vector3.RIGHT, PI / 2)
		r.part(k, "can", Vector3(0.045, 0.30, 0), r.mat(Color(0.93, 0.42, 0.38)), Vector3.ZERO, turn, false)
		r.part(k, "ball", Vector3(0.045, 0, 0), r.mat(Color.WHITE), Vector3(0, 0, -0.15), Basis(), false)
		for x in [Vector3(0.16, 0.012, 0.07), Vector3(0.012, 0.16, 0.07)]: r.part(k, "box", x, r.mat(Color(0.12, 0.14, 0.19)), Vector3(0, 0, 0.13), Basis(), false)
	func _physics_process(dt: float) -> void:
		life -= dt; trail -= dt
		var to := global_position + v * dt
		var ex: Array[RID] = me.self_rids if is_instance_valid(me) else ([] as Array[RID])
		var hit := get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(global_position, to + v.normalized() * 0.12, 1 | 4, ex))
		if trail <= 0.0: trail = 0.02; Fx.puff(room, global_position - v.normalized() * 0.2, 0.16, 0.7)
		if not hit.is_empty(): Gun.boom(room, hit.position + hit.normal * 0.05, me if is_instance_valid(me) else null); queue_free(); return
		global_position = to
		if life < 0.0 or to.y < -30.0: queue_free()

# an explosion: everything in sight of it is thrown away from it, less the further it is
static func boom(r: LabRoom, at: Vector3, by: RagCat, size := 4.2) -> void:
	Fx.blast(r, at, size)
	if by: by.thud.emit(at, 1.2, "boom")
	var sp := r.get_world_3d().direct_space_state
	var done := {}
	var qy := PhysicsShapeQueryParameters3D.new(); var ball := SphereShape3D.new(); ball.radius = size; qy.shape = ball; qy.transform.origin = at; qy.collision_mask = 1 | 4
	for e in sp.intersect_shape(qy, 256):
		var o: Object = e.collider
		if not (o is RigidBody3D) or done.has(o): continue
		done[o] = true
		var mid: Vector3 = o.global_transform * o.center_of_mass
		var near := clampf(1.0 - at.distance_to(mid) / size, 0.0, 1.0)
		if near <= 0.0: continue
		# something solid in between takes the blast instead
		if not sp.intersect_ray(PhysicsRayQueryParameters3D.create(at, mid, 16)).is_empty(): continue
		var dir := ((mid - at).normalized() + Vector3.UP * 0.45).normalized()
		if o.has_meta("who"):
			var who: RagCat = o.get_meta("who"); who.sleep(false)
			# the ball that carries him is found through his hips
			if o == who.bones.Hips: who.motor.apply_central_impulse(dir * who.MOTOR_KG * 11.0 * near / who.s3 * who.sv)
			o.apply_central_impulse(dir * o.mass * 11.0 * near / who.s3 * who.sv)
			if o == who.bones.Head or o == who.bones.Chest: who.blow(o, mid, Vector3.ZERO, 620.0 * near * near, by, 1.0)
		elif not o.freeze: o.sleeping = false; o.apply_impulse(dir * minf(o.mass * 13.0, 420.0) * near, Vector3(randf_range(-0.1, 0.1), randf_range(-0.1, 0.1), randf_range(-0.1, 0.1)))
