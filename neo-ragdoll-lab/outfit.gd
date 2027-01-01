# What he wears. Every piece is made here from simple shapes, in the measures of the T-pose, and hangs on one bone.
class_name Outfit
extends RefCounted

const SLOTS := ["Hat", "Face", "Neck", "Back"]
const PIECES := {
	"Hat": ["None", "Cap", "Beanie", "Top hat", "Crown", "Party hat", "Headphones", "Cat ears", "Hard hat", "Sprout"],
	"Face": ["None", "Pixel shades", "Round glasses", "Monocle", "Mask", "Ski goggles"],
	"Neck": ["None", "Scarf", "Bow tie", "Tie", "Medal"],
	"Back": ["None", "Cape", "Backpack", "Wings", "Jetpack"]}
const COLOURS := [Color(1, 1, 1), Color(0.20, 0.23, 0.29), Color(0.93, 0.32, 0.29), Color(0.98, 0.62, 0.20), Color(0.99, 0.83, 0.30), Color(0.42, 0.76, 0.45), Color(0.25, 0.68, 0.76), Color(0.33, 0.53, 0.90), Color(0.62, 0.50, 0.88), Color(0.95, 0.38, 0.62)]
const PLAIN := {"who": "doll", "colour": 0, "accent": 2, "Hat": "None", "Face": "None", "Neck": "None", "Back": "None"}
const PRESETS := [
	["Plain", {}],
	["Neo", {"who": "neo"}],
	["Skater", {"Hat": "Cap", "Face": "Pixel shades", "Back": "Backpack", "accent": 6}],
	["Hero", {"colour": 7, "accent": 2, "Face": "Mask", "Back": "Cape"}],
	["Gentleman", {"Hat": "Top hat", "Face": "Monocle", "Neck": "Bow tie", "accent": 2}],
	["King", {"Hat": "Crown", "Neck": "Medal", "Back": "Cape", "accent": 2}],
	["Winter", {"Hat": "Beanie", "Neck": "Scarf", "accent": 7}],
	["Pilot", {"colour": 3, "Hat": "Headphones", "Face": "Ski goggles", "Back": "Jetpack", "accent": 1}],
	["Angel", {"Neck": "Scarf", "Back": "Wings", "Hat": "Sprout", "accent": 5}],
	["Builder", {"colour": 4, "Hat": "Hard hat", "Back": "Backpack", "Neck": "Tie", "accent": 3}],
	["Party", {"colour": 9, "Hat": "Party hat", "Face": "Round glasses", "Neck": "Bow tie", "accent": 8}],
]
const MID := Vector3(0, 1.27, 0.047)       # the middle of the head, and its half sizes
const HALF := Vector3(0.176, 0.195, 0.206)

static func full(o: Dictionary) -> Dictionary:
	var d := PLAIN.duplicate(); d.merge(o, true); return d

static func load_saved() -> Dictionary:
	var f := FileAccess.open("user://look.json", FileAccess.READ)
	var o: Variant = JSON.parse_string(f.get_as_text()) if f else null
	return clean(o)
# only what really exists: the look may come from a file or from another computer
static func clean(o: Variant) -> Dictionary:
	var d := PLAIN.duplicate()
	if o is Dictionary: for k in PLAIN: if o.has(k) and (o[k] is String or o[k] is float or o[k] is int): d[k] = o[k]
	for k in ["colour", "accent"]: if d[k] is String: d[k] = 0
	d.colour = clampi(int(d.colour), 0, COLOURS.size() - 1); d.accent = clampi(int(d.accent), 0, COLOURS.size() - 1)
	if str(d.who) != "neo": d.who = "doll"
	for s in SLOTS: if not d[s] is String or not d[s] in PIECES[s]: d[s] = "None"
	return d

static func save(d: Dictionary) -> void:
	var f := FileAccess.open("user://look.json", FileAccess.WRITE)
	if f: f.store_string(JSON.stringify(d))

