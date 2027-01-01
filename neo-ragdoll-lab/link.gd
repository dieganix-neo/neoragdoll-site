# One level played by several computers. Everybody's own character runs at home, so nothing you do waits for the line; twenty times a
# second this sends how he stands, and whatever happened in between: blows, grabs, buttons, rounds.
# Loose things belong to whoever touched them last. The host of the room also looks after the computer players and the moving parts.
class_name Link
extends Node
const EVERY := 0.05
const THINGS := 14             # loose things in one message at most
var main: Node3D
var net: Net
var seats: Array = []          # numbers of the players, in order
var fars := {}                 # "7" a player, "b2" a computer player -> Far
var events: Array = []
var things: Array = []         # {"b", "keep" (whose it is), "g", "t", "q", "v", "w", "age", "since"}
var t := 0.0
var turn := 0
var news_t := 0.0
var idle := 0.0
var here := false              # he has landed
var there := {}                # who else has
var gone := {}
var grips := {}                # what the hands here hold of the others: "0L" -> [Far, body]
var furthest := 0
var shut := false              # the level is over for everybody

func _ready() -> void: lead = int(net.room.host) if net.room != null else net.id; net.said.connect(hear); net.changed.connect(who)
func name_of(peer: int) -> String: return "You" if peer == net.id else "Player %d" % (seats.find(peer) + 1)
func boss() -> bool: return lead == net.id
func late(_peer: int) -> float: return clampf(net.trip, 0.0, 0.2)
func host() -> int: return lead
# the host leads; when he has been away for a few seconds the next one takes over, for the rest of this level
var lead := 0
var away_t := 0.0
var lost_t := {}                # the same for each of the others
var off_t := 0.0               # how long this computer has had no line
func heir() -> int:
	for p in seats: if present(p) and not gone.has(p): return p
	return net.id
func present(p: int) -> bool: return net.people().any(func(q): return int(q.id) == p and not q.get("away", false))
func look_after(real: float) -> void:
	off_t = 0.0 if net.on else off_t + real
	if off_t > (3.0 if boss() else 5.0): main.app.to_room(); main.app.play_.note("Lost the connection"); return
	away_t = 0.0 if present(lead) or not net.on else away_t + real
	if net.on:
		for p in mates():
			lost_t[p] = 0.0 if present(p) else lost_t.get(p, 0.0) + real
			if lost_t[p] > 6.0: left(p)
	if away_t > 3.0: away_t = 0.0; lead = heir(); who()

func begin() -> void: # the level is built
	for s in main.room.spawned: if not s[0].is_in_group("hang"): things.append({"b": s[0], "keep": host(), "g": s[0].gravity_scale, "p": Vector3.ZERO, "q": Quaternion.IDENTITY, "v": Vector3.ZERO, "w": Vector3.ZERO, "age": 99.0, "since": 9.0})
# a body for everybody else
func make(at: Vector3) -> void:
	for n: int in seats:
		if n == net.id: continue
		var l: Array = net.people().filter(func(p): return int(p.id) == n)
		var look := dye(Outfit.clean(l[0].get("look", {}) if l else {}), seats.find(n)); var c := RagCat.new(); c.model = look.who; main.add_child(c); c.setup(at, PI); Outfit.wear(c, look); c.thud.connect(main.sounds.play); far(c, n, 0); await main.room.breathe()
func far(c: RagCat, peer: int, key: int) -> Far:
	var f := Far.new(c, self, peer, key); c.far = f; fars[str(peer) if key == 0 else "b%d" % key] = f; return f
func cats() -> Array: return fars.values().filter(func(f): return f.key == 0 and f.got).map(func(f): return f.c)
func land() -> void: here = true; tell(["y"])

# a plain white one would look just like you: he gets a colour here
static func dye(o: Dictionary, seat: int) -> Dictionary:
	if o.who != "neo" and int(o.colour) == 0: o.colour = [7, 9, 4, 8][posmod(seat, 4)]
	return o

# somebody left, or the host did
func who() -> void:
	if net.room == null: return
	var l := net.people().map(func(p): return int(p.id)); if not lead in l: lead = int(net.room.host) if int(net.room.host) in seats else heir()
	for p in seats: if p != net.id and not p in l: left(p)
	for f: Far in fars.values():
		if f.key == 0 or f.peer == host(): continue
		f.peer = host()
		if boss(): adopt(f)
	for o in things: if not o.keep in l: o.keep = host()
