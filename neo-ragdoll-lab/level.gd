class_name LabRoom
extends Node3D

const INK := Color(0.13, 0.16, 0.22)
var spawned: Array = []       # [body, start transform]
var guns := {}
var wrecker: RigidBody3D
var mats := {}
var shader: Shader
# what makes this level different from another one
signal noise(at: Vector3, power: float, kind: String)
signal hint(text: String)
signal won(seconds: float)
signal ridden(seconds: float)
var game: Node3D             # main.gd
var hop := false              # fighters may jump over gaps
var chase := false            # the camera hangs behind and above, a bit stiff
var title := "Playground"
var pull := RagCat.G                # gravity right now
var webs := true              # the two web buttons work
var soft := false             # even light from the sky
var gently := false           # build it bit by bit, while he is still falling
var start := Vector3(0, 0, 3)
var drop := Vector3(0, 15.0, 3)  # where the shaft lets him out
var fall_y := -14.0           # below this he fell out of the map
var sky := [Color(0.30, 0.62, 0.80), Color(0.74, 0.90, 0.95), Color(0.5, 0.66, 0.72)]
# for the mode Fight: where everybody starts, where the camera stands and which way is forward for the keys
var corners: Array[Vector3] = [Vector3(0, 0, 3), Vector3(0, 0, -3), Vector3(-3, 0, 0), Vector3(3, 0, 0)]
var middle := Vector3.ZERO
var view := Vector3(0, 7.0, 12.0)
var turn := 0.0
func out(c: RagCat) -> bool: return lost(c.com)
func go() -> void: pass       # the round begins
# online: where the moving parts are, as the host has it, and taking that over (so many seconds later)
func news() -> Array: return []
func hear(_a: Array, _late: float) -> void: pass
func flee(_c: RagCat) -> Vector3: return Vector3.ZERO      # something is coming: this way is safer. Straight down: lie down
func breathe() -> void:
	if gently: await get_tree().process_frame
func spot() -> Vector3: return start
func track(_at: Vector3, _stands: bool) -> void: pass
func lost(p: Vector3) -> bool: return p.y < fall_y
func thrown() -> String: return "You fell out of the map"
func status() -> String: return ""
func light_up(_e: Environment, _s: DirectionalLight3D) -> void: pass
func click(_at: Vector3) -> void: pass
func slide(_at: Vector3) -> void: pass

func _ready() -> void:
	shader = Warm.code("""shader_type spatial;
uniform vec4 tint : source_color = vec4(1.0); uniform float grid = 1.0; uniform float rough = 0.85;
varying vec3 wp; varying vec3 wn;
void vertex(){ wp = (MODEL_MATRIX * vec4(VERTEX,1.0)).xyz; wn = normalize((MODEL_MATRIX * vec4(NORMAL,0.0)).xyz); }
float ln(vec2 p, float w){ vec2 d = fwidth(p); vec2 g = abs(fract(p - 0.5) - 0.5); vec2 a = smoothstep(vec2(w) + d, vec2(w), g); return max(a.x, a.y) * clamp(1.0 - max(d.x, d.y) * 1.6, 0.0, 1.0); }
void fragment(){ vec3 n = abs(wn); vec2 p = n.y > 0.6 ? wp.xz : (n.x > n.z ? wp.zy : wp.xy);
float l = max(ln(p, 0.006) * 0.5, ln(p * 0.25, 0.004)) * grid;
float ck = mod(floor(p.x * 0.25) + floor(p.y * 0.25), 2.0) * 0.035 * grid;
ALBEDO = mix(tint.rgb * (1.0 - ck), tint.rgb * 0.62, l); ROUGHNESS = rough; SPECULAR = 0.3; }""")
	if not gently: build()

func mat(c: Color, grid := 0.0, rough := 0.8) -> Material:
	var k := "%s%f%f" % [c, grid, rough]
	if not mats.has(k):
		if grid > 0:
			var m := ShaderMaterial.new(); m.shader = shader
			m.set_shader_parameter("tint", c); m.set_shader_parameter("grid", grid); m.set_shader_parameter("rough", rough)
			mats[k] = m
		else:
			var m := StandardMaterial3D.new(); m.albedo_color = c; m.roughness = rough; m.metallic_specular = 0.35; mats[k] = m
	return mats[k]

