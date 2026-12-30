# Short-lived pictures: muzzle flash, bullet line, smoke, explosion, bullet holes.
class_name Fx
extends RefCounted
static var holes: Array = []
static var glow_mat: StandardMaterial3D

static func paint(c: Color, bright := false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new(); m.albedo_color = c; m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	if bright: m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return m

static func blob(r: Node3D, at: Vector3, c: Color, bright: bool, from: float, to: float, sec: float, rise := 0.0) -> void:
	var mi := MeshInstance3D.new(); var s := SphereMesh.new(); s.radius = 1.0; s.height = 2.0; s.radial_segments = 20; s.rings = 10; mi.mesh = s
	var m := paint(c, bright); mi.material_override = m; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; r.add_child(mi); mi.global_position = at; mi.scale = Vector3.ONE * from
	var t := mi.create_tween().set_parallel()
	t.tween_property(mi, "scale", Vector3.ONE * to, sec).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_QUAD); t.tween_property(m, "albedo_color:a", 0.0, sec).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_QUAD)
	if rise != 0.0: t.tween_property(mi, "position:y", mi.position.y + rise, sec)
	t.chain().tween_callback(mi.queue_free)

static func light(r: Node3D, at: Vector3, power: float, reach: float, sec: float) -> void:
	var l := OmniLight3D.new(); l.light_color = Color(1.0, 0.75, 0.40); l.light_energy = power; l.omni_range = reach; r.add_child(l); l.global_position = at
	var t := l.create_tween(); t.tween_property(l, "light_energy", 0.0, sec); t.tween_callback(l.queue_free)

static func flash(r: Node3D, at: Vector3, k: float) -> void:
	blob(r, at, Color(1.0, 0.86, 0.45, 0.95), true, 0.05 * k, 0.11 * k, 0.07); light(r, at, 2.5 * k, 4.0, 0.07)

static func puff(r: Node3D, at: Vector3, size: float, a := 0.55) -> void:
	blob(r, at, Color(0.93, 0.95, 0.97, a), false, size * 0.35, size, 0.35, 0.12)

static func tracer(r: Node3D, a: Vector3, b: Vector3) -> void:
	var d := a.distance_to(b)
	if d < 0.2: return
	var mi := MeshInstance3D.new(); var c := CylinderMesh.new(); c.top_radius = 0.006; c.bottom_radius = 0.006; c.height = d; c.radial_segments = 6; mi.mesh = c
	var m := paint(Color(1.0, 0.88, 0.5, 0.85), true); mi.material_override = m; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; r.add_child(mi)
	mi.global_transform = Transform3D(Basis(Quaternion(Vector3.UP, (b - a) / d)), (a + b) / 2)
	var t := mi.create_tween(); t.tween_property(m, "albedo_color:a", 0.0, 0.09); t.tween_callback(mi.queue_free)

static func hole(o: Node3D, at: Vector3, n: Vector3) -> void:
	if o.has_meta("who"): return        # no wounds on people
	var mi := MeshInstance3D.new(); var c := CylinderMesh.new(); c.top_radius = 0.018; c.bottom_radius = 0.018; c.height = 0.002; c.radial_segments = 12; mi.mesh = c
	mi.material_override = paint(Color(0.08, 0.10, 0.14, 0.9)); mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	o.add_child(mi); mi.global_transform = Transform3D(Basis(Quaternion(Vector3.UP, n)) if n.y > -0.999 else Basis(), at + n * 0.002)
	holes.append(mi)
	while holes.size() > 80:
		var old: Variant = holes.pop_front()
		if is_instance_valid(old): old.queue_free()

static func blast(r: Node3D, at: Vector3, size: float) -> void:
	blob(r, at, Color(1.0, 0.95, 0.75, 1.0), true, 0.3, size * 0.32, 0.16); blob(r, at, Color(1.0, 0.55, 0.15, 0.85), true, 0.4, size * 0.48, 0.32); light(r, at, 9.0, size * 2.2, 0.35)
	for i in 9:
		var d := Vector3(randf_range(-1, 1), randf_range(-0.1, 1), randf_range(-1, 1)).normalized() * size * randf_range(0.12, 0.34)
		blob(r, at + d, Color(0.30, 0.32, 0.36, 0.7), false, 0.2, randf_range(0.5, 0.95), randf_range(0.6, 1.1), 0.9)
