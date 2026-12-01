## Efeito animado do evento comemorativo (ADR 0036), desenhado sobre o mapa e embaixo da
## interface: neve, fogos, confete, ovos, corações, bandeirinhas, estrelas, balões, morcegos ou
## moedas. Tudo feito em código (sem arte), leve: poucas partículas e nada de toque.
extends Control

const COUNT := {
	"neve": 70, "confete": 46, "ovos": 18, "coracoes": 22, "bandeirinhas": 30, "estrelas": 26,
	"baloes": 12, "morcegos": 10, "moedas": 20, "fogos": 0,
}
const CONFETTI := [Color("ff4d6d"), Color("ffd23f"), Color("3bceac"), Color("4d96ff"),
		Color("b15cff"), Color("ff9f1c")]
const EGGS := [Color("ff9ecd"), Color("9ee6ff"), Color("ffe08a"), Color("b8f5a5"), Color("d3b5ff")]

var effect := ""
var _parts: Array[Dictionary] = []
var _bursts: Array = []
var _next_burst := 0.0
var _rng := RandomNumberGenerator.new()


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)
	_rng.randomize()
	GameState.live_event_changed.connect(_sync)
	_sync()


func _sync() -> void:
	var ev := GameState.live_event()
	var want := str(ev.get("effect", "")) if not ev.is_empty() else ""
	if want == effect:
		return
	effect = want
	_parts.clear()
	_bursts.clear()
	for i in COUNT.get(effect, 0):
		_parts.append(_spawn(true))
	visible = effect != ""
	set_process(visible)
	queue_redraw()


func _spawn(anywhere: bool) -> Dictionary:
	var s := size if size.x > 0 else Vector2(720, 1280)
	var rising := effect == "baloes"
	var y := _rng.randf_range(0, s.y) if anywhere else (s.y + 40.0 if rising else -40.0)
	var p := {
		"pos": Vector2(_rng.randf_range(0, s.x), y),
		"vel": Vector2(_rng.randf_range(-12, 12), _rng.randf_range(30, 70)),
		"rad": _rng.randf_range(4, 9),
		"rot": _rng.randf_range(0, TAU),
		"spin": _rng.randf_range(-2.5, 2.5),
		"phase": _rng.randf_range(0, TAU),
		"color": CONFETTI[_rng.randi() % CONFETTI.size()],
	}
	match effect:
		"neve":
			p.rad = _rng.randf_range(3.0, 7.5)
			p.vel = Vector2(_rng.randf_range(-10, 10), _rng.randf_range(28, 60) * (p.rad / 4.0))
			p.color = Color(1, 1, 1, _rng.randf_range(0.6, 0.95))
		"ovos":
			p.rad = _rng.randf_range(10, 16)
			p.color = EGGS[_rng.randi() % EGGS.size()]
			p.vel.y = _rng.randf_range(45, 80)
		"coracoes":
			p.rad = _rng.randf_range(9, 16)
			p.color = Color("ff5c8a") if _rng.randf() < 0.6 else Color("ff9ec0")
			p.vel.y = _rng.randf_range(35, 60)
		"estrelas":
			p.rad = _rng.randf_range(6, 13)
			p.color = Color("ffe066")
			p.vel = Vector2(0, _rng.randf_range(10, 22))
		"baloes":
			p.rad = _rng.randf_range(16, 24)
			p.vel = Vector2(_rng.randf_range(-8, 8), -_rng.randf_range(40, 70))
		"morcegos":
			p.rad = _rng.randf_range(12, 20)
			p.color = Color("3a2350")
			p.vel = Vector2(_rng.randf_range(60, 110) * (1 if _rng.randf() < 0.5 else -1), _rng.randf_range(-6, 6))
			p.pos.y = _rng.randf_range(s.y * 0.1, s.y * 0.6)
			if not anywhere:
				p.pos.x = -40.0 if p.vel.x > 0 else s.x + 40.0
		"moedas":
			p.rad = _rng.randf_range(10, 15)
			p.color = Color("ffc93c")
			p.vel.y = _rng.randf_range(90, 150)
		"bandeirinhas":
			p.rad = _rng.randf_range(10, 15)
			p.vel.y = _rng.randf_range(40, 70)
	return p


func _process(delta: float) -> void:
	var s := size
	for i in _parts.size():
		var p: Dictionary = _parts[i]
		p.phase += delta * 2.0
		p.rot += p.spin * delta
		var sway: float = sin(p.phase) * (14.0 if effect in ["neve", "confete", "bandeirinhas", "coracoes"] else 4.0)
		p.pos += (p.vel + Vector2(sway, 0)) * delta
		var out: bool = p.pos.y > s.y + 50 or p.pos.y < -60 or p.pos.x < -80 or p.pos.x > s.x + 80
		if out:
			_parts[i] = _spawn(false)
	if effect == "fogos":
		_next_burst -= delta
		if _next_burst <= 0:
			_next_burst = _rng.randf_range(0.5, 1.3)
			_bursts.append({
				"at": Vector2(_rng.randf_range(s.x * 0.15, s.x * 0.85), _rng.randf_range(s.y * 0.12, s.y * 0.45)),
				"t": 0.0, "color": CONFETTI[_rng.randi() % CONFETTI.size()],
				"n": _rng.randi_range(14, 22), "r": _rng.randf_range(90, 150),
			})
		for b in _bursts:
			b.t += delta
		_bursts = _bursts.filter(func(b): return b.t < 1.6)
	queue_redraw()