static func wear(c: RagCat, d: Dictionary) -> void:
	for n in c.worn: if is_instance_valid(n): n.queue_free()
	c.worn.clear()
	if c.model == "doll":
		for m in c.skel.get_children():
			if m is MeshInstance3D:
				var paint := StandardMaterial3D.new(); paint.albedo_color = COLOURS[d.colour]; paint.roughness = 0.55; m.material_override = paint if d.colour > 0 else null
	var on := func(bone: String) -> Node3D:
		var h := Node3D.new(); h.position = -(c.rest[bone] as Vector3); h.scale = Vector3.ONE * c.size; c.bones[bone].add_child(h); c.worn.append(h); return h
	var a: Color = COLOURS[d.accent]
	if d.Hat != "None": hat(on.call("Head"), d.Hat, a)
	if d.Face != "None" and c.model == "doll": face(on.call("Head"), d.Face, a)
	if d.Neck != "None": neck(on.call("Chest"), d.Neck, a)
	if d.Back == "Cape":
		var roll: Node3D = on.call("Chest"); Shapes.put(roll, Shapes.ring(0.80, 1.10), Shapes.flat(a, 0.75), Vector3(0, 1.030, -0.045), Vector3(12, 0, 0), Vector3(0.165, 0.18, 0.142)); Shapes.put(roll, Shapes.can(0.024, 0.024, 0.012), Shapes.flat(Color(0.98, 0.76, 0.24), 0.35, 0.3), Vector3(0, 0.998, 0.103), Vector3(75, 0, 0))
		var k := Cape.new(); k.who = c; k.paint = a; c.add_child(k); c.worn.append(k)
	elif d.Back != "None": back(on.call("Chest"), d.Back, a)

# the outline of the head at a height, a little bigger
static func skull(y: float, more := 0.0) -> Vector2:
	var k := sqrt(maxf(0.0, 1.0 - pow((y - MID.y) / HALF.y, 2.0))); return Vector2(HALF.x * k + more, HALF.z * k + more)

static func dome(from: float, more: float, top := 0.012) -> ArrayMesh:
	var p := []; var end := MID.y + HALF.y
	for i in 13:
		var y := lerpf(from, end, sin(i / 12.0 * PI / 2)); p.append(Vector2(skull(minf(y, end - 0.0005)).x + more * (1.0 - pow(i / 12.0, 6.0)), y + top * i / 12.0))
	p[12].x = 0.0
	return Shapes.lathe(p, 32, Vector2(1, HALF.z / HALF.x))

