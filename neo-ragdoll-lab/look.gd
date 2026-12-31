# The look of every button and panel: flat see-through grey bars with plain dark capitals; the one that counts is white.
class_name Look
extends RefCounted
const INK := Color(0.05, 0.055, 0.065)
const BAR := Color(0.83, 0.84, 0.86, 0.62)
const PANEL := Color(0.70, 0.72, 0.75, 0.88)
const DIM := Color(0.15, 0.16, 0.18, 0.66)      # over the meadow, behind a page
static var fonts := {}
static func font(weight := 400) -> Font:
	if not fonts.has(weight):
		var v := FontVariation.new(); v.base_font = load("res://art/font.ttf"); v.variation_opentype = {TextServerManager.get_primary_interface().name_to_tag("wght"): weight}; fonts[weight] = v
	return fonts[weight]
static func box(c: Color, x := 18.0, y := 14.0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new(); s.bg_color = c; s.content_margin_left = x; s.content_margin_right = x; s.content_margin_top = y; s.content_margin_bottom = y; s.anti_aliasing = false; return s
static func text(t: String, size := 24, c := INK, weight := 400) -> Label:
	var l := Label.new(); l.text = t; l.add_theme_font_override("font", font(weight)); l.add_theme_font_size_override("font_size", size); l.add_theme_color_override("font_color", c); l.mouse_filter = Control.MOUSE_FILTER_IGNORE; return l
# a bar with a word on it
static func plain(t: String, f: Callable, size := 30, wide := 0.0, on := false) -> Button:
	var b := Button.new(); b.text = t.to_upper(); b.focus_mode = Control.FOCUS_NONE; b.add_theme_font_override("font", font()); b.add_theme_font_size_override("font_size", size); b.custom_minimum_size.x = wide
	paint(b, on); b.pressed.connect(f); return b
static func paint(b: Button, on: bool, x := 24.0, y := 10.0) -> void:
	for s in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]: b.add_theme_color_override(s, INK)
	b.add_theme_stylebox_override("normal", box(Color.WHITE if on else BAR, x, y)); b.add_theme_stylebox_override("hover", box(Color.WHITE, x, y)); b.add_theme_stylebox_override("pressed", box(Color(0.72, 0.73, 0.75), x, y)); b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
