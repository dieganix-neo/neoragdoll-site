# xvfb-run godot --path . --rendering-method gl_compatibility -s res://dev/pics.gd      art/wear/*.png, the little pictures in the wardrobe
extends SceneTree
func _init() -> void: run.call_deferred()
func run() -> void:
	DirAccess.make_dir_recursive_absolute("res://art/wear"); var side := Vector2i(400, 380)
	var vp := SubViewport.new(); vp.size = side; vp.transparent_bg = true; vp.msaa_3d = Viewport.MSAA_4X; vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS; vp.own_world_3d = true; root.add_child(vp)
	var env := WorldEnvironment.new(); var e := Environment.new(); e.background_mode = Environment.BG_CLEAR_COLOR; e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color.WHITE; e.ambient_light_energy = 0.45; e.tonemap_mode = Environment.TONE_MAPPER_FILMIC; e.tonemap_white = 1.4; env.environment = e; vp.add_child(env)
	var s := DirectionalLight3D.new(); s.light_energy = 0.8; s.rotation_degrees = Vector3(-42, 40, 0); vp.add_child(s)
	var cam := Camera3D.new(); vp.add_child(cam); cam.fov = 24; cam.current = true
	var list := []
	for p in Outfit.PRESETS: list.append(["preset_" + p[0], p[1], "all"])
	for k in Outfit.SLOTS: for p in Outfit.PIECES[k]: list.append([k + "_" + p, {k: p, "accent": 7 if p != "Scarf" else 2}, k])
	for x in list:
		var o: Dictionary = Outfit.full(x[1]); var c := RagCat.new(); c.model = o.who; vp.add_child(c); c.setup(Vector3.ZERO, 0); c.set_puppet(true); Outfit.wear(c, o)
		c.hold_pose(Transform3D(Basis(), Vector3(0, c.rest.Hips.y, 0)), {"UpperArm_L": Quaternion(Vector3.BACK, -1.2), "UpperArm_R": Quaternion(Vector3.BACK, 1.2)})
		var y := 0.42; var d := 4.2; var at := Vector3(0, 0.84, 0)
		match x[2]:
			"Hat": d = 2.15; at.y = 1.38
			"Face": d = 1.7; at.y = 1.27; y = 0.3
			"Neck": d = 1.75; at.y = 1.0
			"Back": d = 3.5; at.y = 0.92; y = PI - 0.55
		if x[2] == "all" and o.Hat in ["Top hat", "Party hat"] or o.who == "neo" and x[2] == "all": at.y = 0.92; d = 4.6
		cam.look_at_from_position(at + Vector3(sin(y) * d, 0.25, cos(y) * d), at); s.rotation.y = y + 0.5
		for k in 16 if o.Back == "Cape" else 5: await process_frame
		await RenderingServer.frame_post_draw
		var im := vp.get_texture().get_image(); im.save_png("res://art/wear/%s.png" % str(x[0]).replace(" ", "_")); c.queue_free(); await process_frame
	quit()
