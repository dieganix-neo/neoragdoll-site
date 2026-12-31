# LEVEL 3: The Windworks. New here: fans. The air above one carries him, and blocks too.
class_name WindRoom
extends PuzzleRoom

var fans: Array[Gadgets.Fan] = []

func _init() -> void:
	super(); fall_y = -8.0; sky = [Color(0.36, 0.50, 0.78), Color(1.0, 0.80, 0.62), Color(0.95, 0.76, 0.66)]; title = "The Windworks"
	stone_c = Color(0.86, 0.62, 0.45); trim_c = Color(0.36, 0.47, 0.50); rock_c = Color(0.66, 0.45, 0.35); wood_c = Color(0.50, 0.32, 0.22)
	spots = [[99.0, Vector3(0, 0, 3)], [-7.6, Vector3(0, 4.4, -8.6)], [-20.2, Vector3(0, 9.0, -21.4)], [-39.4, Vector3(0, 8.0, -40.6)], [-53.8, Vector3(0, 8.0, -54.8)], [-67.3, Vector3(0, 16.4, -68.6)], [-79.6, Vector3(1.0, 16.4, -82.0)], [-93.4, Vector3(1.0, 16.4, -96.0)], [-106.2, Vector3(0, 16.0, -108.0)]]
	hints = ["Step into the wind and let it lift you", "The fan needs weight on the plate", "Float across: from one wind into the next", "Blocks can fly too. Look up", "The more weight, the stronger the wind", "The switch swaps which fans turn", "And back again", "Once more", "One fan feeds the other. Is there really no third block?"]

func light_up(e: Environment, s: DirectionalLight3D) -> void:
	e.ambient_light_color = Color(0.86, 0.78, 0.86); s.light_color = Color(1.0, 0.86, 0.68); s.rotation_degrees = Vector3(-40, 42, 0)

func fan(at: Vector3, half: float, high: float, on := true) -> Gadgets.Fan:
	var f := Gadgets.Fan.new(); f.room = self; f.position = at; f.half = half; f.high = high; f.on = on; add_child(f); fans.append(f); return f

# a windmill far away: only to look at
func mill(at: Vector3, k: float, yaw: float) -> void:
	var m := Node3D.new(); m.position = at; m.scale = Vector3.ONE * k; m.rotation.y = yaw; add_child(m)
	Shapes.put(m, Shapes.lathe([Vector2(0.0, -4.5), Vector2(0.5, -3.4), Vector2(1.9, -0.6), Vector2(2.6, -0.1), Vector2(2.6, 0.0), Vector2(0.0, 0.0)], 10), Shapes.flat(rock_c, 0.95))
	Shapes.put(m, Shapes.can(1.15, 0.75, 4.6, 12), Shapes.flat(Color(0.95, 0.90, 0.82), 0.9), Vector3(0, 2.3, 0)); Shapes.put(m, Shapes.can(0.95, 0.05, 1.0, 12), Shapes.flat(Color(0.75, 0.30, 0.24), 0.8), Vector3(0, 5.05, 0))
	var r := Node3D.new(); r.add_to_group("moves"); r.position = Vector3(0, 4.3, 1.05); m.add_child(r); mills.append(r)
	var b := SurfaceTool.new(); b.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 4: var t := Basis(Vector3.BACK, PI / 2 * i); b.append_from(Shapes.box(0.12, 3.2, 0.08, 0.0), 0, Transform3D(t, t * Vector3(0, 1.6, 0))); b.append_from(Shapes.box(0.62, 2.4, 0.04, 0.0), 0, Transform3D(t, t * Vector3(0.36, 1.95, 0)))
	Shapes.put(r, b.commit(), Shapes.flat(Color(0.97, 0.94, 0.88), 0.9))
var mills: Array[Node3D] = []
func _process(dt: float) -> void: for i in mills.size(): mills[i].rotation.z -= dt * (0.5 + 0.13 * i)

