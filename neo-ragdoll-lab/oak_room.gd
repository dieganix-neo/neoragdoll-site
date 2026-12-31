# LEVEL 2: the old garden in the sky. A button, a block for a plate, two ropes, and one last door.
class_name OakRoom
extends PuzzleRoom

var press: Gadgets.Press

func _init() -> void:
	super(); sky = [Color(0.22, 0.50, 0.80), Color(0.78, 0.90, 0.95), Color(0.88, 0.93, 0.96)]; title = "The Sky Garden"
	spots = [[99.0, Vector3(0, 0, 3)], [-8.2, Vector3(0, 0, -8.9)], [-20.3, Vector3(0, 0, -21.0)], [-33.6, Vector3(0, -0.6, -34.6)], [-46.6, Vector3(0, 0.6, -47.8)]]
	hints = ["Push the red button with your hand", "The plate needs something heavy on it", "Jump, grab the rope, swing across", "One more rope, then pull yourself up", "Two plates, two blocks"]

func build() -> void:
	stone(); rng.seed = 4
	# --- 1. the button
	island(7.6, -7.3, 0.0, 5.6)
	for s: float in [-1.0, 1.0]: wall(Vector3(s * 5.3, 2.3, 0), Vector3(0.6, 4.6, 14.6))
	wall(Vector3(0, 2.3, 7.3), Vector3(10.0, 4.6, 0.6)); gate(-7.3, 0.0, 5.0)
	press = Gadgets.Press.new(); press.room = self; press.position = Vector3(1.75, 0.95, -7.0); add_child(press); press.pressed.connect(func(): doors[0].open = true)
	await breathe()
	for p in [Vector3(-3.7, 0, -5.4), Vector3(3.9, 0, 5.6)]: bed(p, 1.7); tree(p + Vector3.UP * 0.45, 1.0); await breathe()
	bed(Vector3(-3.9, 0, 5.6), 1.7)
	# --- 2. the block and the plate
	island(-7.7, -19.6, 0.0, 5.6)
	for s: float in [-1.0, 1.0]: wall(Vector3(s * 5.3, 2.3, -13.45), Vector3(0.6, 4.6, 11.7))
	gate(-19.3, 0.0, 5.0); await breathe()
	plate(Vector3(-2.7, 0.0, -15.6)); block(Vector3(2.9, 0, -11.4)); bed(Vector3(3.9, 0, -17.6), 1.7); tree(Vector3(3.9, 0.45, -17.6), 0.9); bed(Vector3(-3.9, 0, -9.0), 1.7)
	await breathe()
	# --- 3. the ropes
	island(-19.6, -24.0, 0.0, 3.4); rope(-28.3, 8.6, 1.15); await breathe()
	island(-32.9, -37.0, -0.6, 3.4); bed(Vector3(-2.6, -0.6, -36.0), 1.3); tree(Vector3(-2.6, -0.15, -36.0), 0.8); rope(-40.8, 8.0, 0.75); await breathe()
	# --- 4. two plates, and the last door
	island(-44.8, -59.0, 0.6, 5.6)
	for s: float in [-1.0, 1.0]: wall(Vector3(s * 5.3, 2.9, -53.1), Vector3(0.6, 4.6, 11.3))
	gate(-58.7, 0.6, 5.0); await breathe()
	plate(Vector3(-2.6, 0.6, -55.6)); plate(Vector3(2.6, 0.6, -55.6)); block(Vector3(-3.3, 0.6, -50.2))
	fixed("box", Vector3(3.55, 0.6 + 0.75, -50.2), Vector3(2.9, 1.5, 2.9), stone_c); turf(Vector3(4.6, 2.1, -50.2), 0.6, 2.8, 26.0); block(Vector3(3.3, 2.1, -50.2)); await breathe()
	# --- the end: a round lawn with a tree, and light behind the door
	fixed("can", Vector3(0, 0.1, -63.4), Vector3(4.6, 1.0, 0), Color(0.36, 0.58, 0.24), Vector3.ZERO, 1.0, 0.0)
	Shapes.put(self, Shapes.lathe([Vector2(0.0, -1.0), Vector2(0.2, -0.8), Vector2(0.5, -0.4), Vector2(0.9, -0.08), Vector2(1.0, 0.0)], 11), Shapes.flat(Color(0.55, 0.50, 0.46), 0.95), Vector3(0, -0.35, -63.4), Vector3.ZERO, Vector3(4.6, 5.0, 4.6))
	for i in 700: var a := rng.randf() * TAU; var r := sqrt(rng.randf()) * 4.5; if absf(cos(a) * r) > 0.8 or sin(a) * r < 0.0: tufts.append(Transform3D(Basis(Vector3.UP, a * 5.0).scaled(Vector3.ONE * rng.randf_range(0.7, 1.2)), Vector3(cos(a) * r, 0.6, -63.4 + sin(a) * r)))
	fixed("box", Vector3(0, 0.58, -60.2), Vector3(1.6, 0.06, 2.4), trim_c, Vector3.ZERO, 1.0, 0.0); tree(Vector3(-2.2, 0.6, -65.4), 1.3); tree(Vector3(2.7, 0.6, -64.6), 0.9)
	await breathe()
	finish_at(Vector3(0, 1.6, -61.6), Vector3(4, 2, 3))
	# --- far around: smaller islands and clouds
	for p in [[-19, -4, -14, 3.0], [22, 2, -30, 3.6], [-24, 3, -47, 3.4], [20, -5, -62, 3.0], [17, 4, 4, 2.6], [-15, 1, 14, 2.4]]:
		var at := Vector3(p[0], p[1], p[2]); var r: float = p[3]
		Shapes.put(self, Shapes.lathe([Vector2(0.0, -1.25), Vector2(0.2, -0.95), Vector2(0.45, -0.5), Vector2(0.85, -0.12), Vector2(1.0, 0.0)], 10), Shapes.flat(Color(0.55, 0.50, 0.46), 0.95), at, Vector3.ZERO, Vector3.ONE * r); Shapes.put(self, Shapes.lathe([Vector2(1.0, -0.02), Vector2(1.03, 0.03), Vector2(0.8, 0.09), Vector2(0, 0.13)], 26), Shapes.flat(Color(0.33, 0.55, 0.22), 0.95), at, Vector3.ZERO, Vector3.ONE * r); tree(at + Vector3(0.3, 0.12 * r, 0), r * 0.42)
	await breathe(); clouds()
	kit.many(self, Field.tuft(6, 0.155, 0.075, 0.0085, 1), kit.blade_mat(), tufts, false)

func wire() -> void: doors[1].open = plates[0].on; doors[2].open = plates[1].on and plates[2].on
func reset() -> void: super(); press.back(); doors[0].open = false
