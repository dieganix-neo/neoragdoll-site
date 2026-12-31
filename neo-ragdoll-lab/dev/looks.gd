# xvfb-run godot --path . --rendering-driver vulkan -s res://dev/looks.gd -- out.jpg [all]     every preset (or every single piece), front and back
extends SceneTree
func _init() -> void: run.call_deferred()
func run() -> void:
	var a := OS.get_cmdline_user_args(); var w := Node3D.new(); root.add_child(w)
	var env := WorldEnvironment.new(); var e := Environment.new(); e.background_mode = Environment.BG_COLOR; e.background_color = Color(0.55, 0.75, 0.84)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color.WHITE; e.ambient_light_energy = 0.5; e.tonemap_mode = Environment.TONE_MAPPER_FILMIC; e.tonemap_white = 1.4; env.environment = e; w.add_child(env)
	var s := DirectionalLight3D.new(); s.shadow_enabled = true; s.light_energy = 0.9; s.rotation_degrees = Vector3(-42, 25, 0); w.add_child(s)
	var list := []
	if a.size() > 1:
		for k in Outfit.SLOTS: for p in Outfit.PIECES[k]: if p != "None": list.append({k: p, "accent": list.size() % 9 + 1})
	else: for p in Outfit.PRESETS: list.append(p[1])
	var cam := Camera3D.new(); w.add_child(cam); cam.current = true; cam.fov = 24
	var img: Image; var cols := 6; var side := Vector2i(320, 400); root.size = side; root.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	img = Image.create(side.x * cols, side.y * ceili(list.size() * 2.0 / cols), false, Image.FORMAT_RGB8)
	for i in list.size():
		var o: Dictionary = Outfit.full(list[i]); var c := RagCat.new(); c.model = o.who; w.add_child(c); c.setup(Vector3.ZERO, 0); c.set_puppet(true); Outfit.wear(c, o)
		c.hold_pose(Transform3D(Basis(), Vector3(0, c.rest.Hips.y, 0)), {"UpperArm_L": Quaternion(Vector3.BACK, -1.2), "UpperArm_R": Quaternion(Vector3.BACK, 1.2)})
		for v in 2:
			var y := 0.5 if v == 0 else PI - 0.6
			cam.look_at_from_position(Vector3(sin(y) * 4.4, 1.25, cos(y) * 4.4), Vector3(0, 0.82, 0)); s.rotation.y = y + 0.5
			for k in (14 if v == 0 else 5): await process_frame
			await RenderingServer.frame_post_draw
			var im := root.get_texture().get_image(); im.convert(Image.FORMAT_RGB8); var n := i * 2 + v
			img.blit_rect(im, Rect2i(Vector2i.ZERO, side), Vector2i(n % cols * side.x, n / cols * side.y))
		c.queue_free(); await process_frame
	img.save_jpg(a[0], 0.92); quit()
