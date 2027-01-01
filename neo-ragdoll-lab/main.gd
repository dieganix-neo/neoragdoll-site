extends Node3D
var room: LabRoom
var cat: RagCat
var cam := Camera3D.new()
var yaw := PI; var pitch := -0.18; var dist := 3.4; var want_dist := 3.4
var focus := Vector3(0, 0.9, 3)
var hud: LabHud
var sounds: LabSounds
var played := true
var app: Node                 # the game around it (app.gd); null when the tests run this scene alone
var level := "playground"
var live := true              # false while he is still in the menu or falling
var ready_ := false
var from_cam := Transform3D() # the last picture of the fall; the camera glides from there to its own place
var glide := 0.0
var heading := Vector3.FORWARD
var stiff := Vector2.ZERO     # where the chasing camera looks right now: yaw, pitch
var touch: TouchPad
var loose_mouse := false      # a browser that won't catch the mouse (iPad): just use its movement
var click_t := -1.0
var test: Node
var others: Array[Fighter] = []
var seat: Seat                # player two; null when he plays alone
var mine := 0                 # the controller of player one; -1: only keyboard, mouse and fingers
var link: Link                # played with other computers (link.gd)
var wins := 0                 # Fight: first to this many rounds
var fight: Fight              # null in every other mode
var rigs := 0                 # 0 cat, 1 both in place, 2 side by side
var slow := false
var thrifty: bool: get = frugal
func frugal() -> bool: return Shapes.few

func players() -> Array:
	if link: return [cat] + link.cats()
	return [cat] if seat == null or not is_instance_valid(seat.cat) else [cat, seat.cat]
func closest(at: Vector3) -> RagCat:
	if link: var l := players(); l.sort_custom(func(a, b): return a.com.distance_squared_to(at) < b.com.distance_squared_to(at)); return l[0]
	return cat if seat == null or cat.com.distance_squared_to(at) <= seat.cat.com.distance_squared_to(at) else seat.cat
func ax(a: int) -> float: return Input.get_joy_axis(mine, a) if mine >= 0 else 0.0
func btn(b: int) -> bool: return mine >= 0 and Input.is_joy_button_pressed(mine, b)

func _ready() -> void:
	if app: return
	var args := OS.get_cmdline_user_args()
	played = args.is_empty()
	if OS.get_name() == "macOS": fit(); get_window().size_changed.connect(fit)
	room = LabRoom.new(); add_child(room); light()
	var who := "doll"
	for a in args: if a.begins_with("who="): who = a.substr(4)
	spawn(who, Vector3(0, 0, 3), PI)
	crowd()
	add_child(cam); cam.fov = 65; cam.near = 0.05; cam.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	sounds = LabSounds.new(); add_child(sounds); cat.thud.connect(sounds.play)
	for f in others: f.cat.thud.connect(sounds.play)
	hud = LabHud.new(); add_child(hud); hud.main = self; hud.build()
	hud.say("Turn around for the sparring mat"); hud.tip_t = 5.0
	if played: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	else:
		test = load("res://dev/test.gd").new(); test.main = self; add_child(test)

func spawn(who: String, at: Vector3, face: float) -> void:
	var old := cat
	cat = RagCat.new(); cat.model = who; (app if app else self).add_child(cat); cat.setup(at, face)
	if app: cat.swing_push = 6.0 if level in PUZZLES else 3.0; app.cat = cat; app.look.who = who; Outfit.wear(cat, app.look)
	if sounds: cat.thud.connect(sounds.play)
	if old:
		cat.muscle = old.muscle; cat.balance = old.balance; cat.punch_power = old.punch_power
		for h in old.hands.values():
			if h.mode == "hold": old.drop(h)
			if h.gun: var g: Gun = h.gun; g.let_go(); g.take(cat, cat.hands[h.side])
		old.queue_free()

