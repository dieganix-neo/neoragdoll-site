# How much the computer has to do. Four grades, and Auto: it starts from what the computer looks like, turns things down while
# the game runs slowly, and carefully up again when there is plenty to spare. Works in the middle of a level.
class_name Gfx
extends Node
const NAMES := ["Lowest", "Low", "Medium", "High"]
const LINES := [600.0, 800.0, 1080.0, 1440.0]       # how many lines the 3D picture has; the text is always sharp
const LINES_WEB := [540.0, 720.0, 900.0, 1440.0]
const FILE := "user://graphics.cfg"                  # read by the engine at the next start (project.godot points at it)
var app: Node
var grade := 3
var ease := 1.0               # below Lowest: even fewer lines
var bare := false             # the last step: no shadows
var watch := false            # Auto may change things (off in the tests)
var web := OS.has_feature("web")

# settings: gfx 0 Auto, 1 Low, 2 Medium, 3 High; auto = what Auto found last time; top = the highest it may try again
static func settle(opt: Dictionary, web_: bool) -> void:
	if not opt.has("gfx"): opt.gfx = (3 if opt.get("fine", 0) else 0) if web_ else (2 if not opt.get("fine", 1) else 0)
	opt.gfx = clampi(int(opt.gfx), 0, 3); opt.auto = clampi(int(opt.get("auto", -1)), -1, 3); opt.top = clampi(int(opt.get("top", 3)), 0, 3)
	# what was too much a week ago may have been a bad day
	if Time.get_unix_time_from_system() - float(opt.get("top_at", 0.0)) > 7 * 86400.0: opt.top = 3

# kind is RenderingDevice.DeviceType in numbers, because a browser build doesn't know that class
const ONBOARD := 1; const CARD := 2; const SOFTWARE := 4
static func guess(kind: int, cores: int, web_: bool, mac: bool) -> int:
	if web_: return 2
	var g := 3
	if kind == SOFTWARE: g = 0
	# a laptop without a graphics card. Apple's chips call themselves that too, but they are quick
	elif kind != CARD and not mac: g = 1
	return mini(g, 1) if cores <= 4 else g

func begin(fixed := -1) -> void:
	var o: Dictionary = app.opt; settle(o, web); watch = fixed < 0
	if fixed >= 0: grade = fixed
	elif o.gfx > 0: grade = o.gfx
	elif o.auto >= 0: grade = o.auto
	else: grade = guess(RenderingServer.get_video_adapter_type(), OS.get_processor_count(), web, OS.get_name() == "macOS"); o.auto = grade
	if watch: app.keep()
	set_few(web or grade <= 1)

# half as many physics steps, simpler meshes, one shadow map, far rooms hidden, far fighters asleep
func set_few(on: bool) -> void:
	Shapes.few = on; Engine.physics_ticks_per_second = 120 if on else 240; Engine.max_physics_steps_per_frame = 4 if on else 16
	for c in get_tree().get_nodes_in_group("who"): if c is RagCat: c.retune()

# one of the four buttons in Options
func choose(i: int) -> void:
	app.opt.gfx = i; ease = 1.0; bare = false; bad_t = 0; good_t = 0
	if i == 0: app.opt.top = 3; app.opt.auto = -1; begin()
	else: grade = i; set_few(web or grade <= 1)
	note(); app.keep(); app.to_menu(); app.show_page("options"); apply()

func say() -> String: return "Graphics (now %s)" % NAMES[grade] if app.opt.gfx == 0 else "Graphics"

# everything that can change while the picture is up
func apply() -> void:
	var v := get_viewport(); var h := maxf(1.0, get_window().size.y)
	v.scaling_3d_scale = clampf((LINES_WEB if web else LINES)[grade] * ease / h, 0.25, 1.0)
	v.msaa_3d = Viewport.MSAA_4X if grade == 3 else Viewport.MSAA_2X if grade > 0 or web else Viewport.MSAA_DISABLED
	RenderingServer.directional_shadow_atlas_set_size([1024, 2048, 2048, 4096][grade], true)
	RenderingServer.directional_soft_shadow_filter_set_quality([RenderingServer.SHADOW_QUALITY_HARD, RenderingServer.SHADOW_QUALITY_SOFT_VERY_LOW, RenderingServer.SHADOW_QUALITY_SOFT_LOW, RenderingServer.SHADOW_QUALITY_SOFT_MEDIUM][grade])
	for e in get_tree().get_nodes_in_group("air"): e.environment.ssao_enabled = grade == 3
	for s: DirectionalLight3D in get_tree().get_nodes_in_group("sun"):
		if not s.has_meta("soft"): s.set_meta("soft", s.light_angular_distance)
		s.light_angular_distance = s.get_meta("soft") if grade == 3 else 0.0; s.shadow_enabled = not bare; Warm.shade(s, s.get_meta("far", 24.0))
	for m in get_tree().get_nodes_in_group("blades"):
		var part: float = [0.5, 1.0, 1.0, 1.0][grade] if m.has_meta("thin") else [0.2, 0.34, 1.0, 1.0][grade]
		m.multimesh.visible_instance_count = int(m.multimesh.instance_count * part)

