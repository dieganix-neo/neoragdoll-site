class_name LabHud
extends CanvasLayer
var main: Node3D
var panel: PanelContainer
var tip: Label
var help: Label
var dot: Panel
var marks: AimMarks
var fps: Label
var tip_t := 0.0
var root: Control
var sens := 1.0
var sliders: Array = []
var was_caught := false

func box(c: Color, r := 14, pad := 18) -> StyleBoxFlat:
	var s := StyleBoxFlat.new(); s.bg_color = c; s.set_corner_radius_all(0 if r > 8 else r); s.set_content_margin_all(pad); return s

func text(t: String, size := 18, c := Color.WHITE) -> Label:
	var l := Label.new(); l.text = t; l.add_theme_font_size_override("font_size", size); l.add_theme_color_override("font_color", c); return l

func build() -> void:
	var f := Look.font()
	var th := Theme.new(); th.default_font = f
	root = Control.new(); root.theme = th; root.set_anchors_preset(Control.PRESET_FULL_RECT); root.mouse_filter = Control.MOUSE_FILTER_IGNORE; add_child(root)
	var hp := PanelContainer.new(); hp.add_theme_stylebox_override("panel", box(Color(0.15, 0.16, 0.18, 0.62), 12, 14)); hp.position = Vector2(24, 24); hp.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(hp)
	help = text("Left / right click   punch, hold to reach and grab\nQ / E   shoot a web, hold to swing\nMouse wheel   reel the web in or out\nLook up or down   his arms reach where you look\nWASD   walk     Shift   run     Space   jump\nV   kick, hold to lie down     C   headbutt, hold to duck and crawl\nSpace + V   tap: dropkick, hold: backflip\nF   lift what he holds, or show off     Z   sit\nClimb   grab the edge, look down, then hold W\nHanging   WASD   swing\n1 2 3   pistol, shotgun, rockets     X   drop\nN   add a fighter     H   add a giga one     B   remove one\nK   go limp     G   slow motion     R   reset\nT   show the hidden rig     P   change character\nTab   test settings", 17, Color(1, 1, 1, 0.92)); help.add_theme_constant_override("line_spacing", 5); hp.add_child(help)
	if main.level != "playground": help.text = "Mouse buttons (or Q / E)   hold to reach, grab and push\nWASD   walk     Shift   run     Space   jump\nV   kick     C   headbutt, hold to duck and crawl     Space + V   dropkick, hold: backflip\nF   lift what he holds, or show off     Z   sit\nClimb   grab the edge, look down, then hold W\nOn a rope   WASD   swing\nR   start again     Esc   pause"
	if main.fight: help.text = "Mouse buttons   punch, hold to grab\nWASD   walk     Shift   run     Space   jump\nV   kick, hold to lie down     C   headbutt, hold to duck\nSpace + V   dropkick, hold: backflip\nF   lift what you hold, then let go to throw\nEsc   pause"
	if main.fight: hp.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT, Control.PRESET_MODE_MINSIZE, 24); hp.grow_vertical = Control.GROW_DIRECTION_BEGIN
	helpbox = hp; keys_help(not (main.app and main.app.touchy))
	dot = Panel.new(); var ds := box(Color(1, 1, 1, 0.75), 4, 0); ds.border_color = Color(0, 0, 0, 0.35); ds.set_border_width_all(1); dot.add_theme_stylebox_override("panel", ds); dot.size = Vector2(7, 7)
	dot.set_anchors_and_offsets_preset(Control.PRESET_CENTER); dot.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(dot)
	marks = AimMarks.new(); marks.set_anchors_preset(Control.PRESET_FULL_RECT); marks.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(marks)
	tip = text("", 24); tip.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE, 70); tip.grow_horizontal = Control.GROW_DIRECTION_BOTH
	tip.add_theme_stylebox_override("normal", Look.box(Color(0.10, 0.105, 0.12, 0.62), 22, 8)); root.add_child(tip)
	time = text("", 34); time.add_theme_stylebox_override("normal", Look.box(Color(0.10, 0.105, 0.12, 0.62), 22, 6)); time.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP, Control.PRESET_MODE_MINSIZE, 30); time.grow_horizontal = Control.GROW_DIRECTION_BOTH; time.visible = false; root.add_child(time)
	panel = PanelContainer.new(); panel.add_theme_stylebox_override("panel", box(Color(0.15, 0.16, 0.18, 0.88), 16, 26)); root.add_child(panel)
	panel.set_anchors_and_offsets_preset(Control.PRESET_CENTER_RIGHT, Control.PRESET_MODE_MINSIZE, 28); panel.grow_horizontal = Control.GROW_DIRECTION_BEGIN; panel.grow_vertical = Control.GROW_DIRECTION_BOTH
	var v := VBoxContainer.new(); v.add_theme_constant_override("separation", 10); v.custom_minimum_size.x = 380; panel.add_child(v)
	v.add_child(text("Test settings" if main.level == "playground" else "Paused", 28))
	if main.app:
		var go := HBoxContainer.new(); go.add_theme_constant_override("separation", 10); v.add_child(go)
		button(go, "Resume", toggle); button(go, "Main menu" if main.link == null else "Leave", func(): main.app.back_to_menu())
		if main.app.touchy: button(v, "Move and resize buttons", main.app.edit_pad)
	var alone: bool = main.link == null      # with others everybody plays by the same rules
	if alone: slide(v, "Muscle strength", 0.05, 2.5, 1.0, func(x): main.cat.muscle = x)
	if alone: slide(v, "Balance", 0.0, 1.5, 1.0, func(x): main.cat.balance = x)
	if alone: slide(v, "Punch power", 0.2, 6.0, 1.0, func(x): main.cat.punch_power = x)
	if alone: slide(v, "Gravity", 0.0, 2.0, 1.0, func(x): PhysicsServer3D.area_set_param(main.get_world_3d().space, PhysicsServer3D.AREA_PARAM_GRAVITY, RagCat.G * x))
	slide(v, "Look speed" if main.app else "Mouse speed", 0.2, 3.0, main.app.opt.look if main.app else 1.0, func(x):
		sens = x
		if main.app: main.app.opt.look = x; main.app.keep())
	if main.app: sens = main.app.opt.look
	var row := HBoxContainer.new(); row.add_theme_constant_override("separation", 10); v.add_child(row)
	button(row, "Defaults", func(): for s in sliders: s[0].value = s[1])
	if alone: button(row, "Reset room" if main.level == "playground" else "Start again", func(): main.reset())
	if not OS.has_feature("web"): button(row, "Quit", func(): get_tree().quit())
	fps = text("", 15, Color(1, 1, 1, 0.6)); v.add_child(fps)
	panel.visible = false