const PUZZLES := ["oak", "wind", "moon", "light", "snow", "echo"]
const RING := Vector3(-5.5, 0, 14.5)
const PAINT := {"red": Color(0.90, 0.26, 0.24), "orange": Color(0.97, 0.50, 0.12), "blue": Color(0.30, 0.55, 0.92), "green": Color(0.36, 0.74, 0.44), "target": Color(0.36, 0.62, 0.86), "fighter": Color(0.98, 0.62, 0.20), "bully": Color(0.90, 0.26, 0.24)}
const GIGA := 3.0             # times the size of everybody else
# the same room inside the game: built in small bites, so the fall stays smooth
func set_up() -> void:
	live = false; cat = app.cat; sounds = app.sounds; cat.swing_push = 6.0 if level in PUZZLES else 3.0
	room = {"oak": OakRoom, "wind": WindRoom, "moon": MoonRoom, "light": LightRoom, "snow": SnowRoom, "echo": EchoRoom, "trucks": TruckRoom, "roof": RoofRoom, "ring": RingRoom, "boxing": BoxRoom, "subway": SubwayRoom}.get(level, LabRoom).new(); room.gently = true; room.game = self; add_child(room); 
	if wins == 0: room.ridden.connect(app.rode)
	room.noise.connect(sounds.play); room.hint.connect(func(x): hud.say(x, 5.0)); room.won.connect(app.won)
	await room.breathe(); await room.build()
	await room.pack()
	if level == "playground": await crowd()
	if link: link.main = self; add_child(link); await link.make(Vector3(0, -40, 0))
	if app.two and link == null: seat = Seat.new(); seat.main = self; seat.cat = app.cat2; seat.device = app.two.device; mine = app.p1; add_child(seat); if seat.device == mine: mine = -1
	if wins > 0: fight = Fight.new(); fight.main = self; add_child(fight); await fight.fill()
	elif level == "trucks":
		for e in [["fighter", Vector3(0, 0, -1.6), 0.0], ["bully", Vector3(4.6, 0, 3.2), PI], ["fighter", Vector3(4.6, 0, -0.6), PI]]: add_other(e[0], e[1], e[2]); await room.breathe()
	add_child(cam); cam.fov = 65; cam.near = 0.05; cam.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	hud = LabHud.new(); add_child(hud); hud.main = self; hud.build(); hud.visible = false
	touch = TouchPad.new(); touch.main = self; hud.add_child(touch); hud.move_child(touch, 1)
	if fight: fight.show_(hud)
	if seat: seat.build()
	if link: link.begin()
	ready_ = true

# he is on his feet: over to the player
func take_over(view: Transform3D) -> void:
	live = true; from_cam = view; glide = 1.0; hud.visible = true; yaw = 0.0; pitch = -0.34 if room.chase else -0.18
	focus = cat.bones.Chest.global_position + Vector3.UP * 0.32; cam.make_current()
	if not app.touchy: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	if seat: seat.begin()
	if link: link.land()
	if fight: fight.begin(); return
	hud.say(room.hints[0] if level in PUZZLES else "Jump to the other truck when a sign comes" if level == "trucks" else "Turn around for the sparring mat", 5.0)

func crowd() -> void:
	for e in [["target", -3.0, -2.2], ["target", -3.0, 0.4], ["fighter", 0.0, 2.0], ["fighter", 2.6, 0.6], ["bully", -1.4, 3.2]]:
		add_other(e[0], RING + Vector3(e[1], 0, e[2]), PI)
		await room.breathe()
	add_other("target", Vector3(-13.0, 0, 13.0), PI, GIGA); await room.breathe(); add_other("fighter", Vector3(-17.0, 0, 15.0), PI, GIGA)

func add_other(kind: String, at: Vector3, face: float, size := 1.0) -> Fighter:
	var c := RagCat.new(); c.npc = true; c.size = size; c.tint = PAINT[kind]; add_child(c); c.setup(at, face); c.punch_power = 0.8
	var f := Fighter.new(); f.cat = c; f.main = self; f.kind = kind; f.home = at; f.home_yaw = face; c.add_child(f); f.setup()
	others.append(f)
	if sounds: c.thud.connect(sounds.play)
	return f

# a gun goes into the right hand; the same key again puts it back on the rack
func arm(kind: String, cat: RagCat = self.cat) -> void:
	var g: Gun = room.guns[kind]
	if cat.state != RagCat.STAND: return
	if g.holder == cat: g.go_home(); return
	if cat.hands.R.gun: cat.hands.R.gun.go_home()
	g.take(cat, cat.hands.R)
	hud.say({"pistol": "Pistol", "shotgun": "Shotgun", "rocket": "Rocket launcher"}[kind] + ": right click to fire")

func disarm() -> void:
	for h in cat.hands.values(): if h.gun: h.gun.let_go()

