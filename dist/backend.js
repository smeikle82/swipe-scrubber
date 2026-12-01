// SwipeScrubber locally bundled distribution (TypeScript 5.8.3)
const __entry = (()=>{
const __modules={
"src/backend.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.swipescrubberBEState = exports.userSettingsBE = void 0;
exports.backendSetup = backendSetup;
exports.dispatchToFront = dispatchToFront;
exports.returnErrorToFront = returnErrorToFront;
exports.returnInfoToFront = returnInfoToFront;
exports.checkAndCatchGenEvents = checkAndCatchGenEvents;
exports.reportPermissions = reportPermissions;
exports.checkPermissions = checkPermissions;
const errors_1 = __require("src/backend/errors.ts");
const debugging_1 = __require("src/backend/debugging.ts");
const types_1 = __require("src/types.ts");
const permissions_1 = __require("src/permissions.ts");
const txt_const_1 = __require("src/txt_const.ts");
const routers_1 = __require("src/backend/routers.ts");
const settings_be_1 = __require("src/backend/settings_be.ts");
const mutations_1 = __require("src/backend/mutations.ts");
const utils_1 = __require("src/shared/utils.ts");
exports.userSettingsBE = types_1.defaultSettings;
exports.swipescrubberBEState = {
    userSettingsBELoaded: false
};
function reportVersions(front, back) {
    const payload = {
        type: txt_const_1.RESPONSES.VERSION,
        data: {
            backend: front ?? "0.0.0",
            frontend: back ?? "0.0.0"
        }
    };
    return payload;
}
async function backendSetup(userId) {
    /* // Doesn't Work in Docker
    const front = await spindle.version.getFrontend();
    const back = await spindle.version.getBackend();
    dispatchToFront(reportVersions(front ,back), userId),
     */
    (0, settings_be_1.readSettingsFile)(userId)
        .then(() => dispatchToFront(checkPermissions(), userId))
        .then(() => dispatchToFront({ type: txt_const_1.EVENTS.STARTUP_DONE }, userId))
        .catch((err) => {
        const errMsg = (0, utils_1.concreteError)(err);
        (0, errors_1.displayError)((0, errors_1.buildError)(undefined, "Backend Startup Failed:", errMsg));
    });
}
async function dispatchToFront(payload, userId = "") {
    if (!userId && txt_const_1.EXEMPT.includes(payload.type)) {
        (0, debugging_1.logHandoffs)("BACKEND EXEMPT OUTBOUND", "", {
            type: payload?.type,
            request_id: payload?.request_id,
            full: { payload: { ...payload }, userId: userId }
        });
        spindle.sendToFrontend(payload);
    }
    else if (!userId) {
        (0, debugging_1.logHandoffs)("BACKEND MISSING UID BLOCK", "", {
            type: payload?.type,
            request_id: payload?.request_id,
            full: { payload: { ...payload }, userId: userId }
        });
        await (0, errors_1.displayError)((0, errors_1.buildError)(payload.request_id, "Missing userID in returned payload", payload));
    }
    else {
        (0, debugging_1.logHandoffs)("BACKEND STANDARD OUTBOUND", "", {
            type: payload?.type,
            request_id: payload?.request_id,
            full: { payload: { ...payload }, userId: userId }
        });
        spindle.sendToFrontend(payload, userId);
    }
}
function returnErrorToFront(payload, user_id) {
    spindle.sendToFrontend(payload, user_id);
}
function returnInfoToFront(payload) {
}
//Frontend Request Router
async function routeOperation(payload, userId) {
    const request_id = payload.request_id;
    if (request_id) {
        await (0, routers_1.routeCommand)(payload, request_id, userId);
    }
    else {
        await (0, routers_1.processEvent)(payload, userId);
    }
}
//---------- Event Binding ------------
//Message from frontend
spindle.onFrontendMessage(async (payload, userId) => {
    (0, debugging_1.logHandoffs)("FRONTEND RAW INBOUND", "", {
        op: payload?.op,
        request_id: payload?.request_id,
        full: { ...payload }
    });
    if ((0, types_1.isFrontToBackPayload)(payload)) {
        return await routeOperation(payload, userId);
    }
    else {
        const request_id = ("request_id" in payload) ? payload.request_id : undefined;
        returnErrorToFront((0, errors_1.buildError)(request_id, "Invalid Request Received By Backend.", payload), userId);
    }
});
//PERMISSION Denied
//Pop a message when trying to do something with denied permissions
spindle.permissions.onDenied(async ({ permission, operation }) => {
    await (0, errors_1.displayError)({ data: { errorMsg: "Swipe Scrubber needs " + permission + " to perform " + operation } });
});
//PERMISSIONS_CHANGED
spindle.permissions.onChanged(async ({ permission, granted, allGranted }) => {
    const response = {
        type: txt_const_1.RESPONSES.PERMS_CHANGED_EVENT,
        data: {
            passed: false,
            missing: []
        }
    };
    if (!permissions_1.requiredPerms.every(perm => allGranted.includes(perm))) {
        const missing = permissions_1.requiredPerms.filter(p => !allGranted.includes(p));
        await (0, errors_1.displayError)({ data: {
                errorMsg: "Swipe Scrubber requires the following permissions: " + permissions_1.requiredPerms.join() + " -- Please grant " + missing.join() + " permissions"
            } });
        response.data.missing = missing;
        response.data.passed = false;
    }
    else {
        response.data.passed = true;
    }
    await dispatchToFront(response, "");
});
async function incrementAutoscrubDelay(payload, userId) {
    if (!exports.userSettingsBE.enable_autoScrub) {
        return true;
    } //NOP if the feature is disabled
    if (payload.error || payload.generationType !== "normal") {
        //NOP if the gen fails or is the wrong type
        return true;
    }
    const chat_id = payload.chatId;
    const activeChat = await spindle.chats.getActive(userId);
    if (!activeChat || chat_id !== activeChat.id) {
        void (0, errors_1.displayError)((0, errors_1.buildError)(undefined, `Chat ID '${chat_id}' is no longer the active chat`));
        return false;
    }
    const chat = await spindle.chats.get(chat_id, userId);
    if (!chat) {
        //SNH?
        returnErrorToFront((0, errors_1.buildError)(undefined, `Could not retreive chat ${chat_id}`), userId);
        return false;
    }
    let msg_cnt = 0;
    const delay = (exports.userSettingsBE.autoscrub_delay ?? types_1.defaultSettings.autoscrub_delay);
    const metadata = chat.metadata["swipescrubber"];
    //console.warn(`[Targren] SwipeScrubber Metadata`, metadata)
    if (metadata && typeof metadata["delay_msgs"] === "number") {
        msg_cnt = metadata["delay_msgs"] + 1;
    }
    else {
        msg_cnt = 1;
    }
    //We've hit the trigger. Run the scrub
    if (msg_cnt >= delay) {
        const autoscrubResult = await (0, mutations_1.executeAutoscrub)(chat_id, userId);
        if (autoscrubResult) {
            //Autoscrub successful. Restart count
            msg_cnt = 0;
        }
    }
    let metadataEdit;
    if (chat.metadata) {
        metadataEdit = structuredClone(chat.metadata);
    }
    else {
        //warn("METADATA", "Existing Metadata Not found?", metadata);
        metadataEdit = Object.create(null);
    }
    //console.warn(`[TARGREN] New Metadata PrePatch`, metadataEdit);
    if (!metadataEdit["swipescrubber"]) {
        //console.warn(`[Targren] No Swipescrubber metadata found. Injecting`);
        metadataEdit["swipescrubber"] = {
            delayMsgs: msg_cnt
        };
    }
    metadataEdit["swipescrubber"]["delay_msgs"] = msg_cnt;
    //console.warn(`[TARGREN] New Metadata With Update`, metadataEdit);
    const countMetadataPatch = { metadata: metadataEdit };
    //console.warn(`[TARGREN] Metadata Patch`, countMetadataPatch);
    const updatedChat = await spindle.chats.update(chat_id, countMetadataPatch, userId);
    const updMeta = updatedChat.metadata.swipescrubber;
    if (!(updMeta && typeof updMeta.delay_msgs === "number" || updMeta.delay_msgs !== msg_cnt)) {
        void (0, errors_1.displayError)((0, errors_1.buildError)("undefined", `Autoscrub Delay metadata write fail - Metadata entry missing or does not match updated value: ${msg_cnt} != ${updMeta.delay_msgs}`, updatedChat));
        return false;
    }
    return true;
}
// A frontend reconnect must not create another backend generation subscription.
let generationListenerRegistered = false;
const automaticCleanupInProgress = new Set();
//GENERATION_ENDED - triggers when a character message is finished
async function checkAndCatchGenEvents(_userId) {
    if (generationListenerRegistered || !spindle.permissions.has(permissions_1.EXT_PERMS.GENERATION))
        return;
    generationListenerRegistered = true;
    try {
        spindle.on("GENERATION_ENDED", async (payload, userId) => {
            if (!payload || !userId || !payload.chatId || payload.error || payload.generationType !== 'normal')
                return;
            if (!spindle.permissions.has(permissions_1.EXT_PERMS.GENERATION))
                return;
            const chatId = payload.chatId;
            // Guard the entire automatic pass, including the swipe-delay update.
            if (automaticCleanupInProgress.has(chatId))
                return;
            automaticCleanupInProgress.add(chatId);
            try {
                // Complete the normal swipe pass before reading fresh tracker messages.
                await incrementAutoscrubDelay(payload, userId);
                if (exports.userSettingsBE.tracker_cleanup_enabled && exports.userSettingsBE.tracker_cleanup_auto) {
                    const result = await (0, mutations_1.runHistoricalTrackerCleanup)(chatId, userId, false);
                    if (!result.success) {
                        await (0, errors_1.displayError)((0, errors_1.buildError)(undefined, `Historical tracker cleanup failed on ${result.errors} messages`, { chatId, errors: result.errors }));
                    }
                }
            }
            catch (err) {
                // A concurrent manual cleanup owns the lock; this is not an error.
                if (err instanceof mutations_1.TrackerCleanupBusyError)
                    return;
                await (0, errors_1.displayError)((0, errors_1.buildError)(undefined, 'Automatic cleanup failed', { chatId, error: (0, utils_1.concreteError)(err) }));
            }
            finally {
                automaticCleanupInProgress.delete(chatId);
            }
        });
    }
    catch (err) {
        generationListenerRegistered = false;
        await (0, errors_1.displayError)((0, errors_1.buildError)(undefined, 'Could not register automatic cleanup listener', (0, utils_1.concreteError)(err)));
    }
}
//CHAT_SWITCHED - Change chat or return to home
spindle.on("CHAT_SWITCHED", async (payload, userId) => {
    if (payload === null || payload === undefined) {
        await (0, errors_1.displayError)((0, errors_1.buildError)("CHAT_SWITCHED caught but no payload sent", new Error().stack));
        return;
    }
    //debug("CHAT_SWITCHED", "Chat switch Event Caught", { payload: payload, uid: userId });
    const chat_id = payload.chatId;
    if (!chat_id || chat_id.trim().length < 4) {
        return;
    } //SNH
    const response = {
        type: txt_const_1.RESPONSES.CHAT_SWITCHED_EVENT,
        data: {
            chat_id: chat_id,
            debug: payload
        }
    };
    const chat = await spindle.chats.get(chat_id, userId);
    if (chat) {
        const extmeta = chat.metadata["swipescrubber"];
        if (extmeta && typeof extmeta === "object" && ("delay_msgs" in extmeta)) {
            response.data.autoscrub_count = extmeta.delay_msgs;
        }
    }
    await dispatchToFront(response, userId);
});
//---------- END Event Binding ---------
function reportPermissions(CHECKPERM = "") {
    const resp = checkPermissions(CHECKPERM);
    const perminitPayload = {
        type: txt_const_1.EVENTS.PERMS_INIT,
        data: {
            missing: resp.data.missing ?? [],
            passed: resp.data.passed ?? false
        }
    };
}
function checkPermissions(CHECKPERM = "") {
    let passed = true;
    const missing = [];
    const response = {
        type: txt_const_1.RESPONSES.PERMRESULT,
        request_id: "", //Will get set by caller
        data: {
            missing: [],
            passed: true
        }
    };
    if (!(typeof CHECKPERM === "string" && CHECKPERM.trim())) {
        const toCheck = (CHECKPERM.length > 0) ? CHECKPERM : permissions_1.requiredPerms;
        for (const perm of toCheck) {
            if (!spindle.permissions.has(perm)) {
                missing.push(perm);
                passed = false;
            }
        }
    }
    else {
        passed = spindle.permissions.has(CHECKPERM);
        if (!passed) {
            missing.push(CHECKPERM);
        }
    }
    response.data.missing = missing;
    response.data.passed = passed;
    return response;
}

},
"src/backend/errors.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildError = buildError;
exports.displayError = displayError;
exports.displayWarning = displayWarning;
exports.buildInfoRequest = buildInfoRequest;
exports.displayInfo = displayInfo;
const txt_const_1 = __require("src/txt_const.ts");
const debugging_1 = __require("src/backend/debugging.ts");
function buildError(request_id, errorMsg, debugObj) {
    const errorResponse = {
        type: txt_const_1.RESPONSES.BACKENDERROR,
        data: { errorMsg: "" }
    };
    if (request_id) {
        errorResponse.request_id = request_id;
    }
    if (errorMsg) {
        errorResponse.data.errorMsg = errorMsg;
    }
    if (debugObj !== undefined) {
        errorResponse.data.errorMsg = errorMsg + " See the backend console for more information.";
        errorResponse.data.debugMsg = errorMsg;
        errorResponse.data.debugObj = debugObj;
    }
    return errorResponse;
}
async function displayError(err) {
    if (err.data.debugMsg && typeof err.data.debugMsg === "string" && err.data.debugMsg?.trim().length > 0) {
        console.error("[SWIPESCRUBBER - ERROR]", err.data.debugMsg, err.data.debugObj ?? "");
    }
    if (err.data.errorMsg && typeof err.data.errorMsg === "string" && err.data.errorMsg.trim().length > 0) {
        spindle.toast.error(err.data.errorMsg);
    }
}
async function displayWarning(msg) {
    if (msg.data.debugMsg && typeof msg.data.debugMsg === "string" && msg.data.debugMsg?.trim().length > 0) {
        (0, debugging_1.warn)("WARNING", msg.data.debugMsg, (msg.data.debugObj ? msg.data.debugObj : ""));
    }
    if (msg.data.errorMsg && typeof msg.data.errorMsg === "string" && msg.data.errorMsg.trim().length > 0) {
        spindle.toast.warning(msg.data.errorMsg);
    }
}
function buildInfoRequest(msg, debugObj) {
    const request = {
        op: txt_const_1.OPERATIONS.TOASTINFO,
        args: {
            outputMsg: msg
        }
    };
    let obj = Object.create(null);
    try {
        obj = JSON.stringify(debugObj) ?? "";
    }
    catch (err) {
        obj = debugObj;
        console.warn("Failed to stringify debug object");
    }
    if (obj !== "") {
        request.args.outputMsg = `${obj}`;
    }
    return request;
}
async function displayInfo(info) {
    if (typeof info.args.outputMsg === "string" && info.args.outputMsg.trim().length > 0) {
        spindle.toast.info(info.args.outputMsg);
    }
}

},
"src/types.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultSettings = exports.VALID_SETTING_KEYS = void 0;
exports.isFrontToBackPayload = isFrontToBackPayload;
exports.isBackToFrontPayload = isBackToFrontPayload;
exports.isValidSettings = isValidSettings;
function isFrontToBackPayload(payload) {
    if (typeof payload !== "object" || !payload) {
        return false;
    }
    const { op, request_id, args } = payload;
    if (typeof op !== "string" || op.trim().length < 2) {
        return false;
    }
    //Request IDs are UUID
    if (request_id !== undefined) {
        if (typeof request_id !== "string") {
            return false;
        }
    }
    //Args is an object, not an array
    if (args !== undefined) {
        if (typeof args !== "object" || args === null || Array.isArray(args)) {
            return false;
        }
    }
    return true;
}
function isBackToFrontPayload(payload) {
    if (typeof payload !== "object" || !payload) {
        return false;
    }
    const { type, request_id, data } = payload;
    if (typeof type !== "string" || type.length < 2) {
        return false;
    }
    if (request_id !== undefined && (typeof request_id !== "string")) {
        return false;
    }
    if (data !== undefined) {
        if (typeof data !== "object" || data === null || Array.isArray(data)) {
            return false;
        }
    }
    return true;
}
//Used to whitelist config file writes
exports.VALID_SETTING_KEYS = [
    'enable_scrubAll',
    'enable_reasonScrub',
    'enable_autoScrub',
    'autoscrub_buffer',
    'autoscrub_delay',
    'autoscrub_quiet',
    'autoscrub_reason',
    'tracker_cleanup_enabled',
    'tracker_cleanup_auto',
    'tracker_cleanup_retain',
    'debug_mode',
    'debug_handoffs',
];
function isValidSettings(obj) {
    if (!obj) {
        return false;
    }
    return typeof obj.enable_autoScrub === "boolean" &&
        typeof obj.enable_reasonScrub === "boolean" &&
        typeof obj.enable_scrubAll === "boolean" &&
        typeof obj.autoscrub_buffer === "number" &&
        typeof obj.autoscrub_delay === "number" &&
        typeof obj.tracker_cleanup_enabled === "boolean" &&
        typeof obj.tracker_cleanup_auto === "boolean" &&
        Number.isInteger(obj.tracker_cleanup_retain) &&
        obj.tracker_cleanup_retain >= 1 && obj.tracker_cleanup_retain <= 15 &&
        typeof obj.debug_mode === "boolean" &&
        typeof obj.debug_handoffs === "boolean";
}
exports.defaultSettings = {
    enable_scrubAll: true,
    enable_reasonScrub: false,
    enable_autoScrub: false,
    autoscrub_buffer: 3,
    autoscrub_delay: 5,
    autoscrub_quiet: false,
    autoscrub_reason: false,
    tracker_cleanup_enabled: false,
    tracker_cleanup_auto: false,
    tracker_cleanup_retain: 5,
    debug_mode: false,
    debug_handoffs: false
};

},
"src/txt_const.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXEMPT = exports.NOREQUEST = exports.RESPONSES = exports.EVENTS = exports.OPERATIONS = exports.SCRUB_REASONING_LABEL = exports.SCRUB_LABEL = exports.KEEP_LABEL = void 0;
exports.KEEP_LABEL = "Keep This Swipe";
exports.SCRUB_LABEL = "Scrub unused swipes (all msg)";
exports.SCRUB_REASONING_LABEL = "Remove Think Blocks (all msg)";
exports.OPERATIONS = {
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
};
exports.EVENTS = {
    CLIENT_STARTUP: "client_startup",
    STARTUP_DONE: "startup_done",
    SETTINGS_UPDATED: "settings_updated",
    SETTING_CHANGED: "setting_changed",
    BACKEND_ERROR: "backend_error",
    CHAT_SWITCHED: "chatswitch_evt",
    PERMS_CHANGED: "perm_change_event",
    PERMS_INIT: "permission_init",
    TOASTERROR: "toast_error"
};
exports.RESPONSES = {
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
    TOASTINFO: "info_response", //Any use at all for this?
    CHAT_SWITCHED_EVENT: "chatswitch_evt", //Refactor as EVENTS
    PERMS_CHANGED_EVENT: "perm_change_event", //Refactor
    WRITE_SETTINGS: "save_settings_response",
    GET_SETTINGS: "send_settings_response",
    UPDATE_DELAY: "chat_delay_response",
    INC_COUNT: "increment_delay",
    AUTOSCRUB: "autoscrub_response",
    VERSION: "version_report"
};
exports.NOREQUEST = "norequest";
//Responses exempt from USER_ID
exports.EXEMPT = [
    exports.RESPONSES.NOP,
    exports.RESPONSES.TOASTINFO,
    exports.RESPONSES.TOASTERROR,
    exports.RESPONSES.PERMS_CHANGED_EVENT,
    exports.RESPONSES.BACKENDERROR
];

},
"src/backend/routers.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.request_error = request_error;
exports.routeCommand = routeCommand;
exports.processEvent = processEvent;
const txt_const_1 = __require("src/txt_const.ts");
const backend_1 = __require("src/backend.ts");
const errors_1 = __require("src/backend/errors.ts");
const settings_be_1 = __require("src/backend/settings_be.ts");
const permissions_1 = __require("src/permissions.ts");
const mutations_1 = __require("src/backend/mutations.ts");
const utils_1 = __require("src/shared/utils.ts");
async function request_error(request_id, reason, debugObj = null, userId) {
    const errResponse = (0, errors_1.buildError)(request_id, reason ?? "No Reason Specified", debugObj);
    (0, backend_1.returnErrorToFront)(errResponse, userId);
}
async function routeCommand(payload, request_id, userId) {
    const operation = payload.op;
    const args = payload.args ?? {};
    const response = {
        type: "",
        success: false,
        request_id: "",
        data: {}
    };
    switch (operation) {
        case txt_const_1.OPERATIONS.SETTING_CHANGED:
            {
                if (payload.args?.changes) {
                    const patch = payload.args.changes;
                    await (0, settings_be_1.settingsCommit)(payload.request_id, patch, userId);
                }
                else {
                    await (0, errors_1.displayError)((0, errors_1.buildError)(payload.request_id, `Invalid payload for ${operation}`, payload));
                    await request_error(payload.request_id, "Invalid Payload");
                    return;
                }
            }
            break;
        case txt_const_1.OPERATIONS.HAS_GENPERM:
            {
                const permResponse = (0, backend_1.checkPermissions)(permissions_1.EXT_PERMS.GENERATION);
                permResponse.request_id = request_id;
                await (0, backend_1.dispatchToFront)(permResponse, userId);
            }
            break;
        case txt_const_1.OPERATIONS.TOASTERROR:
            {
                const toastReq = (0, errors_1.buildError)(request_id, ("errorMsg" in args && typeof args.errorMsg === "string") ? args.errorMsg : "No Error Message Specified", args.debugObj);
                if ("debugMsg" in args && typeof args.debugMsg === "string" && args.debugMsg != args.errorMsg) {
                    toastReq.data.debugMsg = args.debugMsg;
                }
                await (0, errors_1.displayError)(toastReq);
            }
            break;
        case txt_const_1.OPERATIONS.KEEP1:
            {
                if (!request_id) {
                    return await (0, errors_1.displayError)((0, errors_1.buildError)(request_id, `Operation '${operation}' Request Received By Backend without request ID.`));
                }
                await (0, mutations_1.keepSwipe1)(payload, userId);
            }
            break;
        case txt_const_1.OPERATIONS.SCRUBALL:
            {
                const chat_id = ("chat_id" in args && typeof args.chat_id === "string") ? args.chat_id : null;
                if (!(chat_id && chat_id.trim().length > 0)) {
                    (0, backend_1.returnErrorToFront)((0, errors_1.buildError)(payload.request_id, "Invalid or Missing Chat ID", payload), userId);
                    return;
                }
                await (0, mutations_1.scrubAllMessages)(request_id, chat_id, userId);
            }
            break;
        case txt_const_1.OPERATIONS.TRACKER_PREVIEW:
        case txt_const_1.OPERATIONS.TRACKER_CLEAN:
            {
                const chat_id = (typeof args.chat_id === 'string') ? args.chat_id : '';
                if (!chat_id) {
                    (0, backend_1.returnErrorToFront)((0, errors_1.buildError)(request_id, 'Missing chat ID'), userId);
                    return;
                }
                try {
                    const result = await (0, mutations_1.runHistoricalTrackerCleanup)(chat_id, userId, operation === txt_const_1.OPERATIONS.TRACKER_PREVIEW);
                    await (0, backend_1.dispatchToFront)({ type: txt_const_1.RESPONSES.TRACKER_RESULT, request_id,
                        data: { ...result, success: result.success } }, userId);
                }
                catch (err) {
                    (0, backend_1.returnErrorToFront)((0, errors_1.buildError)(request_id, 'Tracker cleanup failed', (0, utils_1.concreteError)(err)), userId);
                }
            }
            break;
        case txt_const_1.OPERATIONS.SCRUBTHINK:
            {
                const chat_id = ("chat_id" in args && typeof args.chat_id === "string") ? args.chat_id : null;
                if (!(chat_id && chat_id.trim().length > 0)) {
                    (0, backend_1.returnErrorToFront)((0, errors_1.buildError)(payload.request_id, "Invalid or Missing Chat ID", payload), userId);
                    return;
                }
                const res = await (0, mutations_1.scrubAllReasoning)(request_id, chat_id, userId);
                if (!res) {
                    (0, backend_1.returnErrorToFront)((0, errors_1.buildError)(request_id, "[SCRUB REASONING] Request failed"), userId);
                }
                else {
                    const resp = {
                        type: txt_const_1.RESPONSES.SCRUBTHINK,
                        request_id: request_id,
                        success: true
                    };
                    void (0, backend_1.dispatchToFront)(resp, userId);
                }
            }
            break;
        default:
            const msg = `Unrecognized Operation '${operation}' received by backend.` + (backend_1.userSettingsBE?.debug_mode ? " Check the console log for details" : "");
            await (0, errors_1.displayError)((0, errors_1.buildError)(request_id, msg, payload));
            await request_error(request_id, msg, payload);
            return;
    }
}
async function processEvent(payload, userId) {
    const type = payload.op;
    const data = payload.args ?? {};
    switch (type) {
        case txt_const_1.EVENTS.CLIENT_STARTUP:
            {
                await (0, backend_1.backendSetup)(userId);
                await (0, backend_1.checkAndCatchGenEvents)(userId);
            }
            break;
        case txt_const_1.EVENTS.TOASTERROR:
            {
                const toastReq = (0, errors_1.buildError)(payload.request_id, ("errorMsg" in data && typeof data.errorMsg === "string") ? data.errorMsg : "No Error Message Specified", payload);
                await (0, errors_1.displayError)(toastReq);
            }
            break;
        case txt_const_1.OPERATIONS.TOASTINFO:
            {
                const infoReq = {
                    op: txt_const_1.OPERATIONS.TOASTINFO,
                    args: {
                        outputMsg: payload.args?.outputMsg
                    }
                };
                await (0, errors_1.displayInfo)(infoReq);
            }
            break;
        default:
            const msg = `Unrecognized event ${type} received by backend.` + (backend_1.userSettingsBE?.debug_mode ? " Check the console log for details" : "");
            console.debug(payload);
            await (0, errors_1.displayError)((0, errors_1.buildError)(undefined, msg, payload));
    }
}

},
"src/backend/settings_be.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateSettings = updateSettings;
exports.readSettingsFile = readSettingsFile;
exports.readSettings = readSettings;
exports.writeSettingsFile = writeSettingsFile;
exports.dispatchSettings = dispatchSettings;
exports.settingsCommit = settingsCommit;
const types_1 = __require("src/types.ts");
const backend_1 = __require("src/backend.ts");
const txt_const_1 = __require("src/txt_const.ts");
const permissions_1 = __require("src/permissions.ts");
const errors_1 = __require("src/backend/errors.ts");
const utils_1 = __require("src/shared/utils.ts");
const debugging_1 = __require("src/backend/debugging.ts");
const CONFIG_FILE = "swipescrubber.json";
async function updateSettings(updatePatch, userId) {
    //If nothing's changed, treat it as a success
    if (Object.keys(updatePatch).every(key => {
        const k = key;
        return (0, utils_1.deepEqual)(backend_1.userSettingsBE[k], updatePatch[k]);
    })) {
        return true;
    }
    const currentSettings = { ...backend_1.userSettingsBE };
    Object.assign(currentSettings, updatePatch);
    if (await writeSettings(currentSettings, userId)) {
        Object.assign(backend_1.userSettingsBE, currentSettings);
        return true;
    }
    return false;
}
async function readSettingsFile(userId) {
    //if (!payload.request_id){ return; }//Another SNH
    try {
        const settingsData = await spindle.userStorage.read(CONFIG_FILE, userId);
        const loadedSettings = { ...types_1.defaultSettings, ...JSON.parse(settingsData) };
        if (!(0, types_1.isValidSettings)(loadedSettings)) {
            await (0, errors_1.displayInfo)({ op: "toast_info", args: { outputMsg: `Invalid loaded settings. Falling back to defaults` } });
            //return await dispatchToFront(failResponse, userId);
            await (0, errors_1.displayError)((0, errors_1.buildError)(undefined, "Invalid settings loaded from settings file. Falling back to defaults", loadedSettings));
            //return await dispatchToFront(settingsUpdatepayload);
            await dispatchSettings(undefined, userId);
        }
        // Require staging or 1.0.6 to enable reasoning
        /*
        const backendVer = await spindle.version.getBackend();
        const tooOld = !semver_gte(backendVer, "1.0.6");
        if (tooOld && (loadedSettings.autoscrub_reason || loadedSettings.enable_reasonScrub)){
            void displayInfo(buildInfoRequest(`Think-block scrubbing requires Lumiverse v1.0.6 or later (or staging built after 2026-06-28)
Current Version: ${backendVer}`));
            loadedSettings.enable_reasonScrub = false;
            loadedSettings.autoscrub_reason = false;
        }
         */
        if (loadedSettings.enable_autoScrub && !spindle.permissions.has(permissions_1.EXT_PERMS.GENERATION)) {
            //Autoscrub is enabled but we don't have permission.
            loadedSettings.enable_autoScrub = false;
            //await settingsCommit(undefined, loadedSettings, userId);
            await (0, errors_1.displayError)((0, errors_1.buildError)("", `Optional Permission '${permissions_1.EXT_PERMS.GENERATION}' not granted. Disabling Auto-Scrub`));
        }
        // Automatic tracker cleanup uses the generation event, just like auto-scrubbing.
        if (loadedSettings.tracker_cleanup_enabled && loadedSettings.tracker_cleanup_auto &&
            !spindle.permissions.has(permissions_1.EXT_PERMS.GENERATION)) {
            loadedSettings.tracker_cleanup_auto = false;
            await (0, errors_1.displayInfo)((0, errors_1.buildInfoRequest)("Automatic tracker cleanup disabled: generation permission not granted. Manual preview and cleanup remain available."));
        }
        Object.assign(backend_1.userSettingsBE, loadedSettings);
        backend_1.swipescrubberBEState.userSettingsBELoaded = true;
        await dispatchSettings(undefined, userId);
    }
    catch (err) {
        const errMsg = (0, utils_1.concreteError)(err);
        Object.assign(backend_1.userSettingsBE, types_1.defaultSettings);
        console.error(errMsg);
        await (0, errors_1.displayInfo)((0, errors_1.buildInfoRequest)("Creating Settings File with Default Values"));
        if (!await settingsCommit(undefined, backend_1.userSettingsBE, userId)) {
            (0, backend_1.returnErrorToFront)((0, errors_1.buildError)("Could not create settings file. File Permissions issue?"), userId);
        }
        else {
            const defaultSettingsPayload = {
                type: txt_const_1.EVENTS.SETTINGS_UPDATED,
                data: {
                    settings: backend_1.userSettingsBE
                }
            };
            return (0, backend_1.dispatchToFront)(defaultSettingsPayload, userId);
        }
    }
}
async function readSettings(userId) {
    try {
        if (!await spindle.userStorage.exists(CONFIG_FILE, userId)) {
            Object.assign(backend_1.userSettingsBE, types_1.defaultSettings);
            if (!await writeSettings(types_1.defaultSettings, userId)) {
                (0, backend_1.returnErrorToFront)((0, errors_1.buildError)("Could not create settings file. File Permissions issue?"));
                return false;
            }
        }
        const settingsData = JSON.parse(await spindle.userStorage.read(CONFIG_FILE, userId));
        const loadedSettings = { ...types_1.defaultSettings, ...settingsData };
        if (!(0, types_1.isValidSettings)(loadedSettings)) {
            return false;
        }
        if (loadedSettings.enable_autoScrub) {
            //Autoscrub is enabled. Make sure we have permission
            if (!spindle.permissions.has(permissions_1.EXT_PERMS.GENERATION)) {
                loadedSettings.enable_autoScrub = false;
                if (!await updateSettings({ enable_autoScrub: false }, userId)) {
                    (0, backend_1.returnErrorToFront)((0, errors_1.buildError)("Could not update settings file. File Permissions issue? Falling back to default settings"));
                    Object.assign(backend_1.userSettingsBE, types_1.defaultSettings);
                    return false;
                }
                await (0, errors_1.displayError)((0, errors_1.buildError)("", `Optional Permission '${permissions_1.EXT_PERMS.GENERATION}' not granted. Disabling Auto-Scrub`));
            }
        }
        Object.assign(backend_1.userSettingsBE, loadedSettings);
        backend_1.swipescrubberBEState.userSettingsBELoaded = true;
        if (!(0, types_1.isValidSettings)(backend_1.userSettingsBE)) {
            (0, backend_1.returnErrorToFront)((0, errors_1.buildError)(undefined, "Invalid settings loaded from file. Falling back to default settings", backend_1.userSettingsBE));
            Object.assign(backend_1.userSettingsBE, types_1.defaultSettings);
            return false;
        }
        return true;
    }
    catch (err) {
        const errMsg = (0, utils_1.concreteError)(err);
        await (0, errors_1.displayError)((0, errors_1.buildError)(undefined, `Unexpected Error reading settings file. Falling back to default settings See Console for details`, errMsg));
        Object.assign(backend_1.userSettingsBE, types_1.defaultSettings);
        if (!await writeSettings(types_1.defaultSettings, userId)) {
            (0, backend_1.returnErrorToFront)((0, errors_1.buildError)(undefined, "Could not save settings file. File Permissions issue?", errMsg), userId);
        }
        return false;
    }
}
async function writeSettingsFile(payload, userId) {
    let i = 0;
    if (!payload.request_id) {
        return; //SNH - request_id is already verified present before the request is routed to this point, but TypeScript is dumb. Theoretically, This will make the request timeout
    }
    const currentSettings = { ...backend_1.userSettingsBE };
    const successResponse = {
        type: txt_const_1.RESPONSES.WRITE_SETTINGS,
        success: true,
        request_id: payload.request_id
    };
    const newSettings = payload.args?.settings;
    if (!newSettings) {
        return await (0, errors_1.displayError)((0, errors_1.buildError)(payload.request_id, "Invalid Settings Update Payload", payload));
    }
    //If nothing's changed, treat it as a success
    if (Object.keys(currentSettings)
        .every(key => currentSettings[key] === newSettings[key])) {
        return await (0, backend_1.dispatchToFront)(successResponse, userId);
    }
    Object.assign(currentSettings, newSettings);
    if (!await settingsCommit(payload.request_id, currentSettings, userId)) {
        await (0, errors_1.displayError)((0, errors_1.buildError)(payload.request_id, "Failed to write settings after 3 tries. See backend console log.", { obj: payload }));
        const failResponse = {
            type: txt_const_1.RESPONSES.WRITE_SETTINGS,
            success: false,
            request_id: payload.request_id,
            data: {
                errorMsg: "Failed to write settings after 3 tries",
                debugMsg: "Failed to write settings after 3 tries",
                debugObj: { payload: payload }
            }
        };
        await (0, backend_1.dispatchToFront)(failResponse, userId);
    }
    return await (0, backend_1.dispatchToFront)(successResponse, userId);
}
//The actual write to disk
async function writeSettings(currentSettings, userId) {
    const writeSettings = Object.create(null);
    types_1.VALID_SETTING_KEYS.forEach((key) => {
        writeSettings[key] = currentSettings[key];
    });
    if (!(0, types_1.isValidSettings)(writeSettings)) {
        void (0, errors_1.displayError)((0, errors_1.buildError)(undefined, `Refusing to Write Invalid Settings. See console log for details`, writeSettings));
        return false;
    }
    let i = 0;
    while (i < 3) {
        try {
            await spindle.userStorage.write(CONFIG_FILE, JSON.stringify(currentSettings), userId);
            return true;
        }
        catch (err) {
            const warn = (0, utils_1.concreteError)(err);
            console.warn("Could not write/update settings file:", warn);
            if (i === 2) {
                const errMsg = (0, utils_1.concreteError)(err);
                console.error("Failed to write/update settings after 3 attempts. Giving up", errMsg);
                return false;
            }
            await new Promise(r => setTimeout(r, 250 * (1 + (i * i))));
        }
        finally {
            i += 1;
        }
    }
    return false; // SNH, but shuts typescript up
}
async function dispatchSettings(request_id, userId) {
    const settingsRefresh = {
        type: txt_const_1.EVENTS.SETTINGS_UPDATED,
        request_id: request_id,
        data: {
            settings: backend_1.userSettingsBE
        }
    };
    await (0, backend_1.dispatchToFront)(settingsRefresh, userId);
}
//export async function settingsCommit(request_id:string | undefined, patch: { changed:Map<string,any> } | swipeScrubberSettings, userId:string): Promise<boolean>{
async function settingsCommit(request_id, patch, userId) {
    const newSettings = Object.create(null); //Apparently better than = {} because prototype poisoning is still a thing? At least LLM security scan claims so
    Object.assign(newSettings, backend_1.userSettingsBE);
    //Apply patches
    Object.assign(newSettings, patch);
    if ((0, types_1.isValidSettings)(newSettings)) {
        Object.assign(backend_1.userSettingsBE, newSettings);
        if (await writeSettings(backend_1.userSettingsBE, userId)) {
            void dispatchSettings(request_id, userId);
            return true;
        }
        else {
            await (0, errors_1.displayError)((0, errors_1.buildError)(undefined, "Failed to write settings file", backend_1.userSettingsBE));
            return false;
        }
    }
    else {
        (0, debugging_1.debug)("Invalid Update Patch", `Invalid Settings update Patch`, { patch, newSettings });
        throw new Error("Invalid settings after patch");
    }
}

},
"src/permissions.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requiredPerms = exports.EXT_PERMS = void 0;
exports.EXT_PERMS = {
    GENERATION: "generation",
    INTERCEPTOR: "interceptor",
    TOOLS: "tools",
    CORS_PROXY: "cors_proxy",
    CONTEXT_HANDLER: "context_handler",
    GENERATION_PARAMETERS: "generation_parameters",
    EPHEMERAL_STORAGE: "ephemeral_storage",
    CHARACTERS: "characters",
    CHATS: "chats",
    WORLD_BOOKS: "world_books",
    PERSONAS: "personas",
    CHAT_MUTATION: "chat_mutation",
    EVENT_TRACKING: "event_tracking",
    UI_PANELS: "ui_panels",
    APP_MANIPULATION: "app_manipulation",
    OAUTH: "oauth",
    PUSH_NOTIFICATION: "push_notification",
    IMAGE_GEN: "image_gen"
};
exports.requiredPerms = [exports.EXT_PERMS.CHATS, exports.EXT_PERMS.CHAT_MUTATION];

},
"src/shared/utils.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deepEqual = deepEqual;
exports.semver_gte = semver_gte;
exports.concreteError = concreteError;
exports.runWithConcurrencyLimit = runWithConcurrencyLimit;
//Deep-compare objects (used for checking patches, e.g.)
function deepEqual(a, b) {
    if (a === b) {
        return true;
    }
    if (typeof a !== typeof b)
        return false;
    if (typeof a !== 'object' || a === null || b === null) {
        return Object.is(a, b);
    }
    // Use JSON for arrays/objects
    try {
        return JSON.stringify(a) === JSON.stringify(b);
    }
    catch {
        return false;
    }
}
//Semver handling
function parseSemver(v) {
    const [major, minor, patchAndMeta] = v.split(".");
    const [patch, meta] = patchAndMeta.split("-", 2);
    return {
        major: parseInt(major, 10),
        minor: parseInt(minor, 10),
        patch: parseInt(patch, 10),
        metadata: meta ?? null
    };
}
function semver_gte(a, b) {
    const va = parseSemver(a);
    const vb = parseSemver(b);
    for (const slot of ["major", "minor", "patch"]) {
        if (va[slot] !== vb[slot]) {
            return va[slot] > vb[slot];
        }
    }
    //If we got here, versions match. Check for tags
    if (va.metadata === null) {
        return true;
    }
    if (vb.metadata === null) {
        return false;
    }
    return va.metadata >= vb.metadata;
}
function concreteError(err) {
    return err instanceof Error
        ? { name: err.name, message: err.message, stack: err.stack }
        : String(err);
}
async function runWithConcurrencyLimit(items, limit, fn) {
    if (!Number.isFinite(limit) || limit <= 0) {
        throw new RangeError("limit must be a positive integer");
    }
    const results = new Array(items.length);
    const iterator = items.entries();
    async function worker() {
        for (let next = iterator.next(); !next.done; next = iterator.next()) {
            const [index, item] = next.value;
            try {
                const value = await fn(item);
                results[index] = { status: "fulfilled", value };
            }
            catch (reason) {
                results[index] = { status: "rejected", reason };
            }
        }
    }
    await Promise.all(Array.from({ length: limit }, worker));
    return results;
}

},
"src/backend/debugging.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.debug = debug;
exports.warn = warn;
exports.logHandoffs = logHandoffs;
const backend_1 = __require("src/backend.ts");
const utils_1 = __require("src/shared/utils.ts");
const DEBUGLOG = "swipescrubber.debug.log";
async function append_to_debuglog(line) {
    let i = 0;
    while (i < 3) {
        try {
            await spindle.storage.write(`${Date.now()}.${DEBUGLOG}`, JSON.stringify(line));
            return true;
        }
        catch (err) {
            const errMsg = (0, utils_1.concreteError)(err);
            console.warn("Could not write debug log file:", errMsg);
            if (i === 2) {
                console.error("Failed to write debug after 3 attempts. Giving up", errMsg);
                return false;
            }
            await new Promise(r => setTimeout(r, 250 * (1 + (i * i))));
        }
        finally {
            i += 1;
        }
    }
}
function debug(label, msg, debugObj) {
    if (!backend_1.userSettingsBE.debug_mode) {
        return;
    }
    const lbl = "[SWIPESCRUBBER - " + label + "] ";
    let obj = Object.create(null);
    try {
        obj = JSON.stringify(debugObj) ?? "";
    }
    catch (err) {
        obj = debugObj;
        console.warn(lbl, "Failed to stringify debug object");
    }
    console.debug(lbl, msg, obj);
    //console.trace();
    if (label === "LOGFILE" && spindle.manifest.dev_mode) {
        const trace = (new Error().stack ?? '').split('\n').slice(1).join('\n');
        const logoutput = `${msg}\n${obj}\nTrace:\n${trace}`;
        void append_to_debuglog(logoutput);
    }
}
function warn(label, msg, debugObj) {
    const lbl = "[SWIPESCRUBBER - " + label + "] ";
    let obj = Object.create(null);
    try {
        obj = JSON.stringify(debugObj) ?? "";
    }
    catch (err) {
        obj = debugObj;
        console.warn(lbl, "Failed to stringify debug object");
    }
    console.warn(lbl, msg, obj);
    //console.trace();
    if (label === "LOGFILE" && spindle.manifest.dev_mode) {
        const trace = (new Error().stack ?? '').split('\n').slice(1).join('\n');
        const logoutput = `${msg}\n${obj}\nTrace:\n${trace}`;
        void append_to_debuglog(logoutput);
    }
}
function logHandoffs(label, msg, debugObj) {
    if (!(backend_1.userSettingsBE.debug_mode && backend_1.userSettingsBE.debug_handoffs)) {
        return;
    }
    const lbl = "[SWIPESCRUBBER - HANDOFF: " + label + "] ";
    console.debug(lbl, msg, JSON.stringify(debugObj));
}

},
"src/backend/mutations.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TrackerCleanupBusyError = void 0;
exports.scrubAllMessages = scrubAllMessages;
exports.scrubAllReasoning = scrubAllReasoning;
exports.keepSwipe1 = keepSwipe1;
exports.executeAutoscrub = executeAutoscrub;
exports.runHistoricalTrackerCleanup = runHistoricalTrackerCleanup;
const backend_1 = __require("src/backend.ts");
const txt_const_1 = __require("src/txt_const.ts");
const errors_1 = __require("src/backend/errors.ts");
const utils_1 = __require("src/shared/utils.ts");
const debugging_1 = __require("src/backend/debugging.ts");
const tracker_cleanup_1 = __require("src/backend/tracker_cleanup.ts");
//Scrub unused swipes from all
async function scrubAllMessages(request_id, chat_id, userId) {
    //make sure that the passed chat_id is still active
    const activeChat = await spindle.chats.getActive(userId);
    if (!activeChat || chat_id !== activeChat.id) {
        void (0, errors_1.displayError)((0, errors_1.buildError)(request_id, `Chat ID '${chat_id}' is no longer the active chat`));
        return false;
    }
    const permCheck = (0, backend_1.checkPermissions)();
    if (!permCheck.data.passed) {
        void (0, errors_1.displayError)((0, errors_1.buildError)(request_id, "Required Permissions Not Granted: [" + permCheck.data.missing.join(", ") + "]"));
        return false;
    }
    const results = { total_msgs: 0, updated_msgs: 0, swipes_removed: 0, errors: 0, success: false, msg: "" };
    //const scrubTasks:Promise<scrubResult>[] = [];
    const msgObjs = (await spindle.chat.getMessages(chat_id)).filter(m => m.role !== "user")
        .filter(m => m.swipes.length > 1)
        .sort((a, b) => { return a.index_in_chat - b.index_in_chat; });
    if (!msgObjs) {
        void (0, backend_1.dispatchToFront)((0, errors_1.buildError)(undefined, `Failed to receive messages for chat ${chat_id} in '${txt_const_1.OPERATIONS.RUN_AUTOSCRUB}' request.`));
        return false;
    }
    if (msgObjs.length < 1) {
        void (0, errors_1.displayInfo)((0, errors_1.buildInfoRequest)("[SCRUB ALL] Nothing to do"));
        return true;
    }
    /*
    for(const msg of msgObjs){
        scrubTasks.push(keepSwipeInMessage(msg, chat_id, userId, true));
    }
     */
    let scrubResults;
    const MAX_TASKS = 50;
    try {
        scrubResults = await (0, utils_1.runWithConcurrencyLimit)(msgObjs, MAX_TASKS, msg => keepSwipeInMessage(msg, chat_id, userId, true));
    }
    catch (err) {
        const error = (0, utils_1.concreteError)(err);
        void (0, errors_1.displayError)((0, errors_1.buildError)(undefined, `BUG: Scrub All received invalid tasklist ${error}.`, { msgObjs }));
        (0, debugging_1.debug)("AUTOSCRUB - SWIPE", "Invalid ScrubAll Tasklist", { err: error });
        return false;
    }
    /*
    const scrubResults = await Promise.allSettled(scrubTasks).catch(err => {
        const error = concreteError(err);
        displayError(buildError(undefined, `BUG: Scrub All received invalid tasklist ${error}.`, {...scrubTasks}));
        error("AUTOSCRUB - SWIPE", "Invalid ScrubAll Tasklist ", {err: error});
    });
     */
    if (!scrubResults) {
        void (0, errors_1.displayError)((0, errors_1.buildError)(undefined, "Scrub All process did not return any results"));
        return false;
    }
    for (const res of scrubResults) {
        if (res.status !== "fulfilled") {
            results.errors = (results.errors ?? 0) + 1;
            continue;
        }
        results.success ||= res.value.success;
        results.total_msgs = (results.total_msgs ?? 0) + 1;
        if (!res.value.success) {
            results.errors = (results.errors ?? 0) + 1;
        }
        else {
            results.updated_msgs = (results.updated_msgs ?? 0) + 1;
            results.swipes_removed = (results.swipes_removed ?? 0) + (res.value.swipes_removed ?? 0);
        }
    }
    //Make a non-mutating change to trigger the chat block rebuild
    if (msgObjs.length >= 1) {
        await spindle.chat.updateMessage(chat_id, msgObjs[0].id, {});
    }
    if (results.success) {
        const msg = `Removed ${results.swipes_removed} swipes from ${results.updated_msgs}/${results.total_msgs} messages` + (results.errors ? `\n${results.errors} messages could not be scrubbed.` : "");
        await (0, errors_1.displayInfo)((0, errors_1.buildInfoRequest)(msg));
    }
    const response = {
        type: txt_const_1.RESPONSES.SCRUBALL,
        request_id: request_id,
        success: results.success
    };
    await (0, backend_1.dispatchToFront)(response, userId);
    return true;
}
//Scrub unused swipes from all
async function scrubAllReasoning(request_id, chat_id, userId) {
    const activeChat = await spindle.chats.getActive(userId);
    if (!activeChat || chat_id !== activeChat.id) {
        void (0, errors_1.displayError)((0, errors_1.buildError)(request_id, `Chat ID '${chat_id}' is no longer the active chat`));
        return false;
    }
    const permCheck = (0, backend_1.checkPermissions)();
    if (!permCheck.data.passed) {
        void (0, errors_1.displayError)((0, errors_1.buildError)(request_id, "Required Permissions Not Granted: [" + permCheck.data.missing.join(", ") + "]"));
        return false;
    }
    const thinkTasks = [];
    const results = {
        total_msgs: 0,
        updated_msgs: 0,
        thinks_removed: 0,
        errors: 0,
        success: false,
        msg: ""
    };
    const msgObjs = (await spindle.chat.getMessages(chat_id))
        .filter(m => m.role !== "user")
        .sort((a, b) => { return a.index_in_chat - b.index_in_chat; });
    if (!msgObjs) {
        void (0, backend_1.dispatchToFront)((0, errors_1.buildError)(undefined, `Failed to receive messages for chat ${chat_id} in '${txt_const_1.OPERATIONS.RUN_AUTOSCRUB}' request.`));
        return false;
    }
    if (msgObjs.length === 0) {
        results.success = true; //Nothing to do.
        void (0, errors_1.displayInfo)((0, errors_1.buildInfoRequest)("[CLEAR THINKING] Nothing to do."));
        return true;
    }
    /*
    for(const msg of msgObjs){
        thinkTasks.push(cleanMessageReasoning(msg, chat_id, userId, true));
    }
     */
    /*const taskResults:PromiseSettledResult<scrubResult>[] | void = await Promise.allSettled(thinkTasks).catch(err => {
        const error = concreteError(err);
        displayError(buildError(undefined, `BUG: Scrub Reasoning received invalid tasklist ${error}.`, {...thinkTasks}));
        debug("AUTOSCRUB - THINK", "Invalid Reasoning Scrubbing Tasklist ", {err: error});
    });*/
    let taskResults = [];
    {
        const MAX_TASKS = 50;
        try {
            taskResults = await (0, utils_1.runWithConcurrencyLimit)(msgObjs, MAX_TASKS, msg => cleanMessageReasoning(msg, chat_id, userId, true));
        }
        catch (err) {
            const error = (0, utils_1.concreteError)(err);
            void (0, errors_1.displayError)((0, errors_1.buildError)(undefined, `BUG: Scrub All received invalid tasklist ${error}.`, { msgObjs }));
            (0, debugging_1.debug)("AUTOSCRUB - SWIPE", "Invalid ScrubAll Tasklist", { err: error });
            return false;
        }
    }
    if (!taskResults) {
        void (0, errors_1.displayError)((0, errors_1.buildError)(undefined, "Scrub Reasoning process did not return any results"));
        return false;
    }
    const errors = Object.create(null);
    if (taskResults) {
        for (const res of taskResults) {
            if (res.status !== "fulfilled") {
                results.errors = (results.errors ?? 0) + 1;
            }
            else {
                results.success ||= res.value.success;
                results.total_msgs = (results.total_msgs ?? 0) + 1;
                if (res.value.success) {
                    results.updated_msgs = (results.updated_msgs ?? 0) + (res.value.thinks_removed ?? 0);
                }
                else {
                    errors[res.value.msg] = res.value.exceptionMsg ?? "No Error Msg";
                    results.errors = (results.errors ?? 0) + 1;
                }
            }
        }
    }
    //Make a non-mutating change to trigger the chat block rebuild
    if (msgObjs.length >= 1) {
        await spindle.chat.updateMessage(chat_id, msgObjs[0].id, {});
    }
    if (results.success || results.errors !== 0) {
        const thinkMsg = `Removed think blocks from ${results.updated_msgs}/${results.total_msgs} messages`;
        const msg = `${thinkMsg} ` + (results.errors ? `\n${results.errors} messages could not be scrubbed.` : "");
        const infoReq = (0, errors_1.buildInfoRequest)(msg);
        await (0, errors_1.displayInfo)(infoReq);
    }
    if (Object.keys(errors).length > 0) {
        (0, debugging_1.debug)("Scrub Reasoning", "Errors caught during scrub", { ...errors });
    }
    return results.success;
}
//Keep Single Swipe
async function keepSwipe1(payload, userId) {
    const permCheck = (0, backend_1.checkPermissions)();
    if (!permCheck.data.passed) {
        return (0, errors_1.displayError)((0, errors_1.buildError)(payload.request_id, "Required Permissions Not Granted: [" + permCheck.data.missing.join(", ") + "]"));
    }
    //Validate Payload
    const request_id = payload.request_id;
    if (!request_id || typeof request_id !== "string") {
        await (0, errors_1.displayError)((0, errors_1.buildError)(request_id, `Operation '${payload.op}' Request Received By Backend without request ID.`));
        return;
    }
    if (!payload.args || //Args missing
        !("msg_id" in payload.args //Missing or invalid message ID
            && typeof payload.args.msg_id === "string" && payload.args.msg_id.length === 36) //
    ) {
        return (0, errors_1.displayError)((0, errors_1.buildError)(payload.request_id, "Invalid arguments for " + txt_const_1.KEEP_LABEL + " operation", payload));
    }
    const msg_id = payload.args.msg_id;
    const chat = await spindle.chats.getActive(userId);
    if (!chat || !chat.id) {
        return (0, errors_1.displayError)((0, errors_1.buildError)(payload.request_id, "Could not get chat for " + txt_const_1.KEEP_LABEL + " operation", payload));
    }
    const chat_id = chat.id;
    const msgs = await spindle.chat.getMessages(chat_id);
    const thisMsg = msgs.find(msg => msg.id === msg_id);
    if (!thisMsg) {
        return (0, errors_1.displayError)((0, errors_1.buildError)(payload.request_id, "Could not get Message object " + txt_const_1.KEEP_LABEL + " operation", payload));
    }
    const results = await keepSwipeInMessage(thisMsg, chat_id, userId, false);
    if (!results.success || typeof results.swipes_removed !== "number" || !Number.isFinite(results.swipes_removed)) {
        const msg = results.exception ? results.exceptionMsg : results.msg;
        return await (0, errors_1.displayError)((0, errors_1.buildError)(payload.request_id, msg, payload));
    }
    const okayMsg = "Removed " + results.swipes_removed.toString() + " swipes from this message.";
    const infoReq = (0, errors_1.buildInfoRequest)(okayMsg);
    await (0, errors_1.displayInfo)(infoReq);
    const response = {
        type: txt_const_1.RESPONSES.KEEP1,
        request_id: request_id,
        success: true,
        data: {
            cleaned: results.swipes_removed
        }
    };
    await (0, backend_1.dispatchToFront)(response, userId);
}
async function cleanMessageReasoning(msgObj, chat_id, userId, skipRebuild = false) {
    function returnFailure(msgId, exception = false, exceptionMsg = "") {
        return { success: false, msg: msgId, exception: exception, exceptionMsg: exceptionMsg };
    }
    function returnSuccess(msgId, removed) {
        return { msg: msgId, success: true, thinks_removed: removed };
    }
    if (!msgObj || !msgObj.id || typeof msgObj.id !== 'string') {
        return returnFailure("Invalid Message", true, "Could not find valid message in chat");
    }
    const reasonWipePatch = {
        reasoning: {
            text: null,
            duration: null
        },
        skipChunkRebuild: skipRebuild
    };
    try {
        await spindle.chat.updateMessage(chat_id, msgObj.id, reasonWipePatch);
        return returnSuccess(msgObj.id, 1);
    }
    catch (err) {
        const errMsg = (0, utils_1.concreteError)(err);
        return returnFailure(msgObj.id, true, `Could not update message reasoning: ${errMsg}`);
    }
}
async function keepSwipeInMessage(msgObj, chat_id, userId, skipRebuild = false) {
    function returnFailure(msgId, exception = false, exceptionMsg = "") {
        return { success: false, msg: msgId, exception: exception, exceptionMsg: exceptionMsg };
    }
    function returnSuccess(msgId, totalSwipes) {
        return { msg: msgId, success: true, swipes_removed: totalSwipes };
    }
    if (!msgObj || !msgObj.id) {
        return returnFailure("Invalid Message", true, "Could not find valid message in chat");
    }
    //make sure we got a valid message object
    if (!Array.isArray(msgObj.swipes)) { //In case contract ever changes to eschew swipes array in unswiped messages
        returnSuccess(msgObj.id, 0);
    }
    const totalSwipes = Array.isArray(msgObj.swipes) ? msgObj.swipes.length : 0;
    const currentSwipe = msgObj.swipe_id ?? -1;
    if (currentSwipe < 0 || currentSwipe >= msgObj.swipes.length) {
        return returnFailure(msgObj.id, true, "Swipe index out of range");
    }
    const scrubSwipePatch = {
        swipes: [msgObj.swipes[currentSwipe]],
        swipe_dates: [msgObj.swipe_dates[currentSwipe]],
        swipe_id: 0,
        skipChunkRebuild: skipRebuild
    };
    if (!Array.isArray(scrubSwipePatch.swipes) || scrubSwipePatch.swipes.length !== 1) {
        (0, debugging_1.debug)("SWIPESCRUB FAILURE", `Invalid Swipe Patch ${msgObj.id}`, scrubSwipePatch);
        return returnFailure("Could not isolate current swipe on message " + msgObj.id, true, "Could not isolate current swipe on message " + msgObj.id);
    }
    try {
        await spindle.chat.updateMessage(chat_id, msgObj.id, scrubSwipePatch);
        return returnSuccess(msgObj.id, totalSwipes - 1);
    }
    catch (err) {
        const errMsg = (0, utils_1.concreteError)(err);
        (0, debugging_1.debug)("SWIPESCRUB FAILURE", `Failed to update swipes on ${msgObj.id}`, { patch: { ...scrubSwipePatch }, err: errMsg });
        return returnFailure(msgObj.id, true, `Could not update message swipes: ${errMsg}`);
    }
}
/**
 * Autoscrub operates on each message sequentially (swipes then reasoning) so two
 * updateMessage patches cannot race to overwrite the same stored message.
 */
