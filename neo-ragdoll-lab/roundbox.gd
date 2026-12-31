# a box with soft edges, so light catches the corners
class_name RoundBox
extends RefCounted
static var cache := {}
static func make(size: Vector3, r: float) -> Mesh:
	var n := 1 if Shapes.few else 3
	var k := "%s%f%d" % [size, r, n]
	if cache.has(k): return cache[k]
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var pts: Array[float] = []
	for i in n + 1: pts.append(-1.0 + float(i) / n)      # corner part, -1..0
	for face in 6:
		var ax := face / 2; var sg := 1.0 if face % 2 == 0 else -1.0
		var u := (ax + 1) % 3; var v := (ax + 2) % 3
		var m := (n + 1) * 2
		var grid: Array = []
		for j in m:
			for i in m:
				var c := Vector3.ZERO; var o := Vector3.ZERO
				c[ax] = sg * (size[ax] / 2 - r); o[ax] = sg
				for e in [[u, i], [v, j]]:
					var left: bool = e[1] <= n
					var a: float = tan((pts[e[1]] if left else 1.0 - (float(m - 1 - e[1]) / n)) * PI / 4)
					c[e[0]] = (-1.0 if left else 1.0) * (size[e[0]] / 2 - r); o[e[0]] = a
				o = o.normalized()
				grid.append([c + o * r, o])
		for j in m - 1:
			for i in m - 1:
				var a := j * m + i
				var q := [a, a + 1, a + m + 1, a, a + m + 1, a + m]
				if sg > 0: q.reverse()
				for x in q: st.set_normal(grid[x][1]); st.add_vertex(grid[x][0])
	st.index()
	var me := st.commit(); cache[k] = me
	return me