var deaths := 0
func fell(f: Fighter) -> void:
	deaths += 1; hud.say(("Giga " if f.cat.size > 1.5 else "") + {"target": "Blue", "fighter": "Yellow", "bully": "Red"}[f.kind] + " fell out of the map")

const MOST := 10
func more(size := 1.0) -> void:
	if others.size() >= MOST: hud.say("That's the most the room can take"); return
	var at := cat.motor.global_position + Basis(Vector3.UP, yaw) * Vector3(0, 0, -3.0 * size)
	at = Vector3(clampf(at.x, -20.5, 20.5), 0, clampf(at.z, -20.5, 20.5))
	# find clear floor from above
	var hit := get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(at + Vector3.UP * 4.0, at + Vector3.DOWN, 1))
	if not hit.is_empty(): at.y = hit.position.y + 0.02
	add_other("fighter", at, yaw, size).angry = true
	hud.say("Another fighter" if size < 1.5 else "A giga fighter")

func fewer() -> void:
	if others.is_empty(): return
	var f: Fighter = others.pop_back()
	for h in cat.hands.values(): if h.mode == "hold" and h.body in f.cat.bones.values(): cat.drop(h)
	f.cat.queue_free()

func swap() -> void:
	var who := "neo" if cat.model == "doll" else "doll"
	spawn(who, cat.motor.global_position + Vector3.DOWN * (cat.R - 0.02), cat.facing)
	hud.say("Neo" if who == "neo" else "White character")

func light() -> void:
	# in a browser the sky's light would paint every shadow blue
	var soft := room != null and (room.soft or RenderingServer.get_current_rendering_method() == "gl_compatibility")
	var env := WorldEnvironment.new(); var e := Environment.new()
	var sky := Sky.new(); var sm := ProceduralSkyMaterial.new()
	var paint: Array = room.sky if room else LabRoom.new().sky
	sm.sky_top_color = paint[0]; sm.sky_horizon_color = paint[1]
	sm.ground_bottom_color = paint[2]; sm.ground_horizon_color = paint[1]; sm.sun_angle_max = 1.0
	sky.sky_material = sm; e.sky = sky; e.background_mode = Environment.BG_SKY
	e.ambient_light_source = Environment.AMBIENT_SOURCE_SKY; e.ambient_light_energy = 0.6
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC; e.tonemap_white = 1.4
	if soft: e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color(0.72, 0.80, 0.92); e.ambient_light_energy = 0.55; e.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	e.ssao_enabled = true; e.ssao_radius = 0.6; e.ssao_intensity = 1.6
	env.environment = e; env.add_to_group("air"); add_child(env)
	var s := DirectionalLight3D.new(); s.rotation_degrees = Vector3(-52, 38, 0); s.light_energy = 0.80 if soft else 0.95; s.light_color = Color(1, 0.96, 0.9)
	s.shadow_enabled = true; s.directional_shadow_max_distance = 45; Warm.shade(s, 24.0); s.add_to_group("sun"); s.shadow_blur = 1.4; s.light_angular_distance = 0.6
	if room: room.light_up(e, s)
	add_child(s)

const HOLD := {KEY_M: "want_kick", KEY_V: "want_kick", KEY_CTRL: "want_duck", KEY_C: "want_duck", KEY_F: "want_lift", KEY_Z: "want_sit"}
const PADS := {JOY_BUTTON_X: "want_kick", JOY_BUTTON_B: "want_duck", JOY_BUTTON_Y: "want_lift"}
func look() -> Vector3:
	return Basis.from_euler(Vector3(pitch, yaw, 0)) * Vector3.FORWARD