func keys_help(on: bool) -> void: helpbox.visible = on and not (main.seat and main.fight == null)
var helpbox: Control

func knob() -> Texture2D: var im := Image.create(18, 32, false, Image.FORMAT_RGBA8); im.fill(Color.WHITE); return ImageTexture.create_from_image(im)
func slide(v: Control, name_: String, lo: float, hi: float, at: float, f: Callable) -> void:
	var r := HBoxContainer.new(); v.add_child(r)
	var l := text(name_, 18); l.size_flags_horizontal = Control.SIZE_EXPAND_FILL; r.add_child(l)
	var n := text("100%", 18, Color.WHITE); r.add_child(n)
	var s := HSlider.new(); s.min_value = lo; s.max_value = hi; s.step = 0.05; s.value = at; s.custom_minimum_size.y = 44 if main.app and main.app.touchy else 28; s.focus_mode = Control.FOCUS_NONE; s.add_theme_icon_override("grabber", knob()); s.add_theme_icon_override("grabber_highlight", knob()); s.add_theme_stylebox_override("slider", Look.box(Color(1, 1, 1, 0.25), 0, 3)); s.add_theme_stylebox_override("grabber_area", Look.box(Color.WHITE, 0, 3)); s.add_theme_stylebox_override("grabber_area_highlight", Look.box(Color.WHITE, 0, 3)); v.add_child(s)
	s.value_changed.connect(func(x): n.text = "%d%%" % roundi(x * 100); f.call(x))
	sliders.append([s, at])

func button(r: Control, t: String, f: Callable) -> void:
	var b := Look.plain(t, f, 21 if main.app and main.app.touchy else 18); b.size_flags_horizontal = Control.SIZE_EXPAND_FILL; Look.paint(b, false, 12, 12 if main.app and main.app.touchy else 7); r.add_child(b)

func toggle() -> void:
	panel.visible = not panel.visible
	main.calm()
	was_caught = false
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if panel.visible or main.app and main.app.touchy else Input.MOUSE_MODE_CAPTURED

var time: Label
func say(t: String, long := 2.2) -> void: tip.text = t; tip_t = long

func _process(dt: float) -> void:
	# in a browser Escape only lets go of the mouse: treat that as a pause
	if OS.has_feature("web") and main.live:
		var c := Input.mouse_mode == Input.MOUSE_MODE_CAPTURED
		if was_caught and not c and not panel.visible: toggle()
		was_caught = c
	if main.room.status() != "" and not main.fight: time.visible = true; time.text = main.room.status()
	tip_t -= dt / maxf(Engine.time_scale, 0.01); tip.modulate.a = clampf(tip_t * 2, 0, 1)
	if panel and panel.visible: fps.text = "%d frames a second, %d physics steps a second" % [Engine.get_frames_per_second(), Engine.physics_ticks_per_second]
