# A computer player in the mode Fight. It presses the same buttons you do. It picks somebody, tries to stand on the inside so that
# the edge is behind the other one, punches, kicks, butts and dropkicks, and carries whoever is knocked out to the edge.
class_name Brawler
extends Fighter
var fight: Fight
var foe: RagCat
var pick_t := 0.0
var edge_t := 0.0
var edge := Vector3.ZERO      # from the other one to the nearest drop
var edge_far := 9.0
var grab_t := 0.0
var leg := 0.0                # how long Kick stays down
var butt := 0.0
var hop_ := 0.0               # Jump
var dodge := 0.0
var sees := true              # noticed the danger this time
var aware := 0.75
var was_coming := false
var bold := 1.0
var climb_t := 0.0
var daze := -1.0
var hang_t := 0.0
var grip := 3.0

func fresh() -> void: foe = null; daze = -1.0; hang_t = 0.0; pick_t = 0.0; press = 0.0; wait = randf_range(0.3, 0.9); grab_t = 0.0; leg = 0.0; butt = 0.0; hop_ = 0.0; dodge = 0.0; back_t = 0.0; leap_t = 0.0; angry = true; aware = randf_range(0.55, 0.85); bold = randf_range(0.7, 1.2); side = [-1.0, 1.0][randi() % 2]
func go_home() -> void: pass
func on_hit(from: RagCat) -> void:
	wait = maxf(wait, randf_range(0.2, 0.45)); if from and randf() < 0.5: foe = from; pick_t = 2.0
func goal() -> RagCat: return foe
# boxes and sheds on the stage are no holes: look from above them
func floor_at(d: Vector3) -> bool: return good(cat.motor.global_position + d)
func good(p: Vector3) -> bool: return main.room.safe(cat, p) if main.room is Stage else not cat.ray(p + Vector3.UP * 2.6, p + Vector3.DOWN * 1.6).is_empty()
# never walk off; but right up to the edge if that is where the other one stands
func careful() -> void:
	var w := cat.wish; leap_t -= get_physics_process_delta_time()
	if main.room is Stage and main.room.way_up(cat) != Vector3.ZERO: return
	if w.length() < 0.05 or leap_t > 0.6 or cat.moves.act == "drop": return
	var wide := foe.com.x - cat.com.x if foe else 0.0
	if main.room.hop and absf(wide) > 1.9 and not holds():
		# over to the other truck, with a run-up
		var over := Vector3(signf(wide), 0, 0); cat.wish = (over + Vector3(0, 0, clampf(main.room.middle.z - cat.com.z, -0.5, 0.5))).normalized(); cat.sprint = true; w = cat.wish
		if not floor_at(over * 0.7):
			if cat.grounded and leap_t <= 0.0 and floor_at(over * 3.2) and cat.vel.x * over.x > 1.5: cat.wish = over; cat.jump(); leap_t = 1.6
			elif cat.vel.x * over.x < 1.5: leap_t = 1.1; cat.wish = -over      # a few steps back first
		return
	var d := w.normalized()
	if floor_at(d * 1.0) and floor_at(d * 0.55): return
	if floor_at(d * 0.55) and foe and foe.com.distance_to(cat.com) < 1.7: cat.wish = w * 0.45; cat.sprint = false; return
	for turn: float in [0.8, -0.8, 1.6, -1.6]:
		var o := d.rotated(Vector3.UP, turn)
		if floor_at(o * 0.9): cat.wish = o * 0.7; cat.sprint = false; return
	cat.wish = Vector3.ZERO
# pushing against something that does not move: step aside, or jump over it
var stuck := 0.0
var aside := 0.0
func unstick(dt: float) -> void:
	aside -= dt; stuck = stuck + dt if cat.wish.length() > 0.5 and cat.vel.length() < 0.35 and cat.grounded and not holds() else 0.0
	if stuck > 0.5: stuck = 0.0; aside = 0.6; side = -side; if randf() < 0.5: cat.jump()
	if aside > 0.0: cat.wish = cat.wish.rotated(Vector3.UP, 1.3 * side)

