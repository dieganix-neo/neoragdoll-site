# Player two, on a controller. In a fight both share one picture; everywhere else the screen is split down the middle and he has
# his own camera on the right half.
class_name Seat
extends Node
var main: Node3D
var cat: RagCat
var device := 0
var yaw := 0.0
var pitch := -0.18
var focus := Vector3.ZERO
var dist := 3.4
var heading := Vector3.FORWARD
var view: Array[SubViewport] = []       # left, right
var cam := Camera3D.new()
var pics: Array[TextureRect] = []
var marks: AimMarks
var tip: Label
var tip_t := 0.0
var held := {"L": false, "R": false}
var bump := {"L": false, "R": false}
var chase_at := Vector3.INF
var stiff := Vector2.ZERO

func ax(a: int) -> float: return Input.get_joy_axis(device, a)
func btn(b: int) -> bool: return Input.is_joy_button_pressed(device, b)
func split() -> bool: return not view.is_empty()

func build() -> void:
	if main.fight: return
	var hud: LabHud = main.hud; var root: Control = hud.root
	# two pictures instead of the one behind them
	for s in 2:
		var v := SubViewport.new(); v.render_target_update_mode = SubViewport.UPDATE_ALWAYS; v.audio_listener_enable_3d = s == 0; add_child(v); view.append(v)
		var p := TextureRect.new(); p.texture = v.get_texture(); p.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; p.stretch_mode = TextureRect.STRETCH_SCALE; p.anchor_bottom = 1.0; p.anchor_left = 0.5 * s; p.anchor_right = 0.5 * (s + 1); p.mouse_filter = Control.MOUSE_FILTER_IGNORE; hud.add_child(p); hud.move_child(p, s); pics.append(p)
	main.remove_child(main.cam); view[0].add_child(main.cam); view[1].add_child(cam); cam.near = 0.05; cam.fov = 65; cam.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	root.anchor_right = 0.5
	var bar := ColorRect.new(); bar.color = Color.BLACK; bar.anchor_left = 0.5; bar.anchor_right = 0.5; bar.anchor_bottom = 1.0; bar.offset_left = -3; bar.offset_right = 3; bar.mouse_filter = Control.MOUSE_FILTER_IGNORE; hud.add_child(bar); hud.move_child(bar, 2)
	var own := Control.new(); own.anchor_left = 0.5; own.anchor_right = 1.0; own.anchor_bottom = 1.0; own.mouse_filter = Control.MOUSE_FILTER_IGNORE; hud.add_child(own); hud.move_child(own, 3)
	marks = AimMarks.new(); marks.set_anchors_preset(Control.PRESET_FULL_RECT); marks.mouse_filter = Control.MOUSE_FILTER_IGNORE; own.add_child(marks)
	var dot := ColorRect.new(); dot.color = Color(1, 1, 1, 0.75); dot.set_anchors_preset(Control.PRESET_CENTER); dot.offset_left = -3; dot.offset_top = -3; dot.offset_right = 4; dot.offset_bottom = 4; dot.mouse_filter = Control.MOUSE_FILTER_IGNORE; own.add_child(dot)
	tip = Look.text("", 24, Color.WHITE); tip.add_theme_stylebox_override("normal", Look.box(Color(0.10, 0.105, 0.12, 0.62), 22, 8)); tip.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE, 70); tip.grow_horizontal = Control.GROW_DIRECTION_BOTH; own.add_child(tip)
	hud.keys_help(false); fit(); main.get_window().size_changed.connect(fit); hud.visibility_changed.connect(show_pics); one(true)

# as sharp as the one picture would be
func fit() -> void:
	if not split(): return
	var v := main.get_viewport(); var win := main.get_window().size
	for k in view: k.size = Vector2i(maxi(2, win.x / 2), maxi(2, win.y)); k.scaling_3d_scale = v.scaling_3d_scale; k.msaa_3d = v.msaa_3d
