# LEVEL 2: the old garden in the sky. A button, a block for a plate, two ropes, two plates, then three rooms to think about:
# buttons in an order the flowers know, two scales, and a door that closes again too soon.
class_name OakRoom
extends PuzzleRoom

var press: Gadgets.Press

func _init() -> void:
	super(); sky = [Color(0.22, 0.50, 0.80), Color(0.78, 0.90, 0.95), Color(0.88, 0.93, 0.96)]; title = "The Sky Garden"
	spots = [[99.0, Vector3(0, 0, 3)], [-8.2, Vector3(0, 0, -8.9)], [-20.3, Vector3(0, 0, -21.0)], [-33.6, Vector3(0, -0.6, -34.6)], [-46.6, Vector3(0, 0.6, -47.8)], [-59.4, Vector3(0, 0.6, -60.4)], [-73.6, Vector3(0, 0.6, -74.8)], [-88.6, Vector3(0, 0.6, -89.8)]]
	hints = ["Push the red button with your hand", "The plate needs something heavy on it", "Jump, grab the rope, swing across", "One more rope, then pull yourself up", "Two plates, two blocks", "Four buttons, one right order. The flowers know it", "Both scales have to be exactly right", "That door does not stay open for long"]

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
	# --- 5. four buttons. Count the flowers: one yellow, two red, three white, four blue
	hall(-59.0, -73.0, 0.6); await breathe()
	var paint := {"yellow": Color(1.0, 0.80, 0.18), "red": Color(0.93, 0.28, 0.26), "white": Color(0.96, 0.96, 0.93), "blue": Color(0.28, 0.52, 0.95)}
	for e in [["yellow", -3.7, -68.6, 1], ["red", 3.7, -62.2, 2], ["white", 3.7, -67.6, 3], ["blue", -3.7, -63.4, 4]]:
		bed(Vector3(e[1], 0.6, e[2]), 1.8)
		for i in e[3]: var o := Vector3((i % 2 - 0.5) * 0.9, 0, (i / 2 - 0.5) * 0.9) if e[3] > 1 else Vector3.ZERO; big_flower(Vector3(e[1], 1.0, e[2]) + o, paint[e[0]], 0.75 + 0.12 * ((i * 7) % 3))
		await breathe()
	var places := {"red": -3.7, "blue": -2.0, "yellow": 2.0, "white": 3.7}; order.room = self
	for c in ["yellow", "red", "white", "blue"]: order.add(button(Vector3(places[c], 1.6, -72.4), paint[c]))
	# --- 6. two scales, five blocks: all of them are needed
	hall(-73.0, -88.0, 0.6); await breathe()
	for e in [[-2.7, 45.0], [2.7, 55.0]]:
		var sc := plate(Vector3(e[0], 0.6, -83.2), 2.3, e[1]); fixed("box", Vector3(e[0], 3.0, -87.36), Vector3(2.5, 0.9, 0.08), Color(0.24, 0.26, 0.30), Vector3.ZERO, 1.0, 0.0); tag(self, "0 / %d kg" % e[1], Vector3(e[0], 3.0, -87.3), Vector3.ZERO, 0.0056); sc.sign_ = get_child(-1)
	for i in 5: weights.append(weight(Vector3(-3.4 + 1.7 * i, 0.6, -76.6 - 0.5 * (i % 2)), [15, 30, 10, 25, 20][i], [Color(0.55, 0.78, 0.60), Color(0.90, 0.45, 0.38), Color(0.97, 0.86, 0.50), Color(0.93, 0.62, 0.34), Color(0.50, 0.70, 0.86)][i]))
	await breathe()
	# --- 7. seven seconds: over the wall takes too long, so open the short way first
	hall(-88.0, -114.0, 0.6); await breathe(); timer = button(Vector3(3.2, 1.55, -89.5), Color(0.98, 0.62, 0.20), 6.0); timer.rotation.y = -PI / 2; timer.position = Vector3(4.92, 1.55, -91.4)
	# the wall across: a way over it on the left, a door on the right
	wall(Vector3(0.55, 2.9, -101.0), Vector3(3.7, 4.6, 0.6)); wall(Vector3(4.6, 2.9, -101.0), Vector3(0.8, 4.6, 0.6)); wall(Vector3(-4.75, 2.9, -101.0), Vector3(0.5, 4.6, 0.6)); fixed("box", Vector3(-2.9, 1.38, -101.0), Vector3(3.2, 1.56, 1.6), stone_c); wall(Vector3(3.3, 4.15, -101.0), Vector3(1.9, 2.1, 0.6))
	short = Gadgets.Door.new(); short.room = self; short.position = Vector3(3.3, 1.85, -101.0); short.lift_ = 0.80; add_child(short)
	for i in 5: Shapes.put(short, Shapes.box(0.352, 2.49, 0.15, 0.03), Shapes.flat(Color(0.35, 0.52, 0.62).lightened(0.05 * (i % 2)), 0.8), Vector3(-0.72 + 0.36 * i, 0, 0))
	plate(Vector3(-2.4, 0.6, -110.6)); block(Vector3(3.4, 0.6, -109.0)); await breathe()
	# --- the end: a round lawn with a tree, and light behind the door
	var ez := -118.4
	fixed("can", Vector3(0, 0.1, ez), Vector3(4.6, 1.0, 0), Color(0.36, 0.58, 0.24), Vector3.ZERO, 1.0, 0.0)
	Shapes.put(self, Shapes.lathe([Vector2(0.0, -1.0), Vector2(0.2, -0.8), Vector2(0.5, -0.4), Vector2(0.9, -0.08), Vector2(1.0, 0.0)], 11), Shapes.flat(rock_c, 0.95), Vector3(0, -0.35, ez), Vector3.ZERO, Vector3(4.6, 5.0, 4.6))
	for i in 700: var a := rng.randf() * TAU; var r := sqrt(rng.randf()) * 4.5; if absf(cos(a) * r) > 0.8 or sin(a) * r < 0.0: tufts.append(Transform3D(Basis(Vector3.UP, a * 5.0).scaled(Vector3.ONE * rng.randf_range(0.7, 1.2)), Vector3(cos(a) * r, 0.6, ez + sin(a) * r)))
	fixed("box", Vector3(0, 0.58, -115.2), Vector3(1.6, 0.06, 2.4), trim_c, Vector3.ZERO, 1.0, 0.0); tree(Vector3(-2.2, 0.6, ez - 2.0), 1.3); tree(Vector3(2.7, 0.6, ez - 1.2), 0.9)
	await breathe(); finish_at(Vector3(0, 1.6, -116.8), Vector3(4, 2, 3))
	# --- far around: smaller islands and clouds
	for p in [[-21, 3, -84, 3.4], [22, -2, -98, 3.2], [-19, -4, -118, 2.8], [-19, -4, -14, 3.0], [22, 2, -30, 3.6], [-24, 3, -47, 3.4], [20, -5, -62, 3.0], [17, 4, 4, 2.6], [-15, 1, 14, 2.4]]:
		var at := Vector3(p[0], p[1], p[2]); var r: float = p[3]
		Shapes.put(self, Shapes.lathe([Vector2(0.0, -1.25), Vector2(0.2, -0.95), Vector2(0.45, -0.5), Vector2(0.85, -0.12), Vector2(1.0, 0.0)], 10), Shapes.flat(Color(0.55, 0.50, 0.46), 0.95), at, Vector3.ZERO, Vector3.ONE * r); Shapes.put(self, Shapes.lathe([Vector2(1.0, -0.02), Vector2(1.03, 0.03), Vector2(0.8, 0.09), Vector2(0, 0.13)], 26), Shapes.flat(Color(0.33, 0.55, 0.22), 0.95), at, Vector3.ZERO, Vector3.ONE * r); tree(at + Vector3(0.3, 0.12 * r, 0), r * 0.42)
	await breathe(); clouds()
	kit.many(self, Field.tuft(6, 0.155, 0.075, 0.0085, 1), kit.blade_mat(), tufts, false)

