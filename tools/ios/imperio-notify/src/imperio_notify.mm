#include "imperio_notify.h"

#import <Foundation/Foundation.h>
#import <UserNotifications/UserNotifications.h>

using namespace godot;

static NSString *ns(const String &s) {
    return [NSString stringWithUTF8String:s.utf8().get_data()];
}

void ImperioNotify::_bind_methods() {
    ClassDB::bind_method(D_METHOD("request_permission"), &ImperioNotify::request_permission);
    ClassDB::bind_method(D_METHOD("check_permission"), &ImperioNotify::check_permission);
    ClassDB::bind_method(D_METHOD("schedule", "id", "title", "body", "seconds"), &ImperioNotify::schedule);
    ClassDB::bind_method(D_METHOD("cancel_all"), &ImperioNotify::cancel_all);
    ADD_SIGNAL(MethodInfo("permission_result", PropertyInfo(Variant::BOOL, "granted")));
    ADD_SIGNAL(MethodInfo("permission_status", PropertyInfo(Variant::INT, "status")));
}

void ImperioNotify::request_permission() {
    uint64_t self_id = get_instance_id();
    UNAuthorizationOptions opts = UNAuthorizationOptionAlert | UNAuthorizationOptionSound;
    [[UNUserNotificationCenter currentNotificationCenter]
        requestAuthorizationWithOptions:opts
                      completionHandler:^(BOOL granted, NSError *_Nullable error) {
                        Object *obj = ObjectDB::get_instance(self_id);
                        if (obj) {
                            obj->call_deferred("emit_signal", "permission_result", (bool)granted);
                        }
                      }];
}

void ImperioNotify::check_permission() {
    uint64_t self_id = get_instance_id();
    [[UNUserNotificationCenter currentNotificationCenter]
        getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *settings) {
          int status = 0;
          switch (settings.authorizationStatus) {
              case UNAuthorizationStatusNotDetermined:
                  status = 0;
                  break;
              case UNAuthorizationStatusDenied:
                  status = 1;
                  break;
              default:
                  status = 2;
                  break;
          }
          Object *obj = ObjectDB::get_instance(self_id);
          if (obj) {
              obj->call_deferred("emit_signal", "permission_status", status);
          }
        }];
}

void ImperioNotify::schedule(const String &id, const String &title, const String &body, int64_t seconds) {
    if (seconds < 1) {
        seconds = 1;
    }
    UNMutableNotificationContent *content = [[UNMutableNotificationContent alloc] init];
    content.title = ns(title);
    content.body = ns(body);
    content.sound = [UNNotificationSound defaultSound];
    UNTimeIntervalNotificationTrigger *trigger =
        [UNTimeIntervalNotificationTrigger triggerWithTimeInterval:(NSTimeInterval)seconds repeats:NO];
    UNNotificationRequest *request = [UNNotificationRequest requestWithIdentifier:ns(id)
                                                                          content:content
                                                                          trigger:trigger];
    [[UNUserNotificationCenter currentNotificationCenter] addNotificationRequest:request
                                                           withCompletionHandler:nil];
}

void ImperioNotify::cancel_all() {
    UNUserNotificationCenter *center = [UNUserNotificationCenter currentNotificationCenter];
    [center removeAllPendingNotificationRequests];
    [center removeAllDeliveredNotifications];
}