# everything that never moves, one mesh for each colour: a tablet draws ten things instead of three hundred
func pack() -> void:
	if not Shapes.few: return
	var by := {}; var old := []; var back := global_transform.affine_inverse()
	for mi: MeshInstance3D in find_children("*", "MeshInstance3D", true, false):
		var p := mi.get_parent(); var stays := mi.visible and not mi.is_in_group("moves") and mi.material_override != null and mi.mesh != null
		while p != self and stays:
			stays = p.get_class() in ["Node3D", "StaticBody3D"] and not p.is_in_group("moves") and not (p is Gadgets.Press or p is Gadgets.Plate or p is Gun); p = p.get_parent()
		if not stays: continue
		var k := [kind(mi.material_override), mi.cast_shadow]
		if not by.has(k): by[k] = SurfaceTool.new(); by[k].begin(Mesh.PRIMITIVE_TRIANGLES); by[k].set_meta("m", mi.material_override)
		by[k].append_from(mi.mesh, 0, back * mi.global_transform); old.append(mi)
	await breathe()
	for k in by:
		var one := MeshInstance3D.new(); one.mesh = by[k].commit(); one.material_override = by[k].get_meta("m"); one.cast_shadow = k[1]; add_child(one); await breathe()
	for mi in old: mi.queue_free()
	# what does move: the pieces of one thing that look the same become one piece
	var left := {}
	for mi: MeshInstance3D in find_children("*", "MeshInstance3D", true, false):
		if mi.is_queued_for_deletion() or mi in old or not mi.visible or mi.is_in_group("moves") or mi.material_override == null or mi.mesh == null or mi.get_parent() == self or mi.get_parent() is Gun or mi.get_child_count() > 0: continue
		var k := [mi.get_parent(), kind(mi.material_override), mi.cast_shadow]; if not left.has(k): left[k] = []
		left[k].append(mi)
	var n := 0
	for k in left:
		if left[k].size() < 2: continue
		var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
		for mi in left[k]: st.append_from(mi.mesh, 0, mi.transform); mi.queue_free()
		var one := MeshInstance3D.new(); one.mesh = st.commit(); one.material_override = left[k][0].material_override; one.cast_shadow = k[2]; k[0].add_child(one); n += 1
		if n % 4 == 0: await breathe()

# two paints that look the same count as one
func kind(m: Material) -> Variant:
	var s := m as StandardMaterial3D
	if s == null or s.albedo_texture: return m
	return [s.albedo_color, s.roughness, s.metallic, s.metallic_specular, s.emission_enabled, s.emission, s.emission_energy_multiplier, s.transparency, s.shading_mode, s.cull_mode]

func fric(f: float, bounce := 0.0) -> PhysicsMaterial:
	var p := PhysicsMaterial.new(); p.friction = f; p.bounce = bounce; return p

# shape: "box" size, "ball" x=radius, "can" x=radius y=height
func part(body: Node3D, kind: String, size: Vector3, m: Material, at := Vector3.ZERO, rot := Basis(), solid := true) -> void:
	var mi := MeshInstance3D.new()
	var cs := CollisionShape3D.new()
	match kind:
		"box":
			var me := RoundBox.make(size, minf(0.035, size[size.min_axis_index()] * 0.2)); mi.mesh = me
			var s := BoxShape3D.new(); s.size = size; cs.shape = s
		"ball":
			var me := SphereMesh.new(); me.radius = size.x; me.height = size.x * 2; me.radial_segments = 24 if Shapes.few else 64; me.rings = 12 if Shapes.few else 32; mi.mesh = me
			var s := SphereShape3D.new(); s.radius = size.x; cs.shape = s
		"can":
			var me := CylinderMesh.new(); me.top_radius = size.x; me.bottom_radius = size.x; me.height = size.y; me.radial_segments = 20 if Shapes.few else 40; me.rings = 0; mi.mesh = me
			var s := CylinderShape3D.new(); s.radius = size.x; s.height = size.y; cs.shape = s
	mi.material_override = m
	mi.transform = Transform3D(rot, at); cs.transform = mi.transform
	body.add_child(mi)
	if solid: body.add_child(cs)