func _physics_process(dt: float) -> void:
	if not cat.visible: return
	cat.want_kick = false; cat.want_duck = false; cat.want_lift = false; cat.want_jump = false; cat.sprint = false; cat.wish = Vector3.ZERO
	if fight.phase != "on" or fight.frozen(cat):
		cat.want_hand.L = false; cat.want_hand.R = false; cat.guard = fight.phase == "ready"
		# won the round: arms up
		if fight.phase == "over" and fight.winner >= 0 and fight.men[fight.winner].cat == cat: cat.want_lift = true
		return
	mind(dt)
	unstick(dt); careful()

func choose() -> void:
	var best := 1e9; var old := foe; foe = null
	for m in fight.men:
		if m.cat == cat or m.out: continue
		var d: float = m.cat.com.distance_to(cat.com); if m.cat.state != RagCat.STAND: d -= 1.0
		for o in fight.men: if o.bot and o.bot != self and not o.out and o.bot.foe == m.cat: d += 1.5
		if m.cat == old: d -= 0.6
		if d < best: best = d; foe = m.cat

func drop_near(p: Vector3) -> void:
	edge_far = 9.0; edge = Vector3.ZERO
	for i in 12:
		var d := Vector3(sin(TAU * i / 12), 0, cos(TAU * i / 12))
		for k in 8:
			var r := 0.5 + k * 0.5; if r >= edge_far: break
			if not good(p + d * r): edge_far = r; edge = d; break

func mind(dt: float) -> void:
	var me := cat; me.want_hand.L = false; me.want_hand.R = false; me.guard = false
	var ahead := Basis(Vector3.UP, me.facing).z
	pick_t -= dt; edge_t -= dt; press -= dt; wait -= dt; leg -= dt; butt -= dt; hop_ -= dt; dodge -= dt; side_t -= dt; back_t -= dt
	if me.state != RagCat.STAND: me.aim = ahead; press = 0.0; leg = 0.0; hop_ = 0.0; grab_t = 0.0; return
	# his grip lasts a few seconds: who is not up again by then lets go for a moment, and falls if there is nothing under him
	hang_t = hang_t + dt if me.hanging() or hang_t > grip else 0.0
	if hang_t > grip + 0.7: hang_t = 0.0; grip = randf_range(2.5, 4.5)
	elif hang_t > grip: let_go_all(); me.aim = ahead; return
	# slipped off: both hands for the edge
	if not me.grounded and me.fly_t > 0.1 and me.com.y < 0.35 and me.moves.act == "":
		me.aim = (me.flat(main.room.middle - me.com).normalized() + Vector3.DOWN * (0.9 if me.hanging() else -0.1)).normalized(); me.want_hand.L = true; me.want_hand.R = true; me.wish = me.flat(main.room.middle - me.com).normalized(); return
	# down on the tracks, or outside the ropes: back up first
	var up: Vector3 = main.room.way_up(me) if main.room is Stage else Vector3.ZERO
	if up != Vector3.ZERO:
		if me.com.y < 0.3 and daze < 0.0: daze = randf_range(1.2, 4.5)      # he needs a moment down there
		if daze > 0.0: daze = maxf(0.0, daze - dt); let_go_all(); me.aim = ahead; return
		let_go_all(); me.wish = up; me.aim = (up + Vector3.DOWN * (0.9 if me.hanging() else 0.1)).normalized(); climb_t += dt
		if me.grounded and climb_t > 0.5: me.jump(); climb_t = 0.0
		if not me.grounded: me.want_hand.L = true; me.want_hand.R = true
		return
	daze = -1.0
	if pick_t <= 0.0 or foe == null or not foe.visible: choose(); pick_t = randf_range(1.0, 2.2)
	if foe == null: return
	# --- something is coming
	var f: Vector3 = main.room.flee(me); var coming := f != Vector3.ZERO
	if coming and not was_coming: sees = randf() < aware
	was_coming = coming
	if coming and sees:
		let_go_all(); me.aim = ahead
		if f == Vector3.DOWN: me.want_kick = true; return
		me.wish = f; me.sprint = true; return
	var gap := me.flat(foe.com - me.com); var d := gap.length(); var to := gap / maxf(d, 0.01)
	if edge_t <= 0.0: edge_t = 0.35; drop_near(foe.com)
	if foe.state != RagCat.STAND or holds(): carry(dt, d, to); return
	grab_t = 0.0
	var hi := foe.com.y - me.com.y
	me.aim = (foe.bones.Head.global_position.lerp(foe.bones.Chest.global_position, 0.5 + 0.4 * sin(pick_t * 3.0)) - me.bones.Chest.global_position - Vector3.UP * 0.12).normalized(); me.guard = d < 2.0
	if leg > 0.0: me.want_kick = true
	if butt > 0.0: me.want_duck = true
	if hop_ > 0.0: me.want_jump = true
	if press > 0.0: me.want_hand[hand] = true
	if side_t <= 0.0: side_t = randf_range(0.6, 1.5); side = -side if randf() < 0.5 else side
	var near := 0.80 * me.reach; var across := Vector3(to.z, 0, -to.x) * side
	# with the edge behind him every blow counts: walk round to the inside first
	var inside := to.dot(edge) if edge_far < 3.5 else 1.0
	if back_t > 0.0: me.wish = (-to + across * 0.5).normalized()
	elif d > near + 0.35: me.wish = to if inside >= 0.3 or d > 2.2 else (to * 0.6 + across).normalized(); me.sprint = d > 2.6
	elif d < near - 0.2: me.wish = -to * 0.6
	else: me.wish = across * (0.8 if inside < 0.3 else 0.3) + to * clampf((d - near) * 2.0, -0.4, 0.4)
	var faces := absf(wrapf(atan2(to.x, to.z) - me.facing, -PI, PI)) < 0.5
	if wait > 0.0 or not faces or absf(hi) > 0.7 or not me.grounded or me.moves.act != "": return
	# --- which blow
	if d > 1.3 and d < 2.1 and randf() < dt * 1.2 * bold and (edge_far > 1.2 or inside > 0.6) and floor_at(to * minf(d + 0.9, 2.6)):
		leg = 0.06; hop_ = 0.06; wait = 1.6; return
	if d < near + 0.22:
		var r := randf()
		if inside > 0.55 and edge_far < 2.2 and r < 0.6 or r < 0.22: leg = 0.08; wait = randf_range(0.7, 1.1) / bold
		elif r < 0.34 and d < near: butt = 0.08; wait = randf_range(0.8, 1.2) / bold
		else:
			hand = "R" if hand == "L" else "L"; press = 0.05; wait = 0.34 if randf() < 0.5 else randf_range(0.6, 1.1) / bold
			if wait > 0.5 and randf() < 0.35: back_t = randf_range(0.2, 0.4)

