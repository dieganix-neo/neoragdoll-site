# RIG 1: the animated rig. Plain keyframes, no physics at all.
# Every pose is a turn per bone, measured from the T-pose, in the cat's own axes
# (x = its left, y = up, z = forward).
class_name CatAnim
extends RefCounted

const T := 0.125
# thigh, knee, ankle for the LEFT leg over one full stride. The right leg is half a stride later.
const WALK := {
	"thigh": [-32., -20., -7., 6., 18., 2., -26., -40.],
	"knee": [14., 20., 17., 14., 24., 64., 62., 30.],
	"foot": [12., 0., -10., -20., -22., -8., -10., 6.],
	"arm": [22., 16., 0., -14., -24., -16., 0., 16.],
	"elbow": [22., 20., 16., 22., 34., 32., 22., 20.],
	"bob": [-.012, -.02, 0., .012, -.012, -.02, 0., .012]}
const RUN := {
	"thigh": [-42., -10., 22., 38., 24., -18., -54., -58.],
	"knee": [20., 28., 14., 24., 76., 100., 84., 44.],
	"foot": [14., -18., -34., -22., 0., 4., 4., 10.],
	"arm": [42., 30., 0., -26., -44., -28., 0., 28.],
	"elbow": [78., 74., 66., 70., 84., 84., 76., 76.],
	"bob": [-.02, -.035, -.01, .03, .02, -.035, -.01, .03]}

var pose := {}          # bone -> Quaternion
var bob := 0.0
var phase := 0.0
var clock := 0.0
var run := 0.0          # 0 walk .. 1 run
var amount := 0.0       # how big the steps are
var air := 0.0
var crouch := 0.0
var high_step := 0.0    # lifts the swinging foot higher when the body sits low
var belly := 0.0         # sliding over an edge on his belly, legs trailing
var curl := 0.0         # tucked up, used while getting up

static func key(a: Array, p: float) -> float:
	var f := fposmod(p, 1.0) * a.size()
	var i := int(f)
	var n := a.size()
	return cubic_interpolate(a[i % n], a[(i + 1) % n], a[(i + n - 1) % n], a[(i + 2) % n], f - i)

static func q(x: float, y := 0.0, z := 0.0) -> Quaternion:
	return Quaternion(Basis.from_euler(Vector3(deg_to_rad(x), deg_to_rad(y), deg_to_rad(z)), EULER_ORDER_YXZ))

func leg(side: String, p: float, dir: Vector3, turn := 0.0) -> void:
	var th := lerpf(key(WALK.thigh, p), key(RUN.thigh, p), run) * amount
	var kn := lerpf(key(WALK.knee, p), key(RUN.knee, p), run) * amount
	var an := lerpf(key(WALK.foot, p), key(RUN.foot, p), run) * amount
	var up := (1.0 - planted(p)) * high_step * amount * maxf(0.0, sin((p - 0.5) * TAU))
	th -= 26.0 * up; kn += 46.0 * up
	var s := 1.0 if side == "L" else -1.0
	var base := -3.0 - crouch * 48.0
	kn += 7.0 + crouch * 92.0; an += -4.0 - crouch * 44.0
	th *= (1.0 - air) * (1.0 - curl)
	base = lerpf(base, -66.0 - 10.0 * s, air); kn = lerpf(kn, 92.0 + 8.0 * s, air); an = lerpf(an, 6.0, air)
	base = lerpf(base, -70.0, curl); kn = lerpf(kn, 95.0, curl); an = lerpf(an, -22.0, curl)
	base = lerpf(base, 16.0, belly); kn = lerpf(kn, 14.0, belly); an = lerpf(an, 30.0, belly)
	# the leg swings along the way he is going, so side steps and backing up use the same clip
	var axis := Vector3(dir.z, 0, -dir.x)
	axis = axis.normalized() if axis.length() > 0.1 else Vector3.RIGHT
	var odd := 1.0 - maxf(0.0, axis.x)
	base -= kn * 0.45 * odd * amount
	pose["UpperLeg_" + side] = Quaternion(axis, deg_to_rad(th * lerpf(1.0, 0.7, odd))) * q(base, turn, 3.0 * s)
	pose["LowerLeg_" + side] = q(kn)
	pose["Foot_" + side] = q(an)

# 1 while a foot at this point of the stride should be on the floor
func planted(p: float) -> float:
	p = fposmod(p, 1.0)
	var w := lerpf(0.50, 0.32, run)
	return clampf(minf(p + 0.04, w - p) * 14.0, 0.0, 1.0) if p < 0.96 else clampf((p - 0.96) * 14.0, 0, 1)

func update(dt: float, speed: float, dir: Vector3, turning: float) -> void:
	clock += dt
	var step_len := lerpf(0.45, 0.88, run)
	var want := smoothstep(0.12, 1.6, speed)
	want = maxf(want, clampf(absf(turning) * 0.35, 0, 0.45))
	amount = lerpf(amount, want, 1 - exp(-dt * 12))
	run = lerpf(run, smoothstep(3.3, 5.6, speed), 1 - exp(-dt * 8))
	var rate := maxf(speed, absf(turning) * 0.35) / (2.0 * step_len * maxf(amount, 0.5))
	phase = fposmod(phase + clampf(rate, 0.0, 3.7) * dt, 1.0)
	if amount < 0.03: phase = 0.18
	var br := sin(clock * 2.1)
	leg("L", phase, dir); leg("R", phase + 0.5, dir)
	bob = lerpf(key(WALK.bob, phase), key(RUN.bob, phase), run) * amount
	for side in ["L", "R"]:
		var s := 1.0 if side == "L" else -1.0
		var p := phase if side == "L" else phase + 0.5
		var sw := lerpf(key(WALK.arm, p), key(RUN.arm, p), run) * amount
		var el := lerpf(16.0, lerpf(key(WALK.elbow, p), key(RUN.elbow, p), run), amount)
		var hang := -70.0 + br * 1.5 + 6.0 * run
		hang = lerpf(hang, 6.0 + 9.0 * sin(clock * 13.0 + s), air)
		sw = lerpf(sw, -18.0, air); el = lerpf(el, 34.0, air)
		sw = lerpf(sw, -50.0, curl); el = lerpf(el, 60.0, curl)
		pose["UpperArm_" + side] = q(sw) * q(0, 0, hang * s)
		pose["LowerArm_" + side] = q(0, -el * s, 0)
		pose["Hand_" + side] = q(0, -8.0 * s, 0)
	var tw := sin((phase + 0.02) * TAU) * amount
	var lean := lerpf(0.0, lerpf(3.0, 13.0, run), amount) * dir.z + crouch * 22 + curl * 38 + belly * 62
	pose["Hips"] = q(lean * 0.8, tw * 7.0, -cos(phase * TAU) * amount * 3.0)
	pose["Spine"] = q(lean * 0.12 + br * 0.6, -tw * 6.0, 0)
	pose["Chest"] = q(lean * 0.08 - br * 0.8, -tw * 7.0, 0)
	pose["Neck"] = q(-lean * 0.45, tw * 3.0, 0)
	pose["Head"] = q(-lean * 0.4 + br * 0.7, tw * 3.0, 0)
	for i in 5:
		pose["Tail%d" % (i + 1)] = q(sin(clock * 1.7 - i * 0.7) * 4.0 - 10.0 * air, sin(clock * 1.3 - i * 0.6) * (8.0 + 6.0 * amount), 0)
