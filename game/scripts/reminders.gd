## Lembretes no celular (ADR 0037): avisos locais agendados no próprio aparelho quando o jogo vai
## para o segundo plano — cofre cheio, prêmio do dia, evento comemorativo e "sua cidade sente sua
## falta". Ao voltar para o jogo tudo é cancelado (e reagendado na próxima saída). Sem servidor de
## push: iPhone pelo plugin ImperioNotify (UNUserNotificationCenter), Android pelo ImperioAndroid
## (AlarmManager). No computador não faz nada.
extends Node

const CFG := "user://lembretes.cfg"
## Não incomodar de 22h às 8h (hora do aparelho): o aviso passa para as 9h.
const QUIET_FROM := 22
const QUIET_TO := 8
const ASK_AGAIN_DAYS := 3
const MAX_ASKS := 2

signal permission_changed(granted: bool)

## Preferência do jogador (Configurações). Desligado = nada é agendado.
var enabled := true
var _asks := 0
var _asked_at := 0
var _native: Object = null


func _ready() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(CFG) == OK:
		enabled = bool(cfg.get_value("lembretes", "ligado", true))
		_asks = int(cfg.get_value("lembretes", "convites", 0))
		_asked_at = int(cfg.get_value("lembretes", "convite_em", 0))
	if OS.get_name() == "iOS" and Engine.has_singleton("ImperioNotify"):
		_native = Engine.get_singleton("ImperioNotify")
	elif OS.get_name() == "Android" and Engine.has_singleton("ImperioAndroid"):
		var a: Object = Engine.get_singleton("ImperioAndroid")
		if a.has_method("scheduleReminder"):
			_native = a


func _save() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("lembretes", "ligado", enabled)
	cfg.set_value("lembretes", "convites", _asks)
	cfg.set_value("lembretes", "convite_em", _asked_at)
	cfg.save(CFG)


func supported() -> bool:
	return _native != null


## 0 = ainda não perguntado, 1 = negado, 2 = permitido (−1 sem suporte).
func permission() -> int:
	if _native == null:
		return -1
	if OS.get_name() == "Android":
		return int(_native.call("notificationPermission"))
	_native.call("check_permission")
	var status: int = await Signal(_native, "permission_status")
	return status


## Mostra o pedido do sistema. Devolve se ficou permitido.
func request_permission() -> bool:
	if _native == null:
		return false
	var granted: bool
	if OS.get_name() == "Android":
		_native.call("requestNotificationPermission")
		granted = await Signal(_native, "notification_permission")
	else:
		_native.call("request_permission")
		granted = await Signal(_native, "permission_result")
	GameState.track("reminders_permission", {"granted": granted})
	permission_changed.emit(granted)
	return granted


func set_enabled(on: bool) -> void:
	enabled = on
	_save()
	if not on:
		cancel()


## Convite (tela do jogo, antes do pedido do sistema): só depois do tutorial, no máximo 2 vezes,
## com 3 dias entre elas, e só se o sistema ainda não perguntou.
func should_invite() -> bool:
	if _native == null or not enabled or _asks >= MAX_ASKS or not GameState.tutorial_completed():
		return false
	if Time.get_unix_time_from_system() - _asked_at < ASK_AGAIN_DAYS * 86400:
		return false
	return await permission() == 0


func mark_invited() -> void:
	_asks += 1
	_asked_at = int(Time.get_unix_time_from_system())
	_save()


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_PAUSED or what == NOTIFICATION_WM_CLOSE_REQUEST:
		schedule()
	elif what == NOTIFICATION_APPLICATION_RESUMED:
		cancel()


func cancel() -> void:
	if _native == null:
		return
	_native.call("cancelReminders" if OS.get_name() == "Android" else "cancel_all")


## Agenda os lembretes da saída atual (substitui os anteriores).
func schedule() -> void:
	if _native == null or not enabled or not GameState.loaded:
		return
	cancel()
	var list := plan()
	# Build de desenvolvimento: um aviso 30 s depois de sair, para conferir no aparelho.
	if OS.is_debug_build():
		list.append({"id": 9, "title": tr("💰 Cofre cheio!"), "body": "Teste (desenvolvimento): lembrete funcionando.", "seconds": 30})
	for r in list:
		if OS.get_name() == "Android":
			_native.call("scheduleReminder", int(r.id), str(r.title), str(r.body), int(r.seconds))
		else:
			_native.call("schedule", "lembrete_%d" % int(r.id), str(r.title), str(r.body), int(r.seconds))