# Low and Lowest start with OpenGL next time: much less work for a small graphics chip than Vulkan
func note() -> void:
	if web or OS.get_name() == "macOS" or not watch: return
	if grade <= 1:
		var f := FileAccess.open(FILE, FileAccess.WRITE)
		if f: f.store_string("[rendering]\nrenderer/rendering_method=\"gl_compatibility\"\n")
	elif FileAccess.file_exists(FILE): DirAccess.remove_absolute(FILE)

func to_grade(g: int) -> void:
	var was := grade; grade = g; app.opt.auto = g; ease = 1.0; bare = false; note(); app.keep()
	if g < was and g <= 1 and not Shapes.few:
		set_few(true)
		if app.main and app.main.ready_ and is_instance_valid(app.main.room): app.main.room.pack()
	apply()

# one step less. hard: the processor is what is slow, so straight to the grades with half the physics
func down(hard := false) -> bool:
	if grade > 0:
		app.opt.top = grade - 1; app.opt.top_at = Time.get_unix_time_from_system(); to_grade(mini(grade - 1, 1 if hard else 2))
	elif ease > 0.6: ease = maxf(0.55, ease - 0.15); apply()
	elif not bare: bare = true; apply()
	else: return false
	if app.main and app.main.hud and app.mode == "play" and not told: told = true; app.main.hud.say("Graphics turned down to keep it smooth")
	return true
func up() -> bool:
	if grade >= mini(app.opt.top, 3): return false
	to_grade(grade + 1); return true

var told := false
var span := 0.0
var frames := 0
var rest := 2.0               # seconds not to judge: something was just loaded or changed
var bad_t := 0                # slow seconds in a row
var good_t := 0
var mode_was := ""
var before := 0.0
func _process(dt: float) -> void:
	if not watch or app.opt.gfx != 0: return
	dt /= maxf(0.01, Engine.time_scale)
	if app.mode != mode_was: mode_was = app.mode; rest = 2.5
	# one long picture is something being loaded, one after the other is a slow computer
	var hitch := dt > 0.5 and before < 0.3; before = dt
	if app.mode == "fall" or not get_window().has_focus(): rest = maxf(rest, 1.0)
	if hitch: span = 0.0; frames = 0; return
	if rest > 0.0: rest -= minf(dt, 0.25); span = 0.0; frames = 0; return
	span += dt; frames += 1
	if span < 1.0: return
	var hz := DisplayServer.screen_get_refresh_rate(); var fps := frames / span; span = 0.0; frames = 0
	judge(fps, hz if hz > 20.0 else 60.0, Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * Engine.physics_ticks_per_second, spare())

# called once a second. busy: share of a second the physics needs; room: share of a picture's time that is used
func judge(fps: float, hz: float, busy: float, used: float) -> void:
	if fps < minf(50.0, hz * 0.84):
		bad_t += 1; good_t = 0
		if bad_t >= (2 if fps < 30.0 else 3): bad_t = 0; rest = 2.0; down(busy > 0.5 or fps < 25.0)
		return
	bad_t = 0; good_t = good_t + 1 if used < 0.3 else 0
	if good_t >= 15: good_t = 0; rest = 2.0; up()

func spare() -> float:
	if web: return 1.0
	var id := get_viewport().get_viewport_rid(); RenderingServer.viewport_set_measure_render_time(id, true)
	var g := RenderingServer.viewport_get_measured_render_time_gpu(id); var c := RenderingServer.viewport_get_measured_render_time_cpu(id) + RenderingServer.get_frame_setup_time_cpu()
	if g <= 0.0: return 1.0
	# measured at the speed the picture needs at 60 a second, with the processor's own work on top
	return maxf(g, c + 1000.0 * (Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * Engine.physics_ticks_per_second / 60.0)) / 16.7
