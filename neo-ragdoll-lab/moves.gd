# Kick, dropkick, backflip, headbutt, duck, crawl, sit, lie down, lift, taunt. Each move is a pose for rig 1 plus real forces on
# rig 2: a foot or a head is thrown, and what it does to somebody is its weight and speed, the same as for a fist.
class_name Moves
extends RefCounted

const BUSY := ["kick", "drop", "flip", "headbutt"]          # has to be finished first
const LOW := ["duck", "crawl", "sit", "lie"]                 # as long as the button is down
var c: RagCat
var act := ""
var t := 0.0
var was := {"kick": false, "duck": false, "jump": false}
var held := {"kick": 9.0, "duck": 9.0, "jump": 9.0}          # seconds since that button went down
var w := 0.0                  # how much of the pose is the move's
var pose := {}
var spun := 0.0               # backflip: how far round
var hit := {}                 # who this move has already hit
var side := "R"
var rest_t := 0.0
var way := Vector3.BACK
var step := 0.0
var left_floor := false
var foe: RagCat
var count := {}               # for the tests

func _init(cat: RagCat) -> void: c = cat

func start(a: String) -> void:
	act = a; t = 0.0; hit = {}; left_floor = false; count[a] = count.get(a, 0) + 1; way = c.flat(c.aim).normalized() if c.aim.length() > 0.1 else Basis(Vector3.UP, c.facing).z
	if a in ["kick", "headbutt", "drop"]:
		# a light aim assist, the same as for a fist, and a small step in when he stands a little too far away
		var far := 2.6 if a == "drop" else 1.25; var best := far * c.size; var gap := Vector3.ZERO; foe = null
		for he: RagCat in c.get_tree().get_nodes_in_group("who"):
			if he == c or he.puppet or he.state == RagCat.LIMP and a == "headbutt": continue
			var d := c.flat(he.com - c.com); if d.length() < best and d.normalized().dot(way) > 0.6 and absf(he.com.y - c.com.y) < c.size: best = d.length(); gap = d; foe = he
		if gap != Vector3.ZERO and not c.npc: way = gap.normalized()
		if gap != Vector3.ZERO and a != "drop" and c.grounded: c.push_all_by(way * clampf((best - 0.50 * c.size) * 6.0, 0.0, 2.4) * c.sv)
func stop() -> void: act = ""; t = 0.0

# on his feet and free to do something
func able() -> bool: return c.state == RagCat.STAND and not c.hanging() and not c.over and c.board == null and not c.webbed()
func lifting() -> bool: return c.want_lift and c.state == RagCat.STAND and not c.hanging() and carrying()
func carrying() -> bool:
	for h: RagCat.Hand in c.hands.values(): if h.mode == "hold" and not c.carries(h.body): return true
	return false
func low() -> bool: return act in LOW

func think(dt: float) -> void:
	t += dt; rest_t -= dt
	var now := {"kick": c.want_kick, "duck": c.want_duck, "jump": c.want_jump}; var new := {}
	for k in now:
		held[k] += dt; new[k] = now[k] and not was[k]; was[k] = now[k]
		if new[k]: held[k] = 0.0
	if c.state != RagCat.STAND: stop(); return
	if act in BUSY and not able() and act != "drop": stop()
	match act:
		"kick":
			# Jump right after Kick is the same as Jump and Kick together
			if new.jump and t < 0.16: both()
			elif t > 0.42: stop(); rest_t = 0.10; if c.want_kick and c.grounded: start("lie")
		"headbutt": if t > 0.40: stop(); rest_t = 0.10; if c.want_duck: start("duck")
		"both":
			# he is going up already: both buttons still down is a backflip, a tap is a dropkick
			if not (c.want_kick and c.want_jump): start("drop"); launch()
			elif t > 0.13: start("flip"); spun = 0.0; c.push_all_by((Vector3.UP * 1.1 - way * 0.9) * c.sv)
		"drop":
			if not c.grounded and t > 0.1: left_floor = true
			if left_floor and c.grounded or t > 1.6: start("flat")
		"flat": if t > 0.55: stop(); rest_t = 0.2
		"flip":
			spun = minf(TAU, spun + dt * (11.5 if t < 0.5 else 9.0))
			if spun >= TAU or t > 0.3 and c.grounded: stop(); rest_t = 0.15
		"sit": if not c.want_sit or new.jump: stop()
		"lie": if not c.want_kick or new.jump: stop()
		"duck", "crawl":
			if not c.want_duck or new.jump: stop()
			else: act = "crawl" if c.wish.length() > 0.1 else "duck"
		"taunt": if not c.want_lift or carrying(): stop()
		"":
			if not able() or rest_t > 0.0: return
			if c.want_kick and held.kick < 0.25 and (c.hop_t < 0.30 or new.jump): both()
			elif new.jump and c.want_kick: both()
			elif new.kick and c.grounded: start("kick"); side = "L" if side == "R" else "R"; c.thud.emit(c.com, 0.6, "swing")
			elif new.kick: start("drop"); launch()
			elif new.duck and c.grounded: start("headbutt"); c.thud.emit(c.com, 0.5, "swing")
			elif c.want_duck and held.duck > 0.3 and c.grounded: start("duck")
			elif c.want_kick and held.kick > 0.5 and c.grounded: start("lie")
			elif c.want_sit and c.grounded and c.wish.length() < 0.1: start("sit")
			elif c.want_lift and not carrying(): start("taunt")