# at the end of a level the whole screen shows one camera again
func show_pics() -> void:
	if split() and started: one(not main.hud.visible)
var started := false
func one(on: bool) -> void:
	main.get_viewport().disable_3d = not on
	for v in view: v.render_target_update_mode = SubViewport.UPDATE_DISABLED if on else SubViewport.UPDATE_ALWAYS
	for p in pics: p.visible = not on
	var to: Node = main if on else view[0]
	if main.cam.get_parent() != to: var at: Transform3D = main.cam.global_transform; main.cam.get_parent().remove_child(main.cam); to.add_child(main.cam); main.cam.global_transform = at; main.cam.make_current()
func _exit_tree() -> void: if main and main.is_inside_tree(): main.get_viewport().disable_3d = false

func begin() -> void:
	yaw = 0.0; pitch = -0.34 if main.room.chase else -0.18; cat.facing = PI
	if main.fight == null and cat.flat(cat.com - main.cat.com).length() < 0.9: cat.place(Vector3(main.cat.com.x + 1.1, main.room.start.y, main.cat.com.z), PI)
	focus = cat.com + Vector3.UP * 0.4
	if split(): started = true; one(false); cam.make_current()
func reset() -> void: cat.place(main.room.start + Vector3.RIGHT * 0.5, PI); yaw = 0.0
func say(t: String) -> void: if tip: tip.text = t; tip_t = 2.4

func button(ev: InputEventJoypadButton) -> void:
	if main.hud.panel.visible and ev.pressed: return
	if main.PADS.has(ev.button_index): cat.set(main.PADS[ev.button_index], ev.pressed); return
	match ev.button_index:
		JOY_BUTTON_A: if ev.pressed and (main.fight == null or not main.fight.skip()): cat.jump()
		JOY_BUTTON_DPAD_DOWN:
			if ev.pressed and (cat.hands.L.gun or cat.hands.R.gun): for h in cat.hands.values(): if h.gun: h.gun.let_go()
			else: cat.want_sit = ev.pressed
		JOY_BUTTON_DPAD_LEFT, JOY_BUTTON_DPAD_UP, JOY_BUTTON_DPAD_RIGHT: if ev.pressed and main.level == "playground": main.arm({JOY_BUTTON_DPAD_LEFT: "pistol", JOY_BUTTON_DPAD_UP: "shotgun", JOY_BUTTON_DPAD_RIGHT: "rocket"}[ev.button_index], cat)

func controls(dt: float) -> void:
	var v := Vector2(ax(JOY_AXIS_LEFT_X), ax(JOY_AXIS_LEFT_Y)); if v.length() < 0.2: v = Vector2.ZERO
	var rs := Vector2(ax(JOY_AXIS_RIGHT_X), ax(JOY_AXIS_RIGHT_Y)); var s: float = main.hud.sens
	if rs.length() > 0.15 and main.fight == null: yaw = wrapf(yaw - rs.x * 3.0 * dt * s, -PI, PI); pitch = clampf(pitch - rs.y * 2.2 * dt * s, -1.40, 1.35)
	for h in [["L", JOY_AXIS_TRIGGER_LEFT], ["R", JOY_AXIS_TRIGGER_RIGHT]]:
		var on := ax(h[1]) > 0.4; if on != held[h[0]]: held[h[0]] = on; main.web(h[0], on, cat)
	for h in [["L", JOY_BUTTON_LEFT_SHOULDER], ["R", JOY_BUTTON_RIGHT_SHOULDER]]:
		var on := btn(h[1]); if on != bump[h[0]]: bump[h[0]] = on; cat.want_hand[h[0]] = on
	v = v.limit_length(1.0); var fast := lerpf(0.0, RagCat.WALK, clampf(v.length() / 0.55, 0, 1)) + (RagCat.RUN - RagCat.WALK) * smoothstep(0.65, 0.95, v.length())
	cat.sprint = true; v = v.normalized() * fast / RagCat.RUN; cat.wish = Basis(Vector3.UP, yaw) * Vector3(v.x, 0, v.y)
	var webbed: bool = cat.hands.L.web != null or cat.hands.R.web != null
	if webbed and btn(JOY_BUTTON_A): cat.reel = maxf(cat.reel, 0.4)
	cat.want_jump = btn(JOY_BUTTON_A)