func left(p: int) -> void:
	if gone.has(p): return
	gone[p] = true; var f: Far = fars.get(str(p)); if f: f.hide()
	for h in hands_of(main.cat): if h.mode == "hold" and f and h.body in f.c.bones.values(): main.cat.drop(h)
	if main.fight: main.fight.left_us(p)
	if main.live: main.hud.say("%s left" % name_of(p))
func adopt(f: Far) -> void:
	f.c.far = null; fars.erase("b%d" % f.key); for n in f.c.order: f.c.bones[n].gravity_scale = 1.0
	f.c.motor.gravity_scale = 1.0; if main.fight: main.fight.think_for(f.c)
func mates() -> Array: return seats.filter(func(p): return p != net.id and not gone.has(p))
func all_there() -> bool: return mates().all(func(p): return there.has(p))

func tell(e: Array) -> void: events.append(e)

# ---------------------------------------------------------------- what happens here
static func hands_of(c: RagCat) -> Array: return c.hands.values()
func ours() -> Array: # [key, cat]: everybody this computer plays
	var l := [[0, main.cat]]
	if main.fight and boss(): for m in main.fight.men: if m.bot: l.append([m.key, m.cat])
	return l
func cat_of(peer: int, key: int) -> RagCat:
	if key == 0: return main.cat if peer == net.id else fars[str(peer)].c if fars.has(str(peer)) else null
	if fars.has("b%d" % key): return fars["b%d" % key].c
	if main.fight: for m in main.fight.men: if m.get("key", 0) == key and m.bot: return m.cat
	return null
static func r2(v: Vector3) -> Array: return [snappedf(v.x, 0.01), snappedf(v.y, 0.01), snappedf(v.z, 0.01)]
static func v3(a: Variant) -> Vector3:
	if not a is Array or a.size() != 3: return Vector3.ZERO
	var v := Vector3(float(a[0]), float(a[1]), float(a[2])); return v.limit_length(4000.0) if v.is_finite() else Vector3.ZERO
func key_of(c: RagCat) -> int:
	if c == main.cat: return 0
	if main.fight: for m in main.fight.men: if m.cat == c: return m.get("key", 0)
	return 0
func hit(f: Far, by: RagCat, part: RigidBody3D, at: Vector3, push: Vector3, joule: float, carry: float) -> void:
	tell(["b", f.peer, f.key, f.c.order.find(String(part.name)), r2(part.global_transform.affine_inverse() * at), r2(push), roundi(joule), snappedf(carry, 0.01), key_of(by)])
func press(p: Node) -> void: tell(["p", presses().find(p)])
func presses() -> Array: return get_tree().get_nodes_in_group("press_")
func gripped(c: RagCat) -> bool:
	for g in grips.values(): if g[0].c == c: return true
	return false
func watch_hands() -> void:
	for e in ours():
		for h: RagCat.Hand in hands_of(e[1]):
			var k := "%d%s" % [e[0], h.side]; var f: Far = null
			if h.mode == "hold" and is_instance_valid(h.body) and h.body.has_meta("who"): f = (h.body.get_meta("who") as RagCat).far
			var was: Array = grips.get(k, [])
			if f and (was.is_empty() or was[1] != h.body):
				grips[k] = [f, h.body]; tell(["g", e[0], h.side, f.peer, f.key, f.c.order.find(String(h.body.name)), r2(h.local)])
			elif f == null and not was.is_empty():
				grips.erase(k); var thrown: Far = was[0]; if thrown.c.vel.length() > 2.5: thrown.loose = 0.35
				tell(["d", e[0], h.side, thrown.peer, thrown.key, r2(thrown.c.vel)])

# ---------------------------------------------------------------- out
func _physics_process(dt: float) -> void:
	var real := dt / maxf(Engine.time_scale, 0.01)
	look_after(real)
	if not here or net.room == null or not is_inside_tree(): return
	watch_hands(); claim(dt); follow(dt); t -= real; news_t -= real
	if t > 0.0: return
	t = EVERY if moving() or not events.is_empty() else 0.16; send()
