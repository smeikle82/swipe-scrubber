import {buildError, displayError} from "./backend/errors";


declare const spindle: import('lumiverse-spindle-types').SpindleAPI;

import {ChatSwitchedPayloadDTO, GenerationEndedPayloadDTO, ChatDTO} from "lumiverse-spindle-types";
import {debug, logHandoffs, warn} from "./backend/debugging";
import {
    backendErrorResponse, backToFrontPayload, chatDelayPatch, chatMetadataPatch, defaultSettings,
    frontToBackPayload, infoRequest,
    isFrontToBackPayload, permchangeNotify,
    permissionsResponse
} from "./types";
import {EXT_PERMS, requiredPerms} from './permissions';
import {EVENTS, EXEMPT, OPERATIONS, RESPONSES} from "./txt_const";

import {routeCommand, processEvent} from "./backend/routers";
import {dispatchSettings, readSettingsFile} from "./backend/settings_be";
import {executeAutoscrub, runHistoricalTrackerCleanup, TrackerCleanupBusyError} from "./backend/mutations";
import {concreteError} from "./shared/utils";

export const userSettingsBE = defaultSettings;
export const swipescrubberBEState:Record<string, any> = {
    userSettingsBELoaded: false as boolean
}

function reportVersions(front:string, back:string){
    const payload:backToFrontPayload = {
        type: RESPONSES.VERSION,
        data: {
            backend: front ?? "0.0.0" ,
            frontend: back ?? "0.0.0"
        }
    }

    return payload;
}

export async function backendSetup(userId: string){

    /* // Doesn't Work in Docker
    const front = await spindle.version.getFrontend();
    const back = await spindle.version.getBackend();
    dispatchToFront(reportVersions(front ,back), userId),
     */
        readSettingsFile(userId)
            .then(() => dispatchToFront(checkPermissions(), userId))
            .then(() => dispatchToFront({type: EVENTS.STARTUP_DONE}, userId))
            .catch ((err) =>{
                const errMsg = concreteError(err);
                displayError(buildError(undefined, "Backend Startup Failed:", errMsg));
        });
}

export async function dispatchToFront(payload:backToFrontPayload, userId: string = "") {
    if (!userId && EXEMPT.includes(payload.type)){
        logHandoffs("BACKEND EXEMPT OUTBOUND","", {
            type: payload?.type,
            request_id: payload?.request_id,
            full: {payload: { ...payload }, userId: userId }
        });
        spindle.sendToFrontend(payload);
    } else if (!userId) {
        logHandoffs("BACKEND MISSING UID BLOCK","", {
            type: payload?.type,
            request_id: payload?.request_id,
            full: {payload: { ...payload }, userId: userId }
        });
        await displayError(buildError(payload.request_id, "Missing userID in returned payload", payload));
    } else {
        logHandoffs("BACKEND STANDARD OUTBOUND","", {
            type: payload?.type,
            request_id: payload?.request_id,
            full: {payload: { ...payload }, userId: userId }
        });
        spindle.sendToFrontend(payload, userId);
    }
}

export function returnErrorToFront(payload:backendErrorResponse, user_id?:string):void {
    spindle.sendToFrontend(payload, user_id);
}

export function returnInfoToFront(payload: infoRequest):void {

}

//Frontend Request Router
async function routeOperation(payload:frontToBackPayload, userId:string){
    const request_id = payload.request_id;
    if (request_id){
        await routeCommand(payload, request_id, userId);
    } else {
        await processEvent(payload, userId)
    }
}

//---------- Event Binding ------------
//Message from frontend
spindle.onFrontendMessage(async (payload: any, userId: string) => {
    logHandoffs("FRONTEND RAW INBOUND","", {
        op: payload?.op,
        request_id: payload?.request_id,
        full: { ...payload }
    });
    if (isFrontToBackPayload(payload)) {
        return await routeOperation(payload, userId);
    } else {
        const request_id = ("request_id" in payload) ? payload.request_id : undefined;
        returnErrorToFront(buildError(request_id, "Invalid Request Received By Backend.", payload ),userId);
    }
});

