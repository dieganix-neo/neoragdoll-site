# LEVEL 7: The Echo. New here: he records himself, and his echo does it all again while he does something else.
class_name EchoRoom
extends PuzzleRoom

var desks: Array[Echo.Desk] = []
var cell: Gadgets.Door
var lock_a: Gadgets.Door
var pair: Array[Gadgets.Press] = []
var both := false
const Y := 3.1                # from the ledge on everything is higher
const BLUE := Color(0.36, 0.62, 1.0)
const GOLD := Color(1.0, 0.62, 0.22)

func _init() -> void:
	super(); sight = 34.0; fall_y = -10.0; sky = [Color(0.10, 0.06, 0.22), Color(0.36, 0.62, 0.66), Color(0.20, 0.16, 0.34)]; title = "The Echo"
	stone_c = Color(0.44, 0.36, 0.58); trim_c = Color(0.22, 0.56, 0.58); rock_c = Color(0.28, 0.24, 0.40); wood_c = Color(0.46, 0.30, 0.34)
	spots = [[99.0, Vector3(0, 0, 3)], [-9.6, Vector3(0, 0, -10.4)], [-25.6, Vector3(0, 0, -26.4)], [-39.6, Vector3(0, Y, -40.4)], [-55.6, Vector3(0, Y, -56.4)], [-75.6, Vector3(0, Y, -76.4)]]
	hints = ["Push RECORD. Your echo does what you do next", "Two echoes. Who goes first?", "Too high. Somebody could give you a leg up", "Both buttons at the same moment", "The echo has all the time. One plate, then the other", "Three plates, two echoes, one block"]

func light_up(e: Environment, s: DirectionalLight3D) -> void:
	e.ambient_light_color = Color(0.66, 0.60, 0.92); e.ambient_light_energy = 0.60; s.light_color = Color(0.80, 0.94, 1.0); s.light_energy = 0.60; s.rotation_degrees = Vector3(-50, -36, 0)
func desk(at: Vector3, c: Color, secs := 10.0) -> void: var d := Echo.Desk.new(); d.room = self; d.tint = c; d.secs = secs; d.position = at; add_child(d); desks.append(d)
func crystal(at: Vector3, k: float, c := Color(0.30, 0.85, 0.80)) -> void:
	var m := Shapes.flat(c, 0.25); m.emission_enabled = true; m.emission = c; m.emission_energy_multiplier = 0.55
	for i in 4: var a := Basis(Vector3.UP, TAU * i / 4 + at.x) * Basis(Vector3.RIGHT, 0.0 if i == 0 else 0.42); Shapes.put(self, Shapes.lathe([Vector2(0.0, -0.1), Vector2(0.16, 0.0), Vector2(0.17, 0.62), Vector2(0.0, 0.98)], 6), m, at, a.get_euler() * 180.0 / PI, Vector3.ONE * k * (1.0 if i == 0 else 0.6))

