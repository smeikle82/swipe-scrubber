import type {SpindleFrontendContext} from "lumiverse-spindle-types";
import {swipeScrubberState, pendingRequests, updateObserver, deleteObserver, userSettings} from "../frontend";
import {applyUISettings, injectAllActionBars, injectMsgActionBar, toggleButtonsBusy} from "./ui";
import {
    backendErrorResponse,
    backToFrontResponse, defaultSettings, errorMessage,
    frontToBackPayload, infoRequest,
    permissionsResponse
} from "../types";
import {EVENTS, NOREQUEST, OPERATIONS, RESPONSES} from "../txt_const";
import {requiredPerms} from "../permissions";

import {receiveSettings, updateSettingsPanel} from "./settings";
import {debug, logHandoffs} from "./debugging";
import {getMessageList} from "./dom_diving";
import {concreteError} from "../shared/utils";

//----  From-Backend Message Router ----
export async function responseHandler(ctx: SpindleFrontendContext, payload: backToFrontResponse | backendErrorResponse): Promise<any> {
    const request_id = (payload && payload.request_id?payload.request_id:NOREQUEST);
    if (!payload || !payload.type){
        debug("INVALID RESPONSE", "Response from backend empty or missing response type ", payload);
        return displayToastError(ctx,buildErrorResponse(request_id,  "Response missing or missing response type"))
    }
    const responseType = payload.type;

    switch (responseType) {
        case EVENTS.STARTUP_DONE :{
            //If a chat is already open when starting up, manually apply actionbar edits
            const msgList = getMessageList();
            if (msgList){
                msgList.querySelectorAll('[data-message-id][data-part="character"]').forEach(msg => {
                    const msgId = msg.getAttribute('data-message-id');
                    if (msgId) { injectMsgActionBar(ctx, msg, msgId); }
                });
            }
        } break;
        case RESPONSES.START_NOTICE: { //Sent by backend to kickoff the async injection
            await readSettings(ctx);
            if (payload.data?.chat_id) {
                await injectAllActionBars(ctx);
            }
        }
        break;
        case RESPONSES.WRITE_SETTINGS: {
            if (pendingRequests[request_id]){
                pendingRequests[request_id].resolve(payload);
            }
        }
        break;
        case EVENTS.SETTINGS_UPDATED:{
            receiveSettings(ctx, payload);
            if (pendingRequests[payload.request_id]){ pendingRequests[payload.request_id].resolve(payload);}
        } break;
        case RESPONSES.VERSION: {
            if (payload.data) {
                swipeScrubberState.version.frontend = payload.data.frontend ?? "0.0.0";
                swipeScrubberState.version.backend = payload.data.backend ?? "0.0.0";
            }
        } break;
        /*
        case RESPONSES.GET_SETTINGS: {

            if (!payload.data?.settings){
                displayToastError(ctx, buildErrorMessage("Invalid response returned when loading settings. Falling back to defaults.", payload));
                if (pendingRequests[request_id]){
                    pendingRequests[request_id].reject(payload);
                }
            }
            if (pendingRequests[request_id]){
                pendingRequests[request_id].resolve(payload);
            }
        }
        break;
         */
        case RESPONSES.CHAT_SWITCHED_EVENT: {
            debug("BREADCRUMB", "Received chat switched", payload);
            if (payload.data?.delay_msgs && Number(payload.data.delay_msgs)){
                //update state to track generated messages for autoscrub, from metadata
                swipeScrubberState.autoscrub_delay = payload.data.delay_msgs;
            } else {
                swipeScrubberState.autoscrub_delay = 0;
            }
            updateObserver(ctx);
        }
            break;
        case RESPONSES.INC_COUNT:
        case RESPONSES.AUTOSCRUB: {
            if (pendingRequests[request_id]){
                pendingRequests[request_id].resolve(payload);
            }
        }
        break;
        case RESPONSES.GETMESSAGES: {
            if (!payload.data || !Array.isArray(payload.data.messages)) {
                displayToastError(ctx, buildErrorMessage("Invalid response returned when getting messages", payload));
                if (pendingRequests[request_id]) {
                    pendingRequests[request_id].reject(payload);
                }
                return;
            }
            if (pendingRequests[request_id]) {
                pendingRequests[request_id].resolve(payload.data.messages);
            }
        }
            break;
        case RESPONSES.PERMRESULT: {
            let error:string = "";
            /*
            if (!pendingRequests[request_id]){
                error = `No pending request for ${request_id}`;
            }
             */
            if (payload.data?.passed === undefined){
                error += `${payload.type} response missing required 'passed' field`;
            }
            if (pendingRequests[request_id] && payload.data?.passed !== undefined) {
                pendingRequests[request_id].resolve(payload);
            }
            if (error !== ""){
                displayToastError(ctx, buildErrorMessage(`'${payload.type}' response returned without request_id or invalid response: Error (${error})`, {
                    request_id: request_id,
                    payload,
                    pendingRequests: pendingRequests[request_id]
                }));
            }
            if (payload.data?.passed){
                applyUISettings(ctx);
                updateObserver(ctx);
            }
        }
            break;
        case RESPONSES.PERMS_CHANGED_EVENT: {
            if (!payload.data?.passed) {
                deleteObserver();
                displayToastError(ctx, buildErrorMessage("Required Permissions ['" + requiredPerms.join(",") + "'] not granted."));
            } else {
                updateObserver(ctx);
            }
            break;
        }
        case RESPONSES.KEEP1:{
            debug("KEEP1 RESPONSE", `Received response for '${payload.type}'`, payload);
            if (pendingRequests[request_id]) {
                debug("KEEP1 RESPONSE", `Resolving request for ${payload.request_id}`, payload);
                pendingRequests[request_id].resolve(payload.data);
            }
        }
            break;
        case RESPONSES.TRACKER_RESULT: {
            if (pendingRequests[request_id]) pendingRequests[request_id].resolve(payload);
        } break;
        case RESPONSES.SCRUBTHINK:
        case RESPONSES.SCRUBALL:{
            if (pendingRequests[request_id]) {
                if (payload.success) {
                    pendingRequests[request_id].resolve(payload.data);
                }
            }
        }
            break;
        case RESPONSES.NOP: //used for testing/placeholding
            displayToastInfo(ctx, "Placeholder response received");
            if (pendingRequests[request_id]) {
                pendingRequests[request_id].resolve(payload);
            }
            break;
        case RESPONSES.BACKENDERROR: {
            if (pendingRequests[request_id]) {
                pendingRequests[request_id].reject(payload);
            }
            if (!payload.data){
                displayToastError(ctx, buildErrorResponse(request_id,"Error Response Received without Content.", payload));
            } else {
                const errMsg = (typeof payload.data.errorMsg === "string") ? payload.data.errorMsg : "No Error Message Specified";
                displayToastError(ctx, buildErrorResponse(request_id,errMsg, payload));
            }
        } break;
        default: {
            if (request_id && pendingRequests[request_id]) {
                pendingRequests[request_id].reject();
            }
            const errMsg = `Invalid/Unhandled Response Type '${responseType}' received by FrontEnd.`;
            displayToastError(ctx, buildErrorResponse(request_id, errMsg, payload));
        }
    }
}

