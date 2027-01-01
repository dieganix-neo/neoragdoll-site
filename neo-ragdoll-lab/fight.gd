# The mode Fight: up to four on one stage, the last one not thrown off wins the round, and the first to so many rounds wins it all.
# The camera stands still and only leans towards the fighters; nobody steers it.
class_name Fight
extends Node

const MOST := 4
const TEAMS := ["red", "orange", "blue", "green"]
const P1 := Color(0.25, 0.78, 1.0)
const P2 := Color(1.0, 0.45, 0.62)
const LONGEST := 75.0        # seconds; then nobody wins the round
var main: Node3D
var men: Array = []           # {"cat", "name", "color", "won", "out", "bot" (a Brawler or null)}
var phase := "wait"           # wait, ready, on, over, done
var t := 0.0
var round_ := 0
var yaw := 0.0
var lean_ := Vector3.ZERO     # how far the camera has edged over
var wide := 0.0
var bar: FightBar
var winner := -1
var alone := 0.0              # only bots left: how long already

func add(c: RagCat, n: String, color: Color, bot: Brawler = null) -> void:
	c.hurts = true; men.append({"cat": c, "name": n, "color": color, "won": 0, "out": false, "bot": bot}); c.add_to_group("fights")

func fill() -> void:
	yaw = main.room.turn; add(main.cat, "You" if main.seat == null else "Player 1", Color.WHITE if main.seat == null else P1)
	if main.seat: add(main.seat.cat, "Player 2", P2)
	var k := 0
	while men.size() < MOST:
		var n: String = TEAMS[k]; k += 1; var at := spot(men.size()); var c := RagCat.new(); c.npc = true; c.tint = main.PAINT[n]; main.add_child(c); c.setup(at, face(at)); c.punch_power = 0.9
		var f := Brawler.new(); f.cat = c; f.main = main; f.kind = "bully"; f.home = at; f.fight = self; c.add_child(f); f.setup(); main.others.append(f); c.thud.connect(main.sounds.play)
		add(c, n.capitalize(), main.PAINT[n], f); await main.room.breathe()

func spot(i: int) -> Vector3: return main.room.corners[i % main.room.corners.size()]
func face(at: Vector3) -> float: var d: Vector3 = main.room.middle - at; return atan2(d.x, d.z)
func show_(hud: LabHud) -> void: bar = FightBar.new(); bar.fight = self; hud.root.add_child(bar); hud.root.move_child(bar, 0); hud.dot.visible = false
func frozen(c: RagCat) -> bool: return phase in ["wait", "ready", "done"] or not c.visible

# ---------------------------------------------------------------- rounds
func begin() -> void:
	round_ = 1; phase = "ready"; t = 0.0; if main.seat: main.seat.heading = main.seat.heading if main.seat.heading else Vector3.FORWARD
	bar.shout("Round 1", 1.3); main.heading = main.cat.flat(main.room.middle - main.cat.com).normalized()
func again() -> void:
	for m in men: m.won = 0
	round_ = 0; next()
func next() -> void:
	round_ += 1; phase = "ready"; t = 0.0; alone = 0.0; winner = -1; main.room.reset(); var turn := (round_ - 1) % men.size()
	for i in men.size(): var m: Dictionary = men[i]; back(m, spot((i + turn) % men.size()))
	main.heading = Basis(Vector3.UP, main.cat.facing).z; if main.seat: main.seat.heading = Basis(Vector3.UP, main.seat.cat.facing).z
	bar.shout("Round %d" % round_, 1.3); bar.blink()

func back(m: Dictionary, at: Vector3) -> void:
	var c: RagCat = m.cat; m.out = false; c.process_mode = Node.PROCESS_MODE_INHERIT; c.visible = true; c.sleep(false)
	for k in ["want_kick", "want_duck", "want_lift", "want_sit", "want_jump"]: c.set(k, false)
	c.want_hand.L = false; c.want_hand.R = false; c.place(at, face(at)); c.com = at + Vector3.UP * 0.5; if m.bot: m.bot.fresh()

