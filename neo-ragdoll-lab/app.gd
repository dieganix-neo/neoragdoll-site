# The game around the levels: meadow, menu, wardrobe, options, and the fall into a level.
# With words after `--` it starts the bare playground instead, for the scripted tests (dev/test.gd).
extends Node3D

const LEVELS := [["playground", "Playground", "Webs, guns, giga fighters and a wrecking ball"], ["oak", "The Sky Garden", "Find your way to the last door"], ["wind", "The Windworks", "Ride the wind, and make things fly"], ["moon", "Moon Base", "Switch gravity off and on"], ["light", "The Light Temple", "Turn the light to where it is needed"], ["snow", "Frostbite Peak", "Melt the ice, ride the snowboard"], ["echo", "The Echo", "Record yourself, and help yourself"], ["trucks", "Trucks", "Hold on, and mind the signs"], ["roof", "The Rooftop", "Throw them over the wall"], ["boxing", "The Boxing Ring", "Touch the floor and you are out"], ["subway", "The Subway", "Mind the trains"], ["ring", "The Wrecking Ring", "Mind the ball"], ["random", "Random", "A different one every time"]]
const CAP := 17.0             # metres a second he falls at most
var field: Field
var cat: RagCat
var lean := Lean.new()
var look := {}
var opt := {"sound": 1.0, "look": 1.0, "buttons": 1.0, "best": {}, "pad": {}, "game": {"net": 0, "mode": "Puzzle", "wins": 3, "stage": {}}}
var touchy := false
var sounds: LabSounds
var cam := Camera3D.new()
var main: Node3D
var ui: Control
var pages := {}
var page := ""
var mode := "menu"            # menu, fall, play
var fall_t := 0.0
var level := ""
var eye := Transform3D()
var goal_eye := Transform3D()
var goal_fov := 38.0
var spin := 0.0               # wardrobe: he turns with your finger
var spin_to := 0.0
var hatch: Node3D
var shade: ColorRect
var tester: Node
var warm: Warm
var gfx: Gfx
var gfx_label: Label
var line := Lineup.new()     # who plays, in a row in front of the camera
var nav := Nav.new()
var two: Variant = null       # player two: {"device": controller, "look": number of the ready-made look}
var cat2: RagCat
var p1 := 0                   # player one's controller, -1 when he plays with keyboard, mouse or fingers
var page_t := 9.0             # seconds on this page
var wins := 0                 # a fight to this many wins; 0 is no fight

func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	if not args.is_empty() and args[0] != "app":
		var m: Node3D = load("res://main.gd").new(); m.name = "Main"; add_child(m); return
	touchy = DisplayServer.is_touchscreen_available() and (OS.has_feature("web_ios") or OS.has_feature("web_android") or OS.has_feature("mobile")) or "touch" in args
	recall()
	gfx = Gfx.new(); gfx.app = self; add_child(gfx); gfx.begin(int(OS.get_environment("GRADE")) if OS.has_environment("GRADE") else 1 if "few" in args else 3 if args.size() > 1 and not gfx.web else -1)
	if Shapes.few: warm = Warm.new(); add_child(warm)
	sounds = LabSounds.new(); add_child(sounds)
	add_child(cam); cam.near = 0.05; cam.far = 600.0; cam.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	lean.name = "Lean"; add_child(lean); line.app = self; add_child(line)
	look = Outfit.load_saved(); build_ui(); to_menu()
	quality(); get_window().size_changed.connect(quality); gfx.note()
	if args.size() > 1: tester = load("res://dev/apptest.gd").new(); tester.app = self; add_child(tester)

# ---------------------------------------------------------------- what it remembers
func recall() -> void:
	var f := FileAccess.open("user://game.json", FileAccess.READ); var o: Variant = JSON.parse_string(f.get_as_text()) if f else null
	if o is Dictionary: opt.merge(o, true)
	if not opt.game.get("stage") is Dictionary: opt.game = {"net": 0, "mode": "Puzzle", "wins": 3, "stage": {}}
	AudioServer.set_bus_volume_db(0, linear_to_db(maxf(0.0001, opt.sound)))
func keep() -> void:
	var f := FileAccess.open("user://game.json", FileAccess.WRITE)
	if f: f.store_string(JSON.stringify(opt))

# how much is drawn: gfx.gd
func quality() -> void:
	gfx.apply()
	if gfx_label: gfx_label.text = gfx.say()

# ---------------------------------------------------------------- the meadow
func to_menu() -> void:
	mode = "menu"; Input.mouse_mode = Input.MOUSE_MODE_VISIBLE; Engine.time_scale = 1.0
	PhysicsServer3D.area_set_param(get_world_3d().space, PhysicsServer3D.AREA_PARAM_GRAVITY, RagCat.G)
	if main: main.queue_free(); main = null
	if field: field.queue_free()
	gfx.set_few(gfx.web or gfx.grade <= 1); field = Field.new(); add_child(field); quality()
	link = null; for n in mates: mates[n].queue_free()
	mates.clear()
	line.clear(); gone2(); new_cat(); goal_eye = place_eye("home"); eye = goal_eye; goal_fov = 38.0; cam.fov = 38.0; cam.global_transform = eye; cam.make_current(); spin = 0.0; spin_to = 0.0; page = "home"
	show_page("home")