export function buildErrorMessage(errorMsg: string, debugObj?: any): errorMessage{
    const errorMessage: errorMessage = {
        data: {
            errorMsg: "[Swipe Scrubber] " + errorMsg
        }
    }
    if (debugObj) {
        errorMessage.data.debugMsg = errorMessage.data.errorMsg;
        errorMessage.data.debugMsg = errorMessage.data.errorMsg + " See Browser Console for more info."
        errorMessage.data.debugMsg = debugObj;
    }
    return errorMessage;
}


export function buildErrorResponse(request_id:string | null, errorMsg: string, debugObj?:any){
    const errMsg: errorMessage = buildErrorMessage(errorMsg, debugObj);
    const errorResponse: backendErrorResponse = {
        type: RESPONSES.BACKENDERROR,
        data: {
            errorMsg: errMsg.data.errorMsg,
            debugMsg: errMsg.data.errorMsg,
            debugObj: debugObj
        }
    }
    if (request_id) { errorResponse.request_id = request_id; }
    return errorResponse;
}



//---- END Message Router ----

//---- UI Handlers -----

export async function scrubAllAction(ctx: SpindleFrontendContext) {
    try {
        if (swipeScrubberState.busy) {
            return;
        }
        const confirm = await ctx.ui.showConfirm({title: "Clean All Unused Swipes", message: "This will remove unused swipes from ALL character messages. Are you sure?"});
        if (!confirm.confirmed){
            return;
        }

        swipeScrubberState.busy = true;
        toggleButtonsBusy(true);
        const chat = ctx.getActiveChat();
        if (!chat){
            displayToastError(ctx, buildErrorMessage("No open chat, or couldn't retrive chat info", chat));
        }
        await toBackendPromise(ctx, {op: OPERATIONS.SCRUBALL, args:{chat_id: chat.chatId}});
    }catch (err){
        const errMsg = concreteError(err);
        displayToastError(ctx, buildErrorMessage("Could not scrub swipes", errMsg));
        console.error(errMsg);
    } finally {
        toggleButtonsBusy(false);
        swipeScrubberState.busy = false;
    }
}