# called by main.gd after player one's camera
func look_on(dt: float) -> void:
	var room: LabRoom = main.room; var fight: Fight = main.fight
	if fight: yaw = fight.yaw
	if main.played:
		if main.hud.panel.visible or fight and fight.frozen(cat): cat.wish = Vector3.ZERO; cat.want_jump = false
		else: controls(dt)
	if cat.wish.length() > 0.1: heading = cat.wish.normalized()
	if fight: cat.aim = fight.aim_for(cat, heading); cat.aim_point = cat.com + cat.aim * 20.0; return
	var dir := Basis.from_euler(Vector3(pitch, yaw, 0)) * Vector3.FORWARD
	cat.aim = dir if not room.chase else (heading * cos(pitch + 0.34) + Vector3.UP * sin(pitch + 0.34)).normalized()
	room.track(cat.com, cat.grounded and cat.state == RagCat.STAND)
	if room.lost(cat.com):
		for h in cat.hands.values(): if h.gun: h.gun.go_home()
		cat.place(room.spot() + (Vector3.RIGHT * 0.5 if cat.flat(main.cat.com - room.spot()).length() < 0.6 else Vector3.ZERO), PI); yaw = 0.0; focus = room.spot() + Vector3.UP * 0.9; if main.level in main.PUZZLES: say("Try again")
	tip_t -= dt; if tip: tip.modulate.a = clampf(tip_t * 2.0, 0.0, 1.0)
	focus = focus.lerp(cat.bones.Chest.get_global_transform_interpolated().origin + Vector3.UP * 0.32, 1 - exp(-dt * 14))
	var side := Basis(Vector3.UP, yaw) * Vector3.RIGHT * 0.32; var q := PhysicsShapeQueryParameters3D.new(); var sp := SphereShape3D.new(); sp.radius = 0.16; q.shape = sp
	q.transform.origin = focus; q.motion = -dir * dist + side; q.collision_mask = 16; var space := main.get_world_3d().direct_space_state; var hit := space.cast_motion(q)
	cam.fov = lerpf(cam.fov, 65.0 + 14.0 * smoothstep(8.0, 20.0, cat.vel.length()), 1 - exp(-dt * 4)); cam.global_transform = Transform3D(Basis.from_euler(Vector3(pitch, yaw, 0)), focus + q.motion * (hit[0] if hit.size() > 0 else 1.0))
	if room.chase:
		yaw = clampf(yaw, -1.25, 1.25); stiff = stiff.lerp(Vector2(yaw, pitch), 1 - exp(-dt * 7.0)); var mid := Vector3(lerpf(focus.x, 2.3, 0.35), maxf(focus.y, 0.4), focus.z); var want := mid + Basis(Vector3.UP, stiff.x * 0.8) * Vector3(0, 1.75 - (stiff.y + 0.34) * 2.2, 5.0)
		chase_at = want if chase_at.distance_to(want) > 12.0 else chase_at.lerp(want, 1 - exp(-dt * 4.0)); cam.global_transform = Transform3D(Basis.from_euler(Vector3(stiff.y, stiff.x, 0)), chase_at)
	var a := cam.global_position + dir * (cam.global_position.distance_to(focus) + 0.35); var see := space.intersect_ray(PhysicsRayQueryParameters3D.create(a, a + dir * 120.0, 1 | 4, cat.self_rids))
	cat.aim_point = see.position if not see.is_empty() else a + dir * 120.0
	if marks: marks.visible = room.webs; marks.show_for(cat, cam)