func both() -> void:
	start("both")
	if c.hop_t > 0.35: c.jump()

func launch() -> void:
	# feet first, the way he looks: low and fast, so the feet arrive at somebody's chest and not over his head
	var up := clampf(c.vel.y, -2.0, 3.3) if c.hop_t < 0.3 else c.vel.y + 0.6; if c.hop_t < 0.3 and up < 3.0: up = 3.0
	c.push_all_by(way * (4.2 - clampf(c.flat(c.vel).dot(way) * 0.5, 0.0, 1.8)) * c.sv + Vector3.UP * (up * c.sv - c.vel.y)); c.thud.emit(c.com, 0.9, "swing")

# he walks the last bit up to the one he is kicking
func step_in() -> Vector3:
	if act not in ["kick", "headbutt"] or t > 0.2 or not is_instance_valid(foe) or not c.grounded: return Vector3.ZERO
	var d := c.flat(foe.com - c.com); return d.normalized() if d.length() > (0.52 if act == "kick" else 0.44) * c.size else Vector3.ZERO

# how far the ball is pulled up under him: that is how low he gets
func sink() -> float:
	match act:
		"sit": return 0.20 * c.size
		"lie", "flat": return 0.22 * c.size
		"crawl": return 0.17 * c.size
		"duck": return 0.15 * c.size
		"headbutt": return 0.02 * c.size
	return 0.0
func speed() -> float:
	match act:
		"sit", "lie", "flat", "taunt": return 0.0
		"crawl": return 1.25
		"duck": return 0.5
	return -1.0          # (as he likes)

