#pragma once

#include <godot_cpp/classes/object.hpp>
#include <godot_cpp/core/class_db.hpp>

namespace godot {

/// Lembretes locais do iPhone (UNUserNotificationCenter). Singleton "ImperioNotify".
class ImperioNotify : public Object {
    GDCLASS(ImperioNotify, Object);

protected:
    static void _bind_methods();

public:
    /// Pede a permissão do sistema; responde pelo sinal permission_result(granted).
    void request_permission();
    /// Consulta a permissão; responde pelo sinal permission_status(status):
    /// 0 = ainda não perguntado, 1 = negado, 2 = permitido.
    void check_permission();
    /// Agenda um lembrete daqui a `seconds` segundos (mesmo id substitui o anterior).
    void schedule(const String &id, const String &title, const String &body, int64_t seconds);
    /// Cancela todos os lembretes agendados e tira os já mostrados da central.
    void cancel_all();
};

} // namespace godot