export async function scrubOneAction(ctx: SpindleFrontendContext, target:Element ) {
    try {
        if (swipeScrubberState.busy) { return; }//NOP
        swipeScrubberState.busy = true;
        toggleButtonsBusy(true);
        const msgId = target.getAttribute("data-swipescrubber-msgid");
        const chatId = target.getAttribute("data-swipescrubber-chatId");
        if (!chatId || !msgId){return;}
        await keepSwipeBtnAct(ctx, chatId, msgId);
    }catch (err){
        const errMsg = concreteError(err);
        displayToastError(ctx, buildErrorMessage("Could not scrub message swipes", errMsg));
        console.error(errMsg);
    } finally {
        toggleButtonsBusy(false);
        swipeScrubberState.busy = false;
    }
}

export async function scrubReasoningAction(ctx: SpindleFrontendContext) {
    try {
        if (swipeScrubberState.busy) {
            return;
        }
        const confirm = await ctx.ui.showConfirm({title: "Clean All Think Blocks", message: "This will remove reasoning blocks from ALL character messages. Are you sure?"});
        if (!confirm.confirmed){
            return;
        }
        const chat = ctx.getActiveChat();
        if (!chat){return;} //Nothing to do

        swipeScrubberState.busy = true;
        toggleButtonsBusy(true);
        const reasonScrubReq: frontToBackPayload = {
            op: OPERATIONS.SCRUBTHINK,
            args: {
                chat_id: chat.chatId
            }
        }
        await toBackendPromise(ctx, reasonScrubReq);
    }catch (err){
        const errMsg = concreteError(err);
        displayToastError(ctx, buildErrorMessage("Could not clear reasoning", errMsg));
        console.error(errMsg);
    } finally {
        toggleButtonsBusy(false);
        swipeScrubberState.busy = false;
    }
}


