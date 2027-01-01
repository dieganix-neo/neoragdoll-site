# Play: one screen for everything. Local or online, the mode, how many wins, the stage with its picture beside it, and Start.
# Whoever plays stands on the right, in the meadow behind it (lineup.gd).
class_name PlayPage
extends Control
signal start(id: String, wins: int)
signal back

const MODES := ["Puzzle", "Fight", "Playground"]
const ABOUT := {"Puzzle": "Find the way to the star", "Fight": "Last one on the stage wins the round", "Playground": "Do whatever you like"}
const LETTERS := "ABCDEFGHJKLMNPQRSTUVWXYZ"      # the codes have no I and no O
const ROW_W := 600.0
const LEFT := 90.0
var app: Node
var box := Control.new()
var rows := {}                # name -> {"bar", "value", "small"}
var pic := TextureRect.new()
var name_ := Look.text("", 36, Color.WHITE)
var about := Look.text("", 23, Color(1, 1, 1, 0.82))
var best := Look.text("", 24, Color.WHITE)
var go: Button
var tabs: Array[Button] = []
var join := Look.text("", 26, Color.WHITE)      # under the row of players
var g: Dictionary:            # what was chosen last is remembered
	get: return app.opt.game
var stage_frame: Panel
var back_: Button

static func stages(m: String) -> Array:
	match m:
		"Fight": return ["random", "trucks", "roof", "boxing", "subway", "ring"]
		"Playground": return ["playground", "trucks"]
	return ["oak", "wind", "moon", "light", "snow", "echo"]

func build() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE; set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	box.anchor_top = 0.5; box.anchor_bottom = 0.5; box.anchor_right = 1.0; box.offset_top = -430; box.offset_bottom = 430; box.mouse_filter = Control.MOUSE_FILTER_IGNORE; add_child(box)
	var y := 0.0
	for k in 2:
		var b := Look.plain(["Local", "Online"][k], pick_net.bind(k), 34); b.position = Vector2(LEFT + k * (ROW_W / 2 + 4), y); b.size = Vector2(ROW_W / 2 - 4, 82); b.name = ["Local", "Online"][k]; box.add_child(b); tabs.append(b)
	y += 106
	for n in ["Mode", "Wins", "Stage"]: row(n, y); y += 120
	go = Look.plain("Start", begin, 54, ROW_W, true); go.name = "Start"; go.position = Vector2(LEFT, y + 14); go.size = Vector2(ROW_W, 124); go.alignment = HORIZONTAL_ALIGNMENT_LEFT; box.add_child(go); go.add_theme_constant_override("h_separation", 0)
	var bk := Look.plain("Back", step_back, 34, ROW_W); bk.name = "Back"; bk.position = Vector2(LEFT, y + 156); bk.size = Vector2(ROW_W, 74); bk.alignment = HORIZONTAL_ALIGNMENT_LEFT; box.add_child(bk); back_ = bk
	# the stage, right beside it
	var frame := Panel.new(); frame.add_theme_stylebox_override("panel", Look.box(Color(0.05, 0.055, 0.065, 0.92))); frame.position = Vector2(LEFT + ROW_W + 26, 0); frame.size = Vector2(576, 464); frame.mouse_filter = Control.MOUSE_FILTER_IGNORE; box.add_child(frame); stage_frame = frame
	pic.position = Vector2(8, 8); pic.size = Vector2(560, 350); pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED; pic.mouse_filter = Control.MOUSE_FILTER_IGNORE; frame.add_child(pic)
	name_.position = Vector2(24, 364); about.position = Vector2(24, 414); frame.add_child(name_); frame.add_child(about)
	best.anchor_left = 1.0; best.anchor_right = 1.0; best.offset_right = -24; best.offset_top = 374; best.grow_horizontal = Control.GROW_DIRECTION_BEGIN; frame.add_child(best)
	build_lobby(y)
	join.add_theme_stylebox_override("normal", Look.box(Color(0.10, 0.105, 0.12, 0.62), 22, 10)); join.anchor_left = 1.0; join.anchor_right = 1.0; join.anchor_top = 1.0; join.anchor_bottom = 1.0; join.offset_right = -60; join.offset_bottom = -44; join.offset_top = -44; join.grow_horizontal = Control.GROW_DIRECTION_BEGIN; join.grow_vertical = Control.GROW_DIRECTION_BEGIN; add_child(join)
	show_()

