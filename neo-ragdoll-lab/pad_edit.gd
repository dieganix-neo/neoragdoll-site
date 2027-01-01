# Options, touch buttons: drag one to move it, pinch it or use the slider to make it bigger or smaller.
class_name PadEdit
extends Control
var app: Node
var sel := "Jump"
var grab := Vector2.ZERO
var held := false
var fingers := {}
var span := 0.0
var bar: HSlider
var title := Look.text("", 30, Color.WHITE)

func build() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); mouse_filter = Control.MOUSE_FILTER_STOP
	var v := VBoxContainer.new(); v.add_theme_constant_override("separation", 18); v.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP, Control.PRESET_MODE_MINSIZE, 60); v.grow_horizontal = Control.GROW_DIRECTION_BOTH; v.custom_minimum_size.x = 760; add_child(v)
	var t := Look.text("Drag a button to move it", 50, Color.WHITE); t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; v.add_child(t); title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; v.add_child(title)
	bar = HSlider.new(); bar.min_value = 34; bar.max_value = 170; bar.step = 1; bar.custom_minimum_size.y = 56; bar.focus_mode = Control.FOCUS_NONE; app.slider_look(bar, Color.WHITE); v.add_child(bar); bar.value_changed.connect(func(x): grow(x))
	var r := HBoxContainer.new(); r.add_theme_constant_override("separation", 16); v.add_child(r)
	for b in [["Done", app.leave_pad, true], ["Put them back", func(): app.opt.pad = {}; app.keep(); pick(sel), false]]: var q := Look.plain(b[0], b[1], 32, 0, b[2]); q.size_flags_horizontal = Control.SIZE_EXPAND_FILL; r.add_child(q)
func names() -> Array: return ["Stick"] + TouchPad.shown(true)
func pick(n: String) -> void:
	sel = n; bar.set_value_no_signal(TouchPad.spot(app.opt, n, size)[1] / app.opt.buttons); title.text = "Size of " + {"Stick": "the walking stick", "HandL": "left hand", "HandR": "right hand", "WebL": "left web", "WebR": "right web", "Kick": "the kick button", "Duck": "headbutt and duck", "Lift": "lift and show off"}.get(n, n.to_lower()); queue_redraw()
func put(c: Vector2, r: float) -> void:
	var k: float = app.opt.buttons; var full := r * k; c = c.clamp(Vector2.ONE * full, size - Vector2.ONE * full); var p: int = TouchPad.PLAN[sel][0]
	app.opt.pad[sel] = [c.x - (0.0 if p == 0 else size.x), c.y - (0.0 if p == 2 else size.y), r]; queue_redraw()
func grow(x: float) -> void: put(TouchPad.spot(app.opt, sel, size)[0], x); app.keep()

func _gui_input(ev: InputEvent) -> void:
	if ev is InputEventMouseButton and ev.button_index == MOUSE_BUTTON_LEFT:
		if ev.pressed:
			for n in names():
				var s := TouchPad.spot(app.opt, n, size); var o: Vector2 = (ev.position - s[0]).abs()
				if maxf(o.x, o.y) < s[1] * 1.1: pick(n); held = true; grab = s[0] - ev.position
		elif held: held = false; app.keep()
	elif ev is InputEventMouseMotion and held and fingers.size() < 2: put(ev.position + grab, bar.value)
# two fingers: bigger or smaller
func _input(ev: InputEvent) -> void:
	if not is_visible_in_tree(): return
	if ev is InputEventScreenTouch:
		if ev.pressed: fingers[ev.index] = ev.position
		else: fingers.erase(ev.index)
		if fingers.size() == 2: span = maxf(20.0, (fingers.values()[0] as Vector2).distance_to(fingers.values()[1])) / bar.value
	elif ev is InputEventScreenDrag and fingers.has(ev.index):
		fingers[ev.index] = ev.position
		if fingers.size() == 2: bar.value = (fingers.values()[0] as Vector2).distance_to(fingers.values()[1]) / span

func _draw() -> void:
	for n in names():
		var s := TouchPad.spot(app.opt, n, size)
		if n == "Stick": TouchPad.stick_at(self, s[0], s[0], s[1] * 0.88, n == sel)
		else: TouchPad.square(self, n, s[0], s[1], n == sel)
