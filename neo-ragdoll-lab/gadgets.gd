# Buttons, floor plates, sliding doors: the parts of a puzzle.
class_name Gadgets
extends RefCounted

# a big button on a wall. Any hand pushed into it presses it, and it stays in.
class Press extends Node3D:
	signal pressed
	var room: LabRoom
	var on := false
	var cap: AnimatableBody3D
	var feel := Area3D.new()
	var paint: StandardMaterial3D
	var into := 0.0
	func _ready() -> void:
		Shapes.put(self, Shapes.can(0.38, 0.36, 0.07, 40), Shapes.flat(Color(0.30, 0.33, 0.40)), Vector3(0, 0, 0.035), Vector3(90, 0, 0))
		cap = AnimatableBody3D.new(); cap.collision_layer = 1 | 16; cap.sync_to_physics = false; add_child(cap)
		paint = Shapes.flat(Color(0.95, 0.30, 0.26), 0.35); paint.emission_enabled = true; paint.emission = Color(0.95, 0.30, 0.26); paint.emission_energy_multiplier = 0.25
		Shapes.put(cap, Shapes.lathe([Vector2(0, 0.0), Vector2(0.28, 0.0), Vector2(0.28, 0.08), Vector2(0.255, 0.11), Vector2(0.0, 0.125)], 36), paint, Vector3.ZERO, Vector3(90, 0, 0))
		var cs := CollisionShape3D.new(); var c := CylinderShape3D.new(); c.radius = 0.28; c.height = 0.12; cs.shape = c; cs.rotation.x = PI / 2; cs.position.z = 0.06; cap.add_child(cs)
		cap.position.z = 0.07
		feel.collision_layer = 0; feel.collision_mask = RagCat.LIMB; feel.monitorable = false; var fs := CollisionShape3D.new(); var b := CylinderShape3D.new(); b.radius = 0.36; b.height = 0.20; fs.shape = b; fs.rotation.x = PI / 2; fs.position.z = 0.24; feel.add_child(fs); add_child(feel)
	func _physics_process(dt: float) -> void:
		var hand := false
		if not on:
			for b in feel.get_overlapping_bodies(): if "Hand" in b.name or "LowerArm" in b.name: hand = true
		into = move_toward(into, 1.0 if on or hand else 0.0, dt * 7.0); cap.position.z = 0.07 - 0.065 * into
		if hand and into >= 0.99: on = true; paint.albedo_color = Color(0.36, 0.80, 0.45); paint.emission = paint.albedo_color; room.click(global_position); pressed.emit()
	func back() -> void: on = false; into = 0.0; paint.albedo_color = Color(0.95, 0.30, 0.26); paint.emission = paint.albedo_color

# a plate in the floor. It needs something heavy on it, all the time.
class Plate extends Node3D:
	var room: LabRoom
	var on := false
	var need := 12.0
	var cap: MeshInstance3D
	var ring: MeshInstance3D
	var feel := Area3D.new()
	var paint: StandardMaterial3D
	var into := 0.0
	func _ready() -> void:
		paint = Shapes.flat(Color(0.95, 0.62, 0.20), 0.4); paint.emission_enabled = true; paint.emission = paint.albedo_color; paint.emission_energy_multiplier = 0.25
		ring = Shapes.put(self, Shapes.box(1.36, 0.05, 1.36, 0.02), Shapes.flat(Color(0.30, 0.33, 0.40)), Vector3(0, 0.0, 0)); cap = Shapes.put(self, Shapes.box(1.16, 0.09, 1.16, 0.03), paint, Vector3(0, 0.035, 0))
		feel.collision_layer = 0; feel.collision_mask = RagCat.LOOSE | RagCat.BALL; feel.monitorable = false; var fs := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = Vector3(0.95, 0.3, 0.95); fs.shape = b; fs.position.y = 0.16; feel.add_child(fs); add_child(feel)
	func _physics_process(dt: float) -> void:
		var kg := 0.0
		for b in feel.get_overlapping_bodies(): if b is RigidBody3D: kg += b.mass
		var now := kg >= need
		if now != on: on = now; room.click(global_position); paint.albedo_color = Color(0.36, 0.80, 0.45) if on else Color(0.95, 0.62, 0.20); paint.emission = paint.albedo_color
		into = move_toward(into, 1.0 if on else 0.0, dt * 6.0); cap.position.y = 0.035 - 0.05 * into

# a slab that slides up into the wall while `open` says so
class Door extends AnimatableBody3D:
	var room: LabRoom
	var open := false
	var size := Vector3(1.8, 2.5, 0.22)
	var up := 0.0
	var home := Vector3.ZERO
	var under := Area3D.new()
	var was := false
	func _ready() -> void:
		sync_to_physics = false; collision_layer = 1 | 16; home = position
		var cs := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = size; cs.shape = b; add_child(cs)
		var fs := CollisionShape3D.new(); var f := BoxShape3D.new(); f.size = Vector3(size.x - 0.1, 0.5, 0.5); fs.shape = f; under.add_child(fs); under.collision_layer = 0; under.collision_mask = RagCat.LIMB | RagCat.LOOSE | RagCat.BALL; under.monitorable = false; under.position.y = -size.y / 2 - 0.15; add_child(under)
	func _physics_process(dt: float) -> void:
		if open != was: was = open; room.slide(global_position)
		if open: up = move_toward(up, 1.0, dt * 1.3)
		elif up > 0.0 and not under.has_overlapping_bodies(): up = move_toward(up, 0.0, dt * 1.9)
		position = home + Vector3.UP * size.y * 0.97 * up
