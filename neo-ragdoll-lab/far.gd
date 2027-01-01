# Somebody who is played on another computer. He is a whole ragdoll here too, with weight, so he can be pushed, held and thrown;
# but instead of muscles and a mind he has the news from over there, and every part of him is steered to where it says.
# What happens to him is decided by his own computer: a blow that lands on him here is sent there.
class_name Far
extends RefCounted
const STATE := 88              # bytes for one body, see write()
const MODES := ["rest", "wind", "strike", "reach", "hold"]
var c: RagCat
var link: Node
var peer := 0
var key := 0                   # 0: the player himself, 1 and up: a computer player that he looks after
var got := false
var age := 9.0
var at := Vector3.ZERO         # hips
var v := Vector3.ZERO
var ball := Vector3.ZERO       # from the hips to the ball
var turns: Array[Quaternion] = []
var loose := 0.0               # seconds in which he moves by himself: he has just been hit or thrown here
var held := false

func _init(cat: RagCat, l: Node, p: int, k: int) -> void: c = cat; link = l; peer = p; key = k; hide()
func hide() -> void: got = false; c.visible = false; c.process_mode = Node.PROCESS_MODE_DISABLED
func show() -> void: c.visible = true; c.process_mode = Node.PROCESS_MODE_INHERIT

# ---------------------------------------------------------------- one body as bytes
static func pack_q(q: Quaternion) -> int: # the biggest of the four is left out
	q = q.normalized(); var a := [q.x, q.y, q.z, q.w]; var big := 0
	for i in 4: if absf(a[i]) > absf(a[big]): big = i
	var s := -1.0 if a[big] < 0.0 else 1.0; var n := big; var sh := 2
	for i in 4:
		if i == big: continue
		n |= clampi(roundi((a[i] * s * 0.70710678 + 0.5) * 1023.0), 0, 1023) << sh; sh += 10
	return n
static func open_q(n: int) -> Quaternion:
	var big := n & 3; var a := [0.0, 0.0, 0.0, 0.0]; var sh := 2; var sum := 0.0
	for i in 4:
		if i == big: continue
		a[i] = (((n >> sh) & 1023) / 1023.0 - 0.5) / 0.70710678; sum += a[i] * a[i]; sh += 10
	a[big] = sqrt(maxf(0.0, 1.0 - sum)); return Quaternion(a[0], a[1], a[2], a[3]).normalized()
static func put_v(b: StreamPeerBuffer, x: Vector3, k: float) -> void: for i in 3: b.put_16(clampi(roundi(x[i] * k), -32767, 32767))
static func get_v(b: StreamPeerBuffer, k: float) -> Vector3: return Vector3(b.get_16() / k, b.get_16() / k, b.get_16() / k)

static func write(b: StreamPeerBuffer, c: RagCat, key: int) -> void:
	b.put_u8(key); var hands := 0; var f := 1 if c.state == RagCat.LIMP else 0
	if c.grounded: f |= 2
	if c.visible: f |= 4
	if c.moves.act != "": f |= 8
	for s in 2: var h: RagCat.Hand = c.hands["LR"[s]]; hands |= maxi(0, MODES.find(h.mode)) << (s * 4)
	b.put_u8(f); b.put_u8(hands); b.put_8(clampi(roundi(wrapf(c.facing, -PI, PI) * 40.0), -127, 127))
	put_v(b, c.bones.Hips.global_position, 200.0); put_v(b, c.vel, 500.0)
	var m: Vector3 = (c.motor.global_position - c.bones.Hips.global_position) * 100.0; for i in 3: b.put_8(clampi(roundi(m[i]), -127, 127))
	b.put_u8(0); for n in c.order: b.put_u32(pack_q(c.bones[n].global_basis.orthonormalized().get_rotation_quaternion()))