# the pose: bone -> turn. Only the bones that matter for the move.
func shape() -> Dictionary:
	var p := {}; var q := func(x: float, y := 0.0, z := 0.0) -> Quaternion: return CatAnim.q(x, y, z)
	var legs := func(l: float, lk: float, r: float, rk: float, open := 4.0) -> void:
		p.UpperLeg_L = q.call(l, 0, open); p.LowerLeg_L = q.call(lk); p.UpperLeg_R = q.call(r, 0, -open); p.LowerLeg_R = q.call(rk); p.Foot_L = q.call(-8.0); p.Foot_R = q.call(-8.0)
	var arms := func(front: float, down: float, bend: float) -> void:
		for s: float in [1.0, -1.0]: var n := "L" if s > 0 else "R"; p["UpperArm_" + n] = q.call(-front) * q.call(0, 0, -down * s); p["LowerArm_" + n] = q.call(0, -bend * s, 0)
	match act:
		"kick":
			# knee up, then straight out; the back leans away from it
			var out := t > 0.11; var th := (-112.0 if out else -85.0); var kn := (4.0 if out else 95.0)
			if t > 0.30: th = -30.0; kn = 40.0
			if side == "L": legs.call(th, kn, 2.0, 12.0)
			else: legs.call(2.0, 12.0, th, kn)
			p.Hips = q.call(-16.0 if out else 4.0); p.Spine = q.call(-4.0); p.Chest = q.call(4.0); arms.call(8.0, 48.0, 40.0)
		"headbutt":
			var k := 1.0 if t > 0.12 else 0.0
			p.Hips = q.call(lerpf(-10.0, 34.0, k)); p.Spine = q.call(lerpf(-14.0, 20.0, k)); p.Chest = q.call(lerpf(-16.0, 20.0, k)); p.Neck = q.call(lerpf(-18.0, 16.0, k)); p.Head = q.call(lerpf(-18.0, 20.0, k)); arms.call(-30.0 * k, 50.0, 30.0)
		"drop", "both":
			if act == "both": return p
			p.Hips = q.call(-78.0); p.Spine = q.call(6.0); p.Chest = q.call(10.0); p.Head = q.call(26.0); p.Neck = q.call(16.0); var tucked := t < 0.10
			legs.call(-70.0 if tucked else -8.0, 90.0 if tucked else 2.0, -70.0 if tucked else -8.0, 90.0 if tucked else 2.0, 1.0); arms.call(-10.0, 25.0, 20.0)
		"flip":
			var k := clampf(sin(spun * 0.5) * 1.5, 0.0, 1.0); legs.call(-95.0 * k, 110.0 * k, -95.0 * k, 110.0 * k, 3.0); p.Spine = q.call(20.0 * k); p.Chest = q.call(20.0 * k); p.Head = q.call(18.0 * k); arms.call(50.0 * k, 40.0, 70.0)
		"flat", "lie":
			p.Hips = q.call(-84.0); p.Spine = q.call(0.0); p.Chest = q.call(2.0); p.Neck = q.call(6.0); p.Head = q.call(10.0); legs.call(0.0, 6.0, 0.0, 6.0, 8.0); arms.call(0.0, 35.0, 25.0)
		"sit":
			p.Hips = q.call(-10.0); p.Spine = q.call(5.0); p.Chest = q.call(5.0); legs.call(-78.0, 8.0, -78.0, 8.0, 12.0); arms.call(-28.0, 62.0, 10.0)
		"duck":
			p.Hips = q.call(30.0); p.Spine = q.call(14.0); p.Chest = q.call(14.0); p.Neck = q.call(-14.0); p.Head = q.call(-18.0); legs.call(-105.0, 118.0, -105.0, 118.0, 10.0); arms.call(70.0, 52.0, 110.0)
		"crawl":
			var a := sin(step * TAU); p.Hips = q.call(74.0, 0, a * 5.0); p.Spine = q.call(6.0); p.Chest = q.call(4.0); p.Neck = q.call(-28.0); p.Head = q.call(-34.0)
			legs.call(-72.0 + a * 24.0, 92.0, -72.0 - a * 24.0, 92.0, 8.0)
			for s: float in [1.0, -1.0]: var n := "L" if s > 0 else "R"; p["UpperArm_" + n] = q.call(-80.0 + a * s * 26.0) * q.call(0, 0, -62.0 * s); p["LowerArm_" + n] = q.call(0, -18.0 * s, 0)
		"taunt":
			# both fists up, shaking them, chest out
			var a := sin(t * 15.0); p.Hips = q.call(-6.0, a * 8.0, 0); p.Chest = q.call(-8.0); p.Head = q.call(-10.0, 0, a * 8.0)
			for s: float in [1.0, -1.0]: var n := "L" if s > 0 else "R"; p["UpperArm_" + n] = q.call(-10.0) * q.call(0, 0, (48.0 + a * s * 16.0) * s); p["LowerArm_" + n] = q.call(-60.0, -50.0 * s, 0)
	return p

func apply(dt: float) -> void:
	step = fposmod(step + c.flat(c.motor.linear_velocity).length() / c.sv * dt / 0.55, 1.0)
	var now := shape() if act != "" else {}
	if not now.is_empty(): pose = now
	w = lerpf(w, 0.0 if now.is_empty() else 1.0, 1.0 - exp(-dt * (34.0 if act in BUSY else 11.0)))
	if w < 0.01: pose = {}; return
	for n: String in pose:
		# a hand that is doing something of its own keeps its arm
		if "Arm" in n and c.hands[n.right(1)].mode != "rest": continue
		c.anim.pose[n] = (c.anim.pose[n] as Quaternion).slerp(pose[n], w)

