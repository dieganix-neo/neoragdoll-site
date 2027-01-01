# Everybody who plays stands in a row on the trapdoor while the next game is chosen. They are live ragdolls: they walk into the
# picture themselves, and the row makes room whenever somebody joins or leaves.
class_name Lineup
extends Node
const WIDE := 0.80            # metres from one to the next
const FACE := -0.72           # they look at the camera
const ROW := Vector3(0.70, 0, 0.71)      # along the row, left to right on the screen
var app: Node
var folk: Array[RagCat] = []
var t := {}                   # how long each one has been here

func place(i: int) -> Vector3: return ROW * (i - (folk.size() - 1) / 2.0) * WIDE
func add(c: RagCat) -> void:
	if c in folk: return
	folk.append(c); t[c] = 0.0
func leave(c: RagCat) -> void: folk.erase(c); t.erase(c); stop(c)
func clear() -> void:
	for c in folk: if is_instance_valid(c): stop(c)
	folk.clear(); t.clear()
func stop(c: RagCat) -> void: c.wish = Vector3.ZERO; c.sprint = false; c.want_lift = false
func there(c: RagCat) -> bool: return c in folk and c.flat(place(folk.find(c)) - c.motor.global_position).length() < 0.35

func _physics_process(dt: float) -> void:
	for i in folk.size():
		var c := folk[i]
		if not is_instance_valid(c) or c.puppet: continue
		t[c] += dt; var way := c.flat(place(i) - c.motor.global_position); var d := way.length(); c.want_lift = false
		if d > 0.22: c.wish = way.normalized() * clampf(d * 1.6, 0.3, 1.0); c.sprint = d > 2.2; c.aim = way.normalized(); t[c] = 0.0 if t[c] < 1.3 else 9.0
		else:
			c.wish = Vector3.ZERO; c.sprint = false; c.turn_to = FACE; var look: Vector2 = app.lean.look
			c.aim = Basis(Vector3.UP, FACE - look.x * 0.45) * Vector3(0, look.y * 0.25, 1).normalized(); c.want_lift = t[c] > 0.35 and t[c] < 1.3      # hello