## Lista dos lembretes {id, title, body, seconds} para quem sai do jogo agora.
func plan() -> Array:
	var out: Array = []
	if not GameState.loaded:
		return out
	var owned := 0
	var cap_hours := -1.0
	for b in GameState.businesses():
		if not b.get("owned", false):
			continue
		owned += 1
		if b.get("automatic", false):
			var h := float(b.get("helper", {}).get("offlineHours", 0))
			if h > 0 and (cap_hours < 0 or h < cap_hours):
				cap_hours = h
	if cap_hours > 0:
		_add(out, 1, tr("💰 Cofre cheio!"),
				tr("Seus ajudantes encheram o cofre e pararam de produzir. Volte para recolher o seu dinheiro!"),
				maxf(cap_hours * 3600.0, 1800.0))
	elif owned > 0:
		_add(out, 1, tr("💰 Seu dinheiro está esperando"),
				tr("Os clientes não param de chegar! Toque para recolher o lucro dos seus negócios."), 7200.0)
	if GameState.tutorial_completed() and not GameState.daily.is_empty():
		var tonight := _until_local(0, 19)
		var at := tonight if not GameState.daily.get("claimedToday", true) and tonight > 3600 else _until_local(1, 12)
		_add(out, 2, tr("🎁 Prêmio diário liberado"),
				tr("Seu presente de hoje está esperando. Não perca a sequência!"), at)
	var live := GameState.live_event()
	if not live.is_empty():
		var left := _iso(str(live.get("endsAt", ""))) - GameState.server_now()
		var name := "%s %s" % [str(live.get("emoji", "")), tr(str(live.get("title", "")))]
		if left > 30 * 3600:
			_add(out, 3, name, tr("Lucro +%d%% em todos os mapas durante o evento. Venha aproveitar!") % int(live.get("profitPercent", 0)),
					_until_local(1, 18))
		if left > 26 * 3600:
			_add(out, 4, tr("Último dia: %s") % name,
					tr("O evento acaba amanhã. Resgate as metas e ganhe seus diamantes!"), left - 24 * 3600)
	_add(out, 5, tr("🏙️ Sua cidade sente sua falta"),
			tr("Seus negócios continuam abertos. Venha ver quanto o seu império já ganhou!"), _until_local(2, 19))
	_add(out, 6, tr("👑 Seu império espera por você"),
			tr("Os clientes estão chegando e o cofre está enchendo. Volte e recolha seus lucros!"), _until_local(5, 19))
	return out


func _add(out: Array, id: int, title: String, body: String, seconds: float) -> void:
	var s := _quiet(seconds)
	# Dois avisos colados: o de depois espera mais 90 min.
	for r in out:
		if absf(float(r.seconds) - s) < 3600:
			s = _quiet(float(r.seconds) + 5400)
	if s >= 60:
		out.append({"id": id, "title": title, "body": body, "seconds": int(s)})


## Segundos até `hour`:00 (hora do aparelho) daqui a `days` dias.
func _until_local(days: int, hour: int) -> float:
	var t := Time.get_datetime_dict_from_system()
	var since_midnight := int(t.hour) * 3600 + int(t.minute) * 60 + int(t.second)
	return float(days * 86400 + hour * 3600 - since_midnight)


## Empurra para as 9h se cair na madrugada.
func _quiet(seconds: float) -> float:
	var t := Time.get_datetime_dict_from_system()
	var since_midnight := int(t.hour) * 3600 + int(t.minute) * 60 + int(t.second)
	var at := since_midnight + seconds
	var hour := int(fposmod(at, 86400.0) / 3600.0)
	if hour >= QUIET_FROM:
		return seconds + (24 - hour + 9) * 3600 - fmod(fposmod(at, 86400.0), 3600.0)
	if hour < QUIET_TO:
		return seconds + (9 - hour) * 3600 - fmod(fposmod(at, 86400.0), 3600.0)
	return seconds


static func _iso(iso: String) -> float:
	return Time.get_unix_time_from_datetime_string(iso.substr(0, 19)) if iso != "" else 0.0