func row(n: String, y: float) -> void:
	var p := Panel.new(); p.name = n; p.add_theme_stylebox_override("panel", Look.box(Look.BAR)); p.position = Vector2(LEFT, y); p.size = Vector2(ROW_W, 108); box.add_child(p)
	var s := Look.text(n.to_upper(), 24, Color(Look.INK, 0.62)); s.position = Vector2(112, 10); p.add_child(s)
	var v := Look.text("", 42); v.position = Vector2(112, 40); p.add_child(v)
	for d: int in [-1, 1]:
		var b := Look.plain("", turn.bind(n, d), 30); b.name = "Less" if d < 0 else "More"; b.position = Vector2(0 if d < 0 else ROW_W - 92, 0); b.size = Vector2(92, 108); b.set_meta("row", n); p.add_child(b)
		b.draw.connect(func(): var c := b.size / 2; b.draw_colored_polygon(PackedVector2Array([c + Vector2(d * 15.0, 0), c + Vector2(-d * 13.0, -24), c + Vector2(-d * 13.0, 24)]), Look.INK))
	rows[n] = {"bar": p, "value": v, "small": s}

func pick_net(k: int) -> void:
	if k == int(g.net) and (k == 0 or app.net): return
	g.net = k; app.keep(); typed = ""; word = ""; app.go_online(k == 1); show_()

# ---------------------------------------------------------------- online: make a room, or type somebody's code
var lobby := Control.new()
var typed := ""
var word := ""                 # what went wrong
var slots: Array[Label] = []
var note_ := Look.text("", 28, Color.WHITE)
var code := Panel.new()
var code_ := Look.text("", 64, Color.WHITE)
var make_: Button
func online() -> bool: return int(g.net) == 1
func in_room() -> bool: return app.net != null and app.net.room != null
func guest() -> bool: return online() and in_room() and not app.net.hosts()
# what everybody in the room sees: the host's choice
func shown() -> Dictionary:
	if guest() and app.net.room.info is Dictionary:
		var i: Dictionary = app.net.room.info; var m: String = str(i.get("mode")) if str(i.get("mode")) in MODES else "Puzzle"; var s: String = str(i.get("stage")); return {"mode": m, "wins": clampi(int(i.get("wins", 3)), 1, 9), "stage": s if s in stages(m) else stages(m)[0]}
	return {"mode": g.mode, "wins": int(g.wins), "stage": stage()}
func build_lobby(y: float) -> void:
	lobby.mouse_filter = Control.MOUSE_FILTER_IGNORE; box.add_child(lobby)
	make_ = Look.plain("Create a room", make_room, 54, ROW_W, true); make_.position = Vector2(LEFT, 106); make_.size = Vector2(ROW_W, 124); make_.alignment = HORIZONTAL_ALIGNMENT_LEFT; lobby.add_child(make_)
	var l := Look.text("OR TYPE A FRIEND'S CODE", 30, Color.WHITE); l.position = Vector2(LEFT, 268); l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.45)); l.add_theme_constant_override("outline_size", 8); lobby.add_child(l)
	for i in 5:
		var p := Panel.new(); p.add_theme_stylebox_override("panel", Look.box(Look.BAR)); p.position = Vector2(LEFT + i * 122, 320); p.size = Vector2(112, 124); lobby.add_child(p)
		var t := Look.text("", 76); t.set_anchors_preset(Control.PRESET_FULL_RECT); t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; t.vertical_alignment = VERTICAL_ALIGNMENT_CENTER; p.add_child(t); slots.append(t)
	note_.position = Vector2(LEFT, 470); note_.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.45)); note_.add_theme_constant_override("outline_size", 8); box.add_child(note_)
	for i in LETTERS.length():
		var b := Look.plain(LETTERS[i], letter.bind(LETTERS[i]), 40); b.position = Vector2(LEFT + ROW_W + 26 + (i % 6) * 97, 106 + (i / 6) * 97); b.size = Vector2(90, 90); lobby.add_child(b)
	var d := Look.plain("Delete", rub, 34); d.position = Vector2(LEFT + ROW_W + 26, 106 + 4 * 97); d.size = Vector2(575, 74); lobby.add_child(d)
	# the code of this room, big, over the row of players
	code.add_theme_stylebox_override("panel", Look.box(Color(0.10, 0.105, 0.12, 0.78))); code.anchor_left = 1.0; code.anchor_right = 1.0; code.offset_left = -430; code.offset_right = -60; code.offset_top = 0; code.offset_bottom = 150; code.mouse_filter = Control.MOUSE_FILTER_IGNORE; box.add_child(code)
	var c := Look.text("ROOM CODE", 24, Color(1, 1, 1, 0.75)); c.position = Vector2(26, 14); code.add_child(c); code_.position = Vector2(26, 44); code.add_child(code_)
func make_room() -> void:
	word = ""; if app.net and app.net.on: app.net.send("make", {"open": false, "info": shown()})
func letter(l: String) -> void:
	if typed.length() >= 5: typed = ""
	typed += l; word = ""; app.sounds.play(app.cat.com, 0.25, "grab")
	if typed.length() == 5 and app.net: app.net.send("join", {"code": typed})
	show_()
