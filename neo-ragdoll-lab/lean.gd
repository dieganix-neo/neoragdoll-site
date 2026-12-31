# How he waits in the menu: back against the oak, arms folded, looking at whatever you point at.
class_name Lean
extends Node
var cat: RagCat
var base := Vector3.ZERO      # the middle of the trapdoor
var look := Vector2.ZERO      # where the pointer is, -1..1
var head := Vector2.ZERO
var t := 0.0
var spin := 0.0
const TILT := 0.27
static func e(x: float, y: float, z: float) -> Quaternion: return Quaternion.from_euler(Vector3(x, y, z) * PI / 180.0)
func pose() -> Dictionary:
	var b := sin(t * 1.5); var k := head
	return {"Spine": e(2, 0, 0), "Chest": e(1.0 + b * 1.1, 0, 0), "Neck": e(6, k.x * 14, 0), "Head": e(5 - k.y * 12 + b * 0.6, k.x * 26, 2.0 * sin(t * 0.4)),
		"UpperArm_L": e(0, -42, -58 + b * 0.8), "LowerArm_L": e(0, -108, 14), "Hand_L": e(0, -12, 0), "UpperArm_R": e(0, 34, 70 - b * 0.8), "LowerArm_R": e(0, 104, 4), "Hand_R": e(0, 12, 0),
		"UpperLeg_L": e(2, 0, 3), "UpperLeg_R": e(-26, 0, 17), "LowerLeg_R": e(16, 0, 0), "Foot_R": e(-8, 0, 0), "Tail1": e(-20, 0, 0)}
func place_at() -> Transform3D:
	# turned round in the wardrobe he stands up straight and steps away from the tree
	var up := clampf(absf(spin) * 1.6, 0.0, 1.0); var tilt := Basis(Vector3.UP, spin) * Basis(Vector3.RIGHT, -TILT * (1.0 - up)); return Transform3D(tilt, base + Vector3(0, 0, -1.33 + 0.35 * up) + tilt * Vector3(0, cat.rest.Hips.y, 0))
func _physics_process(dt: float) -> void:
	t += dt; head = head.lerp(look, 1 - exp(-dt * 4.0))
	if cat and cat.puppet: cat.hold_pose(place_at(), pose())