async function executeAutoscrub(chat_id, userId) {
    if (!backend_1.userSettingsBE.enable_autoScrub)
        return true;
    const buffer = Math.max(0, backend_1.userSettingsBE.autoscrub_buffer);
    const messages = (await spindle.chat.getMessages(chat_id))
        .filter(m => m.role === 'assistant')
        .sort((a, b) => a.index_in_chat - b.index_in_chat);
    const eligible = buffer ? messages.slice(0, -buffer) : messages;
    if (!eligible.length)
        return true;
    let removedSwipes = 0;
    let cleanedSwipes = 0;
    let removedReasoning = 0;
    let errors = 0;
    let updated = false;
    const errorMsgs = Object.create(null);
    // Limit concurrency ACROSS messages, never between mutations of the same message.
    const taskResults = await (0, utils_1.runWithConcurrencyLimit)(eligible, 10, async (msg) => {
        let swipes = 0;
        let reasoning = 0;
        let error = '';
        if (msg.swipes?.length > 1) {
            const result = await keepSwipeInMessage(msg, chat_id, userId, true);
            if (result.success)
                swipes = result.swipes_removed ?? 0;
            else
                error = result.exceptionMsg ?? result.msg;
        }
        if (!error && backend_1.userSettingsBE.autoscrub_reason) {
            const result = await cleanMessageReasoning(msg, chat_id, userId, true);
            if (result.success)
                reasoning = result.thinks_removed ?? 0;
            else
                error = result.exceptionMsg ?? result.msg;
        }
        return { id: msg.id, swipes, reasoning, error };
    });
    for (const result of taskResults) {
        if (result.status !== 'fulfilled') {
            errors++;
            continue;
        }
        const { id, swipes, reasoning, error } = result.value;
        if (error) {
            errors++;
            errorMsgs[id] = error;
        }
        if (swipes > 0) {
            cleanedSwipes++;
            removedSwipes += swipes;
            updated = true;
        }
        if (reasoning > 0) {
            removedReasoning += reasoning;
            updated = true;
        }
    }
    if (updated)
        await spindle.chat.updateMessage(chat_id, eligible[0].id, {});
    if (Object.keys(errorMsgs).length)
        (0, debugging_1.warn)('AUTOSCRUB', 'Failed message mutations', errorMsgs);
    if (!backend_1.userSettingsBE.autoscrub_quiet && updated) {
        const parts = [`Removed ${removedSwipes} unused swipes from ${cleanedSwipes} messages`];
        if (backend_1.userSettingsBE.autoscrub_reason)
            parts.push(`Removed reasoning from ${removedReasoning} messages`);
        await (0, errors_1.displayInfo)((0, errors_1.buildInfoRequest)(parts.join('\n')));
    }
    if (errors)
        await (0, errors_1.displayError)((0, errors_1.buildError)(undefined, `${errors} messages could not be scrubbed`, errorMsgs));
    return errors === 0;
}
const trackerCleanupInProgress = new Set();
class TrackerCleanupBusyError extends Error {
    constructor() {
        super('Tracker cleanup is already running for this chat');
        this.name = 'TrackerCleanupBusyError';
    }
}
exports.TrackerCleanupBusyError = TrackerCleanupBusyError;
/** Manual preview or confirmed cleanup; all changes are limited to the active chat. */
async function runHistoricalTrackerCleanup(chat_id, userId, dryRun) {
    const activeChat = await spindle.chats.getActive(userId);
    if (!activeChat || activeChat.id !== chat_id)
        throw new Error('Chat is no longer active');
    if (!(0, backend_1.checkPermissions)().data.passed)
        throw new Error('Missing chat mutation permissions');
    if (trackerCleanupInProgress.has(chat_id))
        throw new TrackerCleanupBusyError();
    trackerCleanupInProgress.add(chat_id);
    try {
        const messages = await spindle.chat.getMessages(chat_id);
        const plan = (0, tracker_cleanup_1.planHistoricalTrackerCleanup)(messages, backend_1.userSettingsBE.tracker_cleanup_retain);
        if (dryRun || !plan.updates.length) {
            return { success: true, scanned: plan.scanned, containing: plan.containing,
                retained: plan.retained, messages: plan.messages, blocks: plan.blocks,
                characters: plan.characters, errors: 0 };
        }
        let updatedMessages = 0;
        let removedBlocks = 0;
        let removedChars = 0;
        let errors = 0;
        for (const update of plan.updates) {
            try {
                await spindle.chat.updateMessage(chat_id, update.id, {
                    content: update.content,
                    ...(update.swipes ? { swipes: update.swipes } : {}),
                    skipChunkRebuild: true
                });
                updatedMessages++;
                removedBlocks += update.blocks;
                removedChars += update.characters;
            }
            catch (err) {
                errors++;
                (0, debugging_1.warn)('TRACKER CLEANUP', `Failed to update message ${update.id}`, (0, utils_1.concreteError)(err));
            }
        }
        if (updatedMessages > 0) {
            // Refresh stored chat chunks after all edits.
            await spindle.chat.updateMessage(chat_id, plan.updates[0].id, {});
        }
        return { success: errors === 0, scanned: plan.scanned, containing: plan.containing,
            retained: plan.retained, messages: updatedMessages, blocks: removedBlocks,
            characters: removedChars, errors };
    }
    finally {
        trackerCleanupInProgress.delete(chat_id);
    }
}

},
"src/backend/lookups.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getEligibleMessageIds = getEligibleMessageIds;
const debugging_1 = __require("src/backend/debugging.ts");
const utils_1 = __require("src/shared/utils.ts");
const CONFIG_FILE = "swipescrubber.json";
async function getEligibleMessageIds(chat_id) {
    try {
        const msgList = await spindle.chat.getMessages(chat_id);
        if (!msgList) {
            return null;
        }
        //returns all assistant messages, regardless of swipe count
        //return msgList.filter((msg: any) => (msg.role === "assistant")).map(msg => msg.id);
        return msgList.filter((msg) => (msg.role === "assistant" && msg.swipes.length > 1)).map(msg => msg.id);
    }
    catch (err) {
        const errMsg = (0, utils_1.concreteError)(err);
        (0, debugging_1.debug)("MESSAGE EXCEPTION", "Caught exception in lookups/getEligibleMessages on chat " + chat_id, errMsg);
        return null;
    }
}

},
"src/backend/tracker_cleanup.ts": function(module, exports, __require){
"use strict";
/** Pure planning functions for the optional, irreversible historical tracker cleanup. */
Object.defineProperty(exports, "__esModule", { value: true });
exports.planHistoricalTrackerCleanup = planHistoricalTrackerCleanup;
// Match only fully closed <tracker type="sim"> blocks. Other XML/HTML-like tags are untouched.
const SIM_TRACKER = /<tracker\b(?=[^>]*\btype\s*=\s*(?:"sim"|'sim'|sim)(?=[\s/>]))[^>]*>[\s\S]*?<\/tracker\s*>/gi;
function strip(text) {
    const matches = text.match(SIM_TRACKER);
    if (!matches?.length)
        return { text, blocks: 0, characters: 0 };
    return {
        text: text.replace(SIM_TRACKER, ''),
        blocks: matches.length,
        characters: matches.reduce((n, match) => n + match.length, 0)
    };
}
function planHistoricalTrackerCleanup(messages, retainLatest) {
    if (!Number.isInteger(retainLatest) || retainLatest < 1 || retainLatest > 15) {
        throw new RangeError('Tracker retention must be an integer between 1 and 15');
    }
    const assistants = messages.filter(m => m.role === 'assistant')
        .sort((a, b) => a.index_in_chat - b.index_in_chat);
    const eligible = assistants.filter(m => strip(m.content ?? '').blocks > 0 || (m.swipes ?? []).some(s => strip(s ?? '').blocks > 0));
    const old = eligible.slice(0, Math.max(0, eligible.length - retainLatest));
    const plan = {
        scanned: assistants.length, containing: eligible.length,
        retained: eligible.length - old.length, messages: 0,
        blocks: 0, characters: 0, updates: []
    };
    for (const message of old) {
        const current = strip(message.content ?? '');
        const swipeOriginal = Array.isArray(message.swipes) ? message.swipes : undefined;
        const swipes = swipeOriginal?.map(s => strip(s ?? ''));
        const changedSwipes = swipes?.some(s => s.blocks > 0) ?? false;
        if (!current.blocks && !changedSwipes)
            continue;
        // Active content normally duplicates the active swipe. Count that block only once
        // when estimating how much story data is removed.
        const activeIndex = message.swipe_id ?? 0;
        const activeSwipe = swipes?.[activeIndex];
        const extraFromCurrent = activeSwipe && swipeOriginal?.[activeIndex] === (message.content ?? '')
            ? 0 : current.blocks;
        const extraCharsFromCurrent = activeSwipe && swipeOriginal?.[activeIndex] === (message.content ?? '')
            ? 0 : current.characters;
        const blocks = (swipes?.reduce((n, s) => n + s.blocks, 0) ?? 0) + extraFromCurrent;
        const characters = (swipes?.reduce((n, s) => n + s.characters, 0) ?? 0) + extraCharsFromCurrent;
        plan.updates.push({
            id: message.id,
            content: current.text,
            ...(changedSwipes ? { swipes: swipes.map(s => s.text) } : {}),
            blocks, characters
        });
        plan.messages += 1;
        plan.blocks += blocks;
        plan.characters += characters;
    }
    return plan;
}

}
};
const __cache=Object.create(null);
function __require(id){ if (__cache[id]) return __cache[id].exports; const fn=__modules[id]; if (!fn) throw Error('Missing module '+id); const module={exports:{}}; __cache[id]=module; fn(module,module.exports,__require); return module.exports;}
return __require("src/backend.ts");
})();
export const backendSetup = __entry.backendSetup;
export const checkAndCatchGenEvents = __entry.checkAndCatchGenEvents;
export const checkPermissions = __entry.checkPermissions;
export const dispatchToFront = __entry.dispatchToFront;
export const reportPermissions = __entry.reportPermissions;
export const returnErrorToFront = __entry.returnErrorToFront;
export const returnInfoToFront = __entry.returnInfoToFront;
export const swipescrubberBEState = __entry.swipescrubberBEState;
export const userSettingsBE = __entry.userSettingsBE;
