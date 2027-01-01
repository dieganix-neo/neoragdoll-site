# LEVEL 5: The Light Temple. New here: light. Mirrors turn a beam to the eyes in the walls. Everything solid stops it, he does too.
# Green eyes have to wake up, red ones have to stay asleep.
class_name LightRoom
extends PuzzleRoom

var lamps: Array[Gadgets.Lamp] = []
var mirrors: Array[Gadgets.Mirror] = []
var eyes: Array[Gadgets.Eye] = []
var blocks: Array[RigidBody3D] = []
var cell: Gadgets.Door
var shutter: Gadgets.Door
var gatelet: Gadgets.Door
const H := 0.45               # the light runs at this height

func _init() -> void:
	super(); sight = 32.0; fall_y = -9.0; sky = [Color(0.05, 0.09, 0.20), Color(0.46, 0.34, 0.46), Color(0.20, 0.17, 0.28)]; title = "The Light Temple"
	stone_c = Color(0.36, 0.44, 0.50); trim_c = Color(0.74, 0.58, 0.30); rock_c = Color(0.28, 0.32, 0.38); wood_c = Color(0.42, 0.27, 0.19)
	spots = [[99.0, Vector3(0, 0, 3)], [-9.6, Vector3(0, 0, -10.6)], [-24.6, Vector3(0, 0, -25.4)], [-42.6, Vector3(0, 0, -43.4)], [-58.6, Vector3(0, 0, -59.4)], [-80.6, Vector3(0, 0, -81.4)]]
	hints = ["Turn the mirror, wake the eye", "Something is in the way", "First things first", "Glass lets half the light through. The red eye must stay asleep", "Three eyes at once", "One block, and it stands in the wrong place"]

func light_up(e: Environment, s: DirectionalLight3D) -> void:
	e.ambient_light_color = Color(0.56, 0.62, 0.86); e.ambient_light_energy = 0.50; s.light_color = Color(1.0, 0.78, 0.62); s.light_energy = 0.55; s.rotation_degrees = Vector3(-48, 38, 0)

func lamp(at: Vector3, way: Vector3) -> void: var l := Gadgets.Lamp.new(); l.room = self; l.position = at + Vector3.UP * H; l.way = way; add_child(l); lamps.append(l)
func mirror(at: Vector3, state: int, half := false) -> void: var m := Gadgets.Mirror.new(); m.room = self; m.position = at; m.state = state; m.half = half; add_child(m); mirrors.append(m)
func eye(at: Vector3, yaw: float, red := false) -> void: var e := Gadgets.Eye.new(); e.room = self; e.position = at + Vector3.UP * H; e.rotation.y = yaw; e.red = red; add_child(e); eyes.append(e)
const L_ := PI / 2            # an eye in the left wall looks right
const R_ := -PI / 2

func fire(at: Vector3) -> void: # a bowl of fire on a stand
	Shapes.put(self, Shapes.can(0.10, 0.16, 1.1, 10), Shapes.flat(trim_c, 0.5), at + Vector3.UP * 0.55); Shapes.put(self, Shapes.can(0.16, 0.36, 0.24, 16), Shapes.flat(trim_c, 0.5), at + Vector3.UP * 1.2)
	var m := Shapes.flat(Color(1.0, 0.62, 0.22)); m.emission_enabled = true; m.emission = Color(1.0, 0.50, 0.12); m.emission_energy_multiplier = 1.4; Shapes.put(self, Shapes.lathe([Vector2(0.0, 0.0), Vector2(0.24, 0.04), Vector2(0.20, 0.22), Vector2(0.07, 0.46), Vector2(0.0, 0.62)], 8), m, at + Vector3.UP * 1.26)

