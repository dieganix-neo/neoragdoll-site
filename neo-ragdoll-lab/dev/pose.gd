# godot --path . -s res://dev/pose.gd -- doll out.jpg    the model bent at every joint, with red dots where the joints are
extends SceneTree
const Q := {"up": [["UpperArm", 0, 0, 85]], "fwd": [["UpperArm", 0, -85, 0]], "down": [["UpperArm", 0, 0, -80]], "guard": [["UpperArm", 0, -60, -45], ["LowerArm", 0, -100, 0]], "sit": [["UpperLeg", -85, 0, 0], ["LowerLeg", 85, 0, 0], ["UpperArm", 0, 0, -75]], "step": [["UpperLeg", -45, 0, 0], ["LowerLeg", 30, 0, 0], ["UpperArm", 0, 0, -75]], "bow": [["Spine", 30, 0, 0], ["Chest", 30, 0, 0], ["Neck", 20, 0, 0], ["Head", 25, 0, 0], ["UpperArm", 0, 0, -75]], "reach": [["UpperArm", 0, -40, 50]]}
func _init() -> void: run.call_deferred()
func run() -> void:
	var a := OS.get_cmdline_user_args(); var w := Node3D.new(); root.add_child(w)
	var env := WorldEnvironment.new(); var e := Environment.new(); e.background_mode = Environment.BG_COLOR; e.background_color = Color(0.36, 0.66, 0.76)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color.WHITE; e.ambient_light_energy = 0.45; e.tonemap_mode = Environment.TONE_MAPPER_FILMIC; e.tonemap_white = 1.4; env.environment = e; w.add_child(env)
	var s := DirectionalLight3D.new(); s.shadow_enabled = true; s.light_energy = 0.9; w.add_child(s); s.rotation_degrees = Vector3(-40, 30, 0)
	var m: Node3D = load("res://models/%s.glb" % a[0]).instantiate(); w.add_child(m)
	var sk: Skeleton3D = m.find_child("Skeleton3D", true, false)
	for c in m.find_children("*", "MeshInstance3D", true, false):
		var mt := StandardMaterial3D.new(); mt.albedo_color = Color(0.9, 0.3, 0.27); mt.roughness = 0.55; c.material_override = mt; c.extra_cull_margin = 4
		if a[0] == "neo": var sm := ShaderMaterial.new(); sm.shader = load("res://models/neo.gdshader"); c.material_override = sm
	var cam := Camera3D.new(); w.add_child(cam); cam.fov = 24; cam.current = true
	var out: Image; var k := 0
	for p in Q:
		sk.reset_bone_poses()
		for j in Q[p]:
			for sd in (["_L", "_R"] if j[0].contains("Arm") or j[0].contains("Leg") else [""]):
				if sd == "_R" and p == "step": continue
				var g := -1.0 if sd == "_R" else 1.0
				var i := sk.find_bone(j[0] + sd)
				sk.set_bone_pose_rotation(i, sk.get_bone_rest(i).basis.get_rotation_quaternion() * Quaternion.from_euler(Vector3(deg_to_rad(j[1]), deg_to_rad(j[2] * g), deg_to_rad(j[3] * g))))
		for y: float in [0.0, 130.0]:
			var r := deg_to_rad(y + (35.0 if p in ["sit", "step", "bow", "fwd"] else 0.0)); var at := Vector3(0, 0.85, 0)
			cam.look_at_from_position(at + Vector3(sin(r), 0.12, cos(r)) * 4.6, at); s.look_at_from_position(Vector3.ZERO, -(Basis(Vector3.UP, r) * Vector3(0.5, 1.0, 0.9)))
			for f in 3: await process_frame
			await RenderingServer.frame_post_draw
			var im := root.get_texture().get_image()
			if out == null: out = Image.create(im.get_width() * 8, im.get_height() * 2, false, im.get_format())
			out.blit_rect(im, Rect2i(Vector2i.ZERO, im.get_size()), Vector2i(k % 8 * im.get_width(), k / 8 * im.get_height())); k += 1
	out.save_jpg(a[1], 0.93); quit()
