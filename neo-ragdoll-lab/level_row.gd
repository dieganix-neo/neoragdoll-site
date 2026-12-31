# The row of level pictures. Drag it, swipe it, scroll it, or press one.
class_name LevelRow
extends Control
signal picked(id: String)
const W := 640.0
const GAP := 36.0
var cards: Array[Control] = []
var x := 0.0
var v := 0.0
var held := false
var moved := 0.0
var finger := 0.0

func _ready() -> void: mouse_filter = Control.MOUSE_FILTER_STOP; clip_contents = false

func add_card(id: String, name_: String, about: String, best_: String) -> void:
	var p := Panel.new(); p.add_theme_stylebox_override("panel", Look.box(Color(1, 1, 1, 0.96), 22)); p.size = Vector2(W, 520); p.mouse_filter = Control.MOUSE_FILTER_IGNORE; p.set_meta("id", id); add_child(p); cards.append(p)
	var i := TextureRect.new(); var path := "res://art/level_%s.jpg" % id
	if ResourceLoader.exists(path): i.texture = load(path)
	i.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; i.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED; i.position = Vector2(14, 14); i.size = Vector2(W - 28, 344); i.mouse_filter = Control.MOUSE_FILTER_IGNORE; p.add_child(i)
	var a := Look.text(name_, 34, Look.INK, 700); a.position = Vector2(30, 374); p.add_child(a)
	var b := Look.text(about, 22, Color(Look.INK, 0.7), 500); b.position = Vector2(30, 424); p.add_child(b)
	var c := Look.text(best_, 22, Color(0.16, 0.52, 0.34), 600); c.name = "Best"; c.position = Vector2(30, 464); p.add_child(c)
func best(id: String, t: String) -> void: for c in cards: if c.get_meta("id") == id: c.get_node("Best").text = t

func room_() -> float: return maxf(0.0, cards.size() * (W + GAP) - GAP + 220.0 - size.x)

func _gui_input(ev: InputEvent) -> void:
	if ev is InputEventMouseButton:
		if ev.button_index == MOUSE_BUTTON_LEFT:
			if ev.pressed: held = true; moved = 0.0; v = 0.0
			elif held:
				held = false
				if moved < 14.0: for c in cards: if Rect2(c.position, c.size).has_point(ev.position): picked.emit(c.get_meta("id")); return
		elif ev.pressed and ev.button_index in [MOUSE_BUTTON_WHEEL_DOWN, MOUSE_BUTTON_WHEEL_RIGHT]: v = 1800.0
		elif ev.pressed and ev.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_LEFT]: v = -1800.0
	elif ev is InputEventMouseMotion and held: x -= ev.relative.x; moved += absf(ev.relative.x); finger = lerpf(finger, -ev.velocity.x, 0.5); v = finger
	elif ev is InputEventPanGesture: x += (ev.delta.x + ev.delta.y) * 40.0

func _process(dt: float) -> void:
	if not is_visible_in_tree(): return
	var most := room_()
	if not held:
		x += v * dt; v *= exp(-dt * 4.0)
		var c := clampf(x, 0.0, most); if c != x: x = lerpf(x, c, 1 - exp(-dt * 14.0)); v = 0.0 if absf(x - c) > 1.0 else v
	var left := 110.0
	var over := get_local_mouse_position()
	for i in cards.size():
		var c := cards[i]; c.position = Vector2(left + i * (W + GAP) - x, 10); c.pivot_offset = c.size / 2
		var on := Rect2(c.position, c.size).has_point(over) and not held; c.scale = c.scale.lerp(Vector2.ONE * (1.02 if on else 1.0), 1 - exp(-dt * 14))