func new_cat() -> void:
	if cat: cat.queue_free()
	lean.base = Field.HOME; cat = RagCat.new(); cat.model = look.who; add_child(cat); cat.setup(Vector3.ZERO, 0.0); cat.set_puppet(true); lean.cat = cat; cat.thud.connect(sounds.play)
	Outfit.wear(cat, look); cat.hold_pose(lean.place_at(), lean.pose())
	for n in cat.order: cat.bones[n].reset_physics_interpolation()

func dress(change: Dictionary) -> void:
	var who: String = look.who; look.merge(change, true); Outfit.save(look)
	if look.who != who: new_cat()
	else: Outfit.wear(cat, look)
	fill_wardrobe()

func place_eye(p: String) -> Transform3D:
	var tall := float(get_viewport().get_visible_rect().size.y) / maxf(1.0, get_viewport().get_visible_rect().size.x)
	var back := 1.0 + maxf(0.0, tall - 0.5625) * 0.9
	if p == "play":
		# from beside the oak the camera looks to the right, with the row four fifths of the way across the screen
		var n := maxi(1, line.folk.size()); var size := get_viewport().get_visible_rect().size; var d := 5.1 * (1.0 + 0.20 * (n - 1)) * back
		var from := Vector3(-0.69, 0, 0.72) * d + Vector3(0, 1.22, 0); var a := atan(0.60 * tan(deg_to_rad(19.0)) * size.x / size.y); var to := (Vector3(0, 1.10, 0) - from).rotated(Vector3.UP, a)
		return Transform3D(Basis(), from).looking_at(from + to)
	var e := [Vector3(3.0, 1.05, 4.0), Vector3(-0.95, 1.38, -1.35)]
	if p == "wear": e = [Vector3(0.75, 1.02, 2.05), Vector3(0.62, 0.80, -1.45)]
	return Transform3D(Basis(), Field.HOME + e[1] + (e[0] - e[1]) * back).looking_at(Field.HOME + e[1])

# ---------------------------------------------------------------- pages
func build_ui() -> void:
	var layer := CanvasLayer.new(); layer.layer = 5; add_child(layer)
	ui = Control.new(); ui.set_anchors_preset(Control.PRESET_FULL_RECT); ui.mouse_filter = Control.MOUSE_FILTER_IGNORE; layer.add_child(ui)
	shade = ColorRect.new(); shade.color = Color(0, 0, 0, 0); shade.set_anchors_preset(Control.PRESET_FULL_RECT); shade.mouse_filter = Control.MOUSE_FILTER_IGNORE; ui.add_child(shade)
	# --- home: three plain bars, left middle. The first is white until another one is pointed at.
	var home := new_page("home"); var v := VBoxContainer.new(); v.add_theme_constant_override("separation", 18); home.add_child(v); var bars := []
	v.set_anchors_and_offsets_preset(Control.PRESET_CENTER_LEFT, Control.PRESET_MODE_MINSIZE, 110); v.grow_vertical = Control.GROW_DIRECTION_BOTH
	for b in [["Play", "play"], ["Customise", "wear"], ["Options", "options"]]:
		var q := Look.plain(b[0], show_page.bind(b[1]), 56 if bars.is_empty() else 40, 540, bars.is_empty()); q.alignment = HORIZONTAL_ALIGNMENT_LEFT; q.custom_minimum_size.y = 104 if bars.is_empty() else 74; v.add_child(q); bars.append(q)
	for k in [1, 2]: bars[k].mouse_entered.connect(func(): Look.paint(bars[0], touchy)); bars[k].mouse_exited.connect(func(): Look.paint(bars[0], true))
	# --- play: everything on one screen
	var pp := PlayPage.new(); pp.app = self; new_page("play").add_child(pp); pp.build(); pp.start.connect(drop_into); pp.back.connect(func(): go_online(false); show_page("home")); play_ = pp
	# --- wardrobe
	var w := new_page("wear"); back_button(w)
	# --- options
	var o := new_page("options"); back_button(o); var p := panel(o, 620); p.add_child(Look.text("Options", 50))
	bar(p, "Sound", 0.0, 1.0, "sound", func(x): AudioServer.set_bus_volume_db(0, linear_to_db(maxf(0.0001, x))))
	bar(p, "Look speed", 0.2, 3.0, "look", func(_x): pass); bar(p, "Touch button size", 0.7, 1.4, "buttons", func(_x): pass)
	p.add_child(Look.plain("Move and resize the touch buttons", edit_pad, 27))
	gfx_label = choice(p, "Graphics", ["Auto", "Low", "Medium", "High"], opt.gfx, gfx.choose)
	if not OS.has_feature("web"): choice(p, "Window", ["Window", "Full screen"], 1 if get_window().mode == Window.MODE_FULLSCREEN else 0, func(i): get_window().mode = Window.MODE_FULLSCREEN if i else Window.MODE_WINDOWED); p.add_child(Look.plain("Quit the game", func(): get_tree().quit(), 24))
	pad = PadEdit.new(); pad.app = self; new_page("pad").add_child(pad); pad.build(); nav.app = self
	# --- the end of a level: words above, three bars below, him in between
	var e := new_page("end"); var big := Look.text("LEVEL CLEAR", 120, Color.WHITE, 800); big.name = "Big"; end_line(e, big, 0.0, 44); var sm := Look.text("", 46, Look.INK, 600); sm.name = "Small"; sm.add_theme_stylebox_override("normal", Look.box(Color.WHITE, 26, 4)); end_line(e, sm, 0.0, 204)
	big.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.55)); big.add_theme_constant_override("shadow_offset_x", 0); big.add_theme_constant_override("shadow_offset_y", 7); big.add_theme_constant_override("shadow_outline_size", 14)
	var bars_ := HBoxContainer.new(); bars_.name = "Bars"; bars_.add_theme_constant_override("separation", 16); end_line(e, bars_, 1.0, -150)
	for b in [["Next level", next_level, true], ["Play again", again, false], ["Main menu", back_to_menu, false]]: var q := Look.plain(b[0], b[1], 34, 300, b[2]); q.custom_minimum_size.y = 84; q.name = b[0].replace(" ", ""); bars_.add_child(q)
	ui.add_child(nav)

