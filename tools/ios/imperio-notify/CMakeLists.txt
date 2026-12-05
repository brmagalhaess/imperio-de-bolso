# Plugin do iPhone para lembretes locais (notificações agendadas no aparelho). GDExtension em
# Objective-C++ com godot-cpp. Compilar com: sh tools/ios/imperio-notify/build.sh
cmake_minimum_required(VERSION 3.22)
project(imperio_notify LANGUAGES CXX OBJCXX)

set(GODOTCPP_TARGET template_release CACHE STRING "")
add_subdirectory(${GODOT_CPP_DIR} godot-cpp)

add_library(ImperioNotify SHARED src/register_types.cpp src/imperio_notify.mm)
target_link_libraries(ImperioNotify PRIVATE godot-cpp "-framework Foundation" "-framework UserNotifications")
set_target_properties(ImperioNotify PROPERTIES
    CXX_STANDARD 17
    OBJCXX_STANDARD 17
    PREFIX ""
    SUFFIX ""
    OUTPUT_NAME "ImperioNotify"
    INSTALL_NAME_DIR "@rpath/ImperioNotify.framework"
    BUILD_WITH_INSTALL_NAME_DIR ON
)
target_compile_options(ImperioNotify PRIVATE -fobjc-arc)