/** Preview always runs first. Only a second, explicitly confirmed request mutates history. */
export async function trackerCleanupAction(ctx: SpindleFrontendContext, apply: boolean) {
    if (swipeScrubberState.busy) return;
    const chat = ctx.getActiveChat();
    if (!chat?.chatId) return displayToastError(ctx, buildErrorMessage('No active chat'));
    swipeScrubberState.busy = true;
    toggleButtonsBusy(true);
    try {
        const preview:backToFrontResponse = await toBackendPromise(ctx, {
            op: OPERATIONS.TRACKER_PREVIEW, args:{chat_id: chat.chatId}
        }, 30000);
        if (!preview.data?.success) throw new Error('Tracker preview failed');
        const {messages, blocks, characters, retained} = preview.data;
        const summary = `${messages} older assistant messages, ${blocks} tracker blocks, approximately ${Number(characters).toLocaleString()} characters. Keeping ${retained} recent tracker-bearing messages.`;
        if (!apply) {
            displayToastInfo(ctx, `[Tracker preview] Would clean ${summary} No changes made.`);
            return;
        }
        if (!Number(messages)) {
            displayToastInfo(ctx, '[Tracker cleanup] Nothing to remove.');
            return;
        }
        const confirm = await ctx.ui.showConfirm({
            title: 'Permanently Remove Older SimTracker Blocks?',
            message: `This will edit stored assistant messages in the active chat.\n\n${summary}\n\nNarrative and unrelated XML tags will remain. Export or fork your chat first. Continue?`
        });
        if (!confirm.confirmed) return;
        // Do not allow changing chats between preview and confirmation.
        if (ctx.getActiveChat().chatId !== chat.chatId) throw new Error('Active chat changed; cleanup cancelled');
        const result:backToFrontResponse = await toBackendPromise(ctx, {
            op: OPERATIONS.TRACKER_CLEAN, args: {chat_id: chat.chatId}
        }, 120000);
        if (!result.data?.success) throw new Error(`${result.data?.errors ?? 0} message updates failed`);
        displayToastInfo(ctx, `[Tracker cleanup] Removed ${result.data?.blocks ?? 0} blocks from ${result.data?.messages ?? 0} messages.`);
    } catch (err) {
        displayToastError(ctx, buildErrorMessage('Tracker cleanup failed', concreteError(err)));
    } finally {
        toggleButtonsBusy(false);
        swipeScrubberState.busy = false;
    }
}

//---- END UI Handlers


export function displayToastError(ctx:SpindleFrontendContext, err:errorMessage) {
    const errRequest: frontToBackPayload = {
        op: EVENTS.TOASTERROR,
        args: {
            errorMsg: err.data.errorMsg,
            debugMsg: err.data.debugMsg,
            debugObj: err.data.debugObj
        }
    }

    debug("ERROR",(err.data.debugMsg?err.data.debugMsg:"")+"\n", (err.data.debugObj?err.data.debugObj:null));

    eventToBackend(ctx, errRequest);
}

export function displayToastInfo(ctx:SpindleFrontendContext, outMsg: string = "No Message Specified") {
    const request: infoRequest = {
        op: OPERATIONS.TOASTINFO,
        args:{
          outputMsg: outMsg
        }
    }
    eventToBackend(ctx, request);
}

export async function getEligibleMessages(ctx: SpindleFrontendContext): Promise<string[]> {
        const msgs_request:frontToBackPayload = {op: "get_eligible_msgs", args:{} as Record<string, unknown>};
        const active_chat = ctx.getActiveChat();
        if (!active_chat?.chatId ){
            return [];
        }
        msgs_request.args!.chat_id = active_chat?.chatId;
        return await toBackendPromise(ctx, msgs_request);
}

export async function keepSwipeBtnAct(ctx: SpindleFrontendContext, chat_id:string, msg_id: string){
    const keep_request:frontToBackPayload = {
        op: OPERATIONS.KEEP1,
        args: {
            msg_id: msg_id,
            chat_id: chat_id
        }
    };
    await toBackendPromise(ctx, keep_request);
}

export async function hasPerms(ctx:SpindleFrontendContext):Promise<boolean> {
    const permResp:permissionsResponse = await toBackendPromise(ctx, {
        op: OPERATIONS.PERMCHECK
    });

    if (!permResp.data?.passed) {
        displayToastError(ctx, buildErrorMessage("Missing Required Permissions: [" + (permResp.data.missing as string[]).join(", ") + "]"));
    }
    return permResp.data.passed;
}