# centred on the page, so many dots from the top (0) or the bottom (1)
func end_line(to: Control, c: Control, edge: float, y: float) -> void:
	c.anchor_left = 0.5; c.anchor_right = 0.5; c.anchor_top = edge; c.anchor_bottom = edge; c.offset_top = y; c.offset_bottom = y; c.grow_horizontal = Control.GROW_DIRECTION_BOTH; c.resized.connect(func(): c.pivot_offset = c.size / 2); to.add_child(c)

func new_page(n: String) -> Control:
	var c := Control.new(); c.set_anchors_preset(Control.PRESET_FULL_RECT); c.mouse_filter = Control.MOUSE_FILTER_PASS; c.visible = false; ui.add_child(c); pages[n] = c; return c
func back_button(to: Control) -> void:
	var b := Look.plain("Back", func(): show_page("home"), 36, 220); b.alignment = HORIZONTAL_ALIGNMENT_LEFT; b.position = Vector2(48, 44); to.add_child(b)
func panel(to: Control, wide: float) -> VBoxContainer:
	var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", Look.box(Look.PANEL, 44, 34)); p.set_anchors_preset(Control.PRESET_CENTER); p.grow_horizontal = Control.GROW_DIRECTION_BOTH; p.grow_vertical = Control.GROW_DIRECTION_BOTH; p.custom_minimum_size.x = wide; to.add_child(p)
	var v := VBoxContainer.new(); v.add_theme_constant_override("separation", 20); p.add_child(v); return v
func bar(to: Control, t: String, lo: float, hi: float, key: String, f: Callable) -> void:
	var r := HBoxContainer.new(); to.add_child(r); var l := Look.text(t, 24); l.size_flags_horizontal = Control.SIZE_EXPAND_FILL; r.add_child(l); var n := Look.text("%d%%" % roundi(opt[key] * 100), 24, Color(Look.INK, 0.6)); r.add_child(n)
	var s := HSlider.new(); s.min_value = lo; s.max_value = hi; s.step = 0.05; s.value = opt[key]; s.custom_minimum_size.y = 40; s.focus_mode = Control.FOCUS_NONE; to.add_child(s)
	slider_look(s, Look.INK)
	s.value_changed.connect(func(x): opt[key] = x; n.text = "%d%%" % roundi(x * 100); f.call(x); keep())
static func slider_look(s: HSlider, c: Color) -> void:
	var line := Look.box(Color(c, 0.28), 0, 4); var full := Look.box(c, 0, 4); s.add_theme_stylebox_override("slider", line); s.add_theme_stylebox_override("grabber_area", full); s.add_theme_stylebox_override("grabber_area_highlight", full)
	var im := Image.create(26, 44, false, Image.FORMAT_RGBA8); im.fill(c); var knob := ImageTexture.create_from_image(im); s.add_theme_icon_override("grabber", knob); s.add_theme_icon_override("grabber_highlight", knob)
func choice(to: Control, t: String, names: Array, at: int, f: Callable) -> Label:
	var r := HBoxContainer.new(); r.add_theme_constant_override("separation", 10); to.add_child(r); var l := Look.text(t, 24); l.size_flags_horizontal = Control.SIZE_EXPAND_FILL; r.add_child(l); var all := []
	for i in names.size():
		var b := Look.plain(names[i], func(): pass, 22, 0, i == at); r.add_child(b); all.append(b)
		b.pressed.connect(func():
			for k in all.size(): Look.paint(all[k], k == i)
			f.call(i))
	return l

var play_: PlayPage

# ---------------------------------------------------------------- online: the line, and the others in the row
var net: Net
var link: Link                 # only while a level is played together
var mates := {}                # number -> RagCat standing in the row
func go_online(on: bool) -> void:
	if on:
		if two: two = null; gone2()
		if net == null:
			net = Net.new(); add_child(net); net.changed.connect(room_changed); net.started.connect(net_start); net.told.connect(func(x): play_.note(x))
		net.open(slim(look))
	elif net: net.close(); net.queue_free(); net = null; row_of_mates()