func build() -> void:
	stone(); rng.seed = 12
	# --- 1. one mirror
	hall(7.6, -9.0, 0.0, 5.0, 4.6, false); wall(Vector3(0, 2.3, 7.3), Vector3(10.0, 4.6, 0.6), false); await breathe()
	lamp(Vector3(-4.6, 0, -3.5), Vector3.RIGHT); mirror(Vector3(3.0, 0, -3.5), 0); eye(Vector3(3.0, 0, -8.33), 0.0); fire(Vector3(-4.2, 0, 5.9)); fire(Vector3(4.2, 0, 5.9)); await breathe()
	# --- 2. two mirrors and a block
	hall(-9.0, -24.0, 0.0, 5.0, 4.6, false); await breathe(); lamp(Vector3(-4.6, 0, -13.5), Vector3.RIGHT); mirror(Vector3(3.0, 0, -13.5), 0); mirror(Vector3(3.0, 0, -20.0), 1); eye(Vector3(-4.93, 0, -20.0), L_); blocks.append(block(Vector3(-1.4, 0, -20.0))); await breathe()
	# --- 3. the cell: its block opens the shutter, but it needs the light first
	hall(-24.0, -42.0, 0.0, 5.0, 4.6, false); await breathe(); lamp(Vector3(4.6, 0, -28.0), Vector3.LEFT); mirror(Vector3(-2.0, 0, -28.0), 1); mirror(Vector3(-2.0, 0, -37.6), 1); eye(Vector3(-4.93, 0, -37.6), L_); eye(Vector3(4.93, 0, -37.6), R_)
	wall(Vector3(1.3, 2.3, -33.0), Vector3(0.6, 4.6, 5.2), false); wall(Vector3(3.3, 2.3, -35.3), Vector3(3.4, 4.6, 0.6), false); wall(Vector3(3.3, 3.55, -30.7), Vector3(3.4, 2.1, 0.6), false); wall(Vector3(1.98, 1.25, -30.7), Vector3(0.76, 2.5, 0.6), false); wall(Vector3(4.6, 1.25, -30.7), Vector3(0.8, 2.5, 0.6), false)
	cell = small_door(Vector3(3.28, 0, -30.7)); cell.lift_ = 0.80; blocks.append(block(Vector3(3.9, 0, -32.9))); plate(Vector3(-3.4, 0, -32.6)); await breathe()
	shutter = Gadgets.Door.new(); shutter.room = self; shutter.size = Vector3(0.12, 1.1, 1.1); shutter.position = Vector3(4.55, 0.56, -37.6); shutter.lift_ = 1.15; add_child(shutter); Shapes.put(shutter, Shapes.box(0.12, 1.1, 1.1, 0.02), Shapes.flat(trim_c, 0.5)); await breathe()
	# --- 4. half mirrors, and an eye that has to sleep
	hall(-42.0, -58.0, 0.0, 5.0, 4.6, false); await breathe(); lamp(Vector3(-4.6, 0, -46.5), Vector3.RIGHT); mirror(Vector3(-2.2, 0, -46.5), 0, true); mirror(Vector3(-2.2, 0, -53.0), 1); mirror(Vector3(2.6, 0, -46.5), 0, true)
	eye(Vector3(-4.93, 0, -53.0), L_); eye(Vector3(2.6, 0, -57.33), 0.0); eye(Vector3(4.93, 0, -46.5), R_, true); eye(Vector3(4.93, 0, -53.0), R_, true); blocks.append(block(Vector3(-0.2, 0, -55.4), 1.1)); await breathe()
	# --- 5. seven mirrors, three eyes. One way of 128 is right (looked for with a small program).
	hall(-58.0, -80.0, 0.0, 5.0, 4.6, false); await breathe(); lamp(Vector3(-4.75, 0, -62.5), Vector3.RIGHT)
	for q in [[0, 0, 0, 1], [1, 1, 1, 1], [1, 2, 1, 0], [2, 0, 0, 0], [2, 1, 0, 0], [0, 1, 1, 0], [2, 2, 0, 0]]: mirror(Vector3([-3.2, 0.0, 3.2][q[0]], 0, -62.5 - 5.8 * q[1]), q[2], q[3] == 1)
	eye(Vector3(-4.93, 0, -68.3), L_); eye(Vector3(-3.2, 0, -79.33), 0.0); eye(Vector3(3.2, 0, -79.33), 0.0); await breathe()
	# --- 6. the block is in the way of one beam, and its weight lets the other one through
	hall(-80.0, -96.0, 0.0, 5.0, 4.6, false); await breathe(); lamp(Vector3(-4.6, 0, -84.5), Vector3.RIGHT); mirror(Vector3(-1.4, 0, -84.5), 0, true); mirror(Vector3(3.0, 0, -84.5), 0); mirror(Vector3(3.0, 0, -91.5), 1)
	eye(Vector3(-4.93, 0, -91.5), L_); eye(Vector3(-1.4, 0, -95.33), 0.0); eye(Vector3(4.93, 0, -91.5), R_, true); blocks.append(block(Vector3(-1.4, 0, -88.4))); plate(Vector3(0.9, 0, -88.0)); await breathe()
	gatelet = Gadgets.Door.new(); gatelet.room = self; gatelet.size = Vector3(1.1, 1.1, 0.12); gatelet.position = Vector3(3.0, 0.56, -88.0); gatelet.lift_ = 1.15; add_child(gatelet); Shapes.put(gatelet, Shapes.box(1.1, 1.1, 0.12, 0.02), Shapes.flat(trim_c, 0.5)); await breathe()
	# --- the end
	island(-96.0, -106.0, 0.0, 4.0); for s: float in [-1.0, 1.0]: fire(Vector3(s * 3.0, 0, -98.0)); fire(Vector3(s * 3.0, 0, -104.4))
	finish_at(Vector3(0, 1.0, -100.6), Vector3(4, 2, 3)); await breathe()
	for p in [[-22, 2, -10, 3.4], [23, -3, -28, 3.8], [-24, -2, -52, 3.6], [22, 4, -66, 3.2], [-17, 3, -92, 3.6], [15, 1, -114, 3.0]]:
		var at := Vector3(p[0], p[1], p[2]); var r: float = p[3]; Shapes.put(self, Shapes.lathe([Vector2(0.0, -1.25), Vector2(0.2, -0.95), Vector2(0.45, -0.5), Vector2(0.85, -0.12), Vector2(1.0, 0.0), Vector2(0.0, 0.03)], 10), Shapes.flat(rock_c, 0.95), at, Vector3.ZERO, Vector3.ONE * r)
		for i in 5: var o := Basis(Vector3.UP, TAU * i / 5 + r) * Vector3(0, 0, r * 0.62); Shapes.put(self, Shapes.can(0.10 * r, 0.09 * r, (0.9 if i % 3 else 0.5) * r, 10), Shapes.flat(stone_c.lightened(0.15), 0.9), at + o + Vector3.UP * (0.45 if i % 3 else 0.25) * r)
		fire(at)
	await breathe(); clouds()

func wire() -> void:
	doors[0].open = eyes[0].on; doors[1].open = eyes[1].on; cell.open = eyes[2].on; shutter.open = plates[0].on; doors[2].open = eyes[3].on
	doors[3].open = eyes[4].on and eyes[5].on and not eyes[6].on and not eyes[7].on; doors[4].open = eyes[8].on and eyes[9].on and eyes[10].on
	gatelet.open = plates[1].on; doors[5].open = eyes[11].on and eyes[12].on and not eyes[13].on
func reset() -> void:
	super(); for m in mirrors: m.back()
	for e in eyes: e.lit = 0.0