func build() -> void:
	stone(); rng.seed = 9
	# --- 1. the first wind: up the cliff
	island(7.6, -7.3, 0.0, 5.0); for s: float in [-1.0, 1.0]: wall(Vector3(s * 4.7, 0.5, 0.15), Vector3(0.6, 1.0, 14.9), false)
	wall(Vector3(0, 0.5, 7.3), Vector3(8.8, 1.0, 0.6), false); fan(Vector3(0, 0, -5.7), 1.4, 5.7); await breathe()
	for p in [Vector3(-3.3, 0, -5.2), Vector3(3.3, 0, 5.2)]: bed(p, 1.7); tree(p + Vector3.UP * 0.45, 0.9); await breathe()
	# --- 2. a fan that stands still until the plate is down
	fixed("box", Vector3(0, 1.7, -13.65), Vector3(10.0, 5.4, 12.7), stone_c); lump(Vector3(0, -1.0, -13.65), 5.6, 7.2); fixed("box", Vector3(0, 4.34, -7.28), Vector3(10.1, 0.14, 0.12), trim_c, Vector3.ZERO, 1.0, 0.0)
	for s: float in [-1.0, 1.0]: wall(Vector3(s * 4.7, 5.0, -13.6), Vector3(0.6, 1.2, 12.0), false)
	plate(Vector3(-2.7, 4.4, -12.6)); block(Vector3(2.7, 4.4, -10.6)); fan(Vector3(0, 4.4, -18.2), 1.4, 5.9, false); bed(Vector3(3.4, 4.4, -17.6), 1.5); tree(Vector3(3.4, 4.85, -17.6), 0.8); await breathe()
	# --- 3. two winds over nothing
	fixed("box", Vector3(0, 4.0, -22.4), Vector3(10.0, 10.0, 4.8), stone_c); lump(Vector3(0, -1.0, -22.4), 5.6, 3.6); fixed("box", Vector3(0, 8.94, -19.98), Vector3(10.1, 0.14, 0.12), trim_c, Vector3.ZERO, 1.0, 0.0)
	for z: float in [-28.4, -35.0]:
		fixed("box", Vector3(0, 0.0, z), Vector3(4.2, 9.0, 4.2), stone_c); fixed("box", Vector3(0, 4.52, z), Vector3(4.4, 0.16, 4.4), trim_c, Vector3.ZERO, 1.0, 0.0); lump(Vector3(0, -4.4, z), 2.4, 2.4); fan(Vector3(0, 4.6, z), 1.85, 6.6); await breathe()
	# --- 4. the plate on the ceiling
	island(-39.0, -53.4, 8.0, 5.0); for s: float in [-1.0, 1.0]: wall(Vector3(s * 4.7, 10.3, -47.0), Vector3(0.6, 4.6, 12.4))
	gate(-53.1, 8.0, 4.4); await breathe()
	fan(Vector3(-2.2, 8.0, -49.2), 1.0, 5.2); block(Vector3(2.3, 8.0, -44.0))
	var over := fixed("box", Vector3(-2.2, 11.75, -49.2), Vector3(1.7, 0.3, 1.7), trim_c, Vector3.ZERO, 1.0, 0.0); over.collision_layer = 1
	var arm := fixed("box", Vector3(-3.75, 11.75, -49.2), Vector3(1.5, 0.22, 0.4), trim_c, Vector3.ZERO, 1.0, 0.0); arm.collision_layer = 1
	plate(Vector3(-2.2, 11.6, -49.2)).rotation.x = PI; bed(Vector3(3.4, 8.0, -51.2), 1.5); tree(Vector3(3.4, 8.45, -51.2), 0.8); await breathe()
	# --- 5. every block on the plate makes the wind stronger. The third one waits on a shelf.
	island(-53.4, -67.2, 8.0, 5.6); for s: float in [-1.0, 1.0]: wall(Vector3(s * 5.3, 13.4, -60.3), Vector3(0.6, 10.8, 13.8), false)
	strong = fan(Vector3(0, 8.0, -64.7), 1.5, 2.2, false); fixed("box", Vector3(-3.45, 12.85, -62.9), Vector3(3.1, 0.3, 6.8), stone_c); fixed("box", Vector3(-3.45, 13.02, -62.9), Vector3(3.2, 0.06, 6.9), trim_c, Vector3.ZERO, 1.0, 0.0)
	plate(Vector3(2.9, 8.0, -57.6), 2.3); for q in [Vector3(-3.2, 8.0, -56.4), Vector3(-1.2, 8.0, -58.0), Vector3(-3.1, 13.05, -61.0)]: threes.append(block(q))
	await breathe()
	# --- 6. the fans take turns
	fixed("box", Vector3(0, 11.4, -69.8), Vector3(11.2, 10.0, 5.2), stone_c); fixed("box", Vector3(0, 16.34, -67.18), Vector3(11.3, 0.14, 0.12), trim_c, Vector3.ZERO, 1.0, 0.0); lump(Vector3(0, 6.4, -69.8), 5.6, 4.0); swap_at(Vector3(2.4, 16.4, -70.6))
	for i in 3:
		var z: float = [-76.4, -89.8, -103.2][i]; fixed("box", Vector3(0, 7.4, z), Vector3(4.2, 9.0, 4.2), stone_c); fixed("box", Vector3(0, 11.92, z), Vector3(4.4, 0.16, 4.4), trim_c, Vector3.ZERO, 1.0, 0.0); lump(Vector3(0, 3.0, z), 2.4, 2.4); turns.append(fan(Vector3(0, 12.0, z), 1.85, 6.6, false)); await breathe()
	for z: float in [-83.1, -96.5]: fixed("box", Vector3(0, 15.4, z), Vector3(5.6, 2.0, 6.6), stone_c); fixed("box", Vector3(0, 16.34, z), Vector3(5.72, 0.14, 6.72), trim_c, Vector3.ZERO, 1.0, 0.0); fixed("box", Vector3(0, 16.405, z), Vector3(5.5, 0.03, 6.5), stone_c); lump(Vector3(0, 14.4, z), 2.8, 3.3); swap_at(Vector3(-1.7, 16.42, z)); await breathe()
	# --- 7. one fan feeds the other
	hall(-107.0, -124.0, 16.0, 5.0, 7.6, false); await breathe()
	last_ = [fan(Vector3(-2.7, 16.0, -114.4), 1.1, 6.0, false), fan(Vector3(2.7, 16.0, -119.6), 1.1, 6.0, false)]
	for q: Array in [[-2.7, -114.4], [2.7, -119.6]]:
		var o2 := fixed("box", Vector3(q[0], 20.95, q[1]), Vector3(1.7, 0.3, 1.7), trim_c, Vector3.ZERO, 1.0, 0.0); o2.collision_layer = 1; var a2 := fixed("box", Vector3(signf(q[0]) * 4.3, 20.95, q[1]), Vector3(1.6, 0.22, 0.4), trim_c, Vector3.ZERO, 1.0, 0.0); a2.collision_layer = 1; plate(Vector3(q[0], 20.8, q[1])).rotation.x = PI
	fixed("box", Vector3(-3.3, 18.85, -118.45), Vector3(3.4, 0.3, 5.7), stone_c); fixed("box", Vector3(-3.3, 19.02, -118.45), Vector3(3.5, 0.06, 5.8), trim_c, Vector3.ZERO, 1.0, 0.0)
	plate(Vector3(2.7, 16.0, -112.2)); for q in [Vector3(3.6, 16.0, -109.0), Vector3(-3.4, 16.0, -109.4), Vector3(-2.7, 19.05, -119.4)]: finals.append(block(q))
	await breathe()
	# --- the end
	island(-124.0, -132.6, 16.0, 3.6); turf(Vector3(0, 16.0, -129.2), 6.6, 5.6, 14.0); for s: float in [-1.0, 1.0]: tree(Vector3(s * 2.7, 16.0, -131.4), 1.0)
	finish_at(Vector3(0, 17.0, -128.0), Vector3(4, 2, 3)); await breathe()
	for p in [[-24, -2, -12, 1.5, 0.8], [26, 0, -30, 1.9, -0.7], [-28, 5, -50, 2.0, 0.6], [24, 9, -72, 1.9, -0.6], [-25, 10, -92, 2.0, 0.6], [23, 12, -112, 1.8, -0.4], [-14, 13, -150, 2.2, 0.1]]: mill(Vector3(p[0], p[1], p[2]), p[3], p[4]); await breathe()
	clouds(); kit.many(self, Field.tuft(6, 0.155, 0.075, 0.0085, 1), kit.blade_mat(), tufts, false)