# only what differs from the plain one: the server takes 200 letters
static func slim(l: Dictionary) -> Dictionary:
	var d := {}
	for k in Outfit.PLAIN: if str(l[k]) != str(Outfit.PLAIN[k]): d[k] = l[k]
	return d
func room_changed() -> void:
	if net.on and play_.word.contains("onnection"): play_.word = ""
	if mode == "menu": row_of_mates(); play_.show_()
	elif link and net.on and net.room == null: to_room()
func row_of_mates() -> void:
	var l := {}
	if net and page == "play": for p in net.others(): if l.size() < Net.MOST - 1: l[int(p.id)] = p
	for n in mates.keys(): if not l.has(n): line.leave(mates[n]); mates[n].queue_free(); mates.erase(n)
	for n in l:
		if mates.has(n): continue
		var o := Link.dye(Outfit.clean(l[n].get("look", {})), net.people().map(func(p): return int(p.id)).find(n)); var c := RagCat.new(); c.model = o.who; c.npc = true; add_child(c); c.setup(Lineup.ROW * (3.4 + 0.8 * mates.size()), -1.9); Outfit.wear(c, o); c.thud.connect(sounds.play); line.add(c); mates[n] = c; sounds.play(cat.com, 0.6, "pop")
func net_start(m: Dictionary) -> void:
	var l: Array = m.get("racers", []).map(func(x): return int(x)); var i: Dictionary = m.info if m.get("info") is Dictionary else {}; var id := str(i.get("stage", ""))
	if not net.id in l or not (id in PlayPage.stages("Puzzle") or id in PlayPage.stages("Fight")) or id == "random": return
	l = l.slice(0, Net.MOST); if not net.id in l: return
	if mode != "menu": end_over(); to_menu(); await get_tree().process_frame; await get_tree().process_frame
	if page != "play": show_page("play")
	link = Link.new(); link.net = net; link.seats = l; drop_into(id, clampi(int(i.get("wins", 3)), 1, 9) if str(i.get("mode")) == "Fight" else 0)
# the host starts a level for everybody in the room
func net_go(stage: String, mode_: String, to_wins: int) -> void:
	if net.people().size() < 2: play_.note("Nobody else is in the room yet"); return
	net.send("end"); net.send("set", {"info": {"mode": mode_, "wins": to_wins, "stage": stage}}); net.send("go", {"wait": 1000})
func to_room() -> void: end_over(); to_menu(); show_page("play")
func leave_match() -> void:
	if link.boss(): net.say({"e": [["q"]]}); net.send("end")
	else: net.say({"e": [["l"]]})
	to_room()
func level_info(id: String) -> Array:
	for l in LEVELS: if l[0] == id: return l
	return LEVELS[0]

func show_page(n: String) -> void:
	var was := page; page = n; page_t = 0.0; shade.color = Look.DIM if n == "pad" else Color(0, 0, 0, 0)
	for k in pages: pages[k].visible = k == n
	if mode == "menu" and n == "play" and was != "play": walk_up()
	if mode == "menu" and n != "play" and was == "play" and n != "": line.clear(); away = 0.45
	if n in ["home", "wear", "play", "options"]: goal_eye = place_eye("home" if n == "options" else n)
	spin_to = 0.0
	if n == "wear": fill_wardrobe()
	if n == "options": quality()
	if n == "play": play_.show_()

# off the tree and round to the others; the camera turns to where he is going
var away := 0.0
func walk_up() -> void:
	away = 0.0
	if cat.puppet: cat.set_puppet(false); cat.place(Field.HOME + Vector3(0.25, 0, -0.75), 0.9)
	line.add(cat); p1 = nav.who if nav.on and nav.who >= 0 else -1
	if two: come_in(3.4)
	row_of_mates()
# player two walks in from the right; the row makes room by itself
func come_in(from: float) -> void:
	gone2(); cat2 = RagCat.new(); cat2.model = "doll"; cat2.npc = false; add_child(cat2); cat2.setup(Lineup.ROW * from, -1.9); Outfit.wear(cat2, look2()); cat2.thud.connect(sounds.play); line.add(cat2)
func look2() -> Dictionary: # a white body would look just like player one: his is blue then
	var l := Outfit.full(Outfit.PRESETS[int(two.look) % Outfit.PRESETS.size()][1]); if l.who != "neo" and int(l.colour) == 0: l.colour = 7
	return l
func gone2() -> void:
	if cat2 and is_instance_valid(cat2): line.leave(cat2); cat2.queue_free()
	cat2 = null
# Options on a controller that nobody plays with joins, once more leaves. Y changes the look.
func join(ev: InputEventJoypadButton) -> bool:
	if ev.button_index == JOY_BUTTON_START:
		if two and two.device == ev.device: two = null; gone2()
		elif two == null and ev.device != p1: two = {"device": ev.device, "look": int(opt.get("look2", 2))}; come_in(3.4); sounds.play(cat.com, 0.6, "pop")
		else: return false
	elif ev.button_index == JOY_BUTTON_Y and two and two.device == ev.device: two.look = (int(two.look) + 1) % Outfit.PRESETS.size(); opt.look2 = two.look; keep(); Outfit.wear(cat2, look2())
	else: return false
	play_.show_(); return true
