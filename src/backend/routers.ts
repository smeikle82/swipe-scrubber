import {EVENTS, OPERATIONS, RESPONSES} from "../txt_const";

//declare const spindle: import('lumiverse-spindle-types').SpindleAPI;
import {
    backendErrorResponse,
    backToFrontResponse,
    errorMessage,
    frontToBackPayload,
    infoRequest,
    permissionsResponse
} from "../types";
import {
    backendSetup,
    checkAndCatchGenEvents,
    checkPermissions,
    dispatchToFront,
    returnErrorToFront,
    userSettingsBE
} from "../backend";
import {buildError, displayError, displayInfo} from "./errors";
import {settingsCommit} from "./settings_be";
import {EXT_PERMS} from "../permissions";
import {keepSwipe1, scrubAllMessages, scrubAllReasoning, runHistoricalTrackerCleanup} from "./mutations";
import {debug} from "./debugging";
import {concreteError} from "../shared/utils";

export async function request_error (request_id:string | undefined, reason:string | undefined, debugObj:any = null, userId?:string){
    const errResponse:backendErrorResponse = buildError(request_id, reason??"No Reason Specified", debugObj);
    returnErrorToFront(errResponse, userId);
}

export async function routeCommand (payload:frontToBackPayload, request_id: string, userId:string){
    const operation: string = payload.op;
    const args = payload.args ?? {};
    const response: backToFrontResponse = {
        type: "",
        success: false,
        request_id: "",
        data: {}
    }

    switch (operation) {
        case OPERATIONS.SETTING_CHANGED: {
            if (payload.args?.changes) {
                const patch = payload.args.changes;
                await settingsCommit(payload.request_id, patch, userId);
            } else {
                await displayError(buildError(payload.request_id, `Invalid payload for ${operation}`, payload ));
                await request_error(payload.request_id, "Invalid Payload");
                return;
            }
        } break;
        case OPERATIONS.HAS_GENPERM:{
            const permResponse:permissionsResponse = checkPermissions(EXT_PERMS.GENERATION);
            permResponse.request_id = request_id;
            await dispatchToFront(permResponse, userId);
        } break;
        case OPERATIONS.TOASTERROR:{
            const toastReq:errorMessage = buildError(request_id,("errorMsg" in args && typeof args.errorMsg === "string") ? args.errorMsg : "No Error Message Specified", args.debugObj)
            if ("debugMsg" in args && typeof args.debugMsg === "string" && args.debugMsg != args.errorMsg){
                toastReq.data.debugMsg = args.debugMsg;
            }
            await displayError(toastReq);
        } break;

        case OPERATIONS.KEEP1: {
            if (!request_id) {
                return await displayError(buildError(request_id, `Operation '${operation}' Request Received By Backend without request ID.`));
            }
            await keepSwipe1(payload, userId);
        } break;
        case OPERATIONS.SCRUBALL: {
            const chat_id = ("chat_id" in args && typeof args.chat_id === "string") ? args.chat_id : null;
            if (!(chat_id && chat_id.trim().length > 0)) {
                returnErrorToFront(buildError(payload.request_id, "Invalid or Missing Chat ID", payload),userId);
                return;
            }
            await scrubAllMessages(request_id, chat_id, userId);
        } break;
        case OPERATIONS.TRACKER_PREVIEW:
        case OPERATIONS.TRACKER_CLEAN: {
            const chat_id = (typeof args.chat_id === 'string') ? args.chat_id : '';
            if (!chat_id) {
                returnErrorToFront(buildError(request_id, 'Missing chat ID'), userId);
                return;
            }
            try {
                const result = await runHistoricalTrackerCleanup(chat_id, userId,
                    operation === OPERATIONS.TRACKER_PREVIEW);
                await dispatchToFront({type: RESPONSES.TRACKER_RESULT, request_id,
                    data: { ...result, success: result.success }}, userId);
            } catch (err) {
                returnErrorToFront(buildError(request_id, 'Tracker cleanup failed', concreteError(err)), userId);
            }
        } break;
        case OPERATIONS.SCRUBTHINK: {
            const chat_id = ("chat_id" in args && typeof args.chat_id === "string") ? args.chat_id : null;
            if (!(chat_id && chat_id.trim().length > 0)) {
                returnErrorToFront(buildError(payload.request_id, "Invalid or Missing Chat ID", payload), userId);
                return;
            }

            const res = await scrubAllReasoning(request_id, chat_id, userId);
            if (!res){
                returnErrorToFront(buildError(request_id, "[SCRUB REASONING] Request failed"), userId);
            } else {
                const resp: backToFrontResponse = {
                    type: RESPONSES.SCRUBTHINK,
                    request_id: request_id,
                    success: true
                }
                void dispatchToFront(resp, userId);
            }
        } break;
        default:
            const msg = `Unrecognized Operation '${operation}' received by backend.` + (userSettingsBE?.debug_mode ? " Check the console log for details":"");
            await displayError(buildError(request_id,msg,payload));
            await request_error(request_id, msg, payload);
            return;
    }
}

export async function processEvent (payload:frontToBackPayload, userId:string){
    const type: string = payload.op;
    const data = payload.args ?? {};

    switch (type) {
        case EVENTS.CLIENT_STARTUP:{
            await backendSetup(userId);
            await checkAndCatchGenEvents(userId);
        } break;
        case EVENTS.TOASTERROR:{
            const toastReq = buildError(payload.request_id, ("errorMsg" in data && typeof data.errorMsg === "string") ? data.errorMsg : "No Error Message Specified", payload);
            await displayError(toastReq);
        } break;
        case OPERATIONS.TOASTINFO:{
            const infoReq: infoRequest = {
                op: OPERATIONS.TOASTINFO,
                args: {
                    outputMsg: payload.args?.outputMsg
                }
            } ;
            await displayInfo(infoReq);
        }break;
        default:
            const msg = `Unrecognized event ${type} received by backend.` + (userSettingsBE?.debug_mode ? " Check the console log for details":"");
            console.debug(payload);
            await displayError(buildError(undefined,msg,payload));
    }

}
