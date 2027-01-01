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
var leap_t := 0.0
var gone_t := 0.0             # fell out of the map: back after a while

func setup() -> void:
	cat.got_hit.connect(on_hit)

func on_hit(from: RagCat) -> void:
	if cat.size < 1.5: wait = maxf(wait, randf_range(0.25, 0.45))
	if kind != "target" and from in main.players(): angry = true

func go_home() -> void:
	angry = false; wait = 0.6; press = 0.0; back_t = 0.0; gone_t = 0.0
	cat.sleep(false); cat.process_mode = Node.PROCESS_MODE_INHERIT; cat.visible = true
	cat.want_hand.L = false; cat.want_hand.R = false; cat.place(home, home_yaw)

# the map has no walls: never step, or dodge, over the edge. (A punch can still send him there.)
func careful() -> void:
	var w := cat.wish
	if w.length() < 0.05: return
	leap_t -= get_physics_process_delta_time()
	if leap_t > 0.6: return
	# from truck to truck, with a run-up
	var foe := goal(); var wide := foe.com.x - cat.com.x if foe else 0.0
	if main.room.hop and angry and absf(wide) > 1.5: cat.sprint = true
	if main.room.hop and angry and cat.grounded and leap_t <= 0.0 and not floor_at(w.normalized() * 0.7) and absf(wide) > 1.5:
		var over := Vector3(signf(wide), 0, 0)
		if floor_at(over * 3.2): cat.wish = over; cat.sprint = true; cat.jump(); leap_t = 1.6; return
	for reach: float in [0.55 * cat.size, 1.0 * cat.size]:
		if not floor_at(w.normalized() * reach):
			for turn: float in [0.8, -0.8, 1.5, -1.5]:
				var o := w.rotated(Vector3.UP, turn)
				if floor_at(o.normalized() * reach): cat.wish = o * 0.7; return
			cat.wish = Vector3.ZERO; return

# who he is after
func goal() -> RagCat: return main.closest(cat.com)

func floor_at(d: Vector3) -> bool:
	var p := cat.motor.global_position + d
	return not cat.ray(p + Vector3.UP * 0.2, p + Vector3.DOWN * 1.6 * cat.size).is_empty()

func _physics_process(dt: float) -> void:
	if gone_t > 0.0:
		gone_t -= dt
		if gone_t <= 0.0: go_home()
		return
	# on a tablet or in a browser: whoever is far off and has nothing to do takes a rest
	if main.thrifty and main.cat:
		var far: float = cat.com.distance_to(main.closest(cat.com).com)
		if cat.asleep and far < 7.0 * cat.sv: cat.sleep(false)
		elif not cat.asleep and far > 8.5 * cat.sv and not angry and cat.state == RagCat.STAND and cat.grounded and cat.vel.length() < 0.15 and not main.players().any(func(p): return p.webbed()): cat.sleep(true)
		if cat.asleep: return
	mind(dt); careful()

func mind(dt: float) -> void:
	var me: RagCat = cat
	var foe: RagCat = goal()
	if main.room.lost(me.com):
		main.fell(self); gone_t = 5.0; angry = false
		me.visible = false; me.wish = Vector3.ZERO; process_mode = Node.PROCESS_MODE_ALWAYS; me.process_mode = Node.PROCESS_MODE_DISABLED
		return
	if foe == null or foe.bones.is_empty(): return
	var gap := me.flat(foe.com - me.com)
	var d := gap.length()
	var to := gap / maxf(d, 0.01)
	me.wish = Vector3.ZERO; me.sprint = false; me.guard = false
	me.want_hand.L = false; me.want_hand.R = false
	var ahead := Basis(Vector3.UP, me.facing).z
	if me.state != RagCat.STAND: me.aim = ahead; press = 0.0; return
	if kind == "bully" and d < 5.5 * me.sv and foe.state == RagCat.STAND: angry = true
	if angry and d > 13.0 * me.sv: angry = false
	if kind == "target" or not angry:
		# back to his spot, then turn round to face the way he started
		var way := me.flat(home - me.motor.global_position)
		if way.length() > 0.45 * me.size: me.wish = way.normalized() * minf(1.0, way.length()); me.aim = me.wish.normalized()
		else:
			me.aim = Basis(Vector3.UP, home_yaw).z; me.turn_to = home_yaw
		return
	var eye: Vector3 = (foe.bones.Head.global_position * 0.55 + foe.bones.Chest.global_position * 0.45) if side > 0.0 else foe.bones.Chest.global_position
	me.aim = (eye - me.bones.Chest.global_position - Vector3.UP * 0.12 * me.size).normalized()
	me.guard = true
	if foe.state != RagCat.STAND:
		# you are down: he backs off and throws his arms up
		if d < 1.9 * me.sv: me.wish = -to * 0.8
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
	if me.size > 1.5:
		# close enough that the fist still gets down to somebody far below his shoulders
		var arm := 0.56 * me.reach; var drop: float = me.shoulder(me.hands.L).y - eye.y
		near = sqrt(maxf(0.2 * arm * arm, arm * arm - drop * drop)) + 0.15 * me.size
	if back_t > 0.0: me.wish = (-to + across * 0.5).normalized()
	elif d > near + 0.35 * me.size: me.wish = to; me.sprint = d > 4.5 * me.size
	elif d < near - 0.20 * me.size: me.wish = -to * 0.6
	else: me.wish = across * 0.30 + to * clampf((d - near) * 2.0, -0.4, 0.4)
	if wait <= 0.0 and d < near + 0.22 * me.size and back_t <= 0.0 and absf(wrapf(atan2(to.x, to.z) - me.facing, -PI, PI)) < 0.5:
		hand = "R" if hand == "L" else "L"; press = 0.05 * me.sv
		# quick one-two, or a longer breather and a step back
		if randf() < 0.45: wait = 0.34 * me.sv
		else:
			wait = randf_range(0.7, 1.25) * me.sv
			if randf() < 0.5: hop_t = 0.30
	if press > 0.0: me.want_hand[hand] = true
	if hop_t > 0.0 and hop_t < 0.05: back_t = randf_range(0.2, 0.4); hop_t = 0.0