export async function commitSettings(ctx:SpindleFrontendContext, patch: {changed:Record<string,any>}){
    try {
        const settingSaveReq: frontToBackPayload =
        {
            op: OPERATIONS.SETTING_CHANGED,
            args: {
                changes: patch.changed
            }
        }
            await toBackendPromise(ctx, settingSaveReq);
        applyUISettings(ctx);
    }catch (err){
        const errMsg = concreteError(err);
        displayToastError(ctx, buildErrorMessage("Failed to commit settings", errMsg));
        console.error(errMsg);
    }
}



export async function readSettings(ctx:SpindleFrontendContext){
    try {
        debug("SETTINGS LOAD", "Attempting to load user settings", swipeScrubberState);
        const readSettingsReq: frontToBackPayload =
            {
                op: OPERATIONS.GET_SETTINGS,
            }
        const response: backToFrontResponse =await toBackendPromise(ctx, readSettingsReq);
        const loaded =
            (response.success && response.data?.settings)
                ? response.data.settings
                : defaultSettings;
        Object.assign(userSettings, loaded);
        debug("SETTINGS LOAD", "User Settings Loaded", {userSettings, swipeScrubberState});
        swipeScrubberState.userSettingsLoaded = true;
        await updateSettingsPanel(ctx);
    }catch (err) {
        const errMsg = concreteError(err);
        displayToastError(ctx, buildErrorMessage("Error while read settings. Resetting to Default Values.", errMsg));
        Object.assign(userSettings, defaultSettings);
        console.error(errMsg);
    }
}

export function toBackendPromise(ctx: SpindleFrontendContext, payload:frontToBackPayload, timeout_ms:number = 5000): Promise<any>{
    if (!payload || payload.op.trim().length === 0){
        displayToastError(ctx, buildErrorMessage("Missing or Invalid Operation in request", payload));
    }

    return new Promise((resolve, reject) => {
        const request_id = ctx.uuid.v4();
        payload.request_id = request_id;
        logHandoffs("FRONTEND RAW OUTBOUND","", {
            op: payload?.op,
            request_id: payload?.request_id,
            full: { ...payload }
        });
        if (payload.op === OPERATIONS.PERMCHECK) {
            console.log("PERMCHECK BUG","Sending Permissions Check", payload);
            console.trace();
        }
        const timer = setTimeout(() => {
            logHandoffs("TIMEOUT",request_id,  {
                op: payload?.op,
                payload: {...payload},
                request_id,
                pendingBeforeResolve: { ...pendingRequests }
            });
            debug("TIMEOUT", `${payload.op} timed out`,payload);
            delete pendingRequests[request_id];
            reject(new Error(`Backend request ${request_id} for '${payload.op}' timed out after ${timeout_ms}ms`));
        }, timeout_ms);
        pendingRequests[request_id] = {
            resolve: (value: any) => {
                logHandoffs("RESOLVED","request_id", {
                    op: payload?.op,
                    payload: {...payload},
                    request_id,
                    pendingBeforeResolve: { ...pendingRequests }
                });
                clearTimeout(timer);
                delete pendingRequests[request_id];
                resolve(value);
            },
            reject: (err: any) => {
                logHandoffs("[REJECTED]", request_id, {
                    op: payload?.op,
                    payload: {...payload},
                    request_id,
                    pendingBeforeResolve: { ...pendingRequests }
                });
                clearTimeout(timer);
                delete pendingRequests[request_id];
                reject(err);
            }
        };
        ctx.sendToBackend(payload);
    });
}

//Fire-and-forget, no return expected
export function eventToBackend(ctx:SpindleFrontendContext, payload:frontToBackPayload): void {
    if (!payload || payload.op.trim().length === 0){
        displayToastError(ctx, buildErrorMessage("Missing or Invalid Operation in request", payload));
    }
    logHandoffs("FRONTEND FIRE-AND-FORGET RAW OUTBOUND","", {
        op: payload?.op,
        request_id: payload?.request_id,
        full: { ...payload }
    });
    ctx.sendToBackend(payload);
}
