# What the stages of the mode Fight share: one painted mesh for everything that stands still, and plain boxes to bump into.
class_name Stage
extends LabRoom
const Brush := TruckRoom.Brush
var b: TruckRoom.Brush
var base: StaticBody3D
var toss := 0.8              # how high a computer player throws somebody out

func begin(friction := 1.0) -> void:
	b = Brush.new(); base = StaticBody3D.new(); base.collision_layer = 1 | 16; base.physics_material_override = fric(friction); add_child(base)
func hard(at: Vector3, size: Vector3, turn_ := Basis()) -> void:
	var cs := CollisionShape3D.new(); var s := BoxShape3D.new(); s.size = size; cs.shape = s; cs.transform = Transform3D(turn_, at); base.add_child(cs)
func both(at: Vector3, size: Vector3, c: Color, turn_ := Basis()) -> void: b.box(at, size, c, turn_); hard(at, size, turn_)
func hull(pts: Array) -> void:
	var cs := CollisionShape3D.new(); var s := ConvexPolygonShape3D.new(); s.points = PackedVector3Array(pts); cs.shape = s; base.add_child(cs)
static func paint(alpha := 1.0) -> StandardMaterial3D:
	var m := Shapes.flat(Color(1, 1, 1, alpha), 0.9); m.vertex_color_use_as_albedo = true
	if alpha < 1.0: m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; m.cull_mode = BaseMaterial3D.CULL_BACK
	return m
func show_(to: Node3D, brush: TruckRoom.Brush, shadow := true, alpha := 1.0) -> MeshInstance3D:
	var mi := MeshInstance3D.new(); mi.mesh = brush.done(); mi.material_override = paint(alpha); to.add_child(mi)
	if not shadow: mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi
# stairs that look like steps and feel like a slope, so nobody's feet catch. From one point to another, so wide
func stairs(from: Vector3, to: Vector3, wide: float, n: int, c: Color, open := true) -> void:
	var d := Vector3(to.x - from.x, 0, to.z - from.z); var way := d.normalized(); var side := Vector3(way.z, 0, -way.x) * wide / 2; var turn_ := Basis.looking_at(way, Vector3.UP)
	for i in n:
		var p := from.lerp(to, (i + 0.5) / n); p.y = lerpf(from.y, to.y, (i + 1.0) / n)
		b.box(p - Vector3.UP * (0.03 if open else 0.09), Vector3(wide, 0.06 if open else 0.18, d.length() / n * (0.86 if open else 1.02)), c if open or i % 2 else c.lightened(0.05), turn_)
	for s: float in [-1.0, 1.0]: b.line(from + side * s * 1.02 + Vector3.UP * 0.02, to + side * s * 1.02 - Vector3.UP * 0.06, 0.13, c.darkened(0.12))
	var low := minf(from.y, to.y) - 0.3; var pts := []
	for s: float in [-1.0, 1.0]: pts.append_array([from + side * s, to + side * s, Vector3(from.x, low, from.z) + side * s, Vector3(to.x, low, to.z) + side * s])
	hull(pts)

# can somebody stand there without being in danger? The computer players ask this before every step.
func safe(c: RagCat, p: Vector3) -> bool: return not c.ray(p + Vector3.UP * 2.6, p + Vector3.DOWN * 1.6).is_empty()
# the way to the nearest place where somebody can be thrown out, when none is close. Zero: away from the middle
func way_out(_p: Vector3) -> Vector3: return Vector3.ZERO
# a place to get away from, and the way out: zero when he is all right
func way_up(_c: RagCat) -> Vector3: return Vector3.ZERO
# the lowest part of him
func low(c: RagCat) -> float:
	var y := 99.0
	for n in c.order: y = minf(y, c.bones[n].global_position.y)
	return y