# on the trapdoor at once: for a level that starts by itself
func stand_up() -> void:
	page = "play"; line.add(cat); cat.set_puppet(false)
	if two: come_in(1.0); cat2.place(line.place(1), Lineup.FACE)
	cat.place(line.place(0), Lineup.FACE); eye = place_eye("play"); goal_eye = eye

# the button editor, from Options or from the pause panel in a level
var pad: PadEdit
var from_play := false
func edit_pad() -> void: from_play = mode == "play"; show_page("pad"); pad.pick(pad.sel)
func leave_pad() -> void: keep(); show_page("" if from_play else "options")

func rode(seconds: float) -> void:
	if seconds > opt.best.get("trucks", 0.0): opt.best.trucks = seconds; keep()
func best_text(id: String) -> String:
	if id == "trucks" and opt.best.has(id): return "Longest ride " + TruckRoom.time(opt.best[id])
	return "Best time " + clock(opt.best[id]) if opt.best.has(id) else ""
static func clock(s: float) -> String: return "%d:%04.1f" % [int(s) / 60, fmod(s, 60.0)]

# ---------------------------------------------------------------- wardrobe
var tab := "Presets"
func fill_wardrobe() -> void:
	if page != "wear": return
	var w: Control = pages.wear; var old := w.get_node_or_null("Box"); var kept := 0
	if old:
		if old.has_meta("tab") and old.get_meta("tab") == tab: kept = old.get_meta("scroll").scroll_vertical
		old.name = "Old"; old.queue_free()
	var p := PanelContainer.new(); p.name = "Box"; p.add_theme_stylebox_override("panel", Look.box(Look.PANEL, 28, 26)); w.add_child(p)
	p.anchor_left = 1.0; p.anchor_right = 1.0; p.anchor_top = 0.0; p.anchor_bottom = 1.0; p.offset_left = -700; p.offset_right = -44; p.offset_top = 44; p.offset_bottom = -44
	var v := VBoxContainer.new(); v.add_theme_constant_override("separation", 18); p.add_child(v)
	var tabs := HBoxContainer.new(); tabs.add_theme_constant_override("separation", 6); v.add_child(tabs)
	for t in ["Presets", "Colour"] + Outfit.SLOTS:
		var b := Look.plain(t, func(): tab = t; fill_wardrobe(), 21, 0, t == tab); b.size_flags_horizontal = Control.SIZE_EXPAND_FILL; Look.paint(b, t == tab, 6, 12); tabs.add_child(b)
	var sc := ScrollContainer.new(); sc.size_flags_vertical = Control.SIZE_EXPAND_FILL; sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED; sc.scroll_deadzone = 12; v.add_child(sc); p.set_meta("tab", tab); p.set_meta("scroll", sc)
	var g := GridContainer.new(); g.columns = 3; g.size_flags_horizontal = Control.SIZE_EXPAND_FILL; g.add_theme_constant_override("h_separation", 12); g.add_theme_constant_override("v_separation", 12)
	if tab == "Presets":
		sc.add_child(g)
		for x in Outfit.PRESETS: tile(g, x[0], "preset_" + x[0], same(Outfit.full(x[1])), dress.bind(Outfit.full(x[1])))
	elif tab == "Colour":
		var c := VBoxContainer.new(); c.add_theme_constant_override("separation", 16); c.size_flags_horizontal = Control.SIZE_EXPAND_FILL; sc.add_child(c)
		c.add_child(Look.text("Who", 24)); var r := HBoxContainer.new(); r.add_theme_constant_override("separation", 12); c.add_child(r)
		for x in [["White guy", "doll"], ["Neo", "neo"]]: var b := Look.plain(x[0], dress.bind({"who": x[1]}), 24, 0, look.who == x[1]); b.size_flags_horizontal = Control.SIZE_EXPAND_FILL; r.add_child(b)
		if look.who == "doll": c.add_child(Look.text("Body", 24)); dots(c, "colour")
		c.add_child(Look.text("Clothes", 24)); dots(c, "accent")
	else:
		sc.add_child(g)
		for x in Outfit.PIECES[tab]: tile(g, x, tab + "_" + x, look[tab] == x, dress.bind({tab: x}))
		if tab == "Face" and look.who == "neo": v.add_child(Look.text("Neo keeps his own shades on.", 21, Color(Look.INK, 0.6)))
	if kept > 0: await get_tree().process_frame; if is_instance_valid(sc): sc.scroll_vertical = kept

func same(o: Dictionary) -> bool:
	for k in Outfit.PLAIN: if str(o[k]) != str(look[k]) and not (k == "accent" and o.hash() == Outfit.full({}).hash()): return false
	return true

