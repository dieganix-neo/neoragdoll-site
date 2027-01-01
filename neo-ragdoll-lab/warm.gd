# Gets every kind of surface ready while he is still in the menu. A browser builds the program for a surface the first time it
# is drawn, and that used to freeze the fall. Here each kind is drawn once, very small, a few frames apart, and then kept.
class_name Warm
extends SubViewport
static var codes := {}
static func code(text: String) -> Shader:
	if not codes.has(text): var s := Shader.new(); s.code = text; codes[text] = s
	return codes[text]
# one shadow map instead of four
static func shade(s: DirectionalLight3D, far: float) -> void:
	if Shapes.few: s.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL; s.directional_shadow_max_distance = far

var mist: SubViewport
var todo: Array = []
var wait := 0.0
var done := false
func _ready() -> void:
	size = Vector2i(16, 16); own_world_3d = true; render_target_update_mode = SubViewport.UPDATE_DISABLED; msaa_3d = Viewport.MSAA_DISABLED
	var c := Camera3D.new(); c.position = Vector3(0, 0, 4); add_child(c); c.make_current()
	var e := Node3D.new(); e.set_script(load("res://main.gd")); e.app = self; e.room = OakRoom.new(); e.light(); e.room.free(); e.room = null
	for k in e.get_children(): e.remove_child(k); add_child(k)
	e.free()
	var oak := OakRoom.new(); oak.stone(); var base := MoonRoom.new(); base.panels(); var lab := LabRoom.new(); lab.gently = true; lab._ready()
	var glow := Shapes.flat(Color.WHITE); glow.emission_enabled = true
	var plain := StandardMaterial3D.new(); plain.metallic_specular = 0.35
	var shiny := StandardMaterial3D.new(); shiny.emission_enabled = true
	var town := Shapes.flat(Color.WHITE, 0.9); town.vertex_color_use_as_albedo = true
	var ghost := Stage.paint(0.5)
	var kit := oak.kit; kit.few = true
	for m: Material in [town, ghost, oak.mat(Color.WHITE, 1.0), Shapes.flat(Color.WHITE), plain, glow, shiny, kit.bark(), lab.mat(Color.WHITE, 1.0), Fx.paint(Color(1, 1, 1, 0.5)), Fx.paint(Color(1, 1, 1, 0.5), true), kit.soil(), base.mat(Color.WHITE, 1.0), Gadgets.Fan.stuff(), Gadgets.Glass.stuff(), Frost.ice_mat(), Echo.stuff(Color.WHITE), Gadgets.Mirror.stuff(true), Gadgets.Lamp.stuff(true), Gadgets.Lamp.stuff(false), MoonRoom.earth_mat(), MoonRoom.star_mat()]:
		var mi := MeshInstance3D.new(); mi.mesh = Shapes.box(1, 1, 1); mi.material_override = m; todo.append(mi)
	for m: Material in [Shapes.flat(Color.WHITE), shiny, kit.blade_mat(), Finish.paper(), MoonRoom.star_mat(), SnowRoom.flake_mat()]: todo.append(many(Shapes.box(1, 1, 1), m))
	var cloud := Shapes.flat(Color.WHITE); cloud.emission_enabled = true; cloud.cull_mode = BaseMaterial3D.CULL_BACK; todo.append(many(Shapes.ball(1.0), cloud))
	var l := Label3D.new(); l.text = "A"; l.shaded = false; l.double_sided = false; l.outline_size = 0; todo.append(l)
	# the shaft has the meadow's haze, which makes different programs: a second small world
	mist = SubViewport.new(); mist.size = size; mist.own_world_3d = true; mist.render_target_update_mode = SubViewport.UPDATE_DISABLED; mist.msaa_3d = Viewport.MSAA_DISABLED; add_child(mist)
	var c2 := Camera3D.new(); c2.position = Vector3(0, 0, 4); mist.add_child(c2); c2.make_current(); kit.env = WorldEnvironment.new(); kit.sun = DirectionalLight3D.new(); kit.sky()
	for k in [kit.env, kit.sun]: kit.remove_child(k); mist.add_child(k)
	var road: Material = TruckRoom.materials()[0]; var rm := many(Shapes.box(1, 1, 1), road); rm.set_meta("mist", 1); todo.append(rm)
	for m: Material in [town, ghost, road, kit.soil(), Shapes.flat(Color.WHITE), glow, shiny, plain, oak.mat(Color.WHITE, 1.0), base.mat(Color.WHITE, 1.0), lab.mat(Color.WHITE, 1.0), Gadgets.Fan.stuff(), Gadgets.Glass.stuff(), Frost.ice_mat(), Echo.stuff(Color.WHITE), Gadgets.Mirror.stuff(true), Gadgets.Lamp.stuff(true), Gadgets.Lamp.stuff(false), MoonRoom.earth_mat(), Fx.paint(Color(1, 1, 1, 0.5))]: var mi := MeshInstance3D.new(); mi.mesh = Shapes.box(1, 1, 1); mi.material_override = m; mi.set_meta("mist", 1); todo.push_front(mi)
	for m: Material in [Shapes.flat(Color.WHITE), glow, MoonRoom.star_mat(), SnowRoom.flake_mat(), kit.blade_mat()]: var mi := many(Shapes.box(1, 1, 1), m); mi.set_meta("mist", 1); todo.push_front(mi)
	kit.free(); oak.kit = null; oak.queue_free(); lab.queue_free(); base.queue_free()
func many(me: Mesh, m: Material) -> MultiMeshInstance3D:
	var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = me; mm.instance_count = 1; mm.set_instance_transform(0, Transform3D()); var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.material_override = m; return mi

func _process(dt: float) -> void:
	wait -= dt
	if done or wait > 0.0: return
	if todo.is_empty(): done = true; render_target_update_mode = SubViewport.UPDATE_DISABLED; return
	var it: Node = todo.pop_front(); var to: SubViewport = mist if it.has_meta("mist") else self
	to.add_child(it); to.render_target_update_mode = SubViewport.UPDATE_ONCE; wait = 0.03
