export const KEEP_LABEL = "Keep This Swipe";
export const SCRUB_LABEL = "Scrub unused swipes (all msg)";
export const SCRUB_REASONING_LABEL = "Remove Think Blocks (all msg)";

export const OPERATIONS = {
    NOP: "nop",
    PERMCHECK: "perm_check",
    KEEP1: "keep1_swipe",
    SCRUBALL: "scrub_all",
    SCRUBTHINK: "scrub_reasoning",
    TRACKER_PREVIEW: "tracker_preview",
    TRACKER_CLEAN: "tracker_clean",
    GETMESSAGES: "get_eligible_msgs",
    TOASTINFO: "toast_info",
    START_SETUP: "start_setup",
    WRITE_SETTINGS: "save_settings",
    GET_SETTINGS: "read_settings",
    SETTING_CHANGED: "setting_changed",
    UPDATE_DELAY: "update_chat_delay",
    RUN_AUTOSCRUB: "run_autoscrub",
    HAS_GENPERM: "genperm_check",
    TOASTERROR: "toast_error",
    VERSION: "version_request"
} as const;

export const EVENTS = {
    CLIENT_STARTUP: "client_startup",
    STARTUP_DONE: "startup_done",
    SETTINGS_UPDATED: "settings_updated",
    SETTING_CHANGED: "setting_changed",
    BACKEND_ERROR: "backend_error",
    CHAT_SWITCHED: "chatswitch_evt",
    PERMS_CHANGED: "perm_change_event",
    PERMS_INIT: "permission_init",
    TOASTERROR: "toast_error"
} as const;

export const RESPONSES = {

    BACKENDERROR: "backend_error",
    BADPAYLOAD: "bad_payload",
    NOP: "nop",
    START_NOTICE: "startup_response",
    KEEP1: "keep1_response",
    SCRUBALL: "scrub_response",
    SCRUBTHINK: "scrub_think_response",
    TRACKER_RESULT: "tracker_result",
    PERMRESULT: "perm_result",
    GETMESSAGES: "msgs_response",
    TOASTERROR: "error_response", //Any use at all for this?
    TOASTINFO: "info_response",    //Any use at all for this?
    CHAT_SWITCHED_EVENT: "chatswitch_evt",    //Refactor as EVENTS
    PERMS_CHANGED_EVENT: "perm_change_event", //Refactor
    WRITE_SETTINGS: "save_settings_response",
    GET_SETTINGS: "send_settings_response",
    UPDATE_DELAY: "chat_delay_response",
    INC_COUNT: "increment_delay",
    AUTOSCRUB: "autoscrub_response",
    VERSION: "version_report"
} as const;

export const NOREQUEST = "norequest" as const;

//Responses exempt from USER_ID
export const EXEMPT:string[] = [
    RESPONSES.NOP,
    RESPONSES.TOASTINFO,
    RESPONSES.TOASTERROR,
    RESPONSES.PERMS_CHANGED_EVENT,
    RESPONSES.BACKENDERROR
] as const