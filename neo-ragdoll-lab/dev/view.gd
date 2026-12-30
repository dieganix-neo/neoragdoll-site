# godot --path . -s res://dev/view.gd -- neo out.jpg    the bare model from several sides
extends SceneTree
func _init() -> void: run.call_deferred()
func run() -> void:
	var a := OS.get_cmdline_user_args(); var who: String = a[0]
	var w := Node3D.new(); root.add_child(w)
	var env := WorldEnvironment.new(); var e := Environment.new(); e.background_mode = Environment.BG_COLOR; e.background_color = Color(0.36, 0.66, 0.76)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color.WHITE; e.ambient_light_energy = 0.55; e.tonemap_mode = Environment.TONE_MAPPER_FILMIC; e.tonemap_white = 1.4; env.environment = e; w.add_child(env)
	var s := DirectionalLight3D.new(); s.shadow_enabled = true; s.light_energy = 0.9; w.add_child(s)
	var m: Node3D = load("res://models/%s.glb" % who).instantiate(); w.add_child(m)
	for c in m.find_children("*", "MeshInstance3D", true, false):
		if who == "neo": var sm := ShaderMaterial.new(); sm.shader = load("res://models/neo.gdshader"); c.material_override = sm
	var cam := Camera3D.new(); w.add_child(cam); cam.fov = 24; cam.current = true
	var views := [[0, 5, 4.6, .78], [40, 8, 4.6, .78], [90, 5, 4.6, .78], [180, 8, 4.6, .78], [0, 0, 1.5, 1.32], [35, 5, 1.5, 1.32], [90, 0, 1.6, 1.32], [150, 15, 1.6, 1.32]]
	if a.size() > 2: views = [[30, 5, 2.2, .45], [90, 5, 2.2, .45], [150, 5, 2.2, .45], [210, 5, 2.2, .45]]
	var out: Image
	for i in views.size():
		var v: Array = views[i]; var y := deg_to_rad(v[0]); var p := deg_to_rad(v[1]); var at := Vector3(0, v[3], 0)
		cam.look_at_from_position(at + Vector3(sin(y) * cos(p), sin(p), cos(y) * cos(p)) * v[2], at)
		s.look_at_from_position(Vector3.ZERO, -(Basis(Vector3.UP, y) * Vector3(0.5, 1.0, 0.9)))
		for k in 3: await process_frame
		await RenderingServer.frame_post_draw
		var im := root.get_texture().get_image()
		if out == null: out = Image.create(im.get_width() * 4, im.get_height() * ceili(views.size() / 4.0), false, im.get_format())
		out.blit_rect(im, Rect2i(Vector2i.ZERO, im.get_size()), Vector2i(i % 4 * im.get_width(), i / 4 * im.get_height()))
	out.save_jpg(a[1], 0.93); quit()