func holds() -> bool:
	for h: RagCat.Hand in cat.hands.values(): if h.mode == "hold" and is_instance_valid(h.body) and h.body.has_meta("who") and h.body.get_meta("who").visible: return true
	return false
func let_go_all() -> void: cat.want_hand.L = false; cat.want_hand.R = false; grab_t = 0.0

# he is down: take hold of him, drag him to the edge, and over he goes
func carry(dt: float, d: float, to: Vector3) -> void:
	var me := cat
	if not holds():
		grab_t = 0.0
		if d > 0.75: me.wish = to; me.sprint = d > 2.6
		else: me.wish = to * 0.25
		if d < 1.1: me.aim = (foe.bones.Chest.global_position - me.bones.Chest.global_position).normalized(); me.want_hand.L = true; me.want_hand.R = true
		else: me.aim = to
		return
	grab_t += dt; drop_near(me.com) if edge_t > 0.34 else null
	var way: Vector3 = edge if edge != Vector3.ZERO else main.room.way_out(me.com) if main.room is Stage else Vector3.ZERO
	if way == Vector3.ZERO: way = me.flat(me.com - main.room.middle).normalized()
	me.want_hand.L = true; me.want_hand.R = true; me.want_lift = grab_t > 0.25; me.aim = (way + Vector3.UP * 0.2).normalized(); me.wish = way * 0.9
	var brink := not floor_at(way * 0.85)
	if brink and grab_t > 0.5 or grab_t > 7.0 or foe.state == RagCat.STAND and grab_t > 1.0 and randf() < dt * 2.0:
		# throw: both hands open while he still pushes forward
		var who := foe; let_go_all(); wait = 0.5; back_t = 0.35; me.wish = -way
		if brink and is_instance_valid(who): who.push_all_by(way * 2.6 + Vector3.UP * (main.room.toss if main.room is Stage else 0.8))