func rub() -> void: typed = typed.left(-1) if typed.length() > 0 else ""; word = ""; show_()
# letters from a keyboard, while a code is asked for
func type(ev: InputEventKey) -> bool:
	if not lobby.visible or not is_visible_in_tree(): return false
	if ev.keycode == KEY_BACKSPACE: rub(); return true
	var l := OS.get_keycode_string(ev.keycode).to_upper()
	if l.length() == 1 and LETTERS.contains(l): if not ev.echo: letter(l)
	return l.length() == 1 and l >= "A" and l <= "Z"
func note(t: String) -> void:
	word = t; if t.begins_with("No room") or t.begins_with("That room"): typed = ""
	show_()
# Back leaves the room first, and the page after that
func step_back() -> void:
	if online() and in_room(): app.net.send("leave"); app.net.room = null; typed = ""; app.room_changed()
	else: back.emit()
func tell_room() -> void: if online() and in_room() and app.net.hosts(): app.net.send("set", {"info": shown()})

# one further or one back
func turn(n: String, d: int) -> void:
	if guest(): return
	var l_ := MODES.size() - (1 if online() else 0)      # the playground is only for one computer
	match n:
		"Mode": g.mode = MODES[posmod(MODES.find(g.mode) + d, l_)]
		"Wins": g.wins = posmod(int(g.wins) - 1 + d, 9) + 1
		"Stage": var l := stages(g.mode); g.stage[g.mode] = l[posmod(l.find(g.stage[g.mode]) + d, l.size())]
	app.keep(); tell_room(); show_()

func stage() -> String:
	var l := stages(g.mode); var s: String = g.stage.get(g.mode, l[0]); return s if s in l else l[0]

func show_() -> void:
	if online() and app.net == null and app.page == "play": app.go_online(true)
	if not g.mode in MODES or online() and g.mode == "Playground": g.mode = "Puzzle"
	g.stage[g.mode] = stage(); var x := shown(); var s: String = x.stage; var fight: bool = x.mode == "Fight"; var asks := online() and not in_room()
	for k in 2: Look.paint(tabs[k], k == int(g.net))
	lobby.visible = asks; stage_frame.visible = not asks; go.visible = not asks; code.visible = online() and in_room()
	for n in rows: rows[n].bar.visible = not asks
	join.visible = not online() and (not app.touchy or app.two != null or not Input.get_connected_joypads().is_empty())
	join.text = "PLAYER 2: PRESS OPTIONS ON A CONTROLLER" if app.two == null else "PLAYER 2 IS IN     Y: OTHER LOOK     OPTIONS: LEAVE"
	if online():
		var ready: bool = app.net != null and app.net.on; make_.disabled = not ready; make_.modulate.a = 1.0 if ready else 0.55; back_.text = "LEAVE THE ROOM" if in_room() else "BACK"
		for i in 5: slots[i].text = typed[i] if i < typed.length() else ""
		note_.text = (word if word != "" else "" if ready else "Connecting").to_upper(); note_.position.y = 470.0 if asks else back_.position.y + 84.0
		if in_room():
			var r: Dictionary = app.net.room; code_.text = r.code; var n: int = r.people.size()
			go.text = "THEY ARE PLAYING. WAIT" if r.racing else "START" if app.net.hosts() and n > 1 else "WAITING FOR PLAYERS" if app.net.hosts() else "WAITING FOR THE HOST"; go.disabled = r.racing or not app.net.hosts() or n < 2
	else: go.text = "START"; go.disabled = false; back_.text = "BACK"; note_.text = ""
	go.add_theme_font_size_override("font_size", 54 if go.text == "START" else 36); go.modulate.a = 0.75 if go.disabled else 1.0
	go.add_theme_stylebox_override("disabled", Look.box(Look.BAR, 24.0, 10.0)); go.add_theme_color_override("font_disabled_color", Look.INK)
	rows.Mode.value.text = String(x.mode).to_upper(); rows.Wins.value.text = str(int(x.wins)) if fight else "ONLY IN FIGHT"; rows.Wins.bar.modulate.a = 1.0 if fight else 0.45
	for n in rows: for b in rows[n].bar.get_children(): if b is Button: b.disabled = guest() or n == "Wins" and not fight
	var info: Array = app.level_info(s); rows.Stage.value.text = String(info[1]).to_upper(); rows.Stage.value.add_theme_font_size_override("font_size", 42 if String(info[1]).length() < 16 else 34)
	var path := "res://art/level_%s.jpg" % s; pic.texture = load(path) if ResourceLoader.exists(path) else null
	name_.text = info[1]; about.text = ABOUT.Fight if fight else info[2]; best.text = "" if fight else app.best_text(s)

func begin() -> void:
	var s := stage()
	if s == "random": var l := stages("Fight"); s = l[randi_range(1, l.size() - 1)]
	if online():
		if in_room() and app.net.hosts(): app.net_go(s, g.mode, int(g.wins))
		return
	start.emit(s, int(g.wins) if g.mode == "Fight" else 0)
