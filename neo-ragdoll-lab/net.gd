# The line to rooms.neoragdoll.co.uk (rooms-server/ in this repository): a room with a code, who is in it, and messages to the others.
# It comes back by itself after a drop, with the same seat.
class_name Net
extends Node
signal changed                                  # the room, or who is in it
signal said(from: int, d: Dictionary)
signal started(m: Dictionary)
signal told(text: String)                       # something went wrong, in words
const GAME := "ragdoll"
const MOST := 4
var ws: WebSocketPeer
var want := false
var on := false                                 # said hello and got a number
var id := 0
var key := ""
var room: Variant = null                        # {code, host, racing, info, people: [{id, look, away}]}
var look := {}
var retry := 0.0
var wait := 0.5
var beat := 0.0
var heard := 0.0
var trip := 0.0                                 # seconds there and back, the best of the last ones
var trips: Array[float] = []
var sent := 0                                   # bytes, for the tests

static func url() -> String:
	if OS.has_environment("ROOMS_URL"): return OS.get_environment("ROOMS_URL")
	if OS.has_feature("web") and str(JavaScriptBridge.eval("location.hostname")) == "localhost": return "ws://localhost:8799/"
	return "wss://rooms.neoragdoll.co.uk/"

func _ready() -> void: process_mode = Node.PROCESS_MODE_ALWAYS; process_priority = -10

func open(l: Dictionary) -> void:
	look = l; want = true
	if ws == null: dial()
func close() -> void:
	if on: send("leave")
	want = false; on = false; key = ""; id = 0; room = null
	if ws: ws.poll(); ws.close(); ws = null
func dial() -> void:
	on = false; ws = WebSocketPeer.new(); ws.inbound_buffer_size = 262144; ws.outbound_buffer_size = 262144; ws.max_queued_packets = 1024
	if not OS.has_feature("web"): ws.handshake_headers = PackedStringArray(["Origin: https://neoragdoll.co.uk"])
	heard = 0.0; retry = 0.0; hello = false
	if ws.connect_to_url(url()) != OK: lost()
var hello := false
# the window is closed: the others hear it at once
func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST and on: send("leave"); ws.poll()
func lost() -> void:
	var was := on; on = false; ws = null; retry = wait; wait = minf(wait * 2.0, 8.0)
	if was: told.emit("Lost the connection. Trying again"); changed.emit()
	elif wait > 2.0: told.emit("No connection to the game server")

func send(t: String, m := {}) -> void:
	if ws == null or ws.get_ready_state() != WebSocketPeer.STATE_OPEN: return
	m = m.duplicate(); m.t = t; var s := JSON.stringify(m); sent += s.length(); ws.send_text(s)
func say(d: Dictionary) -> void: if room != null: send("x", {"d": d})

func hosts() -> bool: return room != null and int(room.host) == id
func people() -> Array: return room.people if room != null else []
func others() -> Array: return people().filter(func(p): return int(p.id) != id)

var last := 0
func _process(_dt: float) -> void:
	var ms := Time.get_ticks_msec(); var real := minf(0.5, (ms - last) / 1000.0); last = ms      # the clock on the wall, also in slow motion
	if ws == null:
		if want:
			retry -= real
			if retry <= 0.0: dial()
		return
	ws.poll(); var st := ws.get_ready_state(); heard += real
	if st == WebSocketPeer.STATE_CLOSED or heard > 11.0: lost(); return
	if st != WebSocketPeer.STATE_OPEN: return
	if not hello:
		hello = true; var m := {"game": GAME, "look": look}
		if key != "": m.key = key
		send("hi", m); beat = 0.0
	beat -= real
	if beat <= 0.0: beat = 0.4 if trips.size() < 5 else 3.0; send("ping", {"c": Time.get_ticks_msec()})
	while ws and ws.get_available_packet_count() > 0:
		heard = 0.0; var m: Variant = JSON.parse_string(ws.get_packet().get_string_from_utf8())
		if m is Dictionary: hear(m)

func hear(m: Dictionary) -> void:
	match String(m.get("t", "")):
		"pong":
			trips.append((Time.get_ticks_msec() - float(m.c)) / 1000.0); if trips.size() > 8: trips.pop_front()
			trip = trips.min()
		"hi": id = int(m.id); key = String(m.key); on = true; wait = 0.5; changed.emit()
		"room": room = m.room; changed.emit()
		"no": told.emit(String(m.why))
		"out": told.emit(String(m.why)); room = null; changed.emit()
		"go": started.emit(m)
		"x": if m.get("d") is Dictionary: said.emit(int(m.f), m.d)