func tile(g: Control, t: String, pic: String, sel: bool, f: Callable) -> void:
	var b := Button.new(); b.focus_mode = Control.FOCUS_NONE; b.custom_minimum_size = Vector2(0, 214); b.size_flags_horizontal = Control.SIZE_EXPAND_FILL; b.pressed.connect(f); b.mouse_filter = Control.MOUSE_FILTER_PASS; g.add_child(b)
	for s in ["normal", "hover", "pressed"]:
		var x := Look.box(Color(1, 1, 1, 0.30 if s == "normal" else 0.55))
		if sel: x.bg_color = Color.WHITE; x.set_border_width_all(6); x.border_color = Color.BLACK
		b.add_theme_stylebox_override(s, x)
	var path := "res://art/wear/%s.png" % pic.replace(" ", "_")
	if ResourceLoader.exists(path): var i := TextureRect.new(); i.texture = load(path); i.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; i.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED; i.set_anchors_preset(Control.PRESET_FULL_RECT); i.offset_bottom = -42; i.offset_top = 6; i.mouse_filter = Control.MOUSE_FILTER_IGNORE; b.add_child(i)
	var l := Look.text(t, 21); l.set_anchors_preset(Control.PRESET_BOTTOM_WIDE); l.offset_top = -42; l.offset_bottom = -10; l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; b.add_child(l)

func dots(to: Control, key: String) -> void:
	var g := GridContainer.new(); g.columns = 5; g.add_theme_constant_override("h_separation", 22); g.add_theme_constant_override("v_separation", 16); to.add_child(g)
	for i in Outfit.COLOURS.size():
		var b := Button.new(); b.custom_minimum_size = Vector2(88, 88); b.focus_mode = Control.FOCUS_NONE; b.pressed.connect(dress.bind({key: i})); g.add_child(b)
		for s in ["normal", "hover", "pressed"]: var x := Look.box(Outfit.COLOURS[i]); x.set_border_width_all(6 if int(look[key]) == i else 2); x.border_color = Look.INK if int(look[key]) == i else Color(Look.INK, 0.18); b.add_theme_stylebox_override(s, x)

# whichever he uses last decides: fingers bring up the touch buttons, a key or a mouse puts them away
func _input(ev: InputEvent) -> void:
	if ev is InputEventJoypadButton and ev.pressed and mode == "menu" and page == "play" and net == null and join(ev): get_viewport().set_input_as_handled(); return
	var was := touchy
	if ev is InputEventScreenTouch: touchy = true
	elif ev is InputEventKey or ev is InputEventMouseButton and ev.device != InputEvent.DEVICE_ID_EMULATION: touchy = false
	if was != touchy and main and main.hud: main.hud.keys_help(not touchy)

func _unhandled_input(ev: InputEvent) -> void:
	if mode != "menu": return
	if ev is InputEventMouseMotion:
		var s := get_viewport().get_visible_rect().size; lean.look = Vector2((ev.position.x / s.x - 0.62) * 2.0, (0.45 - ev.position.y / s.y) * 2.0).limit_length(1.0)
		if page == "wear" and ev.button_mask & MOUSE_BUTTON_MASK_LEFT: spin_to += ev.relative.x * 0.008
	elif ev is InputEventKey and ev.pressed and ev.physical_keycode == KEY_ESCAPE and page != "home": show_page("home")

# ---------------------------------------------------------------- the fall
func again(told := false) -> void:
	if told and page != "end": return
	if link and not told:
		if not link.boss(): return
		net.say({"e": [["a"]]})
	# from the end of a level: straight to the start of the same one
	end_over(); show_page(""); main.reset(); main.live = true; main.hud.visible = true; if not touchy: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func back_to_menu() -> void:
	if link: leave_match(); return
	end_over(); to_menu()

func next_level() -> void:
	# through the meadow and its trapdoor again
	var n: String = NEXT.get(level, "")
	if link:
		if net.hosts(): net_go(n, "Puzzle", 0)
		return
	back_to_menu()
	if n != "": await get_tree().process_frame; await get_tree().process_frame; drop_into(n)

const NEXT := {"oak": "wind", "wind": "moon", "moon": "light", "light": "snow", "snow": "echo"}
var finish: Finish
var end_t := 0.0
var end_time := 0.0
var end_better := false
func end_over() -> void:
	if finish: finish.stop(); finish.queue_free(); finish = null

func won(seconds: float) -> void:
	var first: bool = not opt.best.has(level); end_better = first or seconds < opt.best[level]
	if end_better: opt.best[level] = seconds; keep()
	main.live = false; main.calm(); main.hud.visible = false; cat.wish = Vector3.ZERO; Input.mouse_mode = Input.MOUSE_MODE_VISIBLE; end_time = seconds; end_t = 0.0; show_page("end")
	pages.end.get_node("Bars/Nextlevel").visible = NEXT.has(level) and (link == null or net.hosts()); guest_bars(); Look.paint(pages.end.get_node("Bars/Playagain"), not NEXT.has(level)); finish = Finish.new(); add_child(finish); finish.start(self); end_look()

# the end of a fight: who won, and how often everybody did
func fight_over(who: String, score: Array, mine: bool) -> void:
	main.live = false; main.calm(); main.hud.visible = false; cat.wish = Vector3.ZERO; Input.mouse_mode = Input.MOUSE_MODE_VISIBLE; end_t = 0.0; show_page("end")
	fight_word = "YOU WIN" if who == "You" else who.to_upper() + " WINS"; score.sort_custom(func(a, b): return a[1] > b[1]); fight_line = "     ".join(score.map(func(x): return "%s %d" % [String(x[0]).to_upper(), x[1]]))
	pages.end.get_node("Bars/Nextlevel").visible = false; guest_bars(); Look.paint(pages.end.get_node("Bars/Playagain"), true); finish = Finish.new(); add_child(finish); finish.start(self, mine); end_look()
