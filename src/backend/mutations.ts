import type {ChatDTO, ChatMessageDTO} from 'lumiverse-spindle-types';
import {getEligibleMessageIds} from "./lookups";
import {
    checkPermissions,
    dispatchToFront,
    userSettingsBE
} from "../backend";
import {
    backToFrontResponse, frontToBackPayload, infoRequest, scrubResult, updateReasoningPatch, updateSwipesPatch
} from "../types";
import {KEEP_LABEL, OPERATIONS, RESPONSES} from "../txt_const";
import {buildError, buildInfoRequest, displayError, displayInfo} from "./errors";
import {concreteError, runWithConcurrencyLimit} from "../shared/utils";
import {debug, warn} from "./debugging";
import {planHistoricalTrackerCleanup} from "./tracker_cleanup";

declare const spindle: import('lumiverse-spindle-types').SpindleAPI;

//Scrub unused swipes from all
export async function scrubAllMessages(request_id: string, chat_id:string, userId:string): Promise<boolean> {
    //make sure that the passed chat_id is still active
    const activeChat:ChatDTO | null = await spindle.chats.getActive(userId);
    if (!activeChat || chat_id !== activeChat.id){
        void displayError(buildError(request_id, `Chat ID '${chat_id}' is no longer the active chat`));
        return false;
    }
    const permCheck = checkPermissions();
    if (!permCheck.data.passed){
        void displayError(buildError(request_id, "Required Permissions Not Granted: [" + permCheck.data.missing.join(", ") + "]"));
        return false;
    }
    const results:scrubResult = { total_msgs: 0, updated_msgs: 0,swipes_removed: 0,errors: 0,success: false,msg: ""};
    //const scrubTasks:Promise<scrubResult>[] = [];

    const msgObjs:ChatMessageDTO[] = (await spindle.chat.getMessages(chat_id)).filter( m => m.role !== "user" )
        .filter( m => m.swipes.length > 1)
        .sort((a,b) => {return a.index_in_chat - b.index_in_chat;})


    if (!msgObjs){
        void dispatchToFront(buildError(undefined, `Failed to receive messages for chat ${chat_id} in '${OPERATIONS.RUN_AUTOSCRUB}' request.`));
        return false;
    }

    if (msgObjs.length < 1){
        void displayInfo(buildInfoRequest("[SCRUB ALL] Nothing to do"));
        return true;
    }

    /*
    for(const msg of msgObjs){
        scrubTasks.push(keepSwipeInMessage(msg, chat_id, userId, true));
    }
     */

    let scrubResults: PromiseSettledResult<scrubResult>[];
    const MAX_TASKS = 50;
    try {
        scrubResults = await runWithConcurrencyLimit(
            msgObjs,
            MAX_TASKS,
            msg => keepSwipeInMessage(msg, chat_id, userId, true)
        );
    }
    catch (err){
        const error = concreteError(err);
        void displayError(buildError(undefined, `BUG: Scrub All received invalid tasklist ${error}.`, { msgObjs }));
        debug("AUTOSCRUB - SWIPE", "Invalid ScrubAll Tasklist", { err: error });
        return false;
    }
    /*
    const scrubResults = await Promise.allSettled(scrubTasks).catch(err => {
        const error = concreteError(err);
        displayError(buildError(undefined, `BUG: Scrub All received invalid tasklist ${error}.`, {...scrubTasks}));
        error("AUTOSCRUB - SWIPE", "Invalid ScrubAll Tasklist ", {err: error});
    });
     */

    if (!scrubResults){
        void displayError(buildError(undefined, "Scrub All process did not return any results"))
        return false;
    }

    for (const res of scrubResults) {
        if (res.status !== "fulfilled"){
            results.errors = (results.errors ?? 0) + 1;
            continue;
        }
        results.success ||= res.value.success;
        results.total_msgs = (results.total_msgs ?? 0) + 1;
        if (!res.value.success){
            results.errors = (results.errors ?? 0) + 1;
        } else {
            results.updated_msgs = (results.updated_msgs ?? 0 ) + 1;
            results.swipes_removed = (results.swipes_removed ?? 0 ) + (res.value.swipes_removed ?? 0);
        }
    }

    //Make a non-mutating change to trigger the chat block rebuild
    if (msgObjs.length >= 1){
        await spindle.chat.updateMessage(chat_id, msgObjs[0].id, {});
    }

    if (results.success){
        const msg = `Removed ${results.swipes_removed} swipes from ${results.updated_msgs}/${results.total_msgs} messages` + (results.errors?`\n${results.errors} messages could not be scrubbed.`:"");
        await displayInfo(buildInfoRequest(msg));
    }
    const response:backToFrontResponse = {
        type: RESPONSES.SCRUBALL,
        request_id: request_id,
        success: results.success
    }

    await dispatchToFront(response, userId);
    return true;
}