var order := Gadgets.Order.new()
var weights: Array[RigidBody3D] = []
var timer: Gadgets.Press
var short: Gadgets.Door

func big_flower(at: Vector3, c: Color, tall: float) -> void:
	Shapes.put(self, Shapes.can(0.03, 0.025, tall, 8), Shapes.flat(Color(0.30, 0.55, 0.22), 0.9), at + Vector3.UP * tall / 2); var top := at + Vector3.UP * tall
	for i in 6: Shapes.put(self, Shapes.ball(0.13, 12), Shapes.flat(c, 0.7), top + Basis(Vector3.UP, TAU * i / 6) * Vector3(0.17, 0.02, 0), Vector3(0, 60 * i, 0), Vector3(1.0, 0.35, 0.75))
	Shapes.put(self, Shapes.ball(0.09, 12), Shapes.flat(Color(0.98, 0.72, 0.20) if c.b > 0.3 or c.g < 0.5 else Color(0.55, 0.34, 0.14), 0.7), top + Vector3.UP * 0.04)

func wire() -> void:
	doors[1].open = plates[0].on; doors[2].open = plates[1].on and plates[2].on; doors[3].open = order.open; doors[4].open = plates[3].on and plates[4].on; short.open = plates[5].on; doors[5].open = timer.on
func reset() -> void: super(); press.back(); doors[0].open = false; order.back()
