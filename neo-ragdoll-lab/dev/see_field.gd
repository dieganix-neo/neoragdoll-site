# xvfb-run godot --path . --rendering-driver vulkan -s res://dev/see_field.gd -- out.jpg     the menu's meadow
extends SceneTree
func _init() -> void: run.call_deferred()
func run() -> void:
	var a := OS.get_cmdline_user_args(); root.size = Vector2i(1600, 900)
	var t0 := Time.get_ticks_msec(); var f := Field.new(); f.few = "few" in a; root.add_child(f); print("made in ", Time.get_ticks_msec() - t0)
	var c := RagCat.new(); root.add_child(c); c.setup(Vector3.ZERO, 0); c.set_puppet(true); Outfit.wear(c, Outfit.full(Outfit.PRESETS[2][1] if "wear" in a else {}))
	var cam := Camera3D.new(); root.add_child(cam); cam.current = true; var l := Lean.new(); l.cat = c; root.add_child(l)
	cam.fov = 38; cam.look_at_from_position(Vector3(3.0, 1.05, 4.0), Vector3(-0.95, 1.38, -1.35))
	if "near" in a: cam.look_at_from_position(Vector3(1.5, 1.2, 2.0), Vector3(0, 0.85, -0.9))
	if "side" in a: cam.look_at_from_position(Vector3(3.2, 1.0, -0.9), Vector3(0, 0.8, -1.0))
	if "open" in a: f.reveal(); f.swing(0.75)
	if "far" in a: cam.look_at_from_position(Vector3(4, 3.5, 14), Vector3(0, 3, 0))
	for k in 6: await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_jpg(a[0], 0.92); quit()