func _draw() -> void:
	for p in _parts:
		match effect:
			"neve":
				draw_circle(p.pos, p.rad + 1.5, Color(0.55, 0.7, 0.9, p.color.a * 0.45))
				draw_circle(p.pos, p.rad, p.color)
			"confete":
				draw_set_transform(p.pos, p.rot, Vector2(1, absf(cos(p.phase * 1.7)) + 0.2))
				draw_rect(Rect2(-p.rad, -p.rad * 0.5, p.rad * 2, p.rad), p.color)
				draw_set_transform(Vector2.ZERO)
			"bandeirinhas":
				draw_set_transform(p.pos, p.rot * 0.3, Vector2.ONE)
				draw_colored_polygon(PackedVector2Array([Vector2(-p.rad, -p.rad * 0.6),
						Vector2(p.rad, -p.rad * 0.6), Vector2(0, p.rad)]), p.color)
				draw_set_transform(Vector2.ZERO)
			"ovos":
				_ellipse(p.pos, Vector2(p.rad * 0.78, p.rad), p.color)
				draw_line(p.pos + Vector2(-p.rad * 0.7, 0), p.pos + Vector2(p.rad * 0.7, 0), Color(1, 1, 1, 0.8), 2.0)
			"coracoes":
				_heart(p.pos, p.rad, p.color)
			"estrelas":
				var a: float = 0.55 + 0.45 * sin(p.phase * 2.0)
				_star(p.pos, p.rad, Color(p.color, a), p.rot)
			"baloes":
				draw_line(p.pos + Vector2(0, p.rad), p.pos + Vector2(sin(p.phase) * 6, p.rad * 2.6), Color(1, 1, 1, 0.7), 1.5)
				_ellipse(p.pos, Vector2(p.rad * 0.82, p.rad), p.color)
				draw_circle(p.pos + Vector2(-p.rad * 0.3, -p.rad * 0.35), p.rad * 0.18, Color(1, 1, 1, 0.5))
			"morcegos":
				var flap: float = sin(p.phase * 6.0) * p.rad * 0.5
				var d: float = 1.0 if p.vel.x > 0 else -1.0
				draw_colored_polygon(PackedVector2Array([p.pos, p.pos + Vector2(-p.rad * d, -flap),
						p.pos + Vector2(-p.rad * 0.5 * d, p.rad * 0.2)]), p.color)
				draw_colored_polygon(PackedVector2Array([p.pos, p.pos + Vector2(p.rad * d, -flap),
						p.pos + Vector2(p.rad * 0.5 * d, p.rad * 0.2)]), p.color)
				draw_circle(p.pos, p.rad * 0.28, p.color)
			"moedas":
				var w: float = absf(cos(p.phase * 2.0))
				_ellipse(p.pos, Vector2(p.rad * maxf(w, 0.15), p.rad), p.color)
				_ellipse(p.pos, Vector2(p.rad * maxf(w, 0.15) * 0.6, p.rad * 0.6), Color("ffe58a"))
	for b in _bursts:
		var k: float = clampf(b.t / 1.1, 0.0, 1.0)
		var alpha: float = 1.0 - clampf((b.t - 0.6) / 1.0, 0.0, 1.0)
		var reach: float = b.r * (1.0 - pow(1.0 - k, 3.0))
		for i in int(b.n):
			var dir := Vector2.from_angle(TAU * i / float(b.n))
			var p: Vector2 = b.at + dir * reach + Vector2(0, b.t * b.t * 30.0)
			draw_circle(p, 4.0 * (1.0 - k * 0.5), Color(b.color, alpha))
			draw_circle(p - dir * 10.0, 2.0, Color(1, 1, 1, alpha * 0.7))


func _ellipse(c: Vector2, r: Vector2, color: Color) -> void:
	var pts := PackedVector2Array()
	for i in 16:
		var a := TAU * i / 16.0
		pts.append(c + Vector2(cos(a) * r.x, sin(a) * r.y))
	draw_colored_polygon(pts, color)


func _heart(c: Vector2, s: float, color: Color) -> void:
	var pts := PackedVector2Array()
	for i in 24:
		var t := TAU * i / 24.0
		var x := 16.0 * pow(sin(t), 3)
		var y := -(13.0 * cos(t) - 5.0 * cos(2 * t) - 2.0 * cos(3 * t) - cos(4 * t))
		pts.append(c + Vector2(x, y) * (s / 16.0))
	draw_colored_polygon(pts, color)


func _star(c: Vector2, r: float, color: Color, rot: float) -> void:
	var pts := PackedVector2Array()
	for i in 10:
		var rr := r if i % 2 == 0 else r * 0.45
		pts.append(c + Vector2.from_angle(rot + TAU * i / 10.0 - PI / 2) * rr)
	draw_colored_polygon(pts, color)