static func hat(h: Node3D, kind: String, c: Color) -> void:
	var m := Shapes.flat(c); var dark := Shapes.flat(Color(0.13, 0.15, 0.20)); var white := Shapes.flat(Color(0.95, 0.96, 0.98)); var gold := Shapes.flat(Color(0.98, 0.76, 0.24), 0.35, 0.3)
	var z := Vector3(0, 0, MID.z)
	match kind:
		"Cap":
			var g := Node3D.new(); g.position = Vector3(0, 0.004, 0.004); h.add_child(g)
			Shapes.put(g, dome(1.335, 0.014, 0.018), m, z)
			Shapes.put(g, Shapes.ball(1.0, 32), m, Vector3(0, 1.337, 0.255), Vector3(10, 0, 0), Vector3(0.150, 0.013, 0.165))
			Shapes.put(g, Shapes.ball(0.016), white, Vector3(0, 1.485, MID.z))
			Shapes.put(g, Shapes.box(0.10, 0.052, 0.012), white, Vector3(0, 1.392, 0.246), Vector3(-28, 0, 0))
		"Beanie":
			Shapes.put(h, dome(1.335, 0.018, 0.045), m, z)
			var s := skull(1.345, 0.020); Shapes.put(h, Shapes.ring(0.82, 1.06), white, Vector3(0, 1.350, MID.z), Vector3.ZERO, Vector3(s.x, 0.21, s.y))
			Shapes.put(h, Shapes.ball(0.052), white, Vector3(0, 1.545, MID.z))
		"Top hat":
			var g := Node3D.new(); g.position = Vector3(0.0, 1.405, MID.z - 0.012); g.rotation_degrees = Vector3(-6, 0, -5); h.add_child(g)
			Shapes.put(g, Shapes.lathe([Vector2(0, 0), Vector2(0.235, 0.012), Vector2(0.242, 0.020), Vector2(0.235, 0.028), Vector2(0.158, 0.022), Vector2(0.150, 0.035), Vector2(0.148, 0.15), Vector2(0.166, 0.262), Vector2(0.162, 0.272), Vector2(0, 0.272)], 40), dark)
			Shapes.put(g, Shapes.lathe([Vector2(0.152, 0.030), Vector2(0.1535, 0.033), Vector2(0.1525, 0.075), Vector2(0.150, 0.078)], 40), m)
		"Crown":
			var g := Node3D.new(); g.position = Vector3(0, 1.385, MID.z); g.rotation_degrees.x = -4; h.add_child(g)
			Shapes.put(g, Shapes.lathe([Vector2(0.150, 0), Vector2(0.166, 0), Vector2(0.172, 0.035), Vector2(0.178, 0.075), Vector2(0.168, 0.075), Vector2(0.150, 0)], 40, Vector2(1, 1.10)), gold)
			for i in 8:
				var t := TAU * i / 8 + PI / 8; var p := Vector3(cos(t) * 0.174, 0.105, sin(t) * 0.191)
				Shapes.put(g, Shapes.can(0.042, 0.004, 0.085, 4), gold, p, Vector3(0, -rad_to_deg(t) + 45, 0), Vector3(1, 1, 1)); Shapes.put(g, Shapes.ball(0.015), gold, p + Vector3(0, 0.05, 0))
				Shapes.put(g, Shapes.ball(0.017), m if i % 2 else Shapes.flat(Color(0.35, 0.75, 0.95), 0.2), Vector3(cos(t) * 0.173, 0.036, sin(t) * 0.190))
		"Party hat":
			var g := Node3D.new(); g.position = Vector3(0.02, 1.40, MID.z - 0.01); g.rotation_degrees = Vector3(-7, 0, -9); h.add_child(g)
			Shapes.put(g, Shapes.can(0.135, 0.006, 0.30, 36), m, Vector3(0, 0.145, 0))
			for i in 14: var y := 0.03 + 0.018 * i; var r := 0.135 * (1.0 - y / 0.31); Shapes.put(g, Shapes.ball(0.014, 12), white if i % 2 else gold, Vector3(cos(i * 2.4) * r, y, sin(i * 2.4) * r))
			for i in 7: Shapes.put(g, Shapes.ball(0.030, 12), white, Vector3(0, 0.30, 0) + Vector3(sin(i * 2.1), cos(i * 1.7), sin(i * 3.3)) * 0.022)
		"Headphones":
			var arc := []; var rad := []
			for i in 17: var t := PI * i / 16; arc.append(Vector3(cos(t) * 0.198, 1.285 + sin(t) * 0.215, MID.z - 0.005)); rad.append(0.016)
			Shapes.put(h, Shapes.tube(arc, rad, 10), dark)
			for s: float in [-1.0, 1.0]: Shapes.put(h, Shapes.can(0.070, 0.062, 0.045), m, Vector3(s * 0.200, 1.262, MID.z), Vector3(0, 0, -90 * s)); Shapes.put(h, Shapes.ring(0.038, 0.074), dark, Vector3(s * 0.182, 1.262, MID.z), Vector3(0, 0, 90))
		"Cat ears":
			for s: float in [-1.0, 1.0]:
				Shapes.put(h, Shapes.can(0.072, 0.006, 0.135, 20), m, Vector3(s * 0.100, 1.462, MID.z - 0.01), Vector3(0, 0, -20 * s), Vector3(1, 1, 0.55)); Shapes.put(h, Shapes.can(0.046, 0.004, 0.098, 20), Shapes.flat(Color(0.98, 0.70, 0.74)), Vector3(s * 0.099, 1.452, MID.z + 0.016), Vector3(0, 0, -20 * s), Vector3(1, 1, 0.55))
		"Hard hat":
			Shapes.put(h, dome(1.350, 0.026, 0.028), m, z)
			var s := skull(1.350, 0.030); Shapes.put(h, Shapes.ring(0.86, 1.16), m, Vector3(0, 1.350, MID.z + 0.015), Vector3.ZERO, Vector3(s.x, 0.09, s.y * 1.06))
			for x: float in [-0.045, 0.0, 0.045]:
				var arc := []; var rad := []
				for i in 13: var t := lerpf(0.42, PI - 0.42, i / 12.0); arc.append(Vector3(x, 1.27 + sin(t) * (0.236 - absf(x) * 0.12), MID.z + cos(t) * 0.236)); rad.append(0.012)
				Shapes.put(h, Shapes.tube(arc, rad, 8), m)
		"Sprout":
			Shapes.put(h, Shapes.tube([Vector3(0, 1.45, 0.05), Vector3(0.004, 1.50, 0.05), Vector3(-0.004, 1.55, 0.055)], [0.010, 0.008, 0.007]), Shapes.flat(Color(0.36, 0.62, 0.30)))
			for s: float in [-1.0, 1.0]: Shapes.put(h, Shapes.ball(1.0, 20), Shapes.flat(Color(0.45, 0.76, 0.36)), Vector3(s * 0.056, 1.572, 0.058), Vector3(8, 14 * s, 24 * s), Vector3(0.062, 0.010, 0.034))

