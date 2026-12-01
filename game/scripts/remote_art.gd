## Arte baixada do site (ADR 0036): cenários enfeitados dos eventos comemorativos. Fica guardada
## em user://arte/ para não baixar de novo; sem internet ou com erro, devolve null e o jogo segue
## com a arte original. Assim eventos novos não precisam de atualização do app.
extends RefCounted

const DIR := "user://arte"
const TIMEOUT := 30.0

static var _memory := {}  # url → Texture2D (só o mapa aberto costuma estar aqui)
static var _loading := {}  # url → true enquanto baixa


static func _path(url: String) -> String:
	return "%s/%s.%s" % [DIR, url.md5_text(), url.get_extension().to_lower()]


static func _decode(bytes: PackedByteArray, ext: String) -> Texture2D:
	var img := Image.new()
	var err := img.load_png_from_buffer(bytes) if ext == "png" else \
			(img.load_webp_from_buffer(bytes) if ext == "webp" else img.load_jpg_from_buffer(bytes))
	if err != OK or img.is_empty():
		return null
	return ImageTexture.create_from_image(img)


## Textura da URL (do cache, do disco ou baixada). `host` só empresta a árvore para o download.
static func fetch(host: Node, url: String) -> Texture2D:
	if url == "":
		return null
	if _memory.has(url):
		return _memory[url]
	var ext := url.get_extension().to_lower()
	var path := _path(url)
	if FileAccess.file_exists(path):
		var tex := _decode(FileAccess.get_file_as_bytes(path), ext)
		if tex:
			_memory[url] = tex
			return tex
	if _loading.has(url) or not is_instance_valid(host) or not host.is_inside_tree():
		return null
	_loading[url] = true
	var req := HTTPRequest.new()
	req.timeout = TIMEOUT
	host.add_child(req)
	var tex: Texture2D = null
	if req.request(url) == OK:
		var res: Array = await req.request_completed
		if int(res[0]) == HTTPRequest.RESULT_SUCCESS and int(res[1]) == 200:
			var bytes: PackedByteArray = res[3]
			tex = _decode(bytes, ext)
			if tex:
				DirAccess.make_dir_recursive_absolute(DIR)
				var f := FileAccess.open(path, FileAccess.WRITE)
				if f:
					f.store_buffer(bytes)
		else:
			print("Arte do evento: falhou ", url, " (", res[0], "/", res[1], ")")
	_loading.erase(url)
	if is_instance_valid(req):
		req.queue_free()
	if tex:
		_memory[url] = tex
	return tex


## Libera a memória das texturas (troca de mapa); o arquivo em disco continua.
static func forget_all() -> void:
	_memory.clear()