func fixed(kind: String, at: Vector3, size: Vector3, c: Color, rot := Vector3.ZERO, friction := 1.0, grid := 1.0) -> StaticBody3D:
	var b := StaticBody3D.new()
	b.collision_layer = 1 | 16
	b.physics_material_override = fric(friction)
	part(b, kind, size, mat(c, grid, 0.12 if friction < 0.2 else 0.85))
	b.position = at; b.rotation_degrees = rot
	add_child(b)
	return b

func loose(kind: String, at: Vector3, size: Vector3, kg: float, c: Color, friction := 0.55, rot := Vector3.ZERO, bounce := 0.0) -> RigidBody3D:
	var b := RigidBody3D.new()
	b.collision_layer = 1 | 8; b.collision_mask = 1 | 4
	b.mass = kg
	b.physics_material_override = fric(friction, bounce)
	part(b, kind, size, mat(c))
	b.position = at; b.rotation_degrees = rot
	add_child(b)
	watch(b)
	return b

func watch(b: RigidBody3D) -> void:
	spawned.append([b, b.transform])
	b.contact_monitor = true; b.max_contacts_reported = 2
	b.add_to_group("prop")

func tag(b: Node3D, text: String, at: Vector3, rot := Vector3.ZERO, px := 0.0022, c := Color.WHITE) -> void:
	var l := Label3D.new(); l.text = text; l.font_size = 96; l.pixel_size = px; l.outline_size = 0
	l.modulate = c; l.position = at; l.rotation_degrees = rot; l.shaded = false; l.double_sided = false
	b.add_child(l)

func crate(at: Vector3, s: float, kg: float, c: Color) -> RigidBody3D:
	var b := loose("box", at + Vector3.UP * s / 2, Vector3.ONE * s, kg, c)
	for i in 4:
		var r := Vector3(0, i * 90, 0)
		tag(b, "%d kg" % kg, Basis.from_euler(r * PI / 180) * Vector3(0, 0, s / 2 + 0.004), r, 0.0019 * s / 0.5)
	return b

func sign_at(text: String, at: Vector3, yaw := 0.0) -> void:
	tag(self, text, at, Vector3(0, yaw, 0), 0.0042, Color(0.2, 0.25, 0.34))

func pin(a: Node3D, b: Node3D, at: Vector3) -> void:
	var j := PinJoint3D.new(); add_child(j); j.position = at
	j.node_a = j.get_path_to(a); j.node_b = j.get_path_to(b)

func chain(top: Vector3, links: int, step: float, r: float, kg: float, anchor: Node3D, c: Color) -> RigidBody3D:
	var last: Node3D = anchor
	var b: RigidBody3D
	for i in links:
		b = RigidBody3D.new(); b.mass = kg; b.collision_layer = 1 | 8; b.collision_mask = 1 | 4
		b.angular_damp = 1.2; b.linear_damp = 0.15
		b.inertia = Vector3.ONE * maxf(0.02, kg * step * step / 8)
		b.physics_material_override = fric(0.9)
		part(b, "can", Vector3(r, step * 0.98, 0), mat(c))
		b.position = top + Vector3.DOWN * (i + 0.5) * step
		add_child(b); watch(b); b.add_to_group("hang")
		if last is PhysicsBody3D: b.add_collision_exception_with(last)
		pin(last, b, top + Vector3.DOWN * i * step)
		last = b
	return b

