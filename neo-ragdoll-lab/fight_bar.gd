# What you see during a fight: a box for everybody with the rounds won, big words in the middle, and a small arrow over your head.
class_name FightBar
extends Control
var fight: Fight
var word := Look.text("", 110, Color.WHITE, 800)
var word_t := 0.0
var word_long := 1.0
var line := Look.text("", 28, Color.WHITE)
var line_t := 0.0
var cut := ColorRect.new()
const W := 250.0

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); mouse_filter = Control.MOUSE_FILTER_IGNORE
	for l: Array in [[word, 0.36], [line, 0.0]]:
		var w: Label = l[0]; w.anchor_left = 0.5; w.anchor_right = 0.5; w.anchor_top = l[1]; w.anchor_bottom = l[1]; w.grow_horizontal = Control.GROW_DIRECTION_BOTH; w.grow_vertical = Control.GROW_DIRECTION_BOTH; add_child(w)
	line.grow_vertical = Control.GROW_DIRECTION_END; line.offset_top = 138; line.add_theme_stylebox_override("normal", Look.box(Color(0.10, 0.105, 0.12, 0.62), 20, 7))
	word.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.55)); word.add_theme_constant_override("shadow_offset_x", 0); word.add_theme_constant_override("shadow_offset_y", 6); word.add_theme_constant_override("shadow_outline_size", 12); word.resized.connect(func(): word.pivot_offset = word.size / 2)
	cut.color = Color(0, 0, 0, 0); cut.set_anchors_preset(Control.PRESET_FULL_RECT); cut.mouse_filter = Control.MOUSE_FILTER_IGNORE; add_child(cut)

func shout(t: String, long: float) -> void: word.text = t.to_upper(); word_t = long; word_long = long
func news(t: String) -> void: line.text = t.to_upper(); line_t = 1.8
func blink() -> void: cut.color.a = 1.0
func _process(dt: float) -> void:
	var real := dt / maxf(Engine.time_scale, 0.01); word_t -= real; line_t -= real; cut.color.a = maxf(0.0, cut.color.a - real * 3.5)
	var k := clampf((word_long - word_t) / 0.14, 0.0, 1.0); word.modulate.a = k * clampf(word_t * 4.0, 0.0, 1.0); word.scale = Vector2.ONE * lerpf(1.7, 1.0, k)
	if fight.alone > 1.0 and fight.boss() and line_t <= 0.0: line.text = "PRESS JUMP TO SKIP"; line.modulate.a = 1.0
	else: line.modulate.a = clampf(line_t * 3.0, 0.0, 1.0)
	visible = fight.phase != "done"; queue_redraw()

func _draw() -> void:
	var n := fight.men.size(); var gap := 14.0; var x := size.x / 2 - (n * W + (n - 1) * gap) / 2; var need: int = fight.main.wins
	for m in fight.men:
		var a := 0.45 if m.out else 1.0; var ink := Color(Look.INK, a)
		draw_rect(Rect2(x, 26, W, 92), Color(0.90, 0.91, 0.93, 0.86 * a)); draw_rect(Rect2(x, 26, 12, 92), Color(m.color, a))
		draw_string(Look.font(), Vector2(x + 30, 66), String(m.name).to_upper(), HORIZONTAL_ALIGNMENT_LEFT, -1, 32, ink)
		if m.out: draw_string(Look.font(), Vector2(x, 66), "OUT", HORIZONTAL_ALIGNMENT_RIGHT, W - 18, 24, ink)
		var s := minf(24.0, (W - 48.0) / need - 6.0)
		for i in need: var r := Rect2(x + 30 + i * (s + 6.0), 82, s, 20); draw_rect(r, ink if i < m.won else Color(Look.INK, 0.16 * a))
		x += W + gap
	var cam: Camera3D = fight.main.cam
	for m in fight.men:
		if fight.cpu(m) or m.out or not cam.is_inside_tree(): continue
		var h: Vector3 = m.cat.bones.Head.get_global_transform_interpolated().origin + Vector3.UP * 0.42; if cam.is_position_behind(h): continue
		var p := cam.unproject_position(h); draw_colored_polygon(PackedVector2Array([p + Vector2(-17, -22), p + Vector2(17, -22), p]), Color.BLACK); draw_colored_polygon(PackedVector2Array([p + Vector2(-11, -19), p + Vector2(11, -19), p + Vector2(0, -5)]), m.color)
