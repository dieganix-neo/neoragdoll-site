# Fingers instead of keys: a stick under the left thumb, buttons under the right one, and the rest of the glass turns the camera.
# A finger on a button never turns the camera. Of several camera fingers only the newest does, so they can't pull against each other.
class_name TouchPad
extends Control

var main: Node3D
var stick := Vector2.ZERO
var jumping := false
var fingers := {}             # finger -> {"what": name, "at": place, "from": place}
var looker := -1              # the finger that turns the camera
var keys := {}                # name -> [middle, radius]
var on := false
var R := 92.0
var middle := Vector2.ZERO

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); mouse_filter = Control.MOUSE_FILTER_IGNORE; visible = false

# where everything is: [from this corner, right, down, half its size]. A thumb's reach from the lower corners, not down on the edge.
const PLAN := {"Stick": [0, 235, -260, 105], "Jump": [1, -165, -190, 96], "HandR": [1, -350, -170, 76], "HandL": [1, -516, -170, 76], "WebR": [1, -145, -376, 76], "WebL": [1, -311, -376, 76], "Pull": [1, -468, -350, 62], "Kick": [1, -668, -160, 62], "Duck": [0, 434, -128, 62], "Lift": [0, 120, -470, 56], "Pause": [2, -70, 66, 40]}
# opt.pad holds what he moved himself: name -> [right, down, half its size], from the same corner
static func spot(opt: Dictionary, n: String, box: Vector2) -> Array:
	var p: Array = PLAN[n]; var k: float = opt.buttons; var own: Array = opt.pad.get(n, [])
	var from := Vector2(0.0 if p[0] == 0 else box.x, 0.0 if p[0] == 2 else box.y)
	if own.size() == 3: return [(from + Vector2(own[0], own[1])).clamp(Vector2.ONE * 40.0, box - Vector2.ONE * 40.0), float(own[2]) * k]
	var up := 0.0 if p[0] == 2 else maxf(0.0, box.y - 1080.0) * 0.40      # an iPad is taller: his thumbs are further up
	return [from + Vector2(p[1], p[2]) * k - Vector2(0, up), p[3] * k]
static func shown(webs: bool, reeling := true) -> Array: return ["HandL", "HandR", "Jump", "Kick", "Duck", "Lift"] + (["WebL", "WebR"] if webs else []) + (["Pull"] if webs and reeling else []) + ["Pause"]

func layout() -> void:
	keys.clear()
	for n in shown(main.room.webs, main.on_web()): keys[n] = spot(main.app.opt, n, size)
	var st := spot(main.app.opt, "Stick", size); middle = st[0]; R = st[1] * 0.88
func home() -> Vector2: return middle
func here(p: Vector2) -> Vector2: return get_global_transform_with_canvas().affine_inverse() * p

func _input(ev: InputEvent) -> void:
	if not (ev is InputEventScreenTouch or ev is InputEventScreenDrag): return
	on = true
	if not main.live or main.hud.panel.visible: return
	if ev is InputEventScreenTouch:
		var p := here(ev.position)
		if ev.pressed:
			layout(); var what := "look"; var best := 1.12
			for n in keys:
				var o: Vector2 = (p - keys[n][0]).abs(); var d: float = maxf(o.x, o.y) / keys[n][1]
				if d < best: best = d; what = n
			if what == "look" and (p.distance_to(middle) < R * 2.6 or middle.x < size.x * 0.5 and p.x < size.x * 0.42 and p.y > size.y * 0.30):
				what = "stick"
				for f in fingers.values(): if f.what == "stick": what = "look"
			fingers.erase(ev.index); fingers[ev.index] = {"what": what, "at": p, "from": p if p.distance_to(home()) > 150.0 else home()}; push(what, true); pick()
		elif fingers.has(ev.index): var f: Dictionary = fingers[ev.index]; fingers.erase(ev.index); push(f.what, false); pick()
	elif fingers.has(ev.index):
		var f: Dictionary = fingers[ev.index]; var d: Vector2 = here(ev.position) - f.at; f.at += d
		if ev.index == looker:
			var s: float = 0.0050 * main.hud.sens * 1100.0 / maxf(size.y, 1.0)
			main.yaw = wrapf(main.yaw - d.x * s, -PI, PI); main.pitch = clampf(main.pitch - d.y * s, -1.40, 1.35)
	get_viewport().set_input_as_handled()

