# A cloth cape: a small net of points on strings, pinned at the shoulders.
class_name Cape
extends MeshInstance3D
const W := 8
const H := 9
var who: RagCat
var paint := Color.RED
var p: PackedVector3Array = []
var q: PackedVector3Array = []
var am := ArrayMesh.new()
var idx := PackedInt32Array()
var on := false

func _ready() -> void:
	top_level = true; physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; mesh = am; extra_cull_margin = 3.0
	var m := StandardMaterial3D.new(); m.albedo_color = paint; m.roughness = 0.75; m.cull_mode = BaseMaterial3D.CULL_DISABLED; m.metallic_specular = 0.25; material_override = m
	for y in H - 1:
		for x in W - 1: var a := y * W + x; for i in [a, a + 1, a + W, a + 1, a + W + 1, a + W]: idx.append(i)

func goal(x: int, y: int) -> Vector3:
	var u := float(x) / (W - 1) * 2.0 - 1.0; var v := float(y) / (H - 1)
	return Vector3(u * lerpf(0.150, 0.27, v), 1.045 - 0.73 * v, -0.135 - 0.055 * (1.0 - u * u * 0.6) * minf(1.0, v * 6.0 + 0.4) - 0.05 * v)

func _process(dt: float) -> void:
	if who.bones.is_empty(): return
	var chest: Transform3D = who.bones.Chest.get_global_transform_interpolated()
	var base := chest * Transform3D(Basis.from_scale(Vector3.ONE * who.size), -(who.rest.Chest as Vector3))
	if not on or p[0].distance_to(base * goal(0, 0)) > 2.0:
		p.resize(W * H); q.resize(W * H)
		for y in H: for x in W: p[y * W + x] = base * goal(x, y); q[y * W + x] = p[y * W + x]
		on = true
	var steps := clampi(roundi(dt / 0.0083), 1, 3); var h := minf(dt, 0.033) / steps
	var inv := base.affine_inverse(); var air := sin(Time.get_ticks_msec() * 0.0021) * 0.8
	for s in steps:
		for i in range(W, W * H):
			var now := p[i]; p[i] = now + (now - q[i]).limit_length(0.25) * 0.965 + Vector3(air * sin(i * 1.3 + now.x * 3.0), -9.8, air) * h * h; q[i] = now
		for x in W: p[x] = base * goal(x, 0); q[x] = p[x]
		for k in 3:
			for y in range(1, H):
				for x in W:
					var i := y * W + x; var g := goal(x, y); link(i, i - W, g.distance_to(goal(x, y - 1)) * who.size, y == 1)
					if x > 0: link(i, i - 1, g.distance_to(goal(x - 1, y)) * who.size, false)
		# never through his back or his legs
		for i in range(W, W * H):
			var l := inv * p[i]; var side := absf(l.x)
			if side < 0.26 and l.y > 0.30: var least := -0.195 * sqrt(maxf(0.0, 1.0 - pow(side / 0.27, 2.0))) - 0.01; if l.z > least and l.z < 0.12: l.z = least; p[i] = base * l
	draw_it()

func shift(by: float) -> void:
	for i in p.size(): p[i].y += by; q[i].y += by

func link(a: int, b: int, rest: float, fixed: bool) -> void:
	var d := p[a] - p[b]; var l := d.length()
	if l < 0.0001: return
	d *= (l - rest) / l
	if fixed: p[a] -= d
	else: p[a] -= d * 0.5; p[b] += d * 0.5

func draw_it() -> void:
	var nm := PackedVector3Array(); nm.resize(W * H)
	for y in H:
		for x in W:
			var i := y * W + x
			nm[i] = (p[i + 1 if x < W - 1 else i] - p[i - 1 if x > 0 else i]).cross(p[i + W if y < H - 1 else i] - p[i - W if y > 0 else i]).normalized()
	var ar := []; ar.resize(Mesh.ARRAY_MAX); ar[Mesh.ARRAY_VERTEX] = p; ar[Mesh.ARRAY_NORMAL] = nm; ar[Mesh.ARRAY_INDEX] = idx
	am.clear_surfaces(); am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, ar)