func _unhandled_input(ev: InputEvent) -> void:
	if not played or not live or ev.device == InputEvent.DEVICE_ID_EMULATION: return
	var caught := Input.mouse_mode == Input.MOUSE_MODE_CAPTURED or loose_mouse and not hud.panel.visible
	if ev is InputEventMouseMotion and caught:
		yaw = wrapf(yaw - ev.relative.x * 0.0024 * hud.sens, -PI, PI); pitch = clampf(pitch - ev.relative.y * 0.0024 * hud.sens, -1.40, 1.35)
	elif ev is InputEventMouseButton:
		if not caught:
			if ev.pressed and not hud.panel.visible: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED; click_t = 0.6
			return
		match ev.button_index:
			MOUSE_BUTTON_LEFT: cat.want_hand.L = ev.pressed      # punch, or hold to reach and grab; with a gun: fire
			MOUSE_BUTTON_RIGHT: cat.want_hand.R = ev.pressed
			MOUSE_BUTTON_WHEEL_UP: if ev.pressed: wheel(maxf(ev.factor, 0.1) if ev.factor > 0.0 else 1.0)
			MOUSE_BUTTON_WHEEL_DOWN: if ev.pressed: wheel(-maxf(ev.factor, 0.1) if ev.factor > 0.0 else -1.0)
	# two fingers or a pinch on a trackpad: camera distance
	elif ev is InputEventPanGesture and on_web(): wheel(-ev.delta.y * 0.25)
	elif ev is InputEventPanGesture: want_dist = clampf(want_dist * (1.0 + ev.delta.y * 0.02), 1.6, 9.0)
	elif ev is InputEventMagnifyGesture: want_dist = clampf(want_dist / maxf(ev.factor, 0.5), 1.6, 9.0)
	# Q and E: a web from that hand, as long as the key is down
	elif ev is InputEventKey and ev.physical_keycode in [KEY_Q, KEY_E] and not ev.echo:
		if not (ev.pressed and (ev.meta_pressed or hud.panel.visible)): web("L" if ev.physical_keycode == KEY_Q else "R", ev.pressed)
	# kick, headbutt and duck, lift, sit: as long as the key is down (moves.gd)
	elif ev is InputEventKey and ev.physical_keycode in HOLD and not ev.echo:
		if not (ev.pressed and (ev.meta_pressed or hud.panel.visible)): cat.set(HOLD[ev.physical_keycode], ev.pressed)
	elif ev is InputEventKey and ev.pressed and not ev.echo and ev.meta_pressed:
		# Command shortcuts belong to the Mac, not to the game
		if ev.physical_keycode == KEY_F: full_screen()
	elif ev is InputEventKey and ev.pressed and not ev.echo:
		if level != "playground" and ev.physical_keycode in [KEY_N, KEY_H, KEY_B, KEY_1, KEY_2, KEY_3, KEY_X, KEY_T]: return
		match ev.physical_keycode:
			KEY_SPACE: if fight == null or not fight.skip(): cat.jump()
			KEY_P: swap()
			KEY_N: more()
			KEY_H: more(GIGA)
			KEY_1: arm("pistol")
			KEY_2: arm("shotgun")
			KEY_3: arm("rocket")
			KEY_X: disarm()
			KEY_B: fewer()
			KEY_T: rigs = (rigs + 1) % 3; hud.say(["Just the ragdoll", "Animation rig shown inside the ragdoll", "Animation rig shown beside the ragdoll"][rigs])
			KEY_R: reset()
			KEY_K: cat.knock_out()
			KEY_G: set_slow(not slow)
			KEY_TAB: hud.toggle()
			KEY_F11: full_screen()
			KEY_ESCAPE: hud.toggle()
	elif ev is InputEventJoypadButton and ev.button_index == JOY_BUTTON_START:
		if ev.pressed: hud.toggle()
	elif ev is InputEventJoypadButton and seat and ev.device == seat.device: seat.button(ev)
	elif ev is InputEventJoypadButton and ev.device != mine: pass
	elif ev is InputEventJoypadButton and PADS.has(ev.button_index):
		if not hud.panel.visible or not ev.pressed: cat.set(PADS[ev.button_index], ev.pressed)
	elif ev is InputEventJoypadButton and ev.button_index == JOY_BUTTON_DPAD_DOWN:
		if ev.pressed and (cat.hands.L.gun or cat.hands.R.gun): disarm()
		else: cat.want_sit = ev.pressed
	elif ev is InputEventJoypadButton and ev.pressed:
		match ev.button_index:
			JOY_BUTTON_A: if fight == null or not fight.skip(): cat.jump()
			JOY_BUTTON_BACK: reset()
			JOY_BUTTON_DPAD_LEFT: if level == "playground": arm("pistol")
			JOY_BUTTON_DPAD_UP: if level == "playground": arm("shotgun")
			JOY_BUTTON_DPAD_RIGHT: if level == "playground": arm("rocket")

func full_screen() -> void:
	DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN else DisplayServer.WINDOW_MODE_FULLSCREEN)

# a Retina screen has up to four times the dots: draw the room at about 1440 lines and the text at full sharpness
func fit() -> void:
	get_viewport().scaling_3d_scale = clampf(1440.0 / maxf(1.0, get_window().size.y), 0.5, 1.0)

