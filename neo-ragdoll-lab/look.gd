# The look of every button and panel.
class_name Look
extends RefCounted
const INK := Color(0.10, 0.13, 0.17)
static var fonts := {}
static func font(weight := 600) -> Font:
	if not fonts.has(weight):
		var v := FontVariation.new(); v.base_font = load("res://art/font.ttf"); v.variation_opentype = {TextServerManager.get_primary_interface().name_to_tag("wght"): weight}; fonts[weight] = v
	return fonts[weight]
static func box(c: Color, r := 14, x := 18.0, y := 14.0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new(); s.bg_color = c; s.set_corner_radius_all(r); s.content_margin_left = x; s.content_margin_right = x; s.content_margin_top = y; s.content_margin_bottom = y; s.corner_detail = 10; return s
static func text(t: String, size := 24, c := INK, weight := 600) -> Label:
	var l := Label.new(); l.text = t; l.add_theme_font_override("font", font(weight)); l.add_theme_font_size_override("font_size", size); l.add_theme_color_override("font_color", c); l.mouse_filter = Control.MOUSE_FILTER_IGNORE; return l
# a plain button: white, dark letters
static func plain(t: String, f: Callable, size := 30, wide := 0.0, dark := false) -> Button:
	var b := Button.new(); b.text = t; b.focus_mode = Control.FOCUS_NONE; b.add_theme_font_override("font", font(600)); b.add_theme_font_size_override("font_size", size); b.custom_minimum_size.x = wide
	paint(b, dark); b.pressed.connect(f); return b
static func paint(b: Button, dark: bool, r := 14) -> void:
	var back := INK if dark else Color.WHITE; var ink := Color.WHITE if dark else INK
	for s in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]: b.add_theme_color_override(s, ink)
	b.add_theme_stylebox_override("normal", box(Color(back, 0.94), r, 28, 16)); b.add_theme_stylebox_override("hover", box(back.lerp(ink, 0.12), r, 28, 16)); b.add_theme_stylebox_override("pressed", box(back.lerp(ink, 0.24), r, 28, 16)); b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