func moving() -> bool:
	for e in ours(): var c: RagCat = e[1]; if c.vel.length() > 0.08 or c.state == RagCat.LIMP or c.moves.act != "" or c.hands.L.mode != "rest" or c.hands.R.mode != "rest": return true
	return things.any(func(o): return o.keep == net.id and awake(o))
func awake(o: Dictionary) -> bool: var b: RigidBody3D = o.b; return not b.sleeping and not b.freeze and (b.linear_velocity.length() > 0.05 or b.angular_velocity.length() > 0.1)
func send() -> void:
	var b := StreamPeerBuffer.new(); var l := ours(); b.put_u8(l.size()); for e in l: Far.write(b, e[1], e[0])
	# what moves goes along at once, and everything else now and then
	var go := []; turn += 1
	for i in things.size():
		var o: Dictionary = things[i]
		if o.keep != net.id or o.b.freeze: continue
		if awake(o): go.append(i)
		elif (turn + i * 7) % 60 == 0 and things.size() > 0: go.append(i)
	if go.size() > THINGS: go = go.slice((turn * THINGS) % go.size()) + go; go = go.slice(0, THINGS)
	b.put_u8(go.size())
	for i in go:
		var x: RigidBody3D = things[i].b; b.put_u8(i); b.put_u8(1 if grabbed(x) else 0); Far.put_v(b, x.global_position, 200.0); b.put_u32(Far.pack_q(x.global_basis.orthonormalized().get_rotation_quaternion())); Far.put_v(b, x.linear_velocity, 500.0); Far.put_v(b, x.angular_velocity, 800.0)
	var d := {"s": Marshalls.raw_to_base64(b.data_array)}; var e := []; var long := 0
	while not events.is_empty():
		long += JSON.stringify(events[0]).length() + 1; if long > 420 and not e.is_empty(): break
		e.append(events.pop_front())
	if not e.is_empty(): d.e = e
	if main.room is PuzzleRoom: d.k = main.room.reached
	if boss() and news_t <= 0.0: news_t = 1.0; var n: Array = main.room.news(); if not n.is_empty(): d.c = n
	net.say(d)
func now() -> void: news_t = 0.0; t = 0.0

# ---------------------------------------------------------------- in
func hear(from: int, d: Dictionary) -> void:
	if not from in seats or gone.has(from) or not is_instance_valid(main) or main.room == null: return
	if d.has("s") and here: body(from, Marshalls.base64_to_raw(String(d.s)))
	if d.has("k") and main.room is PuzzleRoom: furthest = clampi(int(d.k), furthest, main.room.spots.size() - 1)
	if d.has("c") and from == host() and here and d.c is Array: main.room.hear(d.c, late(from))
	if d.get("e") is Array: for e in d.e: if e is Array and not e.is_empty(): event(from, e)
func body(from: int, raw: PackedByteArray) -> void:
	var b := StreamPeerBuffer.new(); b.data_array = raw; if raw.size() < 2: return
	for i in b.get_u8():
		if b.get_available_bytes() < Far.STATE: return
		var k := b.get_u8(); var f: Far = fars.get(str(from) if k == 0 else "b%d" % k)
		if f == null or k > 0 and from != host(): b.seek(b.get_position() + Far.STATE - 1); continue
		f.read(b)
	if b.get_available_bytes() < 1: return
	for i in b.get_u8():
		if b.get_available_bytes() < 24: return
		var n := b.get_u8(); var hold := b.get_u8() == 1; var p := Far.get_v(b, 200.0); var q := Far.open_q(b.get_u32()); var v := Far.get_v(b, 500.0); var w := Far.get_v(b, 800.0)
		if n >= things.size(): continue
		var o: Dictionary = things[n]
		# two want it: whoever holds it, and if both do the one with the lower number
		if o.keep == net.id and (grabbed(o.b) and (not hold or net.id < from) or not hold and o.since < 0.4): continue
		o.keep = from; o.p = p; o.q = q; o.v = v; o.w = w; o.age = late(from)
