# godot --headless --path . --script dev/lite.gd   makes models/*_lite.scn: the same characters with far fewer triangles, for a browser
extends SceneTree
func _init() -> void:
	for who in ["doll", "neo"]:
		var sc: Node = load("res://models/%s.glb" % who).instantiate()
		for mi: MeshInstance3D in sc.find_children("*", "MeshInstance3D", true, false):
			var m: ArrayMesh = mi.mesh; var im := ImporterMesh.new(); var lite := ArrayMesh.new()
			for b in m.get_blend_shape_count(): lite.add_blend_shape(m.get_blend_shape_name(b))
			lite.blend_shape_mode = m.blend_shape_mode
			for s in m.get_surface_count(): im.add_surface(Mesh.PRIMITIVE_TRIANGLES, m.surface_get_arrays(s), [], {}, m.surface_get_material(s), "s%d" % s)
			im.generate_lods(60.0, -1.0, [])
			for s in m.get_surface_count():
				var a := m.surface_get_arrays(s); var full: PackedInt32Array = a[Mesh.ARRAY_INDEX]; var ix := full; var line := "%s %s: %d" % [who, mi.name, full.size() / 3]
				var goal := 7000 if full.size() / 3 > 20000 else 2500
				for l in im.get_surface_lod_count(s):
					var q := im.get_surface_lod_indices(s, l); line += " %d" % (q.size() / 3)
					if absf(q.size() / 3.0 - goal) < absf(ix.size() / 3.0 - goal): ix = q
				var to := {}; var keep := PackedInt32Array(); var nix := PackedInt32Array()
				for i in ix:
					if not to.has(i): to[i] = keep.size(); keep.append(i)
					nix.append(to[i])
				var bl := []
				for shape in m.surface_get_blend_shape_arrays(s): bl.append(thin(shape, keep, a[Mesh.ARRAY_VERTEX].size()))
				var na := thin(a, keep, a[Mesh.ARRAY_VERTEX].size()); na[Mesh.ARRAY_INDEX] = nix
				lite.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, na, bl, {}, m.surface_get_format(s) & Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS); lite.surface_set_material(s, m.surface_get_material(s))
				print(line, "  ->  ", nix.size() / 3, " triangles, ", keep.size(), " points")
			mi.mesh = lite
		for c in sc.find_children("*", "", true, false): c.owner = sc
		var box := PackedScene.new(); box.pack(sc); print(ResourceSaver.save(box, "res://models/%s_lite.scn" % who, ResourceSaver.FLAG_COMPRESS)); sc.free()
	quit()
func thin(a: Array, keep: PackedInt32Array, n: int) -> Array:
	var o := []; o.resize(a.size())
	for c in a.size():
		if a[c] == null or c == Mesh.ARRAY_INDEX: continue
		var per: int = a[c].size() / n; var v: Variant = a[c].duplicate(); v.resize(keep.size() * per); var src: Variant = a[c]
		for i in keep.size(): for k in per: v[i * per + k] = src[keep[i] * per + k]
		o[c] = v
	return o
