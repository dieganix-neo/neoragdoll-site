# A web out of one hand. It flies straight until it touches something, sticks there, and is then a slightly stretchy rope.
class_name Web
extends Node3D

const SPEED := 90.0           # metres a second
const FAR := 160.0            # past this there is nothing left to hit
const STRETCH := 0.04         # how much of its length it gives when he hangs still on it
const REEL := 11.0            # metres a second it is wound in or let out at most
const SHORT := 1.4
const N := 24
static var stuff: StandardMaterial3D

var who: RagCat
var hand: RagCat.Hand
var tip := Vector3.ZERO
var was_tip := Vector3.ZERO
var dir := Vector3.ZERO
var gone := 0.0
var stuck := false
var body: PhysicsBody3D
var local := Vector3.ZERO     # where it sticks, on the thing itself
var rest := 0.0               # length without any pull on it
var tight := 0.0              # newtons
var t := 0.0
var rope := MultiMeshInstance3D.new()
var splat := MeshInstance3D.new()

# what a web from this hand would hit right now
static func trace(c: RagCat, h: RagCat.Hand) -> Dictionary:
	var from := c.palm(h); var d := ((c.aim_point if c.aim_point.is_finite() else from + c.aim * 50.0) - from).normalized()
	return c.get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(from, from + d * FAR, RagCat.WORLD | RagCat.LIMB, c.self_rids))

static func shoot(c: RagCat, h: RagCat.Hand) -> Web:
	var w := Web.new(); w.who = c; w.hand = h; c.add_child(w)
	var from := c.palm(h)
	w.dir = ((c.aim_point if c.aim_point.is_finite() else from + c.aim * 50.0) - from).normalized()
	w.tip = from; w.was_tip = from
	c.thud.emit(from, 0.7, "swing")
	return w

func _ready() -> void:
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; top_level = true
	if stuff == null: stuff = StandardMaterial3D.new(); stuff.albedo_color = Color(0.97, 0.98, 1.0); stuff.roughness = 0.5; stuff.emission_enabled = true; stuff.emission = Color(0.22, 0.24, 0.27)
	var cy := CylinderMesh.new(); cy.top_radius = 1.0; cy.bottom_radius = 1.0; cy.height = 1.0; cy.radial_segments = 8; cy.rings = 0; cy.material = stuff
	var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = cy; mm.instance_count = N
	rope.multimesh = mm; rope.extra_cull_margin = 500.0; add_child(rope)
	var sm := SphereMesh.new(); sm.radius = 0.07; sm.height = 0.05; sm.material = stuff; splat.mesh = sm; splat.visible = false; add_child(splat)

func alive() -> bool: return gone < FAR and (not stuck or is_instance_valid(body) and body.is_inside_tree() and (body.is_visible_in_tree() or body is StaticBody3D))