func build() -> void:
	ring()
	var white := Color(0.66, 0.73, 0.79); var teal := Color(0.24, 0.66, 0.74); var sun := Color(0.98, 0.72, 0.26)
	var coral := Color(0.93, 0.42, 0.38); var slate := Color(0.42, 0.47, 0.56); var lilac := Color(0.60, 0.52, 0.86); var mint := Color(0.42, 0.78, 0.58)
	fixed("box", Vector3(0, -0.5, 0), Vector3(44, 1, 44), white)
	# no walls: past the striped edge there is only sky
	for i in 88:
		for e in [[Vector3(-21.75 + i * 0.5, 0.002, 21.8), 0], [Vector3(-21.75 + i * 0.5, 0.002, -21.8), 0], [Vector3(21.8, 0.002, -21.75 + i * 0.5), 1], [Vector3(-21.8, 0.002, -21.75 + i * 0.5), 1]]:
			if i % 2 == 0: part(self, "box", Vector3(0.5, 0.012, 0.4) if e[1] == 0 else Vector3(0.4, 0.012, 0.5), mat(coral), e[0], Basis(), false)
	await breathe()
	guns_and_ball(slate, coral)
	await breathe()
	pillars([teal, sun, coral, lilac, mint])

	await breathe()
	# --- things to drag
	sign_at("DRAG AND CARRY", Vector3(-5, 2.1, -5.2))
	crate(Vector3(-7.4, 0, -4), 0.45, 5, mint)
	crate(Vector3(-6.2, 0, -4), 0.60, 15, sun)
	crate(Vector3(-4.8, 0, -4), 0.75, 40, coral)
	crate(Vector3(-3.1, 0, -4), 1.0, 90, lilac)
	loose("ball", Vector3(-2.0, 0.3, -2.6), Vector3(0.28, 0, 0), 2, sun, 0.8, Vector3.ZERO, 0.65)
	loose("ball", Vector3(-7.9, 0.5, -2.4), Vector3(0.5, 0, 0), 6, teal, 0.8, Vector3.ZERO, 0.6)
	loose("box", Vector3(-6, 0.09, -1.9), Vector3(1.9, 0.12, 0.32), 8, Color(0.76, 0.56, 0.36))
	loose("can", Vector3(-3.9, 0.45, -1.8), Vector3(0.3, 0.9, 0), 18, teal)

	await breathe()
	# --- punching
	sign_at("PUNCH", Vector3(5, 3.55, -5.2))
	var beam := fixed("box", Vector3(5, 3.1, -4.6), Vector3(5.2, 0.18, 0.18), slate)
	fixed("box", Vector3(2.5, 1.5, -4.6), Vector3(0.18, 3.1, 0.18), slate); fixed("box", Vector3(7.5, 1.5, -4.6), Vector3(0.18, 3.1, 0.18), slate)
	for d in [[3.6, 30.0, 0.24, coral], [5.2, 12.0, 0.19, sun]]:
		var last := chain(Vector3(d[0], 3.0, -4.6), 6, 0.25, 0.025, 1.0, beam, INK)
		var bag := RigidBody3D.new(); bag.mass = d[1]; bag.collision_layer = 1 | 8; bag.collision_mask = 1 | 4; bag.angular_damp = 0.8; bag.linear_damp = 0.1
		part(bag, "can", Vector3(d[2], 1.1, 0), mat(d[3])); part(bag, "can", Vector3(d[2] + 0.006, 0.12, 0), mat(Color.WHITE), Vector3(0, 0.3, 0), Basis(), false)
		bag.position = Vector3(d[0], 3.0 - 1.5 - 0.55, -4.6); add_child(bag); watch(bag)
		bag.add_collision_exception_with(last)
		pin(last, bag, Vector3(d[0], 1.5, -4.6))
	await breathe()
	# wobble dummy: heavy round bottom, always gets back up
	var dum := RigidBody3D.new(); dum.mass = 14; dum.collision_layer = 1 | 8; dum.collision_mask = 1 | 4
	part(dum, "ball", Vector3(0.32, 0, 0), mat(slate), Vector3(0, 0.32, 0)); part(dum, "can", Vector3(0.2, 0.75, 0), mat(mint), Vector3(0, 0.85, 0)); part(dum, "ball", Vector3(0.24, 0, 0), mat(mint), Vector3(0, 1.32, 0))
	part(dum, "ball", Vector3(0.035, 0, 0), mat(INK), Vector3(-0.08, 1.38, 0.22), Basis(), false); part(dum, "ball", Vector3(0.035, 0, 0), mat(INK), Vector3(0.08, 1.38, 0.22), Basis(), false)
	dum.center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM; dum.center_of_mass = Vector3(0, 0.12, 0); dum.angular_damp = 1.0; dum.inertia = Vector3(2.2, 0.8, 2.2)
	dum.position = Vector3(6.7, 0, -3.2); add_child(dum); watch(dum)
	await breathe()
	# box wall
	for y in 4:
		for x in 4: loose("box", Vector3(9.3 + x * 0.52 + (y % 2) * 0.26, 0.21 + y * 0.405, -4.4), Vector3(0.5, 0.4, 0.4), 3, [mint, sun, coral, teal][(x + y) % 4])
	# dominoes
	for i in 14: loose("box", Vector3(3.2 + i * 0.42, 0.46, -0.6), Vector3(0.12, 0.9, 0.45), 3, Color.from_hsv(0.48 + i * 0.03, 0.5, 0.88))

	await breathe()
	# --- climbing and hanging
	sign_at("CLIMB AND HANG", Vector3(-12, 3.6, -13.9))
	fixed("box", Vector3(-15, 0.55, -11), Vector3(3, 1.1, 3), teal)
	fixed("box", Vector3(-12, 0.9, -11.5), Vector3(3, 1.8, 3), Color(0.30, 0.58, 0.78))
	fixed("box", Vector3(-9, 1.3, -12), Vector3(3, 2.6, 3), lilac)
	for i in 7: fixed("can", Vector3(-15.5 + i * 0.75, 2.15, -7.2), Vector3(0.05, 1.8, 0), sun, Vector3(90, 0, 0), 1.0, 0.0)
	for z in [-8.1, -6.3]:
		fixed("box", Vector3(-13.25, 2.15, z), Vector3(5.0, 0.1, 0.1), slate, Vector3.ZERO, 0.9, 0.0)
		for x in [-15.7, -10.8]: fixed("box", Vector3(x, 1.05, z), Vector3(0.12, 2.2, 0.12), slate, Vector3.ZERO, 0.9, 0.0)
	await breathe()
	# rope over a drop
	var arm := fixed("box", Vector3(0, 4.6, -13), Vector3(3.4, 0.2, 0.2), slate)
	fixed("box", Vector3(-1.7, 2.3, -13), Vector3(0.2, 4.7, 0.2), slate); fixed("box", Vector3(1.7, 2.3, -13), Vector3(0.2, 4.7, 0.2), slate)
	var knot := chain(Vector3(0, 4.5, -13), 11, 0.33, 0.035, 1.2, arm, Color(0.80, 0.64, 0.42))
	part(knot, "ball", Vector3(0.12, 0, 0), mat(coral), Vector3(0, -0.17, 0))
	sign_at("SWING", Vector3(0, 5.1, -13))

	await breathe()
	# --- feet
	sign_at("STAIRS AND SLOPES", Vector3(12, 3.6, -14.6))
	# the steps are drawn as steps but feel like a slope, so his feet don't catch on every edge
	for i in 13:
		var st := fixed("box", Vector3(9, 0.046 + i * 0.046, -8 - i * 0.34), Vector3(2.6, 0.092 + i * 0.092, 0.34), Color(0.98, 0.80, 0.50) if i % 2 else sun)
		st.collision_layer = 0
	var slope := StaticBody3D.new(); slope.collision_layer = 1 | 16; slope.physics_material_override = fric(1.0); add_child(slope)
	var hull := ConvexPolygonShape3D.new(); var pts := PackedVector3Array()
	for x in [7.7, 10.3]:
		for p in [Vector2(-7.66, 0.0), Vector2(-12.25, 0.0), Vector2(-12.08, 1.2), Vector2(-12.25, 1.2)]: pts.append(Vector3(x, p.y, p.x))
	hull.points = pts
	var sc := CollisionShape3D.new(); sc.shape = hull; slope.add_child(sc)
	fixed("box", Vector3(12, 0.6, -13.3), Vector3(8.6, 1.2, 2.2), white)
	fixed("box", Vector3(12, 0.56, -9.95), Vector3(2.4, 0.2, 4.72), mint, Vector3(14.7, 0, 0))
	fixed("box", Vector3(15, 0.54, -10.7), Vector3(2.4, 0.2, 3.3), coral, Vector3(21.5, 0, 0))
	await breathe()
	# bumpy ground
	var rng := RandomNumberGenerator.new(); rng.seed = 4
	for x in 7:
		for z in 7: fixed("box", Vector3(14 + x * 0.62, rng.randf_range(-0.22, -0.12), -1 + z * 0.62), Vector3(0.6, 0.5, 0.6), Color(0.72, 0.80, 0.70), Vector3(rng.randf_range(-7, 7), 0, rng.randf_range(-7, 7)))
	sign_at("BUMPS", Vector3(15.9, 1.6, -1.8))
	await breathe()
	# ice
	fixed("box", Vector3(14.5, 0.01, 9), Vector3(8, 0.04, 6), Color(0.70, 0.90, 1.0), Vector3.ZERO, 0.03, 0.4)
	sign_at("ICE", Vector3(14.5, 1.5, 5.6))
	loose("box", Vector3(15.5, 0.33, 9), Vector3(0.6, 0.6, 0.6), 25, slate, 0.05)

	await breathe()
	# --- moving things
	sign_at("MOVING STUFF", Vector3(-13, 2.2, 3.2))
	await breathe()
	# seesaw
	var base := fixed("can", Vector3(-15, 0.22, 6), Vector3(0.22, 1.2, 0), slate, Vector3(90, 0, 0), 0.9, 0.0)
	var plank := loose("box", Vector3(-15, 0.50, 6), Vector3(4.2, 0.1, 1.0), 14, sun, 0.9)
	var hj := HingeJoint3D.new(); add_child(hj); hj.position = Vector3(-15, 0.45, 6); hj.node_a = hj.get_path_to(base); hj.node_b = hj.get_path_to(plank)
	plank.add_collision_exception_with(base)
	# door
	var post := fixed("box", Vector3(-10.6, 1.1, 5), Vector3(0.16, 2.2, 0.16), slate, Vector3.ZERO, 0.9, 0.0)
	fixed("box", Vector3(-9.1, 1.1, 5), Vector3(0.16, 2.2, 0.16), slate, Vector3.ZERO, 0.9, 0.0); fixed("box", Vector3(-9.85, 2.25, 5), Vector3(1.66, 0.14, 0.16), slate, Vector3.ZERO, 0.9, 0.0)
	var door := loose("box", Vector3(-9.85, 1.08, 5), Vector3(1.28, 2.05, 0.08), 12, coral)
	part(door, "ball", Vector3(0.05, 0, 0), mat(INK), Vector3(0.5, -0.1, 0.08)); part(door, "ball", Vector3(0.05, 0, 0), mat(INK), Vector3(0.5, -0.1, -0.08))
	door.angular_damp = 0.8; door.add_collision_exception_with(post)
	hj = HingeJoint3D.new(); add_child(hj); hj.position = Vector3(-10.49, 1.08, 5); hj.rotation_degrees = Vector3(90, 0, 0); hj.node_a = hj.get_path_to(post); hj.node_b = hj.get_path_to(door)
	await breathe()
	# cart
	var cart := RigidBody3D.new(); cart.mass = 16; cart.collision_layer = 1 | 8; cart.collision_mask = 1 | 4; cart.physics_material_override = fric(0.9)
	part(cart, "box", Vector3(1.1, 0.1, 1.7), mat(teal)); part(cart, "box", Vector3(1.1, 0.07, 0.07), mat(INK), Vector3(0, 0.75, 0.82))
	for x in [-0.5, 0.5]: part(cart, "box", Vector3(0.07, 0.75, 0.07), mat(INK), Vector3(x, 0.4, 0.82))
	cart.position = Vector3(-6, 0.3, 7); add_child(cart); watch(cart)
	for x in [-0.62, 0.62]:
		for z in [-0.6, 0.6]:
			var wh := RigidBody3D.new(); wh.mass = 1.5; wh.collision_layer = 1 | 8; wh.collision_mask = 1 | 4; wh.physics_material_override = fric(1.0)
			part(wh, "can", Vector3(0.17, 0.08, 0), mat(INK), Vector3.ZERO, Basis(Vector3.BACK, PI / 2)); part(wh, "can", Vector3(0.08, 0.09, 0), mat(sun), Vector3.ZERO, Basis(Vector3.BACK, PI / 2), false)
			wh.position = cart.position + Vector3(x, -0.11, z); add_child(wh); watch(wh); wh.add_collision_exception_with(cart)
			hj = HingeJoint3D.new(); add_child(hj); hj.position = wh.position; hj.rotation_degrees = Vector3(0, 90, 0); hj.node_a = hj.get_path_to(cart); hj.node_b = hj.get_path_to(wh)
	await breathe()
	# tower to knock down
	for y in 7: loose("box", Vector3(3.5, 0.2 + y * 0.405, 9), Vector3(0.7 - y * 0.05, 0.4, 0.7 - y * 0.05), 5.0 - y * 0.5, Color.from_hsv(0.02 + y * 0.03, 0.55, 0.95))
	for i in 6: loose("ball", Vector3(6.5 + i * 0.6, 0.25, 8.5 + (i % 2) * 0.7), Vector3(0.22, 0, 0), 1.5, [mint, sun, coral, teal, lilac, white][i], 0.8, Vector3.ZERO, 0.6)