# the camera finger that came last (a dictionary keeps the order they came in)
func pick() -> void:
	looker = -1
	for i in fingers: if fingers[i].what == "look": looker = i

func push(what: String, down: bool) -> void:
	match what:
		"Jump":
			jumping = down
			if down and (main.fight == null or not main.fight.skip()): main.cat.jump()
		"HandL", "HandR": main.cat.want_hand[what.right(1)] = down
		"WebL", "WebR": main.web(what.right(1), down)
		"Kick", "Duck", "Lift": main.cat.set("want_" + what.to_lower(), down)
		"Pause": if down: main.hud.toggle()

func let_go() -> void:
	for f in fingers.values(): push(f.what, false) if f.what != "Pause" else null
	fingers.clear(); looker = -1; stick = Vector2.ZERO; jumping = false

func _process(_dt: float) -> void:
	visible = main.app.touchy and main.live and not main.hud.panel.visible
	if not visible:
		if not fingers.is_empty(): let_go()
		return
	layout(); stick = Vector2.ZERO
	for f in fingers.values():
		if f.what == "stick":
			var d: Vector2 = (f.at - f.from) / R; stick = d.limit_length(1.0)
			if d.length() > 1.0: f.from = f.at - d.normalized() * R
		if f.what == "Pull": main.cat.reel = maxf(main.cat.reel, 0.5)
	queue_redraw()

func _draw() -> void:
	var held := {}; var from := home(); var at := from
	for f in fingers.values():
		held[f.what] = true
		if f.what == "stick": from = f.from; at = f.from + stick * R
	stick_at(self, from, at, R, held.has("stick"))
	for n: String in keys:
		var word := "Fire" if n.begins_with("Web") and main.cat.hands[n.right(1)].gun else ""
		square(self, n, keys[n][0], keys[n][1], held.has(n), word)

static func stick_at(c: Control, from: Vector2, at: Vector2, r: float, on: bool) -> void:
	c.draw_circle(from, r * 1.15, Color(0.50, 0.52, 0.56, 0.42), true, -1, true); c.draw_circle(at, r * 0.50, Color.WHITE if on else Color(0.88, 0.89, 0.91, 0.80), true, -1, true)
static func square(c: Control, n: String, at: Vector2, r: float, on: bool, word := "") -> void:
	var box := Rect2(at - Vector2.ONE * r, Vector2.ONE * r * 2.0); c.draw_rect(box, Color.WHITE if on else Color(0.66, 0.68, 0.71, 0.70))
	if n.begins_with("Web"): c.draw_rect(Rect2(box.position + Vector2(0, r * 1.84), Vector2(r * 2.0, r * 0.16)), AimMarks.PAINT[n.right(1)])
	if n == "Pause":
		for s: float in [-1.0, 1.0]: c.draw_rect(Rect2(at + Vector2(s * r * 0.24 - r * 0.11, -r * 0.40), Vector2(r * 0.22, r * 0.80)), Look.INK)
		return
	var small := "" if not (n.begins_with("Hand") or n.begins_with("Web")) else "LEFT" if n.ends_with("L") else "RIGHT"
	if word == "": word = n.trim_suffix("L").trim_suffix("R") if small != "" else n
	say(c, word.to_upper(), at + Vector2(0, -r * 0.16 if small != "" else 0.0), int(r * 0.46)); if small != "": say(c, small, at + Vector2(0, r * 0.36), int(r * 0.30))
static func say(c: Control, t: String, at: Vector2, px: int) -> void:
	var f := Look.font(); var w := f.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, px); c.draw_string(f, at + Vector2(-w.x / 2, f.get_ascent(px) - w.y / 2), t, HORIZONTAL_ALIGNMENT_LEFT, -1, px, Look.INK)