//PERMISSION Denied
//Pop a message when trying to do something with denied permissions
spindle.permissions.onDenied(async ({permission, operation}) => {
    await displayError({data:{errorMsg:"Swipe Scrubber needs " + permission + " to perform " + operation }});
});

//PERMISSIONS_CHANGED
spindle.permissions.onChanged(async ({permission, granted, allGranted}) => {
    const response:permchangeNotify = {
        type: RESPONSES.PERMS_CHANGED_EVENT,
        data: {
            passed: false,
            missing: []
        }
    }

    if (!requiredPerms.every(perm => allGranted.includes(perm))){
        const missing = requiredPerms.filter(p => !allGranted.includes(p));
        await displayError({data:{
            errorMsg: "Swipe Scrubber requires the following permissions: " + requiredPerms.join() +" -- Please grant " + missing.join() + " permissions"
        }});
        response.data.missing = missing;
        response.data.passed = false;
    } else {
        response.data.passed = true;
    }
    await dispatchToFront(response, "");
});

async function incrementAutoscrubDelay(payload:GenerationEndedPayloadDTO, userId: string){
    if (!userSettingsBE.enable_autoScrub){ return true; } //NOP if the feature is disabled

    if (payload.error || payload.generationType !== "normal") {
        //NOP if the gen fails or is the wrong type
        return true;
    }

    const chat_id = payload.chatId;
    const activeChat:ChatDTO | null = await spindle.chats.getActive(userId);
    if (!activeChat || chat_id !== activeChat.id){
        void displayError(buildError(undefined, `Chat ID '${chat_id}' is no longer the active chat`));
        return false;
    }
    const chat = await spindle.chats.get(chat_id, userId);
    if (!chat){
        //SNH?
        returnErrorToFront(buildError(undefined,`Could not retreive chat ${chat_id}`),userId);
        return false ;
    }

    let msg_cnt = 0;
    const delay = (userSettingsBE.autoscrub_delay ?? defaultSettings.autoscrub_delay);
    const metadata:Record<string, any> = chat.metadata["swipescrubber"] as Record<string, any>;
    //console.warn(`[Targren] SwipeScrubber Metadata`, metadata)
    if (metadata && typeof metadata["delay_msgs"] === "number"){
        msg_cnt = metadata["delay_msgs"] + 1;
    } else {
        msg_cnt = 1;
    }

    //We've hit the trigger. Run the scrub
    if (msg_cnt >= delay){
        const autoscrubResult:boolean = await executeAutoscrub(chat_id, userId);
        if (autoscrubResult){
            //Autoscrub successful. Restart count
            msg_cnt = 0;
        }
    }

    let metadataEdit: Record<string, any>;
    if (chat.metadata) {
        metadataEdit = structuredClone(chat.metadata);
    } else {
        //warn("METADATA", "Existing Metadata Not found?", metadata);
        metadataEdit = Object.create(null) as Record<string, any>;
    }
    //console.warn(`[TARGREN] New Metadata PrePatch`, metadataEdit);
    if (!metadataEdit["swipescrubber"]){
        //console.warn(`[Targren] No Swipescrubber metadata found. Injecting`);
        metadataEdit["swipescrubber"] = {
            delayMsgs: msg_cnt
        }
    }

    metadataEdit["swipescrubber"]["delay_msgs"] = msg_cnt;
    //console.warn(`[TARGREN] New Metadata With Update`, metadataEdit);
    const countMetadataPatch = {metadata: metadataEdit};
    //console.warn(`[TARGREN] Metadata Patch`, countMetadataPatch);

    const updatedChat:ChatDTO = await spindle.chats.update(chat_id, countMetadataPatch, userId);
    const updMeta = updatedChat.metadata.swipescrubber as Record<string, any>;
    if (!(updMeta && typeof updMeta.delay_msgs === "number" || updMeta.delay_msgs !== msg_cnt)){
        void displayError(buildError("undefined",`Autoscrub Delay metadata write fail - Metadata entry missing or does not match updated value: ${msg_cnt} != ${updMeta.delay_msgs}`,updatedChat));
        return false;
    }


    return true;
}

// A frontend reconnect must not create another backend generation subscription.
let generationListenerRegistered = false;
const automaticCleanupInProgress = new Set<string>();

