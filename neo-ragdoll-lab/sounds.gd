class_name LabSounds
extends Node3D
var bank := {}
var pool: Array[AudioStreamPlayer3D] = []
var next := 0
func _ready() -> void:
	for n in ["step", "punch", "swing", "grab", "jump", "pistol", "shotgun", "rocket", "boom", "win", "pop", "light", "heavy", "good", "bad", "tick", "glass", "hiss", "horn", "train"]: bank[n] = load("res://sounds/%s.wav" % n)
	for i in 16:
		var p := AudioStreamPlayer3D.new(); p.unit_size = 5.0; add_child(p); pool.append(p)
func play(at: Vector3, power: float, kind: String) -> void:
	var p := pool[next]; next = (next + 1) % pool.size()
	p.unit_size = 14.0 if kind in ["pistol", "shotgun", "rocket", "boom", "win", "pop", "horn", "train"] else 5.0
	p.stream = bank[kind]; p.global_position = at
	p.volume_db = linear_to_db(clampf(power, 0.05, 1.2)) - 5.0
	p.pitch_scale = 1.0 if kind in ["win", "light", "heavy", "good", "bad", "tick"] else randf_range(0.9, 1.12); p.play()
