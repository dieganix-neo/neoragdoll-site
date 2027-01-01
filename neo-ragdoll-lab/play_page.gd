# Play: one screen for everything. Local or online, the mode, how many wins, the stage with its picture beside it, and Start.
# Whoever plays stands on the right, in the meadow behind it (lineup.gd).
class_name PlayPage
extends Control
signal start(id: String, wins: int)
signal back

const MODES := ["Puzzle", "Fight", "Playground"]
const ABOUT := {"Puzzle": "Find the way to the star", "Fight": "Last one on the stage wins the round", "Playground": "Do whatever you like"}
const ONLINE := false         # not built yet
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

static func stages(m: String) -> Array:
	match m:
		"Fight": return ["random", "trucks", "roof", "ring"]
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
	var bk := Look.plain("Back", func(): back.emit(), 34, ROW_W); bk.name = "Back"; bk.position = Vector2(LEFT, y + 156); bk.size = Vector2(ROW_W, 74); bk.alignment = HORIZONTAL_ALIGNMENT_LEFT; box.add_child(bk)
	# the stage, right beside it
	var frame := Panel.new(); frame.add_theme_stylebox_override("panel", Look.box(Color(0.05, 0.055, 0.065, 0.92))); frame.position = Vector2(LEFT + ROW_W + 26, 0); frame.size = Vector2(576, 464); frame.mouse_filter = Control.MOUSE_FILTER_IGNORE; box.add_child(frame)
	pic.position = Vector2(8, 8); pic.size = Vector2(560, 350); pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED; pic.mouse_filter = Control.MOUSE_FILTER_IGNORE; frame.add_child(pic)
	name_.position = Vector2(24, 364); about.position = Vector2(24, 414); frame.add_child(name_); frame.add_child(about)
	best.anchor_left = 1.0; best.anchor_right = 1.0; best.offset_right = -24; best.offset_top = 374; best.grow_horizontal = Control.GROW_DIRECTION_BEGIN; frame.add_child(best)
	if not ONLINE: g.net = 0; tabs[1].text = "ONLINE: SOON"; tabs[1].disabled = true; tabs[1].modulate.a = 0.55; tabs[1].add_theme_color_override("font_disabled_color", Look.INK); tabs[1].add_theme_stylebox_override("disabled", Look.box(Look.BAR)); tabs[1].add_theme_font_size_override("font_size", 28)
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

func pick_net(k: int) -> void: g.net = k if ONLINE else 0; app.keep(); show_()

# one further or one back
func turn(n: String, d: int) -> void:
	match n:
		"Mode": g.mode = MODES[posmod(MODES.find(g.mode) + d, MODES.size())]
		"Wins": g.wins = posmod(int(g.wins) - 1 + d, 9) + 1
		"Stage": var l := stages(g.mode); g.stage[g.mode] = l[posmod(l.find(g.stage[g.mode]) + d, l.size())]
	app.keep(); show_()

func stage() -> String:
	var l := stages(g.mode); var s: String = g.stage.get(g.mode, l[0]); return s if s in l else l[0]

func show_() -> void:
	if not g.mode in MODES: g.mode = "Puzzle"
	g.stage[g.mode] = stage(); var s := stage(); var fight: bool = g.mode == "Fight"
	for k in 2: Look.paint(tabs[k], k == int(g.net))
	join.visible = not app.touchy or app.two != null or not Input.get_connected_joypads().is_empty(); join.text = "PLAYER 2: PRESS OPTIONS ON A CONTROLLER" if app.two == null else "PLAYER 2 IS IN     Y: OTHER LOOK     OPTIONS: LEAVE"
	rows.Mode.value.text = String(g.mode).to_upper(); rows.Wins.value.text = str(int(g.wins)) if fight else "ONLY IN FIGHT"; rows.Wins.bar.modulate.a = 1.0 if fight else 0.45
	for b in rows.Wins.bar.get_children(): if b is Button: b.disabled = not fight
	var info: Array = app.level_info(s); rows.Stage.value.text = String(info[1]).to_upper(); rows.Stage.value.add_theme_font_size_override("font_size", 42 if String(info[1]).length() < 16 else 34)
	var path := "res://art/level_%s.jpg" % s; pic.texture = load(path) if ResourceLoader.exists(path) else null
	name_.text = info[1]; about.text = ABOUT.Fight if fight else info[2]; best.text = "" if fight else app.best_text(s)

func begin() -> void:
	var s := stage()
	if s == "random": var l := stages("Fight"); s = l[randi_range(1, l.size() - 1)]
	start.emit(s, int(g.wins) if g.mode == "Fight" else 0)