# tall ones to swing around on: on the map, and out in the sky around it. The wide top keeps a rope off the sides.
const PILLARS := [[-11, 0.6, 11], [11.3, 3.4, 12], [0, -8.4, 10], [-19.5, -19, 13], [19.5, -19, 12], [-6, -18.5, 11], [6.5, -18.5, 13], [-19.5, -3, 12], [19.7, -6.5, 11], [-19.8, 19.8, 13], [19.7, 19.5, 12], [19.7, 5, 14], [0.8, 20, 12],
	[-31, 0, 15], [31, 0, 14], [0, -31, 15], [0, 32, 14], [-29, -27, 13], [29, -27, 15], [-29, 27, 14], [29, 27, 13]]
func pillars(paint: Array) -> void:
	for i in PILLARS.size():
		var p: Array = PILLARS[i]; var c: Color = paint[i % paint.size()]
		var low := -40.0 if maxf(absf(p[0]), absf(p[1])) > 22.0 else 0.0
		fixed("box", Vector3(p[0], (p[2] + low) / 2.0, p[1]), Vector3(1.0, p[2] - low, 1.0), c)
		fixed("box", Vector3(p[0], p[2] + 0.3, p[1]), Vector3(4.0, 0.6, 4.0), Color(0.86, 0.90, 0.93))