func guest_bars() -> void: # online only the host goes on
	pages.end.get_node("Bars/Playagain").visible = link == null or link.boss(); (pages.end.get_node("Bars/Mainmenu") as Button).text = "MAIN MENU" if link == null else "BACK TO THE ROOM"
var fight_word := ""
var fight_line := ""

# the words fall in from close by, the time counts up, the bars come last
func end_look() -> void:
	var p: Control = pages.end; var big: Label = p.get_node("Big"); var sm: Label = p.get_node("Small"); var bars: Control = p.get_node("Bars"); var t := finish.t if finish else 9.0
	var k := clampf((t - 0.75) / 0.2, 0.0, 1.0); big.modulate.a = k; big.scale = Vector2.ONE * (lerpf(3.2, 1.0, k * k) if k < 1.0 else 1.0 + 0.07 * exp(-(t - 0.95) * 7.0) * cos((t - 0.95) * 26.0)); big.rotation = 0.10 * (1.0 - k)
	var n := clampf((t - 1.0) / 0.45, 0.0, 1.0); sm.visible = n > 0.0; var old: float = opt.best.get(level, end_time)
	big.text = fight_word if wins > 0 else "LEVEL CLEAR"
	sm.text = fight_line if wins > 0 else clock(end_time * n) + ("" if n < 1.0 else "   NEW BEST" if end_better else "   BEST " + clock(old)); var hit := exp(-maxf(0.0, t - 1.45) * 9.0) if t > 1.45 else 0.0; sm.scale = Vector2.ONE * (1.0 + 0.35 * hit)
	var b := smoothstep(1.9, 2.25, t); bars.modulate.a = b; bars.offset_top = -150.0 + 90.0 * (1.0 - b); bars.offset_bottom = bars.offset_top; bars.visible = b > 0.0
	shade.color = Color(1, 1, 1, 0.55 * exp(-t * 7.0))

# where the shaft ends above the level, when it is not the usual place
const HOLE := {"playground": Vector3(0, 15.0, 3), "roof": Vector3(0.4, 13.0, 0.6), "boxing": Vector3(0, 13.0, 1.2), "subway": Vector3(1.6, 13.0, 0.8)}
func drop_into(id: String, to_wins := 0) -> void:
	if mode != "menu": return
	if not line.there(cat) or cat2 and not line.there(cat2): stand_up()
	mode = "fall"; level = id; wins = to_wins; fall_t = 0.0; show_page(""); spin_to = 0.0; line.clear(); row_of_mates()
	# the level goes at the origin; the meadow moves so that its shaft ends right above the landing place
	main = load("res://main.gd").new(); main.app = self; main.level = id; main.wins = to_wins; main.link = link; add_child(main)
	field.reveal(); cam.global_transform = eye
	var up: Vector3 = HOLE.get(id, Vector3(0, 13.0, 3)) + Vector3.UP * Field.DEEP
	main.visible = false
	field.position = up; shift(up)
	eye.origin += up; goal_eye = eye; cam.global_transform = eye
	main.set_up()

func us() -> Array: return [cat, cat2] if cat2 else [cat]
func shift(by: Vector3) -> void:
	for c: RagCat in us():
		for b in c.bones.values() + [c.motor]: b.global_position += by; b.reset_physics_interpolation()
		c.ground_y += by.y; c.com += by
		for w in c.worn: if w is Cape: w.shift(by)

func bump(on: bool) -> void:
	for c: RagCat in us(): for n in c.order: c.bones[n].linear_velocity += Vector3(0, 0, 0.9) if on else Vector3.ZERO

var let_go := false
var out := false
var down_t := 0.0
func _physics_process(dt: float) -> void:
	if mode != "fall": return
	fall_t += dt; var up := field.position if is_instance_valid(field) and field else Vector3.ZERO
	var mid := Vector3(up.x, 0, up.z)
	if fall_t < 0.55: let_go = false; out = false; down_t = 0.0; return
	if not let_go:
		let_go = true; for c: RagCat in us(): c.tumble()
		bump(true); cat.com = cat.motor.global_position; sounds.play(cat.com, 1.0, "swing"); sounds.play(cat.com, 0.8, "grab"); return
	if not out:
		field.swing(minf(1.0, pow((fall_t - 0.55) / 0.34, 1.6)))
		for c: RagCat in us(): for b in c.bones.values() + [c.motor]:
			# air under him, and a nudge back to the middle of the shaft
			b.linear_velocity.y = maxf(b.linear_velocity.y, -CAP); var off: Vector3 = b.global_position - mid - side_of(c); off.y = 0; b.apply_central_force(-off * b.mass * 5.0 - Vector3(b.linear_velocity.x, 0, b.linear_velocity.z) * b.mass * 0.8)
		for c: RagCat in us(): c.bones.Chest.apply_torque(Vector3(1.0, 0.25, 0.3) * (14.0 if c.bones.Chest.angular_velocity.length() < 2.6 else 0.0))
		# the level isn't there yet: the shaft just goes on
		if field.top.visible and cat.com.y < up.y - 7.0 and cam.global_position.y < up.y - 1.0: field.top.visible = false
		if cat.com.y < up.y - Field.DEEP + 11.0 and main.ready_: main.visible = true
		if not main.ready_ and cat.com.y - (up.y - Field.DEEP) < 16.0: lift(Field.PERIOD)
		elif cat.com.y < up.y - Field.DEEP - 0.6: leave()
	elif cat.com.y < 2.2 and cat.vel.length() < 2.5 or down_t > 0.0:
		down_t += dt
		for c: RagCat in us(): if c.tumbling and down_t > 0.25: c.tumbling = false; c.down_for = 0.2; c.shock = 0.0
		if cat.state == RagCat.STAND and down_t > 0.5 or down_t > 4.0: land()