# the key is read already
func read(b: StreamPeerBuffer) -> void:
	var f := b.get_u8(); var hands := b.get_u8(); c.facing = b.get_8() / 40.0; var p := get_v(b, 200.0); var s := get_v(b, 500.0)
	ball = Vector3(b.get_8(), b.get_8(), b.get_8()) / 100.0; b.get_u8(); var l: Array[Quaternion] = []
	for n in c.order: l.append(open_q(b.get_u32()))
	if not p.is_finite() or not s.is_finite(): return
	at = p; v = s; turns = l; age = link.late(peer)
	var st := RagCat.LIMP if f & 1 else RagCat.STAND
	if st != c.state: c.state = st; c.state_t = 0.0
	c.grounded = f & 2 != 0; c.moves.act = ("far" if f & 8 else "")
	for i in 2:
		var h: RagCat.Hand = c.hands["LR"[i]]; var m: String = MODES[mini((hands >> (i * 4)) & 15, 4)]
		if h.mode != "hold": h.mode = m if m != "hold" else "reach"
	if f & 4 == 0: hide(); return
	if not got: got = true; show(); jump()

# all of him there at once
func goals() -> Dictionary:
	var g := {}; var a := minf(age, 0.25); var base := at + v * a
	if not c.grounded: base.y -= 0.5 * RagCat.G * a * a
	for i in c.order.size():
		var n: String = c.order[i]; var pa: String = c.info[n].parent
		g[n] = Transform3D(Basis(turns[i]), base if pa == "" else (g[pa] as Transform3D) * ((c.rest[n] as Vector3) - c.rest[pa]))
	return g
func jump() -> void:
	if turns.is_empty(): return
	var g := goals(); for n in c.order: var b: RigidBody3D = c.bones[n]; b.global_transform = g[n]; b.linear_velocity = v; b.angular_velocity = Vector3.ZERO; b.reset_physics_interpolation()
	c.motor.global_position = (g.Hips as Transform3D).origin + ball; c.motor.linear_velocity = v; c.motor.reset_physics_interpolation(); c.com = at; c.vel = v

const PULL := 15.0
func step(dt: float) -> void:
	c.state_t += dt; c.hurt_t += dt; for s in c.hands.values(): s.t += dt
	c.com = c.motor.mass * c.motor.global_position; c.vel = c.motor.mass * c.motor.linear_velocity
	for n in c.order: var b: RigidBody3D = c.bones[n]; c.com += b.mass * (b.global_transform * b.center_of_mass); c.vel += b.mass * b.linear_velocity
	c.com /= c.mass; c.vel /= c.mass
	if not got or turns.is_empty(): return
	age += dt; loose = maxf(0.0, loose - dt); var g := goals(); var hips: RigidBody3D = c.bones.Hips
	if hips.global_position.distance_to((g.Hips as Transform3D).origin) > 2.6: jump(); return
	held = link.gripped(c)
	# held or just hit by somebody here: he gives way, and then goes back to what his own computer says
	var soft := held or loose > 0.0; var k := 1.0 - exp(-dt * (5.0 if soft else 80.0)); var still := v if age < 0.5 else Vector3.ZERO
	var w := 1.0 if soft and c.state == RagCat.LIMP or loose > 0.0 else 0.0
	for n in c.order:
		var b: RigidBody3D = c.bones[n]; var t: Transform3D = g[n]; b.gravity_scale = w
		b.linear_velocity = b.linear_velocity.lerp(still + (t.origin - b.global_position).limit_length(0.8) * PULL, k)
		b.angular_velocity = b.angular_velocity.lerp(RagCat.turn_vec(t.basis.get_rotation_quaternion() * b.global_basis.orthonormalized().get_rotation_quaternion().inverse()) * PULL, k)
	var m := c.motor; m.gravity_scale = w; m.linear_velocity = m.linear_velocity.lerp(still + ((g.Hips as Transform3D).origin + ball - m.global_position).limit_length(0.8) * PULL, k)

# somebody here hit him: he feels it here at once, and his own computer hears about it
func blown(part: RigidBody3D, where: Vector3, push: Vector3, joule: float, by: RagCat, carry: float) -> void:
	if by == null or by.far != null: return
	part.apply_impulse(push.limit_length(part.mass * 11.0), where - part.global_position); loose = maxf(loose, 0.16); c.hurt_t = 0.0
	link.hit(self, by, part, where, push, joule, carry); c.got_hit.emit(by)