func guns_and_ball(slate: Color, coral: Color) -> void:
	# --- the rack
	sign_at("GUNS", Vector3(0, 1.75, -1.35))
	fixed("box", Vector3(0, 0.29, -1.05), Vector3(2.5, 0.58, 0.56), slate, Vector3.ZERO, 0.9, 0.0)
	for k in ["pistol", "shotgun", "rocket"]:
		var g := Gun.make(k, self); add_child(g); guns[k] = g
		g.home = Transform3D(Basis(Vector3.UP, PI / 2) * Basis(Vector3.BACK, PI / 2), Vector3({"pistol": -1.0, "shotgun": -0.6, "rocket": 0.55}[k], 0.63 if k != "rocket" else 0.66, -0.92)); g.transform = g.home
	# --- the wrecking ball: 250 kg on a stiff arm, kept swinging by a small push
	var at := Vector3(6.0, 6.2, 15.5)
	for z in [-1.7, 1.7]:
		for s in [-1, 1]: fixed("box", at + Vector3(s * 1.1, -3.1, z), Vector3(0.2, 6.5, 0.2), slate, Vector3(0, 0, s * 19.5), 0.9, 0.0)
	var beam := fixed("can", at, Vector3(0.09, 3.8, 0), slate, Vector3(90, 0, 0), 0.9, 0.0)
	var w := RigidBody3D.new(); w.mass = 250; w.collision_layer = 1 | 8; w.collision_mask = 1 | 4; w.can_sleep = false; w.angular_damp = 0.0; w.linear_damp = 0.0
	part(w, "ball", Vector3(0.6, 0, 0), mat(Color(0.16, 0.18, 0.24), 0.0, 0.35), Vector3(0, -5.05, 0)); part(w, "can", Vector3(0.035, 4.6, 0), mat(coral), Vector3(0, -2.3, 0))
	w.center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM; w.center_of_mass = Vector3(0, -5.05, 0); w.inertia = Vector3.ONE * 36.0
	w.position = at; w.rotation.z = 0.80; add_child(w); watch(w); w.add_collision_exception_with(beam); wrecker = w
	var hj := HingeJoint3D.new(); add_child(hj); hj.position = at; hj.node_a = hj.get_path_to(beam); hj.node_b = hj.get_path_to(w)
	part(self, "box", Vector3(8.4, 0.012, 1.3), mat(Color(0.98, 0.80, 0.50)), Vector3(at.x, 0.002, at.z), Basis(), false)
	sign_at("WRECKING BALL", Vector3(at.x, 6.75, at.z - 1.9), 180.0); sign_at("WRECKING BALL", Vector3(at.x, 6.75, at.z - 1.95))

