#include <gdextension_interface.h>

#include <godot_cpp/classes/engine.hpp>
#include <godot_cpp/core/class_db.hpp>
#include <godot_cpp/core/defs.hpp>
#include <godot_cpp/godot.hpp>

#include "imperio_notify.h"

using namespace godot;

static ImperioNotify *singleton = nullptr;

static void initialize_imperio_notify(ModuleInitializationLevel level) {
    if (level != MODULE_INITIALIZATION_LEVEL_SCENE) {
        return;
    }
    GDREGISTER_CLASS(ImperioNotify);
    singleton = memnew(ImperioNotify);
    Engine::get_singleton()->register_singleton("ImperioNotify", singleton);
}

static void uninitialize_imperio_notify(ModuleInitializationLevel level) {
    if (level != MODULE_INITIALIZATION_LEVEL_SCENE || singleton == nullptr) {
        return;
    }
    Engine::get_singleton()->unregister_singleton("ImperioNotify");
    memdelete(singleton);
    singleton = nullptr;
}

extern "C" {
GDExtensionBool GDE_EXPORT imperio_notify_init(GDExtensionInterfaceGetProcAddress p_get_proc_address,
        const GDExtensionClassLibraryPtr p_library, GDExtensionInitialization *r_initialization) {
    GDExtensionBinding::InitObject init_obj(p_get_proc_address, p_library, r_initialization);
    init_obj.register_initializer(initialize_imperio_notify);
    init_obj.register_terminator(uninitialize_imperio_notify);
    init_obj.set_minimum_library_initialization_level(MODULE_INITIALIZATION_LEVEL_SCENE);
    return init_obj.init();
}
}