func event(from: int, e: Array) -> void:
	match str(e[0]):
		"y": there[from] = true; if here: tell(["Y"])
		"Y": there[from] = true
		"b":
			if e.size() < 9: return
			var c := cat_of(int(e[1]), int(e[2])); var by := cat_of(from, int(e[8])); var n := int(e[3])
			if c == null or c.far or by == null or n < 0 or n >= c.order.size() or not c.visible: return
			var part: RigidBody3D = c.bones[c.order[n]]; c.blow(part, part.global_transform * v3(e[4]), v3(e[5]).limit_length(200.0), clampf(float(e[6]), 0.0, 3000.0), by, clampf(float(e[7]), 0.0, 3.0))
		"g":
			if e.size() < 7: return
			var c := cat_of(int(e[3]), int(e[4])); var by := cat_of(from, int(e[1])); var n := int(e[5]); if c == null or by == null or c.far or by.far == null or n < 0 or n >= c.order.size() or not c.visible: return
			var h: RagCat.Hand = by.hands["L" if e[2] == "L" else "R"]; if h.mode == "hold": by.drop(h)
			var part: RigidBody3D = c.bones[c.order[n]]; var hand: RigidBody3D = by.bones["Hand_" + h.side]; var at := part.global_transform * v3(e[6]).limit_length(0.6)
			# his hand may be a little further on here: put it there first, or the two would be tied together with a gap
			hand.global_position += at - by.palm(h); by.glue(h, part, at)
		"d":
			if e.size() < 6: return
			var by := cat_of(from, int(e[1])); var c := cat_of(int(e[3]), int(e[4])); if by == null: return
			var h: RagCat.Hand = by.hands["L" if e[2] == "L" else "R"]; if h.mode == "hold": by.drop(h)
			var v := v3(e[5]); if c and c.far == null and v.length() > 2.5: c.push_all_by((v - c.vel).limit_length(9.0))
		"p": var l := presses(); var n := int(e[1]); if n >= 0 and n < l.size(): l[n].push()
		"w": if main.room is PuzzleRoom and not main.room.done and main.live: main.room.done = true; main.room.star.burst(); main.room.won.emit(float(e[1]))
		"a": if from == host(): main.app.again(true)
		"q": if from == host(): main.app.to_room()
		"l": left(from)
		"f": if main.fight and e[1] is Dictionary: main.fight.hear(from, e[1])

# ---------------------------------------------------------------- loose things
func grabbed(b: RigidBody3D) -> bool:
	for e in ours(): if e[1].holding(b): return true
	return false
func claim(dt: float) -> void:
	for o in things: o.since += dt
	if Engine.get_physics_frames() % 4 != 0: return
	var c: RagCat = main.cat
	for o in things:
		if o.keep == net.id: continue
		var b: RigidBody3D = o.b; var mine := grabbed(b)
		if not mine and c.visible and b.global_position.distance_to(c.com) < 1.1: # he touches it, and the other one doesn't
			for x in b.get_colliding_bodies(): if x.has_meta("who") and x.get_meta("who") == c: mine = true
			if mine and o.age < 0.5: var k: RagCat = cat_of(o.keep, 0); if k and k != c and k.com.distance_to(b.global_position) < 0.9: mine = false
		if mine: o.keep = net.id; o.since = 0.0; o.age = 99.0; b.gravity_scale = o.g; b.sleeping = false; t = 0.0
func follow(dt: float) -> void:
	for o in things:
		var b: RigidBody3D = o.b
		if o.keep == net.id or o.age > 0.6 or b.freeze:
			if b.gravity_scale != o.g: b.gravity_scale = o.g
		else:
			o.age += dt; b.gravity_scale = 0.0; b.sleeping = false; var a := minf(o.age, 0.2); var to: Vector3 = o.p + o.v * a; var gap := to - b.global_position
			if gap.length() > 2.0: b.global_position = to; b.reset_physics_interpolation(); gap = Vector3.ZERO
			var k := 1.0 - exp(-dt * 60.0); b.linear_velocity = b.linear_velocity.lerp(o.v + gap * 12.0, k)
			b.angular_velocity = b.angular_velocity.lerp(o.w + RagCat.turn_vec(o.q * b.global_basis.orthonormalized().get_rotation_quaternion().inverse()) * 12.0, k)