//Scrub unused swipes from all
export async function scrubAllReasoning(request_id: string, chat_id:string, userId:string): Promise<boolean> {
    const activeChat:ChatDTO | null = await spindle.chats.getActive(userId);
    if (!activeChat || chat_id !== activeChat.id){
        void displayError(buildError(request_id, `Chat ID '${chat_id}' is no longer the active chat`));
        return false;
    }
    const permCheck = checkPermissions();
    if (!permCheck.data.passed){
        void displayError(buildError(request_id, "Required Permissions Not Granted: [" + permCheck.data.missing.join(", ") + "]"));
        return false;
    }
    const thinkTasks: Promise<scrubResult>[] = [];
    const results:scrubResult = {
        total_msgs: 0,
        updated_msgs: 0,
        thinks_removed: 0,
        errors: 0,
        success: false,
        msg: ""
    }

    const msgObjs:ChatMessageDTO[] = (await spindle.chat.getMessages(chat_id))
        .filter( m => m.role !== "user" )
        .sort((a,b) => {return a.index_in_chat - b.index_in_chat;})

    if (!msgObjs){
        void dispatchToFront(buildError(undefined, `Failed to receive messages for chat ${chat_id} in '${OPERATIONS.RUN_AUTOSCRUB}' request.`));
        return false;
    }

    if (msgObjs.length === 0){
        results.success = true; //Nothing to do.
        void displayInfo(buildInfoRequest("[CLEAR THINKING] Nothing to do."));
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
    let taskResults: PromiseSettledResult<scrubResult>[] = [];
    {
        const MAX_TASKS = 50;
        try {
            taskResults = await runWithConcurrencyLimit(
                msgObjs,
                MAX_TASKS,
                msg => cleanMessageReasoning(msg, chat_id, userId, true)
            );
        }
        catch (err){
            const error = concreteError(err);
            void displayError(buildError(undefined, `BUG: Scrub All received invalid tasklist ${error}.`, { msgObjs }));
            debug("AUTOSCRUB - SWIPE", "Invalid ScrubAll Tasklist", { err: error });
            return false;
        }
    }

    if (!taskResults){
        void displayError(buildError(undefined, "Scrub Reasoning process did not return any results"))
        return false;
    }

    const errors:Record<string, any> = Object.create(null);
    if (taskResults){
        for(const res of taskResults){
            if (res.status !== "fulfilled"){
                results.errors = (results.errors ?? 0) + 1;
            } else {
                results.success ||= res.value.success;
                results.total_msgs = (results.total_msgs ?? 0) + 1;
                if (res.value.success){
                    results.updated_msgs = (results.updated_msgs ?? 0) + (res.value.thinks_removed ?? 0);
                } else {
                    errors[res.value.msg] = res.value.exceptionMsg ?? "No Error Msg";
                    results.errors = (results.errors ?? 0) + 1;
                }
            }
        }
    }

    //Make a non-mutating change to trigger the chat block rebuild
    if (msgObjs.length >= 1){
        await spindle.chat.updateMessage(chat_id, msgObjs[0].id, {});
    }

    if (results.success || results.errors !==0){
        const thinkMsg = `Removed think blocks from ${results.updated_msgs}/${results.total_msgs} messages`;
        const msg = `${thinkMsg} ` + (results.errors?`\n${results.errors} messages could not be scrubbed.`:"");
        const infoReq = buildInfoRequest(msg);
        await displayInfo(infoReq);
    }
    if (Object.keys(errors).length > 0){
        debug("Scrub Reasoning", "Errors caught during scrub", {...errors});
    }
    return results.success;





}

//Keep Single Swipe
export async function keepSwipe1(payload: frontToBackPayload, userId: string) {
    const permCheck = checkPermissions();
    if (!permCheck.data.passed){
        return displayError(buildError(payload.request_id, "Required Permissions Not Granted: [" + permCheck.data.missing.join(", ") + "]"));
    }
    //Validate Payload
    const request_id = payload.request_id;
    if (!request_id || typeof request_id !== "string") {
        await displayError(buildError(request_id, `Operation '${payload.op}' Request Received By Backend without request ID.`));
        return;
    }
    if (!payload.args || //Args missing
        !("msg_id" in payload.args  //Missing or invalid message ID
            && typeof payload.args.msg_id === "string" && payload.args.msg_id.length === 36) //
    ){
        return displayError(buildError(payload.request_id, "Invalid arguments for " + KEEP_LABEL + " operation", payload));
    }
    const msg_id = payload.args.msg_id;
    const chat = await spindle.chats.getActive(userId);
    if (!chat || !chat.id){
        return displayError(buildError(payload.request_id, "Could not get chat for " + KEEP_LABEL + " operation", payload));
    }
    const chat_id = chat.id;
    const msgs = await spindle.chat.getMessages(chat_id);
    const thisMsg = msgs.find(msg => msg.id === msg_id);
    if (!thisMsg){
        return displayError(buildError(payload.request_id, "Could not get Message object " + KEEP_LABEL + " operation", payload));
    }
    const results = await keepSwipeInMessage(thisMsg, chat_id, userId, false);
    if (!results.success || typeof results.swipes_removed !== "number" || !Number.isFinite(results.swipes_removed)){
        const msg = results.exception?results.exceptionMsg:results.msg;
        return await displayError(buildError(payload.request_id, msg, payload));
    }
    const okayMsg = "Removed " + results.swipes_removed.toString() + " swipes from this message.";
    const infoReq:infoRequest = buildInfoRequest(okayMsg);

    await displayInfo(infoReq);

    const response: backToFrontResponse = {
        type: RESPONSES.KEEP1,
        request_id: request_id,
        success: true,
        data: {
            cleaned: results.swipes_removed
        }
    }
    await dispatchToFront(response, userId);
}
async function cleanMessageReasoning(msgObj: ChatMessageDTO, chat_id:string, userId: string, skipRebuild:boolean = false): Promise<scrubResult> {
    function returnFailure(msgId: string, exception: boolean = false, exceptionMsg: string = ""): scrubResult {
        return {success: false, msg: msgId, exception: exception, exceptionMsg: exceptionMsg};
    }

    function returnSuccess(msgId: string, removed: (0|1)):scrubResult {
        return {msg: msgId, success: true, thinks_removed: removed};
    }
    if (!msgObj || !msgObj.id || typeof msgObj.id !== 'string') {
        return returnFailure("Invalid Message", true, "Could not find valid message in chat");
    }


    const reasonWipePatch: updateReasoningPatch = {
        reasoning:{
            text: null,
            duration: null
        },
        skipChunkRebuild: skipRebuild
    }

    try {
        await spindle.chat.updateMessage(chat_id, msgObj.id, reasonWipePatch);
        return returnSuccess(msgObj.id, 1);
    } catch (err) {
        const errMsg = concreteError(err);
        return returnFailure(msgObj.id,true, `Could not update message reasoning: ${errMsg}`);
    }
}

async function keepSwipeInMessage(msgObj: ChatMessageDTO, chat_id:string, userId: string, skipRebuild:boolean = false): Promise<scrubResult> {
    function returnFailure(msgId: string, exception: boolean = false, exceptionMsg: string = ""): scrubResult {
        return {success: false, msg: msgId, exception: exception, exceptionMsg: exceptionMsg};
    }

    function returnSuccess(msgId: string, totalSwipes: number):scrubResult {
        return {msg: msgId, success: true, swipes_removed: totalSwipes};
    }
    if (!msgObj || !msgObj.id) {
        return returnFailure("Invalid Message", true, "Could not find valid message in chat");
    }
    //make sure we got a valid message object
    if (!Array.isArray(msgObj.swipes)){ //In case contract ever changes to eschew swipes array in unswiped messages
        returnSuccess(msgObj.id, 0);
    }

    const totalSwipes = Array.isArray(msgObj.swipes) ? msgObj.swipes.length : 0;
    const currentSwipe = msgObj.swipe_id ?? -1 ;
    if (currentSwipe < 0 || currentSwipe >= msgObj.swipes.length) {
        return returnFailure(msgObj.id, true, "Swipe index out of range");
    }

    const scrubSwipePatch: updateSwipesPatch = {
        swipes: [msgObj.swipes[currentSwipe]],
        swipe_dates: [msgObj.swipe_dates[currentSwipe]],
        swipe_id: 0,
        skipChunkRebuild: skipRebuild
    };

    if (!Array.isArray(scrubSwipePatch.swipes) || scrubSwipePatch.swipes.length !== 1) {
        debug("SWIPESCRUB FAILURE",`Invalid Swipe Patch ${msgObj.id}`, scrubSwipePatch);
        return returnFailure("Could not isolate current swipe on message " + msgObj.id, true, "Could not isolate current swipe on message " + msgObj.id);
    }

    try {
        await spindle.chat.updateMessage(chat_id, msgObj.id, scrubSwipePatch);
        return returnSuccess(msgObj.id, totalSwipes - 1);
    } catch (err) {
        const errMsg = concreteError(err);
        debug("SWIPESCRUB FAILURE",`Failed to update swipes on ${msgObj.id}`, {patch: {...scrubSwipePatch}, err: errMsg});
        return returnFailure(msgObj.id,true, `Could not update message swipes: ${errMsg}`);
    }
}

/**
 * Autoscrub operates on each message sequentially (swipes then reasoning) so two
 * updateMessage patches cannot race to overwrite the same stored message.
 */
export async function executeAutoscrub(chat_id: string, userId: string): Promise<boolean> {
    if (!userSettingsBE.enable_autoScrub) return true;
    const buffer = Math.max(0, userSettingsBE.autoscrub_buffer);
    const messages = (await spindle.chat.getMessages(chat_id))
        .filter(m => m.role === 'assistant')
        .sort((a,b) => a.index_in_chat - b.index_in_chat);
    const eligible = buffer ? messages.slice(0, -buffer) : messages;
    if (!eligible.length) return true;

    let removedSwipes = 0;
    let cleanedSwipes = 0;
    let removedReasoning = 0;
    let errors = 0;
    let updated = false;
    const errorMsgs: Record<string, string> = Object.create(null);

    // Limit concurrency ACROSS messages, never between mutations of the same message.
    const taskResults = await runWithConcurrencyLimit(eligible, 10, async msg => {
        let swipes = 0;
        let reasoning = 0;
        let error = '';
        if (msg.swipes?.length > 1) {
            const result = await keepSwipeInMessage(msg, chat_id, userId, true);
            if (result.success) swipes = result.swipes_removed ?? 0;
            else error = result.exceptionMsg ?? result.msg;
        }
        if (!error && userSettingsBE.autoscrub_reason) {
            const result = await cleanMessageReasoning(msg, chat_id, userId, true);
            if (result.success) reasoning = result.thinks_removed ?? 0;
            else error = result.exceptionMsg ?? result.msg;
        }
        return {id: msg.id, swipes, reasoning, error};
    });
    for (const result of taskResults) {
        if (result.status !== 'fulfilled') {
            errors++;
            continue;
        }
        const {id, swipes, reasoning, error} = result.value;
        if (error) { errors++; errorMsgs[id] = error; }
        if (swipes > 0) {cleanedSwipes++; removedSwipes += swipes; updated = true;}
        if (reasoning > 0) {removedReasoning += reasoning; updated = true;}
    }
    if (updated) await spindle.chat.updateMessage(chat_id, eligible[0].id, {});
    if (Object.keys(errorMsgs).length) warn('AUTOSCRUB', 'Failed message mutations', errorMsgs);
    if (!userSettingsBE.autoscrub_quiet && updated) {
        const parts = [`Removed ${removedSwipes} unused swipes from ${cleanedSwipes} messages`];
        if (userSettingsBE.autoscrub_reason) parts.push(`Removed reasoning from ${removedReasoning} messages`);
        await displayInfo(buildInfoRequest(parts.join('\n')));
    }
    if (errors) await displayError(buildError(undefined, `${errors} messages could not be scrubbed`, errorMsgs));
    return errors === 0;
}

const trackerCleanupInProgress = new Set<string>();

export class TrackerCleanupBusyError extends Error {
    constructor() {
        super('Tracker cleanup is already running for this chat');
        this.name = 'TrackerCleanupBusyError';
    }
}

/** Manual preview or confirmed cleanup; all changes are limited to the active chat. */
export async function runHistoricalTrackerCleanup(
    chat_id: string, userId: string, dryRun: boolean
): Promise<{success: boolean, scanned: number, containing: number, retained: number,
             messages: number, blocks: number, characters: number, errors: number}> {
    const activeChat = await spindle.chats.getActive(userId);
    if (!activeChat || activeChat.id !== chat_id) throw new Error('Chat is no longer active');
    if (!checkPermissions().data.passed) throw new Error('Missing chat mutation permissions');
    if (trackerCleanupInProgress.has(chat_id)) throw new TrackerCleanupBusyError();

    trackerCleanupInProgress.add(chat_id);
    try {
        const messages = await spindle.chat.getMessages(chat_id);
        const plan = planHistoricalTrackerCleanup(messages, userSettingsBE.tracker_cleanup_retain);
        if (dryRun || !plan.updates.length) {
            return {success:true, scanned:plan.scanned, containing:plan.containing,
                retained:plan.retained, messages:plan.messages, blocks:plan.blocks,
                characters:plan.characters, errors:0};
        }
        let updatedMessages = 0;
        let removedBlocks = 0;
        let removedChars = 0;
        let errors = 0;
        for (const update of plan.updates) {
            try {
                await spindle.chat.updateMessage(chat_id, update.id, {
                    content: update.content,
                    ...(update.swipes ? {swipes: update.swipes} : {}),
                    skipChunkRebuild: true
                });
                updatedMessages++;
                removedBlocks += update.blocks;
                removedChars += update.characters;
            } catch (err) {
                errors++;
                warn('TRACKER CLEANUP', `Failed to update message ${update.id}`, concreteError(err));
            }
        }
        if (updatedMessages > 0) {
            // Refresh stored chat chunks after all edits.
            await spindle.chat.updateMessage(chat_id, plan.updates[0].id, {});
        }
        return {success: errors === 0, scanned:plan.scanned, containing:plan.containing,
            retained:plan.retained, messages:updatedMessages, blocks:removedBlocks,
            characters:removedChars, errors};
    } finally {
        trackerCleanupInProgress.delete(chat_id);
    }
}
