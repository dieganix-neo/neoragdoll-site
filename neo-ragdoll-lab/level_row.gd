# Picking a level: a strip of small pictures that slides sideways, a big picture of the chosen one, and PLAY.
class_name LevelRow
extends Control
signal picked(id: String)
signal back
const W := 300.0
const H := 216.0
const GAP := 14.0
const LEFT := 150.0
var strip := Control.new()
var cards: Array[Panel] = []
var info: Array = []          # [id, name, about, best]
var at := 0
var x := 0.0
var v := 0.0
var held := false
var moved := 0.0
var finger := 0.0
var big := TextureRect.new()
var name_ := Look.text("", 34, Color.WHITE)
var about := Look.text("", 23, Color(1, 1, 1, 0.8))
var best_ := Look.text("", 26, Color.WHITE)

func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE; set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var all := Control.new(); all.name = "All"; all.anchor_right = 1.0; all.anchor_top = 0.5; all.anchor_bottom = 0.5; all.offset_top = -480; all.offset_bottom = 480; all.mouse_filter = Control.MOUSE_FILTER_IGNORE; add_child(all)
	var t := Look.text("Pick a level", 66, Color.WHITE); t.position = Vector2(LEFT, 0); all.add_child(t)
	strip.anchor_right = 1.0; strip.offset_top = 112; strip.offset_bottom = 112 + H; strip.clip_contents = true; strip.mouse_filter = Control.MOUSE_FILTER_STOP; strip.gui_input.connect(slide); all.add_child(strip)
	var play := Look.plain("Play", func(): picked.emit(info[at][0]), 40, 620); var bk := Look.plain("Back", func(): back.emit(), 40, 620)
	for b: Array in [[play, 352], [bk, 442]]: b[0].alignment = HORIZONTAL_ALIGNMENT_LEFT; b[0].position = Vector2(LEFT, b[1]); b[0].size = Vector2(620, 74); all.add_child(b[0])
	Look.paint(play, true); play.name = "Play"
	for s in 2:
		var b := Look.plain("", step.bind(-1 if s == 0 else 1), 30); b.size = Vector2(92, 164); b.draw.connect(arrows.bind(b, -1.0 if s == 0 else 1.0)); all.add_child(b)
		if s == 0: b.position = Vector2(LEFT - 14 - 92, 352)
		else: b.anchor_left = 1.0; b.anchor_right = 1.0; b.offset_left = -106; b.offset_right = -14; b.offset_top = 352; b.offset_bottom = 516
	big.anchor_left = 1.0; big.anchor_right = 1.0; big.offset_left = -1080; big.offset_right = -120; big.offset_top = 352; big.offset_bottom = 352 + 600; big.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; big.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED; big.mouse_filter = Control.MOUSE_FILTER_STOP; all.add_child(big)
	big.gui_input.connect(func(ev): if ev is InputEventMouseButton and ev.button_index == MOUSE_BUTTON_LEFT and not ev.pressed: picked.emit(info[at][0]))
	var bar := Panel.new(); bar.add_theme_stylebox_override("panel", Look.box(Color(0.10, 0.105, 0.12, 0.78))); bar.anchor_top = 1.0; bar.anchor_bottom = 1.0; bar.anchor_right = 1.0; bar.offset_top = -102; bar.mouse_filter = Control.MOUSE_FILTER_IGNORE; big.add_child(bar)
	name_.position = Vector2(24, 6); about.position = Vector2(24, 54); bar.add_child(name_); bar.add_child(about); best_.anchor_left = 1.0; best_.anchor_right = 1.0; best_.offset_right = -24; best_.offset_top = 12; best_.grow_horizontal = Control.GROW_DIRECTION_BEGIN; bar.add_child(best_)

func arrows(b: Button, d: float) -> void:
	for k: float in [-0.55, 0.45]:
		var c := b.size / 2 + Vector2(k * 34.0, 0); b.draw_colored_polygon(PackedVector2Array([c + Vector2(d * 17.0, 0), c + Vector2(-d * 17.0, -26), c + Vector2(-d * 17.0, 26)]), Look.INK)

func add_card(id: String, n: String, what: String, b: String) -> void:
	var p := Panel.new(); p.size = Vector2(W, H); p.mouse_filter = Control.MOUSE_FILTER_IGNORE; strip.add_child(p); cards.append(p); info.append([id, n, what, b])
	var i := TextureRect.new(); var path := "res://art/level_%s.jpg" % id
	if ResourceLoader.exists(path): i.texture = load(path)
	i.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; i.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED; i.position = Vector2(10, 10); i.size = Vector2(W - 20, H - 58); i.mouse_filter = Control.MOUSE_FILTER_IGNORE; i.name = "Pic"; p.add_child(i)
	var a := Look.text(n, 25); a.name = "Name"; a.position = Vector2(12, H - 43); p.add_child(a); choose(at)
func best(id: String, t: String) -> void:
	for i in info: if i[0] == id: i[3] = t
	choose(at)

func choose(i: int) -> void:
	at = clampi(i, 0, cards.size() - 1)
	for k in cards.size():
		cards[k].add_theme_stylebox_override("panel", Look.box(Color.BLACK if k == at else Color(0.62, 0.64, 0.66, 0.92))); cards[k].get_node("Name").add_theme_color_override("font_color", Color.WHITE if k == at else Look.INK)
	big.texture = cards[at].get_node("Pic").texture; name_.text = info[at][1]; about.text = info[at][2]; best_.text = info[at][3]
func step(d: int) -> void:
	choose(posmod(at + d, cards.size())); v = 0.0; x = clampf(x, LEFT + (at + 1) * (W + GAP) + 60.0 - size.x, at * (W + GAP))
func room_() -> float: return maxf(0.0, LEFT + cards.size() * (W + GAP) + 60.0 - size.x)

func slide(ev: InputEvent) -> void:
	if ev is InputEventMouseButton:
		if ev.button_index == MOUSE_BUTTON_LEFT:
			if ev.pressed: held = true; moved = 0.0; v = 0.0
			elif held:
				held = false
				if moved < 14.0: for i in cards.size(): if Rect2(cards[i].position, cards[i].size).has_point(ev.position): choose(i); return
		elif ev.pressed and ev.button_index in [MOUSE_BUTTON_WHEEL_DOWN, MOUSE_BUTTON_WHEEL_RIGHT]: v = 1800.0
		elif ev.pressed and ev.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_LEFT]: v = -1800.0
	elif ev is InputEventMouseMotion and held: x -= ev.relative.x; moved += absf(ev.relative.x); finger = lerpf(finger, -ev.velocity.x, 0.5); v = finger
	elif ev is InputEventPanGesture: x += (ev.delta.x + ev.delta.y) * 40.0

func _process(dt: float) -> void:
	if not is_visible_in_tree(): return
	if not held:
		x += v * dt; v *= exp(-dt * 4.0)
		var c := clampf(x, 0.0, room_()); if c != x: x = lerpf(x, c, 1 - exp(-dt * 14.0)); v = 0.0 if absf(x - c) > 1.0 else v
	for i in cards.size(): cards[i].position = Vector2(LEFT + i * (W + GAP) - x, 0)
	# a narrow screen (iPad upright): the big picture gets smaller, never under the bars
	var wide := minf(960.0, size.x - LEFT - 620.0 - 40.0 - 120.0); big.offset_left = -120.0 - wide; big.offset_bottom = 352.0 + wide * 0.625
