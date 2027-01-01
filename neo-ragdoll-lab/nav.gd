# Menus with a controller or the arrow keys: a white frame sits on one button and jumps to the next one in that direction.
# It looks at whatever buttons and sliders are on the screen, so it works on every page without the page knowing.
class_name Nav
extends Control
var app: Node
var at: Control
var on := false
var held := Vector2.ZERO
var wait := 0.0
var who := -1                 # the controller that moved last; -1 is the keyboard

func _ready() -> void: set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); mouse_filter = Control.MOUSE_FILTER_IGNORE; process_mode = Node.PROCESS_MODE_ALWAYS

func root() -> Control:
	if app.mode == "play" and app.page == "": return app.main.hud.panel if app.main and app.main.hud and app.main.hud.panel.visible else null
	return app.pages.get(app.page) if app.mode != "fall" else null
func all() -> Array:
	var r := root(); if r == null or not r.is_visible_in_tree(): return []
	var l := []
	for c: Control in r.find_children("*", "Control", true, false):
		if c.is_visible_in_tree() and (c is Button and not c.disabled or c is HSlider) and not c.is_queued_for_deletion(): l.append(c)
	return l
static func rect(c: Control) -> Rect2: return c.get_global_rect()

func first(l: Array) -> Control:
	for c in l: if c.name == "Start": return c
	var best: Control = null; var d := 1e9
	for c in l: var p := rect(c).position; if p.y * 2.0 + p.x < d: d = p.y * 2.0 + p.x; best = c
	return best

func step(d: Vector2) -> void:
	var l := all(); if l.is_empty(): return
	if not on or not is_instance_valid(at) or not at in l: on = true; at = first(l); queue_redraw(); return
	if at is HSlider and d.x != 0.0: at.value += at.step * signf(d.x) * 2.0; return
	# on a row with arrows, left and right turn it
	if at.has_meta("row") and d.x != 0.0: app.play_.turn(at.get_meta("row"), int(signf(d.x))); app.sounds.play(app.cat.com, 0.25, "grab"); return
	var a := rect(at); var best: Control = null; var score := 1e9
	for c in l:
		if c == at or at.has_meta("row") and c.has_meta("row") and c.get_meta("row") == at.get_meta("row"): continue
		var b := rect(c); var gap := b.get_center() - a.get_center(); var ahead := gap.dot(d)
		if ahead < 4.0: continue
		var side := absf(gap.dot(Vector2(d.y, d.x))); var over := (absf(d.y) > 0.5 and b.position.x < a.end.x and b.end.x > a.position.x) or (absf(d.x) > 0.5 and b.position.y < a.end.y and b.end.y > a.position.y)
		var s := ahead + side * (0.3 if over else 2.2); if s < score: score = s; best = c
	if best: at = best; seen(best)
	queue_redraw()
func seen(c: Control) -> void:
	var p := c.get_parent(); while p and not p is ScrollContainer: p = p.get_parent()
	if p: p.ensure_control_visible(c)

func press() -> void:
	var l := all()
	if not on or not is_instance_valid(at) or not at in l: step(Vector2.DOWN); return
	if at is Button: at.pressed.emit()
func leave() -> void:
	if app.mode == "play" and app.page == "":
		if app.main and app.main.hud.panel.visible: app.main.hud.toggle()
	elif app.page == "pad": app.leave_pad()
	elif app.page == "play": app.play_.step_back()
	elif app.page not in ["home", "", "end"]: app.show_page("home")

func _input(ev: InputEvent) -> void:
	if ev is InputEventMouseMotion and ev.relative.length() > 2.0 or ev is InputEventScreenTouch: if on: on = false; queue_redraw()
	if root() == null: return
	var d := Vector2.ZERO
	if ev is InputEventKey and ev.pressed and app.page == "play" and app.play_.type(ev): get_viewport().set_input_as_handled(); return
	if ev is InputEventKey and ev.pressed:
		match ev.physical_keycode:
			KEY_UP, KEY_W: d = Vector2.UP
			KEY_DOWN, KEY_S: d = Vector2.DOWN
			KEY_LEFT, KEY_A: d = Vector2.LEFT
			KEY_RIGHT, KEY_D: d = Vector2.RIGHT
			KEY_ENTER, KEY_KP_ENTER: if not ev.echo: who = -1; press(); get_viewport().set_input_as_handled()
			KEY_SPACE: if not ev.echo and on: who = -1; press(); get_viewport().set_input_as_handled()
		if d != Vector2.ZERO: who = -1
	elif ev is InputEventJoypadButton and ev.pressed:
		match ev.button_index:
			JOY_BUTTON_DPAD_UP: d = Vector2.UP
			JOY_BUTTON_DPAD_DOWN: d = Vector2.DOWN
			JOY_BUTTON_DPAD_LEFT: d = Vector2.LEFT
			JOY_BUTTON_DPAD_RIGHT: d = Vector2.RIGHT
			JOY_BUTTON_A: who = ev.device; press(); get_viewport().set_input_as_handled()
			JOY_BUTTON_B: who = ev.device; leave(); get_viewport().set_input_as_handled()
		if d != Vector2.ZERO: who = ev.device
	if d != Vector2.ZERO: step(d); get_viewport().set_input_as_handled()

# the stick: one step, then faster while it is held
func _process(dt: float) -> void:
	var real := dt / maxf(Engine.time_scale, 0.01)
	if on and (not is_instance_valid(at) or not at.is_visible_in_tree()): on = false; queue_redraw()
	var s := Vector2.ZERO
	if root() != null: for j in Input.get_connected_joypads(): var v := Vector2(Input.get_joy_axis(j, JOY_AXIS_LEFT_X), Input.get_joy_axis(j, JOY_AXIS_LEFT_Y)); if v.length() > 0.55: s = v; who = j
	s = Vector2.ZERO if s == Vector2.ZERO else Vector2(signf(s.x), 0) if absf(s.x) > absf(s.y) else Vector2(0, signf(s.y))
	wait -= real
	if s != held:
		held = s; wait = 0.38
		if s != Vector2.ZERO: step(s)
	elif s != Vector2.ZERO and wait <= 0.0: wait = 0.12; step(s)
	if on: queue_redraw()
func _draw() -> void:
	if not on or not is_instance_valid(at): return
	var r := rect(at.get_parent() if at.has_meta("row") else at).grow(5.0); draw_rect(r, Color.BLACK, false, 10.0); draw_rect(r, Color.WHITE, false, 5.0)
