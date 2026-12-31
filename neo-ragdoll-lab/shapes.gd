# Small mesh maker: turned shapes, tubes along a line, and everything of one colour in one mesh.
class_name Shapes
extends RefCounted
static var few := false        # a browser: fewer corners on everything

# profile: points (distance from the axis, height), bottom to top. Smooth unless two points are the same.
static func lathe(profile: Array, seg := 28, squash := Vector2.ONE) -> ArrayMesh:
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var n := profile.size()
	for i in n:
		var p: Vector2 = profile[i]
		for k in seg + 1:
			var a := TAU * k / seg
			st.set_uv(Vector2(float(k) / seg, float(i) / (n - 1))); st.set_smooth_group(0)
			st.add_vertex(Vector3(cos(a) * p.x * squash.x, p.y, sin(a) * p.x * squash.y))
	for i in n - 1:
		for k in seg:
			var a := i * (seg + 1) + k; var b := a + seg + 1
			for v in [a, b, a + 1, a + 1, b, b + 1]: st.add_index(v)
	st.generate_normals(); return st.commit()

# a tube through points with a radius at each
static func tube(pts: Array, radii: Array, seg := 10, lumps := 0.0, noise_seed := 1) -> ArrayMesh:
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var n := pts.size(); var side := Vector3.RIGHT
	var nz := FastNoiseLite.new(); nz.seed = noise_seed; nz.frequency = 1.6
	for i in n:
		var d: Vector3 = (pts[mini(i + 1, n - 1)] - pts[maxi(i - 1, 0)]).normalized()
		side = (side - d * side.dot(d)); side = side.normalized() if side.length() > 0.01 else d.cross(Vector3.FORWARD).normalized()
		var up := d.cross(side)
		for k in seg + 1:
			var a := TAU * (k % seg) / seg; var o := side * cos(a) + up * sin(a)
			var r: float = radii[i]
			if lumps > 0.0: r *= 1.0 + lumps * nz.get_noise_3dv(Vector3(o.x * 1.2, float(i) * 0.12, o.z * 1.2) * 1.5) + lumps * 0.35 * sin(a * 7.0 + i * 0.25)
			st.set_uv(Vector2(float(k) / seg, float(i) / (n - 1))); st.add_vertex(pts[i] + o * r)
	for i in n - 1:
		for k in seg:
			var a := i * (seg + 1) + k; var b := a + seg + 1
			for v in [a, b, a + 1, a + 1, b, b + 1]: st.add_index(v)
	st.generate_normals(); return st.commit()

static func flat(c: Color, rough := 0.7, metal := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new(); m.albedo_color = c; m.roughness = rough; m.metallic = metal; m.metallic_specular = 0.35; m.cull_mode = BaseMaterial3D.CULL_DISABLED; return m

static func put(to: Node3D, mesh: Mesh, m: Material, at := Vector3.ZERO, rot := Vector3.ZERO, size := Vector3.ONE) -> MeshInstance3D:
	var mi := MeshInstance3D.new(); mi.mesh = mesh; mi.material_override = m
	mi.transform = Transform3D(Basis.from_euler(rot * PI / 180.0).scaled_local(size), at); to.add_child(mi); return mi

static func ball(r: float, seg := 24) -> SphereMesh:
	if few: seg = clampi(seg, 6, 14)
	var s := SphereMesh.new(); s.radius = r; s.height = r * 2.0; s.radial_segments = seg; s.rings = seg / 2; return s
static func box(x: float, y: float, z: float, r := 0.012) -> Mesh: return RoundBox.make(Vector3(x, y, z), minf(r, minf(x, minf(y, z)) * 0.45))
static func can(r1: float, r2: float, h: float, seg := 28) -> CylinderMesh:
	var c := CylinderMesh.new(); c.top_radius = r2; c.bottom_radius = r1; c.height = h; c.radial_segments = seg; c.rings = 0; return c
static func ring(inner: float, outer: float) -> TorusMesh:
	var t := TorusMesh.new(); t.inner_radius = inner; t.outer_radius = outer; t.rings = 36; t.ring_segments = 10; return t

# a flat band along points in the plane x = middle, wide to the sides
static func ribbon(pts: Array, wide: Array, thick := 0.014) -> ArrayMesh:
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES); var n := pts.size(); var rows := []
	for i in n:
		var d: Vector3 = (pts[mini(i + 1, n - 1)] - pts[maxi(i - 1, 0)]).normalized(); var side := Vector3.RIGHT; side = (side - d * side.dot(d)).normalized(); var out := d.cross(side) * thick / 2; side *= wide[i] / 2
		rows.append([pts[i] - side + out, pts[i] + side + out, pts[i] + side - out, pts[i] - side - out])
	for i in n - 1:
		for k in 4:
			var a: Vector3 = rows[i][k]; var b: Vector3 = rows[i][(k + 1) % 4]; var c: Vector3 = rows[i + 1][(k + 1) % 4]; var e: Vector3 = rows[i + 1][k]
			st.set_smooth_group(k); for v in [a, c, b, a, e, c]: st.add_vertex(v)
	st.set_smooth_group(9)
	for r in [rows[0], [rows[n - 1][3], rows[n - 1][2], rows[n - 1][1], rows[n - 1][0]]]: for v in [r[0], r[1], r[2], r[0], r[2], r[3]]: st.add_vertex(v)
	st.generate_normals(); return st.commit()