# two come down next to each other, player one on the left
func side_of(c: RagCat) -> Vector3:
	if link: return Vector3(0.75 * (link.seats.find(net.id) - (link.seats.size() - 1) / 2.0), 0, 0)
	return Vector3.ZERO if cat2 == null else Vector3(0.55 if c == cat2 else -0.55, 0, 0)

func lift(by: float) -> void:
	shift(Vector3.UP * by); eye.origin.y += by; cam.global_position.y += by

# out of the shaft into the level: the meadow is gone, only a hole in the sky is left, and it closes
func leave() -> void:
	eye.origin.y = minf(eye.origin.y, field.position.y - Field.DEEP - 0.4)
	out = true; var at := field.position + Vector3.DOWN * Field.DEEP; field.queue_free(); field = null; main.visible = true; main.light(); quality()
	hatch = Node3D.new(); add_child(hatch); hatch.position = at; var h := Field.HALF
	for s in 4: Shapes.put(hatch, Shapes.box(h * 2 + 0.6, 0.5, 0.3), Shapes.flat(Field.SOIL), Basis(Vector3.UP, s * PI / 2) * Vector3(0, 0.25, h + 0.15), Vector3(0, s * 90, 0))
	Shapes.put(hatch, Shapes.box(h * 2 + 0.7, 0.10, h * 2 + 0.7), Shapes.flat(Color(0.33, 0.55, 0.22)), Vector3(0, 0.55, 0)); Shapes.put(hatch, Shapes.box(h * 2, 0.02, h * 2, 0.0), Shapes.flat(Color(0.05, 0.035, 0.03)), Vector3(0, 0.46, 0))
	var t := hatch.create_tween(); t.tween_interval(1.4); t.tween_property(hatch, "scale", Vector3.ONE * 0.001, 0.45).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_BACK); t.tween_callback(hatch.queue_free)

func land() -> void:
	mode = "play"; cat.tumbling = false; if cat2: cat2.tumbling = false
	cat.facing = PI if absf(wrapf(cat.facing - PI, -PI, PI)) < 9.0 else cat.facing; main.take_over(cam.global_transform)

func _process(dt: float) -> void:
	if finish: end_look()
	if mode == "play" or cam == null or field == null and mode == "menu" or cat == null: return
	if mode == "menu":
		page_t += dt
		if away > 0.0:
			# back to the tree, once the camera no longer sees him
			away -= dt
			if away <= 0.0: new_cat()
		if page == "play": goal_eye = place_eye("play")
		eye = eye.interpolate_with(goal_eye, 1 - exp(-dt * 3.2 * smoothstep(-0.05, 0.5, page_t))); cam.global_transform = eye; cam.fov = lerpf(cam.fov, goal_fov, 1 - exp(-dt * 4)); spin = lerpf(spin, spin_to, 1 - exp(-dt * 8)); lean.spin = spin
		return
	# falling: from the meadow to right above him, looking down past him
	var c: Vector3 = cat.bones.Chest.get_global_transform_interpolated().origin
	var k := 1 - exp(-dt * (2.0 + 6.0 * clampf(fall_t - 0.7, 0.0, 1.0)))
	if fall_t < 0.75: eye = eye.interpolate_with(eye.looking_at(c), 1 - exp(-dt * 5)); cam.global_transform = eye; return
	var want: Transform3D
	if not out: want = Transform3D(Basis(), Vector3(0.55, c.y + 3.0, 3.0 + 0.95)); want = want.looking_at(c + Vector3(0, -1.2, 0), Vector3.FORWARD)
	else: want = Transform3D(Basis(), Vector3(0.0, maxf(c.y + 1.2, 1.7), 3.0 + 4.6)); want = want.looking_at(c + Vector3.UP * 0.2)
	if fall_t < 1.6 or out: eye = eye.interpolate_with(want, k if not out else 1 - exp(-dt * 4.5))
	else: eye = want if eye.origin.distance_to(want.origin) < 0.5 else eye.interpolate_with(want, 1 - exp(-dt * 16))
	cam.global_transform = eye; cam.fov = lerpf(cam.fov, 78.0 if not out else 65.0, 1 - exp(-dt * 3))