func _physics_process(_dt: float) -> void:
	if wrecker:
		# energy it should have at 46 degrees; people in the way take some, this gives it back slowly
		var w := wrecker.angular_velocity.z
		var up := 1.0 - cos(wrecker.rotation.z)
		var e := 0.5 * (250.0 * 25.5 + 36.0) * w * w + 250.0 * RagCat.G * 5.05 * up
		if e < 250.0 * RagCat.G * 5.05 * 0.305: wrecker.apply_torque(Vector3(0, 0, (signf(w) if absf(w) > 0.02 else 1.0) * 1500.0))
	# what falls out of the map stays gone until the room is reset
	if Engine.get_physics_frames() % 60 == 0:
		for s in spawned:
			if s[0].global_position.y < -25.0 and not s[0].freeze: s[0].freeze = true; s[0].visible = false
		for g: Gun in guns.values(): if g.holder == null and g.global_position.y < -14.0: g.go_home()

func ring() -> void:
	# the sparring mat: only drawn, so nobody trips on its edge
	var b := Node3D.new(); b.position = Vector3(-5.5, 0, 14.5); add_child(b)
	part(b, "box", Vector3(9.4, 0.02, 8.4), mat(Color(0.93, 0.42, 0.38)), Vector3(0, 0.002, 0), Basis(), false)
	part(b, "box", Vector3(8.8, 0.02, 7.8), mat(Color(0.86, 0.90, 0.93)), Vector3(0, 0.006, 0), Basis(), false)
	for x in [-1.3, 1.3]: fixed("box", Vector3(-5.5 + x, 1.2, 19.1), Vector3(0.1, 2.4, 0.1), Color(0.42, 0.47, 0.56), Vector3.ZERO, 0.9, 0.0)
	fixed("box", Vector3(-5.5, 2.45, 19.1), Vector3(3.0, 0.6, 0.1), Color(0.86, 0.90, 0.93), Vector3.ZERO, 0.9, 0.0)
	sign_at("SPARRING", Vector3(-5.5, 2.45, 19.04), 180.0)

func reset() -> void:
	for s in spawned:
		var b: RigidBody3D = s[0]
		if not b.visible: b.visible = true; b.freeze = false
		b.transform = s[1]; b.linear_velocity = Vector3.ZERO; b.angular_velocity = Vector3.ZERO
		b.reset_physics_interpolation()
	for g in guns.values(): g.go_home()