static func face(h: Node3D, kind: String, c: Color) -> void:
	var m := Shapes.flat(c); var dark := Shapes.flat(Color(0.06, 0.07, 0.10), 0.3); var white := Shapes.flat(Color(0.97, 0.98, 1.0), 0.3); var gold := Shapes.flat(Color(0.98, 0.76, 0.24), 0.35, 0.3)
	var temple := func(mat: Material, y: float, r: float) -> void:
		for s: float in [-1.0, 1.0]:
			var k := skull(y, r + 0.003); var pts := []; var rad := []
			for i in 9: var t := lerpf(0.95, -0.15, i / 8.0); pts.append(Vector3(s * cos(t) * k.x, y, MID.z + sin(t) * k.y)); rad.append(r)
			Shapes.put(h, Shapes.tube(pts, rad, 8), mat)
	match kind:
		"Pixel shades":
			var p := 0.0195; var rows := ["##################", "#ooo##### #ooo####", " #ooo###   #ooo## ", "  #####     ####  "]; var box := Shapes.box(p * 1.02, p * 1.02, 0.022, 0.0)
			for r in rows.size():
				for i in 18: if rows[r][i] != " ": Shapes.put(h, box, white if rows[r][i] == "o" and (i + r) % 3 != 0 else dark, Vector3((i - 8.5) * p, 1.325 - r * p, 0.262))
			temple.call(dark, 1.325, 0.008)
		"Round glasses":
			for s: float in [-1.0, 1.0]:
				Shapes.put(h, Shapes.ring(0.052, 0.064), m, Vector3(s * 0.075, 1.295, 0.248), Vector3(90, 14 * s, 0)); var g := Shapes.flat(Color(0.75, 0.90, 1.0, 0.28), 0.05); g.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; Shapes.put(h, Shapes.can(0.054, 0.054, 0.004), g, Vector3(s * 0.075, 1.295, 0.248), Vector3(90, 14 * s, 0))
			Shapes.put(h, Shapes.can(0.006, 0.006, 0.034, 10), m, Vector3(0, 1.30, 0.262), Vector3(0, 0, 90)); temple.call(m, 1.30, 0.006)
		"Monocle":
			Shapes.put(h, Shapes.ring(0.048, 0.060), gold, Vector3(-0.072, 1.295, 0.246), Vector3(90, -14, 0))
			var g := Shapes.flat(Color(0.75, 0.90, 1.0, 0.30), 0.05); g.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; Shapes.put(h, Shapes.can(0.050, 0.050, 0.004), g, Vector3(-0.072, 1.295, 0.246), Vector3(90, -14, 0))
			Shapes.put(h, Shapes.tube([Vector3(-0.125, 1.275, 0.222), Vector3(-0.155, 1.20, 0.195), Vector3(-0.140, 1.12, 0.165), Vector3(-0.115, 1.06, 0.12)], [0.0035, 0.0035, 0.0035, 0.0035], 6), gold)
			Shapes.put(h, Shapes.ball(1.0), dark, Vector3(0.038, 1.205, 0.252), Vector3(0, 12, -14), Vector3(0.052, 0.014, 0.014)); Shapes.put(h, Shapes.ball(1.0), dark, Vector3(-0.038, 1.205, 0.252), Vector3(0, -12, 14), Vector3(0.052, 0.014, 0.014))
		"Mask":
			var p := []
			for i in 9: var y := 1.262 + 0.075 * i / 8; p.append(Vector2(skull(y, 0.004 + 0.004 * sin(PI * i / 8.0)).x, y))
			Shapes.put(h, Shapes.lathe(p, 40, Vector2(1, (HALF.z + 0.004) / (HALF.x + 0.004))), m, Vector3(0, 0, MID.z))
			for s: float in [-1.0, 1.0]: Shapes.put(h, Shapes.ball(1.0), white, Vector3(s * 0.072, 1.300, 0.243), Vector3(0, 17 * s, 12 * s), Vector3(0.040, 0.022, 0.010))
			for s: float in [-1.0, 1.0]: Shapes.put(h, Shapes.ball(1.0), m, Vector3(0.018 * s, 1.275, -0.185), Vector3(-30, 0, 22 * s), Vector3(0.016, 0.065, 0.006))
		"Ski goggles":
			var p := []
			for i in 5: var y := 1.285 + 0.035 * i / 4; p.append(Vector2(skull(y, 0.005).x, y))
			Shapes.put(h, Shapes.lathe(p, 40, Vector2(1, (HALF.z + 0.005) / (HALF.x + 0.005))), dark, Vector3(0, 0, MID.z))
			Shapes.put(h, Shapes.ball(1.0, 32), m, Vector3(0, 1.302, 0.170), Vector3.ZERO, Vector3(0.150, 0.066, 0.106)); Shapes.put(h, Shapes.ball(1.0, 32), Shapes.flat(Color(0.98, 0.72, 0.30), 0.08, 0.5), Vector3(0, 1.302, 0.180), Vector3.ZERO, Vector3(0.134, 0.052, 0.106))