# Q and E (triggers on a controller) shoot webs. A hand with a gun in it fires the gun.
func web(side: String, on: bool, cat: RagCat = self.cat) -> void:
	if not room.webs: cat.want_hand[side] = on; return
	if on and cat.hands[side].gun: cat.want_hand[side] = true; return
	cat.want_web[side] = on
	if not on and cat.hands[side].gun: cat.want_hand[side] = false

# the wheel winds the web in or lets it out. Without a web it moves the camera, as before.
func on_web() -> bool: return cat.hands.L.web != null or cat.hands.R.web != null
func wheel(clicks: float) -> void:
	if on_web(): cat.reel = clampf((cat.reel if signf(cat.reel) == signf(clicks) else 0.0) + clicks * 1.2, -12.0, 12.0)
	else: want_dist = clampf(want_dist * pow(0.9, clicks), 1.6, 9.0)

func calm() -> void:
	for c: RagCat in players():
		for d in [c.want_hand, c.want_web]: d.L = false; d.R = false
		for k in ["want_kick", "want_duck", "want_lift", "want_sit"]: c.set(k, false)
	if seat: seat.cat.wish = Vector3.ZERO

var bump := {"L": false, "R": false}
var held := Vector3.INF
var pad := {"L": false, "R": false}
func controls(dt: float) -> void:
	var v := Vector2.ZERO
	if not hud.panel.visible:
		v = Vector2(int(Input.is_physical_key_pressed(KEY_D)) - int(Input.is_physical_key_pressed(KEY_A)), int(Input.is_physical_key_pressed(KEY_S)) - int(Input.is_physical_key_pressed(KEY_W)))
	var st := Vector2(ax(JOY_AXIS_LEFT_X), ax(JOY_AXIS_LEFT_Y))
	if st.length() > 0.2: v = st
	if touch and touch.stick.length() > 0.12: st = touch.stick; v = st
	var rs := Vector2(ax(JOY_AXIS_RIGHT_X), ax(JOY_AXIS_RIGHT_Y))
	if rs.length() > 0.15:
		yaw -= rs.x * 3.0 * dt; pitch = clampf(pitch - rs.y * 2.2 * dt, -1.40, 1.35)
	for h in [["L", JOY_AXIS_TRIGGER_LEFT], ["R", JOY_AXIS_TRIGGER_RIGHT]]:
		var on := ax(h[1]) > 0.4
		if on != pad[h[0]]: pad[h[0]] = on; web(h[0], on)
	for h in [["L", JOY_BUTTON_LEFT_SHOULDER], ["R", JOY_BUTTON_RIGHT_SHOULDER]]:
		var on := btn(h[1])
		if on != bump[h[0]]: bump[h[0]] = on; cat.want_hand[h[0]] = on
	v = v.limit_length(1.0)
	cat.sprint = Input.is_physical_key_pressed(KEY_SHIFT) or btn(JOY_BUTTON_LEFT_STICK)
	if v == st and v != Vector2.ZERO:
		# half stick walks, a full push runs
		var fast := lerpf(0.0, RagCat.WALK, clampf(v.length() / 0.55, 0, 1)) + (RagCat.RUN - RagCat.WALK) * smoothstep(0.65, 0.95, v.length())
		cat.sprint = true; v = v.normalized() * fast / RagCat.RUN
	cat.wish = Basis(Vector3.UP, yaw) * Vector3(v.x, 0, v.y)
	if on_web() and btn(JOY_BUTTON_A): cat.reel = maxf(cat.reel, 0.4)
	if fight and fight.frozen(cat): calm(); cat.wish = Vector3.ZERO; cat.want_jump = false; return
	cat.want_jump = not hud.panel.visible and (touch != null and touch.jumping or Input.is_physical_key_pressed(KEY_SPACE) or btn(JOY_BUTTON_A))

func set_slow(on: bool) -> void:
	slow = on; Engine.time_scale = 0.25 if on else 1.0
	hud.say("Slow motion on" if on else "Slow motion off")

func reset() -> void:
	if fight: fight.again(); return
	room.reset(); if link: link.furthest = 0
	cat.place(room.start + (Vector3.LEFT * 0.5 if seat else Vector3.RIGHT * (link.seats.find(link.net.id) - 1.0) * 0.6 if link else Vector3.ZERO), PI); yaw = 0.0
	if seat: seat.reset()
	for f in others: f.go_home()

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT and cat:
		calm()

