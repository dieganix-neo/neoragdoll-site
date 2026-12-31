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
const R := 92.0

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); mouse_filter = Control.MOUSE_FILTER_IGNORE; visible = false

func layout() -> void:
	var k: float = main.app.opt.buttons; var w := size.x; var h := size.y; var m := 34.0 * k; var r := R * k * 0.80; var g := r * 2.0 + 20.0 * k
	keys.clear()
	var x := w - m - r; var y := h - m - r - 16.0 * k
	keys["Jump"] = [Vector2(x - r * 0.1, y - r * 0.1), r * 1.18]
	keys["HandR"] = [Vector2(x - g * 1.12, y + r * 0.05), r]; keys["HandL"] = [Vector2(x - g * 2.12, y + r * 0.05), r]
	if main.room.webs:
		keys["WebR"] = [Vector2(x, y - g * 1.24), r]; keys["WebL"] = [Vector2(x - g * 1.0, y - g * 1.08), r]
		if main.on_web(): keys["Pull"] = [Vector2(x - g * 2.0, y - g * 1.08), r * 0.8]
	keys["Pause"] = [Vector2(w - m - 34 * k, m + 34 * k), 38.0 * k]

func home() -> Vector2: var k: float = main.app.opt.buttons; return Vector2(200.0 * k, size.y - 210.0 * k)
func here(p: Vector2) -> Vector2: return get_global_transform_with_canvas().affine_inverse() * p

func _input(ev: InputEvent) -> void:
	if not (ev is InputEventScreenTouch or ev is InputEventScreenDrag): return
	on = true
	if not main.live or main.hud.panel.visible: return
	if ev is InputEventScreenTouch:
		var p := here(ev.position)
		if ev.pressed:
			layout(); var what := "look"; var best := 1.25
			for n in keys:
				var d: float = p.distance_to(keys[n][0]) / keys[n][1]
				if d < best: best = d; what = n
			if what == "look" and p.x < size.x * 0.42 and p.y > size.y * 0.30:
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
			if down: main.cat.jump()
		"HandL", "HandR": main.cat.want_hand[what.right(1)] = down
		"WebL", "WebR": main.web(what.right(1), down)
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
			var d: Vector2 = (f.at - f.from) / (R * main.app.opt.buttons); stick = d.limit_length(1.0)
			if d.length() > 1.0: f.from = f.at - d.normalized() * R * main.app.opt.buttons
		if f.what == "Pull": main.cat.reel = maxf(main.cat.reel, 0.5)
	queue_redraw()

func _draw() -> void:
	var k: float = main.app.opt.buttons; var held := {}; var from := home(); var at := from
	for f in fingers.values():
		held[f.what] = true
		if f.what == "stick": from = f.from; at = f.from + stick * R * k
	draw_circle(from, R * k * 1.15, Color(0.06, 0.09, 0.14, 0.26), true, -1, true); draw_arc(from, R * k * 1.15, 0, TAU, 64, Color(1, 1, 1, 0.45), 3.0, true); draw_circle(at, R * k * 0.48, Color(1, 1, 1, 0.85 if held.has("stick") else 0.6), true, -1, true)
	for n: String in keys:
		var c: Vector2 = keys[n][0]; var r: float = keys[n][1]; var d := held.has(n)
		var ring := Color.WHITE
		if n in ["WebL", "WebR"]: ring = AimMarks.PAINT[n.right(1)]
		draw_circle(c, r, Color(1, 1, 1, 0.88) if d else Color(0.06, 0.09, 0.14, 0.42), true, -1, true); draw_arc(c, r, 0, TAU, 56, Color(ring, 0.95 if n.begins_with("Web") else 0.55), 4.0 if n.begins_with("Web") else 2.5, true)
		var ink := Look.INK if d else Color.WHITE
		if n == "Pause":
			for s: float in [-1.0, 1.0]: draw_rect(Rect2(c + Vector2(s * 8 * k - 4 * k, -13 * k), Vector2(8, 26) * k), ink)
			continue
		var word: String = n; var small := ""
		if n.begins_with("Web"): word = "Fire" if main.cat.hands[n.right(1)].gun else "Web"; small = "left" if n.ends_with("L") else "right"
		elif n.begins_with("Hand"): word = "Hand"; small = "left" if n.ends_with("L") else "right"
		say(word, c + Vector2(0, -r * 0.10 if small != "" else 0.0), int(r * 0.40), ink); if small != "": say(small, c + Vector2(0, r * 0.32), int(r * 0.27), Color(ink, 0.75))

func say(t: String, at: Vector2, px: int, c: Color) -> void:
	var f := Look.font(600); var w := f.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, px); draw_string(f, at + Vector2(-w.x / 2, f.get_ascent(px) - w.y / 2), t, HORIZONTAL_ALIGNMENT_LEFT, -1, px, c)