static func neck(h: Node3D, kind: String, c: Color) -> void:
	var m := Shapes.flat(c); var white := Shapes.flat(Color(0.95, 0.96, 0.98)); var gold := Shapes.flat(Color(0.98, 0.76, 0.24), 0.35, 0.3)
	var at := Vector3(0, 1.055, -0.035)
	match kind:
		"Scarf":
			Shapes.put(h, Shapes.ring(0.62, 1.12), m, at, Vector3(8, 0, 0), Vector3(0.158, 0.20, 0.140)); Shapes.put(h, Shapes.ring(0.60, 1.08), m, at + Vector3(0, 0.032, 0.004), Vector3(2, 0, 4), Vector3(0.148, 0.18, 0.134))
			var way := func(from: float, to: float) -> Array:
				var o := []
				for i in 9: var t := lerpf(from, to, i / 8.0); o.append(Vector3(0.062 + 0.014 * t, 1.045 - 0.31 * t, front(1.045 - 0.31 * t) + 0.026 - 0.012 * t))
				return o
			var w := []; w.resize(9); w.fill(0.078); Shapes.put(h, Shapes.ribbon(way.call(0.0, 1.0), w, 0.022), m); w.fill(0.080)
			for s: float in [0.74, 0.88]: Shapes.put(h, Shapes.ribbon(way.call(s, s + 0.06), w, 0.025), white)
		"Bow tie":
			for s: float in [-1.0, 1.0]: Shapes.put(h, Shapes.can(0.010, 0.044, 0.078, 20), m, Vector3(s * 0.040, 1.012, 0.076), Vector3(0, 0, -90 * s), Vector3(1, 1, 0.5))
			Shapes.put(h, Shapes.ball(0.019), m, Vector3(0, 1.012, 0.080))
		"Tie":
			Shapes.put(h, Shapes.ring(0.80, 1.04), white, at + Vector3(0, -0.012, 0.004), Vector3(8, 0, 0), Vector3(0.140, 0.12, 0.125)); Shapes.put(h, Shapes.can(0.016, 0.026, 0.036, 4), m, Vector3(0, 1.020, 0.082), Vector3(0, 45, 0), Vector3(1, 1, 1))
			var way := []; var w := []
			for i in 11: var t := i / 10.0; var y := 1.008 - 0.31 * t; way.append(Vector3(0, y, front(y) + 0.012)); w.append(lerpf(0.030, 0.082, t / 0.85) if t < 0.86 else lerpf(0.082, 0.004, (t - 0.8) / 0.2))
			Shapes.put(h, Shapes.ribbon(way, w), m)
		"Medal":
			for s: float in [-1.0, 1.0]: Shapes.put(h, Shapes.tube([Vector3(s * 0.125, 1.045, -0.04), Vector3(s * 0.085, 0.985, 0.066), Vector3(s * 0.010, 0.880, 0.110)], [0.011, 0.011, 0.011], 8), m)
			Shapes.put(h, Shapes.can(0.052, 0.052, 0.016, 32), gold, Vector3(0, 0.842, 0.128), Vector3(75, 0, 0)); Shapes.put(h, Shapes.can(0.036, 0.036, 0.020, 5), Shapes.flat(Color(1.0, 0.88, 0.48), 0.3, 0.3), Vector3(0, 0.842, 0.130), Vector3(75, 0, 0))