func _process(dt: float) -> void:
	if not live or cat == null or cat.bones.is_empty(): return
	var real := dt / maxf(Engine.time_scale, 0.01)
	if click_t > 0.0:
		click_t -= real
		if click_t <= 0.0 and OS.has_feature("web") and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED: loose_mouse = true
	if played: controls(real)
	cat.aim = look()
	if room.chase or fight:
		# he faces the way he goes, the camera only looks on
		if cat.wish.length() > 0.1: heading = cat.wish.normalized()
		cat.aim = (heading * cos(pitch + 0.34) + Vector3.UP * sin(pitch + 0.34)).normalized() if not fight else fight.aim(heading)
	room.track(cat.com, cat.grounded and cat.state == RagCat.STAND)
	if fight:
		yaw = fight.yaw; fight.camera(cam, real)
		if glide > 0.0: glide = maxf(0.0, glide - real * 0.9); cam.global_transform = cam.global_transform.interpolate_with(from_cam, smoothstep(0.0, 1.0, glide))
		cat.aim_point = cat.com + cat.aim * 20.0; hud.marks.visible = false
		if seat: seat.look_on(real)
		return
	if room.lost(cat.com):
		for h in cat.hands.values(): if h.gun: h.gun.go_home()
		if link and room is PuzzleRoom: room.reached = maxi(room.reached, link.furthest)      # back to the others
		cat.place(room.spot(), PI); yaw = 0.0; pitch = -0.34 if room.chase else -0.18; focus = room.spot() + Vector3.UP * 0.9; hud.say(room.thrown())
	cat.ghost.visible = rigs > 0
	cat.ghost_shift = Basis(Vector3.UP, yaw) * Vector3(1.1, 0, 0) if rigs == 2 else Vector3.ZERO
	var at: Vector3 = cat.bones.Chest.get_global_transform_interpolated().origin + Vector3.UP * 0.32
	focus = focus.lerp(at, 1 - exp(-dt * 14))
	dist = lerpf(dist, want_dist, 1 - exp(-real * 10))
	var dir := look()
	var side := Basis(Vector3.UP, yaw) * Vector3.RIGHT * 0.32
	var from := focus + side * 0.0
	var to := from - dir * dist + side
	var qy := PhysicsShapeQueryParameters3D.new(); var sp := SphereShape3D.new(); sp.radius = 0.16; qy.shape = sp
	qy.transform.origin = from; qy.motion = to - from; qy.collision_mask = 16
	var hit := get_world_3d().direct_space_state.cast_motion(qy)
	cam.fov = lerpf(cam.fov, 65.0 + 14.0 * smoothstep(8.0, 20.0, cat.vel.length()), 1 - exp(-dt * 4))
	cam.global_position = from + (to - from) * (hit[0] if hit.size() > 0 else 1.0)
	cam.global_basis = Basis.from_euler(Vector3(pitch, yaw, 0))
	if room.chase:
		yaw = clampf(yaw, -1.25, 1.25); stiff = stiff.lerp(Vector2(yaw, pitch), 1 - exp(-real * 7.0)); var mid := Vector3(lerpf(focus.x, 2.3, 0.35), maxf(focus.y, 0.4), focus.z)
		var want := mid + Basis(Vector3.UP, stiff.x * 0.8) * Vector3(0, 1.75 - (stiff.y + 0.34) * 2.2, 5.0)
		held = want if held.distance_to(want) > 12.0 else held.lerp(want, 1 - exp(-real * 4.0)); cam.global_transform = Transform3D(Basis.from_euler(Vector3(stiff.y, stiff.x, 0)), held + Vector3(0, 0.012 * sin(Time.get_ticks_msec() * 0.041), 0))
	if glide > 0.0: glide = maxf(0.0, glide - real * 1.1); cam.global_transform = cam.global_transform.interpolate_with(from_cam, smoothstep(0.0, 1.0, glide))
	# what the dot is on, past the character himself
	var a := cam.global_position + dir * (cam.global_position.distance_to(focus) + 0.35)
	var see := get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(a, a + dir * 120.0, 1 | 4, cat.self_rids))
	cat.aim_point = see.position if not see.is_empty() else a + dir * 120.0
	hud.marks.visible = room.webs; hud.marks.show_for(cat, cam)
	if seat: seat.look_on(real)