# rock hanging under a tower
func lump(at: Vector3, half: float, long: float) -> void:
	Shapes.put(self, Shapes.lathe([Vector2(0.0, -1.0), Vector2(0.16, -0.86), Vector2(0.34, -0.60), Vector2(0.62, -0.34), Vector2(0.88, -0.12), Vector2(1.0, 0.0)], 9), Shapes.flat(rock_c, 0.95), at, Vector3(0, 20, 0), Vector3(half * 1.12, 6.5, long * 1.12))

var strong: Gadgets.Fan
var turns: Array = []
var last_: Array = []
var threes: Array = []
var finals: Array = []
var orange := false
var swaps: Array[Gadgets.Press] = []
const PAINT := [Color(0.25, 0.62, 0.95), Color(1.0, 0.56, 0.16)]
func swap_at(at: Vector3) -> void:
	fixed("box", at + Vector3(0, 0.7, -0.17), Vector3(0.95, 1.4, 0.3), trim_c, Vector3.ZERO, 1.0, 0.0); var p := Gadgets.Press.new(); p.room = self; p.flips = true; p.own = PAINT[1]; p.position = at + Vector3(0, 0.95, -0.02); add_child(p); swaps.append(p); p.pressed.connect(func(): set_swap(not orange))
func set_swap(on: bool) -> void:
	orange = on; for p in swaps: p.tint(PAINT[0 if on else 1])

func wire() -> void:
	fans[1].on = plates[0].on; doors[0].open = plates[1].on
	# 5: by the number of blocks. He himself is worth nothing here.
	var n := 0; for b in plates[2].feel.get_overlapping_bodies(): n += int(b in threes)
	strong.on = n > 0; strong.goal = [2.2, 2.2, 6.0, 10.6][n]
	# 6: first and last one way, the middle one the other
	turns[0].on = orange; turns[1].on = not orange; turns[2].on = orange
	last_[0].on = plates[5].on; last_[1].on = plates[3].on; doors[1].open = plates[4].on
func reset() -> void: super(); set_swap(false)