func out(m: Dictionary) -> void:
	m.out = true; var c: RagCat = m.cat; if OS.has_environment("LOUD"): print("    out ", m.name, c.com, " t ", t); main.sounds.play(c.com, 0.8, "swing")
	for h in c.hands.values(): if h.mode == "hold": c.drop(h)
	for o in men: for h in o.cat.hands.values(): if h.mode == "hold" and h.body in c.bones.values(): o.cat.drop(h)
	c.wish = Vector3.ZERO; c.visible = false; c.process_mode = Node.PROCESS_MODE_DISABLED
	if phase == "on": bar.news(("%s are out" if m.name == "You" else "%s is out") % m.name)

func left() -> Array: return men.filter(func(m): return not m.out)
func _physics_process(dt: float) -> void:
	if phase in ["wait", "done"]: return
	t += dt
	for m in men:
		if m.out or not main.room.out(m.cat): continue
		if phase == "over" and men.find(m) == winner: back(m, main.room.start)      # he danced over the edge
		else: out(m)
	match phase:
		"ready": if t > 1.5: phase = "on"; t = 0.0; bar.shout("Fight!", 0.7); main.room.go()
		"on":
			var l := left(); alone = alone + dt if l.size() > 1 and l.all(func(m): return m.bot != null) else 0.0
			if l.size() <= 1: settle(men.find(l[0]) if l.size() == 1 else -1)
			elif t > LONGEST or alone > 18.0: settle(-1)
		"over":
			if t < 2.6: return
			if winner >= 0 and men[winner].won >= main.wins: finish()
			else: next()

func settle(i: int) -> void:
	phase = "over"; t = 0.0; winner = i; if i >= 0: men[i].won += 1
	var n: String = men[i].name if i >= 0 else ""
	bar.shout("Nobody wins" if i < 0 else "You win the round" if n == "You" else "%s wins the round" % n, 2.4)
	if i >= 0: main.sounds.play(men[i].cat.com, 0.7, "win" if men[i].bot == null else "pop")

# seconds are left when only bots are still up: Jump goes on at once
func skip() -> bool:
	if phase == "on" and alone > 1.0: settle(men.find(left()[0])); return true
	return false

func finish() -> void: phase = "done"; main.app.fight_over(men[winner].name, men.map(func(m): return [m.name, m.won]), men[winner].bot == null)

# ---------------------------------------------------------------- the camera: one place for each stage
func camera(cam: Camera3D, dt: float) -> void:
	var l := left(); var mid := Vector3.ZERO; var far := 0.0; var room: LabRoom = main.room
	for m in l: mid += (m.cat.com - room.middle).limit_length(7.0) / l.size()
	for m in l: far = maxf(far, ((m.cat.com - room.middle).limit_length(7.0) - mid).length())
	mid.y *= 0.4; lean_ = lean_.lerp(mid * 0.34, 1 - exp(-dt * 0.9)); wide = lerpf(wide, clampf(far, 1.5, 6.0), 1 - exp(-dt * 0.7))
	var box := main.get_viewport().get_visible_rect().size; var tall := maxf(1.0, 1.55 / (box.x / box.y)); var way: Vector3 = (room.view - room.middle) * tall * lerpf(0.84, 1.0, clampf(wide / 5.0, 0.0, 1.0))
	cam.fov = lerpf(cam.fov, 42.0, 1 - exp(-dt * 5)); cam.global_transform = Transform3D(Basis(), room.middle + lean_ + way).looking_at(room.middle + lean_ + Vector3.UP * 0.3)

# you hit where you walk to; somebody close by in front of you pulls it his way
func aim(heading: Vector3) -> Vector3:
	var c: RagCat = main.cat; return aim_for(c, heading)
func aim_for(c: RagCat, heading: Vector3) -> Vector3:
	var best := 0.45; var to := heading
	for m in men:
		if m.cat == c or m.out: continue
		var d: Vector3 = m.cat.com - c.com; var n := c.flat(d); if n.length() > 1.7: continue
		var k := n.normalized().dot(heading); if k > best: best = k; to = (m.cat.bones.Chest.global_position - c.bones.Chest.global_position).normalized()
	return to.normalized()
