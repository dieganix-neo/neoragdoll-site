# Two half rings on the screen: blue on the left for the left hand's web, orange on the right for the right hand's.
# Each sits exactly where that web would land. Once a web holds, its ring closes round the spot.
class_name AimMarks
extends Control

const PAINT := {"L": Color(0.25, 0.78, 1.0), "R": Color(1.0, 0.62, 0.16)}
var at := {}                  # side -> [place on the screen, 0 nothing there / 1 would stick / 2 holds]

func show_for(cat: RagCat, cam: Camera3D) -> void:
	at.clear()
	for h: RagCat.Hand in cat.hands.values():
		if h.gun or h.mode == "hold" or cat.state != RagCat.STAND: continue
		var p: Vector3; var how := 1
		if h.web and h.web.stuck: p = h.web.tip; how = 2
		else:
			var r := Web.trace(cat, h)
			if r.is_empty(): how = 0; p = cat.aim_point
			else: p = r.position
		if not cam.is_position_behind(p): at[h.side] = [cam.unproject_position(p) * size / Vector2(cam.get_viewport().get_visible_rect().size), how]
	queue_redraw()

func _draw() -> void:
	for s: String in at:
		var c: Vector2 = at[s][0]; var how: int = at[s][1]; var col: Color = PAINT[s]
		var mid := PI if s == "L" else 0.0
		var dark := Color(0, 0, 0, 0.45)
		if how == 2:
			draw_arc(c, 14.0, 0, TAU, 32, dark, 7.0, true); draw_arc(c, 14.0, 0, TAU, 32, col, 4.0, true); draw_circle(c, 4.5, col)
			continue
		var a := 1.0 if how == 1 else 0.5
		draw_arc(c, 24.0, mid - 1.24, mid + 1.24, 28, Color(dark, dark.a * a), 9.0, true)
		draw_arc(c, 24.0, mid - 1.19, mid + 1.19, 28, Color(col, a), 5.5, true)
		if how == 1: draw_circle(c, 3.0, Color(col, 0.9))