# after the muscles: what throws the foot or the head, and what it hits
func force(dt: float) -> void:
	match act:
		"kick":
			var f: RigidBody3D = c.bones["Foot_" + side]
			if t > 0.10 and t < 0.30:
				var to: Vector3 = c.bones["UpperLeg_" + side].global_position + (way + Vector3.UP * 0.55).normalized() * 0.55 * c.size - f.global_position
				var push := to.normalized() * 430.0 * c.s3 * c.punch_power * minf(1.0, to.length() * 6.0 / c.size); f.apply_central_force(push); c.bones.Hips.apply_central_force(-push * 0.6)
				strike(f, 0.15, 5.0, (way + Vector3.UP * 0.3).normalized(), 44.0, 1.0, 1.7)
		"headbutt":
			var h: RigidBody3D = c.bones.Head
			if t > 0.12 and t < 0.24:
				var push := (way * 1.0 - Vector3.UP * 0.25) * 330.0 * c.s3 * c.punch_power; h.apply_central_force(push); c.bones.Hips.apply_central_force(-push * 0.5)
				strike(h, 0.215, 1.7, way, 26.0)
		"drop":
			if t > 0.06:
				for s in ["L", "R"]: strike(c.bones["Foot_" + s], 0.13, 18.0, way, 75.0, 1.7, 1.2)
		"flip":
			spin(dt)
			for s in ["L", "R"]: strike(c.bones["Foot_" + s], 0.09, 5.0, (way + Vector3.UP).normalized(), 34.0)

# round he goes, about the pelvis: the whole trunk is steered along, the legs and arms follow by their own muscles
func spin(_dt: float) -> void:
	var goal := Basis(Vector3.UP, c.facing) * Basis(Vector3.RIGHT, -spun); var turn := goal * Vector3.LEFT * 11.0 / c.sv
	for e in [["Hips", 620.0, 40.0], ["Spine", 260.0, 16.0], ["Chest", 320.0, 20.0]]:
		var b: RigidBody3D = c.bones[e[0]]; var err := RagCat.turn_vec(goal.get_rotation_quaternion() * b.global_basis.get_rotation_quaternion().inverse()).limit_length(1.2)
		b.apply_torque((err * e[1] + (turn - b.angular_velocity) * e[2] * c.sv) * c.s4)

func strike(b: RigidBody3D, r: float, kg: float, dir: Vector3, most: float, twice := 1.0, shove := 0.9) -> void:
	var qy := PhysicsShapeQueryParameters3D.new(); var sp := SphereShape3D.new(); sp.radius = r * c.size; qy.shape = sp; qy.exclude = c.self_rids; qy.collision_mask = RagCat.LOOSE | RagCat.LIMB
	qy.transform.origin = b.global_transform * b.center_of_mass
	for x in c.get_world_3d().direct_space_state.intersect_shape(qy, 8):
		var o := x.collider as RigidBody3D
		if o == null: continue
		var he: RagCat = o.get_meta("who") if o.has_meta("who") else null; var key: Object = he if he else o
		if hit.has(key) or c.holding(o): continue
		var fast := maxf(0.0, (b.linear_velocity - o.linear_velocity).dot(dir)); if fast < 2.0: continue
		hit[key] = true; var at := b.global_position
		if he:
			# an arm in the way doesn't save him
			if not o.name in RagCat.TRUNK:
				for n in RagCat.TRUNK: if o.name not in RagCat.TRUNK or at.distance_to(he.bones[n].global_position) < at.distance_to(o.global_position): o = he.bones[n]
			if he.npc == false and c.npc == false and not c.hurts: continue
			var j := clampf(fast * kg * c.s3, 16.0, most * c.s3); he.blow(o, at, (dir + Vector3.UP * 0.18).normalized() * j, RagCat.energy(kg * c.s3, o, fast) * twice, c, shove)
		elif not o.freeze: o.apply_impulse(dir * minf(fast * kg * c.s3, o.mass * 7.0), at - o.global_position)
		c.thud.emit(at, clampf(0.5 + fast / 12.0, 0.5, 1.3), "punch")

# the part of him that is doing the hitting doesn't get hurt by it
func safe(n: String) -> bool:
	if act == "headbutt": return n in ["Head", "Neck", "Chest"]
	return act in ["kick", "drop", "flip", "flat"] and ("Leg" in n or "Foot" in n)
