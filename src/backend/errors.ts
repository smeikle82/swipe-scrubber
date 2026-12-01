import {backendErrorResponse, backToFrontPayload, errorMessage, frontToBackPayload, infoRequest} from "../types";
import {processEvent, routeCommand} from "./routers";
import {OPERATIONS, RESPONSES} from "../txt_const";
import {dispatchToFront} from "../backend";
import {debug, warn} from "./debugging";
declare const spindle: import('lumiverse-spindle-types').SpindleAPI;

export function buildError(request_id:string | undefined, errorMsg?: string, debugObj?:any){
    const errorResponse: backendErrorResponse = {
        type: RESPONSES.BACKENDERROR,
        data: { errorMsg: ""}
    }
    if (request_id) { errorResponse.request_id = request_id; }
    if (errorMsg) { errorResponse.data.errorMsg = errorMsg; }
    if (debugObj !== undefined) {
        errorResponse.data.errorMsg = errorMsg + " See the backend console for more information.";
        errorResponse.data.debugMsg = errorMsg;
        errorResponse.data.debugObj = debugObj;
    }

    return errorResponse;
}

export async function displayError(err: errorMessage) {
    if (err.data.debugMsg && typeof err.data.debugMsg === "string" && err.data.debugMsg?.trim().length > 0) {
        console.error("[SWIPESCRUBBER - ERROR]", err.data.debugMsg, err.data.debugObj ?? "");
    }
    if (err.data.errorMsg && typeof err.data.errorMsg === "string" && err.data.errorMsg.trim().length > 0) {
        spindle.toast.error(err.data.errorMsg);
    }
}

export async function displayWarning(msg: errorMessage){
    if (msg.data.debugMsg && typeof msg.data.debugMsg === "string" && msg.data.debugMsg?.trim().length > 0) {
        warn("WARNING", msg.data.debugMsg, (msg.data.debugObj?msg.data.debugObj:""));
    }
    if (msg.data.errorMsg && typeof msg.data.errorMsg === "string" && msg.data.errorMsg.trim().length > 0) {
        spindle.toast.warning(msg.data.errorMsg);
    }
}

export function buildInfoRequest(msg:string, debugObj?:any){
    const request: infoRequest = {
        op: OPERATIONS.TOASTINFO,
        args: {
            outputMsg: msg
        }
    }
    let obj = Object.create(null);
    try {
        obj = JSON.stringify(debugObj) ?? "";
    } catch (err) {
        obj = debugObj;
        console.warn("Failed to stringify debug object");
    }
    if (obj !== "") { request.args.outputMsg = `${obj}`; }
    return request;
}

export async function displayInfo(info: infoRequest) {
    if (typeof info.args.outputMsg === "string" && info.args.outputMsg.trim().length > 0) {
        spindle.toast.info(info.args.outputMsg);
    }
}