# the front and the back of his body at a height
static func front(y: float) -> float: return lerpf(0.061, 0.183, clampf((1.0 - y) / 0.40, 0, 1))
static func rear(_y: float) -> float: return -0.172

static func back(h: Node3D, kind: String, c: Color) -> void:
	var m := Shapes.flat(c); var dark := Shapes.flat(Color(0.16, 0.19, 0.25)); var white := Shapes.flat(Color(0.96, 0.97, 0.99)); var steel := Shapes.flat(Color(0.72, 0.77, 0.83), 0.3, 0.5)
	var straps := func(mat: Material) -> void:
		for s: float in [-1.0, 1.0]: Shapes.put(h, Shapes.tube([Vector3(s * 0.120, 1.00, -0.165), Vector3(s * 0.135, 1.045, -0.10), Vector3(s * 0.140, 1.030, 0.010), Vector3(s * 0.145, 0.95, 0.075), Vector3(s * 0.150, 0.85, 0.100), Vector3(s * 0.165, 0.77, 0.085), Vector3(s * 0.15, 0.71, 0.03)], [0.014, 0.014, 0.014, 0.014, 0.014, 0.014, 0.014], 8), mat)
	match kind:
		"Backpack":
			Shapes.put(h, Shapes.box(0.30, 0.36, 0.16, 0.06), m, Vector3(0, 0.835, -0.250)); Shapes.put(h, Shapes.box(0.22, 0.15, 0.07, 0.03), Shapes.flat(c.darkened(0.18)), Vector3(0, 0.765, -0.335)); Shapes.put(h, Shapes.box(0.17, 0.014, 0.012), white, Vector3(0, 0.805, -0.370))
			Shapes.put(h, Shapes.ring(0.026, 0.040), dark, Vector3(0, 1.02, -0.25), Vector3(90, 0, 0)); straps.call(dark)
		"Wings":
			for s: float in [-1.0, 1.0]:
				for i in 7: var t := i / 6.0; Shapes.put(h, Shapes.ball(1.0, 16), white, Vector3(s * (0.10 + 0.15 * sin(t * 1.9 + 0.2)), 1.05 - 0.26 * t, -0.215 - 0.02 * t), Vector3(6, -14 * s, s * lerpf(38, -42, t)), Vector3(lerpf(0.230, 0.110, t), 0.036, 0.018))
				Shapes.put(h, Shapes.ball(1.0, 16), white, Vector3(s * 0.07, 0.94, -0.19), Vector3(0, 0, 30 * s), Vector3(0.07, 0.12, 0.028))
		"Jetpack":
			for s: float in [-1.0, 1.0]:
				Shapes.put(h, Shapes.lathe([Vector2(0.0, 0.0), Vector2(0.058, 0.0), Vector2(0.036, 0.05), Vector2(0.074, 0.075), Vector2(0.078, 0.12), Vector2(0.078, 0.32), Vector2(0.060, 0.38), Vector2(0.0, 0.42)], 28), steel, Vector3(s * 0.088, 0.63, -0.255)); Shapes.put(h, Shapes.lathe([Vector2(0.0785, 0.20), Vector2(0.081, 0.205), Vector2(0.081, 0.255), Vector2(0.0785, 0.26)], 28), m, Vector3(s * 0.088, 0.63, -0.255)); Shapes.put(h, Shapes.ball(0.030), m, Vector3(s * 0.088, 1.045, -0.255))
			Shapes.put(h, Shapes.box(0.10, 0.20, 0.06), dark, Vector3(0, 0.84, -0.225)); straps.call(dark)