# from the physics tick of the one who shot it
func step(dt: float) -> void:
	t += dt
	if not stuck:
		was_tip = tip
		var next := tip + dir * SPEED * dt
		var q := PhysicsRayQueryParameters3D.create(tip, next, RagCat.WORLD | RagCat.LIMB, who.self_rids); q.hit_from_inside = false
		var r := get_world_3d().direct_space_state.intersect_ray(q)
		tip = next; gone += SPEED * dt
		if not r.is_empty() and r.collider is PhysicsBody3D: stick(r)
		return
	tip = body.global_transform * local
	var from := who.palm(hand)
	var gap := tip - from
	var far := gap.length()
	if body is Gun and far < 0.7:
		if body.holder == null: var g: Gun = body; who.cut(hand); g.take(who, hand)
		return
	var n := gap / maxf(far, 0.01)
	var pulling := 0.0
	if who.reel_now > 0.0:
		# (it never winds up much further than what it is pulling on can follow)
		var least := 0.4 if body is Gun else SHORT
		var to := maxf(least, maxf(minf(rest, far + 0.3) - who.reel_now, far - 2.5)); pulling = minf(REEL, (rest - to) / dt) if to < rest else 0.0; rest = minf(rest, to)
	elif who.reel_now < 0.0: rest = minf(FAR, rest - who.reel_now)
	tight = 0.0
	if far <= rest and not (body is RigidBody3D): return
	# the lighter the thing on the other end, the softer the pull
	var he: RagCat = body.get_meta("who") if body.has_meta("who") else null
	var free: bool = body is RigidBody3D and not body.freeze
	var other: float = he.mass if he else body.mass if free else 1e6
	# with his feet on the floor he stands firm and all of it goes into the loose thing. In the air both ends move.
	var firm := free and who.grounded
	var red := other if firm else who.mass * other / (who.mass + other)
	var w := sqrt(RagCat.G / (STRETCH * maxf(rest, 2.0)))
	var v := who.vel
	var ov := Vector3.ZERO
	if he: ov = he.vel
	elif free: ov = body.linear_velocity + body.angular_velocity.cross(tip - body.global_transform * body.center_of_mass)
	if firm and not (body is Gun):
		# what he reels in slows down before it runs him over
		var fast: float = (who.vel - ov).dot(n); var most := sqrt(2.0 * 7.0 * maxf(0.0, far - SHORT * 0.9)) + 0.6
		if fast > most and far < 5.0:
			var stop: Vector3 = (n * (fast - most) * 24.0).limit_length(70.0)
			if he: he.push_all(stop)
			else: body.apply_central_force(stop * other)
	if far <= rest: return
	tight = clampf(red * ((far - rest) * w * w + ((ov - v).dot(n) + pulling) * 0.7 * w), 0.0, red * (28.0 if firm else 90.0))
	var f := n * tight
	# most of the pull goes into all of him at once, a little through the arm itself
	if firm: who.push_all((f * 0.5 / who.mass).limit_length(2.0 if who.wish.length() > 0.1 else 0.0))      # dragging something is a bit of work
	else: who.push_all(f * 0.92 / who.mass)
	if not firm: who.bones["Hand_" + hand.side].apply_central_force(f * 0.08)
	if he: he.push_all(-f * 0.75 / he.mass); (body as RigidBody3D).apply_central_force((-f * 0.25).limit_length(body.mass * 120.0))
	elif free: body.sleeping = false; body.apply_force(-f, tip - body.global_position)

func stick(r: Dictionary) -> void:
	if r.collider.has_meta("who"): (r.collider.get_meta("who") as RagCat).sleep(false)
	stuck = true; t = 0.0; tip = r.position; body = r.collider
	local = body.global_transform.affine_inverse() * tip
	rest = maxf(SHORT, who.palm(hand).distance_to(tip) * 0.96)
	splat.visible = true; splat.global_basis = Basis(Quaternion(Vector3.UP, r.normal))
	splat.set_meta("turn", body.global_basis.orthonormalized().inverse() * splat.global_basis)
	who.thud.emit(tip, 0.5, "grab")

func _process(_dt: float) -> void:
	var a: Vector3 = who.bones["Hand_" + hand.side].get_global_transform_interpolated() * Vector3(0.09 * hand.s * who.size, 0, 0)
	var b := was_tip.lerp(tip, Engine.get_physics_interpolation_fraction())
	if stuck:
		if not is_instance_valid(body): return
		var bt: Transform3D = body.get_global_transform_interpolated() if body is RigidBody3D and body.physics_interpolation_mode != Node.PHYSICS_INTERPOLATION_MODE_OFF else body.global_transform
		b = bt * local
		splat.global_transform = Transform3D(bt.basis.orthonormalized() * (splat.get_meta("turn") as Basis), b)
	var gap := b - a; var far := gap.length()
	if far < 0.02: rope.visible = false; return
	rope.visible = true
	var side := gap.cross(Vector3.UP); side = side.normalized() if side.length() > 0.01 else Vector3.RIGHT
	var up := side.cross(gap).normalized()
	# loose rope hangs down, a fresh one still ripples
	var sag := minf(sqrt(maxf(0.0, 0.375 * far * (rest - far))), 0.5 * rest) if stuck else 0.0
	var wave := 0.10 * exp(-t * 9.0) if stuck else 0.10 * minf(1.0, far / 4.0)
	var last := a
	for i in N:
		var k := (i + 1.0) / N; var env := sin(k * PI)
		var p := a + gap * k + Vector3.DOWN * sag * 4.0 * k * (1.0 - k) + (side * sin(k * far * 2.2 - t * 60.0) + up * cos(k * far * 2.2 - t * 60.0)) * wave * env
		var d := p - last; var l := maxf(d.length(), 0.001); d /= l
		var x := d.cross(Vector3.UP if absf(d.y) < 0.95 else Vector3.RIGHT).normalized()
		rope.multimesh.set_instance_transform(i, Transform3D(Basis(x * 0.013, d * l * 1.02, x.cross(d) * 0.013), (p + last) / 2.0)); last = p