func build() -> void:
	stone(); rng.seed = 33
	# --- 1. the echo stands on the plate
	hall(7.6, -9.0, 0.0, 5.0, 4.6, false); wall(Vector3(0, 2.3, 7.3), Vector3(10.0, 4.6, 0.6), false); await breathe()
	desk(Vector3(-2.6, 0, 0.0), BLUE, 8.0); plate(Vector3(3.3, 0, 1.0), 1.5); crystal(Vector3(4.2, 0, 6.2), 1.3); crystal(Vector3(-4.3, 0, -7.6), 1.0); await breathe()
	# --- 2. two echoes: one lets the other one in
	hall(-9.0, -25.0, 0.0, 5.0, 4.6, false); await breathe(); wall(Vector3(1.3, 2.3, -20.0), Vector3(0.6, 4.6, 5.2), false); wall(Vector3(3.3, 2.3, -22.3), Vector3(3.4, 4.6, 0.6), false); wall(Vector3(3.3, 3.55, -17.7), Vector3(3.4, 2.1, 0.6), false); wall(Vector3(1.98, 1.25, -17.7), Vector3(0.76, 2.5, 0.6), false); wall(Vector3(4.6, 1.25, -17.7), Vector3(0.8, 2.5, 0.6), false)
	cell = small_door(Vector3(3.28, 0, -17.7)); cell.lift_ = 0.80; desk(Vector3(-3.2, 0, -13.2), BLUE); desk(Vector3(3.2, 0, -13.2), GOLD); plate(Vector3(-3.2, 0, -19.6), 1.5); plate(Vector3(3.3, 0, -20.4), 1.5); await breathe()
	# --- 3. a leg up
	island(-25.0, -39.0, 0.0, 5.6); for s: float in [-1.0, 1.0]: wall(Vector3(s * 5.3, 4.0, -32.0), Vector3(0.6, 8.0, 14.0), false)
	fixed("box", Vector3(0, Y / 2, -36.0), Vector3(10.0, Y, 6.0), stone_c); fixed("box", Vector3(0, Y - 0.06, -32.97), Vector3(10.0, 0.14, 0.10), trim_c, Vector3.ZERO, 1.0, 0.0); gate(-38.7, Y, 5.0); desk(Vector3(2.8, 0, -29.0), BLUE, 8.0); crystal(Vector3(4.2, 0, -32.2), 1.0); await breathe()
	# --- 4. two hands at once
	hall(-39.0, -55.0, Y, 5.0, 4.6, false); await breathe(); desk(Vector3(0, Y, -44.6), GOLD, 9.0)
	for s: float in [-1.0, 1.0]: var p := button(Vector3(s * 4.97, Y + 0.95, -50.6), Gadgets.SHORT, 1.6); p.rotation.y = -s * PI / 2; pair.append(p)
	crystal(Vector3(-4.3, Y, -53.6), 1.0); crystal(Vector3(4.3, Y, -40.6), 1.0); await breathe()
	# --- 5. the lock: its second door opens only when the first plate is free again
	hall(-55.0, -75.0, Y, 5.0, 4.6, false); await breathe(); wall(Vector3(1.3, Y + 2.3, -66.6), Vector3(0.6, 4.6, 9.2), false); for z: float in [-62.0, -71.0]: wall(Vector3(3.3, Y + 3.55, z), Vector3(3.4, 2.1, 0.6), false); wall(Vector3(1.98, Y + 1.25, z), Vector3(0.76, 2.5, 0.6), false); wall(Vector3(4.6, Y + 1.25, z), Vector3(0.8, 2.5, 0.6), false)
	wall(Vector3(-2.0, Y + 2.3, -71.0), Vector3(6.0, 4.6, 0.6), false); await breathe()
	lock_a = small_door(Vector3(3.28, Y, -62.0)); lock_a.lift_ = 0.80; cell_b = small_door(Vector3(3.28, Y, -71.0)); cell_b.lift_ = 0.80; desk(Vector3(-1.2, Y, -59.0), BLUE, 14.0); plate(Vector3(-3.3, Y, -62.0), 1.5); plate(Vector3(-3.3, Y, -68.8), 1.5); await breathe()
	# --- 6. everything together
	hall(-75.0, -95.0, Y, 5.0, 4.6, false); await breathe(); desk(Vector3(-2.6, Y, -79.4), BLUE, 12.0); desk(Vector3(2.6, Y, -79.4), GOLD, 12.0); for x: float in [-3.0, 0.0, 3.0]: plate(Vector3(x, Y, -90.6), 1.5)
	fixed("box", Vector3(-3.8, Y + 1.55, -85.0), Vector3(2.4, 3.1, 2.6), stone_c); fixed("box", Vector3(-3.8, Y + 3.04, -85.0), Vector3(2.5, 0.14, 2.7), trim_c, Vector3.ZERO, 1.0, 0.0); block(Vector3(-4.0, Y + 3.12, -85.0)); await breathe()
	# --- the end
	island(-95.0, -105.0, Y, 4.0); for s: float in [-1.0, 1.0]: crystal(Vector3(s * 3.1, Y, -97.0), 1.1); crystal(Vector3(s * 3.1, Y, -103.4), 1.4, Color(0.72, 0.45, 1.0))
	finish_at(Vector3(0, Y + 1.0, -99.8), Vector3(4, 2, 3)); await breathe()
	for p in [[-20, 3, -8, 3.6], [21, -2, -26, 4.0], [-22, 5, -48, 3.8], [20, 2, -66, 3.6], [-19, 6, -88, 4.0], [18, 3, -108, 3.4]]:
		var at := Vector3(p[0], p[1], p[2]); var r: float = p[3]; Shapes.put(self, Shapes.lathe([Vector2(0.0, -1.25), Vector2(0.2, -0.95), Vector2(0.45, -0.5), Vector2(0.85, -0.12), Vector2(1.0, 0.0), Vector2(0.0, 0.03)], 10), Shapes.flat(rock_c, 0.95), at, Vector3.ZERO, Vector3.ONE * r); crystal(at, r * 0.9, Color(0.30, 0.85, 0.80) if int(p[0]) % 2 else Color(0.72, 0.45, 1.0))
	doors[2].hide(); doors[4].hide(); await breathe(); clouds()
var cell_b: Gadgets.Door

func wire() -> void:
	doors[0].open = plates[0].on; cell.open = plates[1].on; doors[1].open = plates[1].on and plates[2].on; doors[2].open = true
	if pair[0].on and pair[1].on and not both: both = true; noise.emit(doors[3].global_position, 1.0, "good")
	doors[3].open = both; lock_a.open = plates[3].on; cell_b.open = plates[4].on and not plates[3].on; doors[4].open = true
	doors[5].open = plates[5].on and plates[6].on and plates[7].on
func reset() -> void:
	super(); both = false
	for d in desks: d.back()