//GENERATION_ENDED - triggers when a character message is finished
export async function checkAndCatchGenEvents(_userId: string) {
    if (generationListenerRegistered || !spindle.permissions.has(EXT_PERMS.GENERATION)) return;
    generationListenerRegistered = true;
    try {
        spindle.on("GENERATION_ENDED", async (payload: GenerationEndedPayloadDTO, userId?: string) => {
            if (!payload || !userId || !payload.chatId || payload.error || payload.generationType !== 'normal') return;
            if (!spindle.permissions.has(EXT_PERMS.GENERATION)) return;
            const chatId = payload.chatId;
            // Guard the entire automatic pass, including the swipe-delay update.
            if (automaticCleanupInProgress.has(chatId)) return;
            automaticCleanupInProgress.add(chatId);
            try {
                // Complete the normal swipe pass before reading fresh tracker messages.
                await incrementAutoscrubDelay(payload, userId);
                if (userSettingsBE.tracker_cleanup_enabled && userSettingsBE.tracker_cleanup_auto) {
                    const result = await runHistoricalTrackerCleanup(chatId, userId, false);
                    if (!result.success) {
                        await displayError(buildError(undefined, `Historical tracker cleanup failed on ${result.errors} messages`, {chatId, errors: result.errors}));
                    }
                }
            } catch (err) {
                // A concurrent manual cleanup owns the lock; this is not an error.
                if (err instanceof TrackerCleanupBusyError) return;
                await displayError(buildError(undefined, 'Automatic cleanup failed', {chatId, error: concreteError(err)}));
            } finally {
                automaticCleanupInProgress.delete(chatId);
            }
        });
    } catch (err) {
        generationListenerRegistered = false;
        await displayError(buildError(undefined, 'Could not register automatic cleanup listener', concreteError(err)));
    }
}

//CHAT_SWITCHED - Change chat or return to home
spindle.on("CHAT_SWITCHED", async (payload: unknown, userId?: string) => {
    if (payload === null || payload === undefined) {
        await displayError(buildError( "CHAT_SWITCHED caught but no payload sent",new Error().stack));
        return;
    }
    //debug("CHAT_SWITCHED", "Chat switch Event Caught", { payload: payload, uid: userId });
    const chat_id = (payload as ChatSwitchedPayloadDTO).chatId;
    if (!chat_id || chat_id.trim().length < 4 ){ return; }//SNH

    const response: backToFrontPayload = {
        type: RESPONSES.CHAT_SWITCHED_EVENT,
        data:{
            chat_id: chat_id,
            debug: payload
        }
    }
    const chat = await spindle.chats.get(chat_id, userId);
    if (chat) {
        const extmeta = chat.metadata["swipescrubber"];
        if (extmeta && typeof extmeta === "object" && ("delay_msgs" in extmeta)){
            response.data!.autoscrub_count = extmeta.delay_msgs;
        }
    }
    await dispatchToFront(response, userId);
});


//---------- END Event Binding ---------

export function reportPermissions(CHECKPERM: string = "") {
    const resp:permissionsResponse = checkPermissions(CHECKPERM);
    const perminitPayload: backToFrontPayload = {
        type: EVENTS.PERMS_INIT,
        data: {
            missing: resp.data.missing ?? [],
            passed: resp.data.passed ?? false
        }
    }

}

export function checkPermissions(CHECKPERM: string | string[] = ""):permissionsResponse {

    let passed = true;
    const missing:string[] = [];
    const response:permissionsResponse ={
        type: RESPONSES.PERMRESULT,
        request_id: "", //Will get set by caller
        data: {
            missing: [],
            passed: true
        }
    }

    if (!(typeof CHECKPERM === "string" && CHECKPERM.trim())) {
        const toCheck = (CHECKPERM.length > 0)? CHECKPERM : requiredPerms;

        for (const perm of toCheck) {
            if (!spindle.permissions.has(perm)) {
                missing.push(perm);
                passed = false;
            }
        }
    } else {
        passed = spindle.permissions.has(CHECKPERM);
        if (!passed){
            missing.push(CHECKPERM);
        }
    }
    response.data.missing = missing;
    response.data.passed = passed;
    return response;
}
