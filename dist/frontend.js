// SwipeScrubber locally bundled distribution (TypeScript 5.8.3)
const __entry = (()=>{
const __modules={
"src/frontend.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cleanups = exports.userSettings = exports.swipeScrubberState = exports.pendingRequests = void 0;
exports.deleteObserver = deleteObserver;
exports.updateObserver = updateObserver;
exports.setup = setup;
const dom_diving_1 = __require("src/frontend/dom_diving.ts");
const handoffs_1 = __require("src/frontend/handoffs.ts");
const css_1 = __require("src/frontend/css.ts");
const ui_1 = __require("src/frontend/ui.ts");
const types_1 = __require("src/types.ts");
const debugging_1 = __require("src/frontend/debugging.ts");
const txt_const_1 = __require("src/txt_const.ts");
const settings_1 = __require("src/frontend/settings.ts");
const utils_1 = __require("src/shared/utils.ts");
exports.pendingRequests = Object.create(null);
exports.swipeScrubberState = {
    busy: false,
    autoscrub_delay: 0,
    userSettingsLoaded: false,
    version: {
        frontend: "0.0.0",
        backend: "0.0.0"
    }
};
exports.userSettings = types_1.defaultSettings;
let observer = null;
exports.cleanups = new Map();
function deleteObserver() {
    if (observer) {
        observer.disconnect();
        observer = null;
    }
}
function updateObserver(ctx) {
    const activeChat = ctx.getActiveChat();
    const msgList = (0, dom_diving_1.getMessageList)();
    if (msgList) {
        observer = observeNewMessages(ctx, msgList);
        return;
    }
    else {
        // Otherwise, wait for it to appear
        const ipsosCustodes = new MutationObserver(() => {
            const msgListYet = (0, dom_diving_1.getMessageList)();
            if (msgListYet) {
                ipsosCustodes.disconnect();
                observer = observeNewMessages(ctx, msgListYet);
            }
        });
        ipsosCustodes.observe(document.body, {
            childList: true,
            subtree: true
        });
    }
}
function observeNewMessages(ctx, msgList) {
    const observer = new MutationObserver(mutations => {
        for (const mutation of mutations) {
            //Swiping doesn't add nodes, but it still has to be observed. data-part changes to "streaming" (or something not "character") during gen
            if (mutation.type === 'attributes' && mutation.attributeName === 'data-part') {
                const node = mutation.target;
                if (node instanceof HTMLElement
                    && node.hasAttribute('data-message-id')
                    && node.getAttribute('data-part') === 'character') {
                    const msgId = node.getAttribute('data-message-id');
                    if (msgId)
                        (0, ui_1.injectMsgActionBar)(ctx, node, msgId);
                }
                continue; // attribute mutations have no addedNodes, skip the rest of this iteration
            }
            for (const node of mutation.addedNodes) {
                if (!(node instanceof HTMLElement))
                    continue;
                // Case 1: A single message block was added
                if (node.hasAttribute('data-message-id') && node.getAttribute('data-part') === "character") {
                    const msgId = node.getAttribute('data-message-id');
                    if (msgId) {
                        (0, ui_1.injectMsgActionBar)(ctx, node, msgId);
                    }
                }
                // Case 2: The action bar was rerendered
                if (node.className.includes('_actionsWrap_') // Minimal mode
                    || node.getAttribute('data-component') === "BubbleActions" //Bubble Mode
                ) {
                    // Find the parent message element
                    const msg = node.closest('[data-message-id][data-part="character"]');
                    if (msg) {
                        const msgId = msg.getAttribute('data-message-id');
                        if (msgId)
                            (0, ui_1.injectMsgActionBar)(ctx, msg, msgId);
                    }
                }
                // Case 3: A container was added that *contains* messages
                node.querySelectorAll?.('[data-message-id][data-part="character"]').forEach(msg => {
                    const msgId = msg.getAttribute('data-message-id');
                    if (msgId) {
                        (0, ui_1.injectMsgActionBar)(ctx, msg, msgId);
                    }
                });
            }
        }
    });
    observer.observe(msgList, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-part'],
    });
    return observer;
}
function setup(ctx) {
    try {
        ctx.onBackendMessage(async (payload) => {
            (0, debugging_1.logHandoffs)("BACKEND RAW INBOUND", "", {
                type: payload?.type,
                request_id: payload?.request_id,
                full: { ...payload }
            });
            if ((0, types_1.isBackToFrontPayload)(payload)) {
                return await (0, handoffs_1.responseHandler)(ctx, payload);
            }
            else {
                (0, handoffs_1.displayToastError)(ctx, (0, handoffs_1.buildErrorMessage)("Invalid or unexpected response from backend.", payload));
                return;
            }
        });
        ctx.ready();
        console.log(`[SWIPESCRUBBER] Setting up Swipe Scrubber (v${ctx.manifest.version})`);
        (0, settings_1.createSettingsPane)(ctx);
        exports.cleanups.set("injector_css", ctx.dom.addStyle(css_1.INJECTOR_STYLE));
        exports.cleanups.set("togglebtn_css", ctx.dom.addStyle(css_1.TOGGLESWITCH_STYLE));
        exports.cleanups.set("settings_css", ctx.dom.addStyle(css_1.SETTINGS_STYLE));
        const chat_id = ctx.getActiveChat().chatId;
        (0, handoffs_1.eventToBackend)(ctx, { op: txt_const_1.EVENTS.CLIENT_STARTUP, args: { chat_id: chat_id ? chat_id : undefined } });
        /*
        Promise.all([
            readSettings(ctx),
            hasPerms(ctx),
        ]).then(([,permsOk]) => {
                if (!permsOk){
                    displayToastError(ctx, buildErrorMessage("Required Permissions ['" + requiredPerms.join(",") + "'] not granted."));
                    return;
                }
                applyUISettings(ctx);
                const chat_id =ctx.getActiveChat().chatId;
                const setupReq:frontToBackPayload = {
                    op: OPERATIONS.START_SETUP,
                    args:{
                        chat_id: (chat_id?chat_id:undefined)
                    }
                }
                void toBackendPromise(ctx,setupReq);
                updateObserver(ctx);
            }
        ).catch(
            (err) =>{
                displayToastError(ctx, buildErrorMessage(`Error ${err} thrown during setup`));
                return;
            }
        )
         */
        // --- CLEANUP ---
        return () => {
            if (observer) {
                observer.disconnect();
                observer = null;
            }
            for (const cleanup of exports.cleanups.values()) {
                if (cleanup) {
                    cleanup();
                }
            }
            ctx.dom.cleanup();
            (0, ui_1.removeAllButtons)(ctx);
        };
    }
    catch (err) {
        const errMsg = (0, utils_1.concreteError)(err);
        console.error("Caught Exception in Setup", errMsg);
    }
}

},
"src/frontend/dom_diving.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMessageList = getMessageList;
exports.getPart = getPart;
exports.partIs = partIs;
exports.getActionBar = getActionBar;
exports.getKeepButton = getKeepButton;
exports.getButtonIcon = getButtonIcon;
exports.getMessageId = getMessageId;
exports.getMessageById = getMessageById;
exports.getCharVisibleMessages = getCharVisibleMessages;
exports.getTotalSwipes = getTotalSwipes;
const handoffs_1 = __require("src/frontend/handoffs.ts");
function getMessageList() {
    return document.querySelector('[data-component="MessageList"]');
}
function getPart(msgEntry) {
    if (!msgEntry) {
        return null;
    }
    return msgEntry.getAttribute("data-part");
}
function partIs(msgEntry, target) {
    if (!msgEntry) {
        return false;
    }
    return (getPart(msgEntry) === target);
}
function getActionBar(msgEntry) {
    if (!msgEntry) {
        return null;
    }
    //Quick check - only works in bubble mode 
    const bubble = msgEntry.querySelector('[data-component="BubbleActions"]');
    if (bubble) {
        return bubble;
    }
    //otherwise, get the parent of the "Delete" button
    const delBtn = msgEntry.querySelector('button[aria-label="Delete"]');
    if (delBtn && delBtn.parentElement) {
        return delBtn.parentElement;
    }
    else {
        return null;
    }
}
function getKeepButton(actionBar) {
    if (!actionBar) {
        return null;
    }
    const btn = actionBar.querySelector('[data-component="keepswipe-btn"]');
    if (!btn) {
        return null;
    }
    return btn;
}
function getButtonIcon(button, state) {
    if (!button) {
        return null;
    }
    const icon = button.querySelector('.scrubswipe-keep-icon-' + state);
    if (!icon) {
        return null;
    }
    return icon;
}
function getMessageId(msgEntry) {
    if (!msgEntry) {
        return null;
    }
    return msgEntry.getAttribute("data-message-id") ?? null;
}
function getMessageById(ctx, messageList, targetMsgId) {
    if (!targetMsgId || targetMsgId.trim() === "") {
        return null;
    }
    if (!messageList) {
        (0, handoffs_1.displayToastError)(ctx, (0, handoffs_1.buildErrorResponse)("", "Invalid MessageList element passed to getMessageById"));
        return null;
    }
    const targetMsg = messageList.querySelector('[data-message-id="' + targetMsgId + '"]');
    if (!targetMsg) {
        return null; //Keep Quiet - Not finding the message is entirely expected if it's been aged out of the "Latest n"
    }
    return targetMsg;
}
function getCharVisibleMessages(msgList) {
    const charMsgs = [];
    const messages = msgList.querySelectorAll("[data-message-id]");
    messages.forEach((msg) => {
        if (getMessageId(msg) && partIs(msg, "character")) {
            charMsgs.push(msg);
        }
    });
    return charMsgs;
}
function getTotalSwipes(msg) {
    const text = msg.querySelector('[data-component="SwipeControls"] [class*="counter"]')
        ?.textContent?.trim();
    if (!text) {
        return 0;
    }
    //Please don't break me, Prolix
    const match = text.match(/^\s*\d+\s*\/\s*(\d+)\s*$/);
    if (!match) {
        throw new Error(`Invalid swipe counter format: "${text}"`);
    }
    return Number(match[1]);
}

},
"src/frontend/handoffs.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.responseHandler = responseHandler;
exports.buildErrorMessage = buildErrorMessage;
exports.buildErrorResponse = buildErrorResponse;
exports.scrubAllAction = scrubAllAction;
exports.scrubOneAction = scrubOneAction;
exports.scrubReasoningAction = scrubReasoningAction;
exports.trackerCleanupAction = trackerCleanupAction;
exports.displayToastError = displayToastError;
exports.displayToastInfo = displayToastInfo;
exports.getEligibleMessages = getEligibleMessages;
exports.keepSwipeBtnAct = keepSwipeBtnAct;
exports.hasPerms = hasPerms;
exports.commitSettings = commitSettings;
exports.readSettings = readSettings;
exports.toBackendPromise = toBackendPromise;
exports.eventToBackend = eventToBackend;
const frontend_1 = __require("src/frontend.ts");
const ui_1 = __require("src/frontend/ui.ts");
const types_1 = __require("src/types.ts");
const txt_const_1 = __require("src/txt_const.ts");
const permissions_1 = __require("src/permissions.ts");
const settings_1 = __require("src/frontend/settings.ts");
const debugging_1 = __require("src/frontend/debugging.ts");
const dom_diving_1 = __require("src/frontend/dom_diving.ts");
const utils_1 = __require("src/shared/utils.ts");
//----  From-Backend Message Router ----
async function responseHandler(ctx, payload) {
    const request_id = (payload && payload.request_id ? payload.request_id : txt_const_1.NOREQUEST);
    if (!payload || !payload.type) {
        (0, debugging_1.debug)("INVALID RESPONSE", "Response from backend empty or missing response type ", payload);
        return displayToastError(ctx, buildErrorResponse(request_id, "Response missing or missing response type"));
    }
    const responseType = payload.type;
    switch (responseType) {
        case txt_const_1.EVENTS.STARTUP_DONE:
            {
                //If a chat is already open when starting up, manually apply actionbar edits
                const msgList = (0, dom_diving_1.getMessageList)();
                if (msgList) {
                    msgList.querySelectorAll('[data-message-id][data-part="character"]').forEach(msg => {
                        const msgId = msg.getAttribute('data-message-id');
                        if (msgId) {
                            (0, ui_1.injectMsgActionBar)(ctx, msg, msgId);
                        }
                    });
                }
            }
            break;
        case txt_const_1.RESPONSES.START_NOTICE:
            { //Sent by backend to kickoff the async injection
                await readSettings(ctx);
                if (payload.data?.chat_id) {
                    await (0, ui_1.injectAllActionBars)(ctx);
                }
            }
            break;
        case txt_const_1.RESPONSES.WRITE_SETTINGS:
            {
                if (frontend_1.pendingRequests[request_id]) {
                    frontend_1.pendingRequests[request_id].resolve(payload);
                }
            }
            break;
        case txt_const_1.EVENTS.SETTINGS_UPDATED:
            {
                (0, settings_1.receiveSettings)(ctx, payload);
                if (frontend_1.pendingRequests[payload.request_id]) {
                    frontend_1.pendingRequests[payload.request_id].resolve(payload);
                }
            }
            break;
        case txt_const_1.RESPONSES.VERSION:
            {
                if (payload.data) {
                    frontend_1.swipeScrubberState.version.frontend = payload.data.frontend ?? "0.0.0";
                    frontend_1.swipeScrubberState.version.backend = payload.data.backend ?? "0.0.0";
                }
            }
            break;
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
        case txt_const_1.RESPONSES.CHAT_SWITCHED_EVENT:
            {
                (0, debugging_1.debug)("BREADCRUMB", "Received chat switched", payload);
                if (payload.data?.delay_msgs && Number(payload.data.delay_msgs)) {
                    //update state to track generated messages for autoscrub, from metadata
                    frontend_1.swipeScrubberState.autoscrub_delay = payload.data.delay_msgs;
                }
                else {
                    frontend_1.swipeScrubberState.autoscrub_delay = 0;
                }
                (0, frontend_1.updateObserver)(ctx);
            }
            break;
        case txt_const_1.RESPONSES.INC_COUNT:
        case txt_const_1.RESPONSES.AUTOSCRUB:
            {
                if (frontend_1.pendingRequests[request_id]) {
                    frontend_1.pendingRequests[request_id].resolve(payload);
                }
            }
            break;
        case txt_const_1.RESPONSES.GETMESSAGES:
            {
                if (!payload.data || !Array.isArray(payload.data.messages)) {
                    displayToastError(ctx, buildErrorMessage("Invalid response returned when getting messages", payload));
                    if (frontend_1.pendingRequests[request_id]) {
                        frontend_1.pendingRequests[request_id].reject(payload);
                    }
                    return;
                }
                if (frontend_1.pendingRequests[request_id]) {
                    frontend_1.pendingRequests[request_id].resolve(payload.data.messages);
                }
            }
            break;
        case txt_const_1.RESPONSES.PERMRESULT:
            {
                let error = "";
                /*
                if (!pendingRequests[request_id]){
                    error = `No pending request for ${request_id}`;
                }
                 */
                if (payload.data?.passed === undefined) {
                    error += `${payload.type} response missing required 'passed' field`;
                }
                if (frontend_1.pendingRequests[request_id] && payload.data?.passed !== undefined) {
                    frontend_1.pendingRequests[request_id].resolve(payload);
                }
                if (error !== "") {
                    displayToastError(ctx, buildErrorMessage(`'${payload.type}' response returned without request_id or invalid response: Error (${error})`, {
                        request_id: request_id,
                        payload,
                        pendingRequests: frontend_1.pendingRequests[request_id]
                    }));
                }
                if (payload.data?.passed) {
                    (0, ui_1.applyUISettings)(ctx);
                    (0, frontend_1.updateObserver)(ctx);
                }
            }
            break;
        case txt_const_1.RESPONSES.PERMS_CHANGED_EVENT: {
            if (!payload.data?.passed) {
                (0, frontend_1.deleteObserver)();
                displayToastError(ctx, buildErrorMessage("Required Permissions ['" + permissions_1.requiredPerms.join(",") + "'] not granted."));
            }
            else {
                (0, frontend_1.updateObserver)(ctx);
            }
            break;
        }
        case txt_const_1.RESPONSES.KEEP1:
            {
                (0, debugging_1.debug)("KEEP1 RESPONSE", `Received response for '${payload.type}'`, payload);
                if (frontend_1.pendingRequests[request_id]) {
                    (0, debugging_1.debug)("KEEP1 RESPONSE", `Resolving request for ${payload.request_id}`, payload);
                    frontend_1.pendingRequests[request_id].resolve(payload.data);
                }
            }
            break;
        case txt_const_1.RESPONSES.TRACKER_RESULT:
            {
                if (frontend_1.pendingRequests[request_id])
                    frontend_1.pendingRequests[request_id].resolve(payload);
            }
            break;
        case txt_const_1.RESPONSES.SCRUBTHINK:
        case txt_const_1.RESPONSES.SCRUBALL:
            {
                if (frontend_1.pendingRequests[request_id]) {
                    if (payload.success) {
                        frontend_1.pendingRequests[request_id].resolve(payload.data);
                    }
                }
            }
            break;
        case txt_const_1.RESPONSES.NOP: //used for testing/placeholding
            displayToastInfo(ctx, "Placeholder response received");
            if (frontend_1.pendingRequests[request_id]) {
                frontend_1.pendingRequests[request_id].resolve(payload);
            }
            break;
        case txt_const_1.RESPONSES.BACKENDERROR:
            {
                if (frontend_1.pendingRequests[request_id]) {
                    frontend_1.pendingRequests[request_id].reject(payload);
                }
                if (!payload.data) {
                    displayToastError(ctx, buildErrorResponse(request_id, "Error Response Received without Content.", payload));
                }
                else {
                    const errMsg = (typeof payload.data.errorMsg === "string") ? payload.data.errorMsg : "No Error Message Specified";
                    displayToastError(ctx, buildErrorResponse(request_id, errMsg, payload));
                }
            }
            break;
        default: {
            if (request_id && frontend_1.pendingRequests[request_id]) {
                frontend_1.pendingRequests[request_id].reject();
            }
            const errMsg = `Invalid/Unhandled Response Type '${responseType}' received by FrontEnd.`;
            displayToastError(ctx, buildErrorResponse(request_id, errMsg, payload));
        }
    }
}
function buildErrorMessage(errorMsg, debugObj) {
    const errorMessage = {
        data: {
            errorMsg: "[Swipe Scrubber] " + errorMsg
        }
    };
    if (debugObj) {
        errorMessage.data.debugMsg = errorMessage.data.errorMsg;
        errorMessage.data.debugMsg = errorMessage.data.errorMsg + " See Browser Console for more info.";
        errorMessage.data.debugMsg = debugObj;
    }
    return errorMessage;
}
function buildErrorResponse(request_id, errorMsg, debugObj) {
    const errMsg = buildErrorMessage(errorMsg, debugObj);
    const errorResponse = {
        type: txt_const_1.RESPONSES.BACKENDERROR,
        data: {
            errorMsg: errMsg.data.errorMsg,
            debugMsg: errMsg.data.errorMsg,
            debugObj: debugObj
        }
    };
    if (request_id) {
        errorResponse.request_id = request_id;
    }
    return errorResponse;
}
//---- END Message Router ----
//---- UI Handlers -----
async function scrubAllAction(ctx) {
    try {
        if (frontend_1.swipeScrubberState.busy) {
            return;
        }
        const confirm = await ctx.ui.showConfirm({ title: "Clean All Unused Swipes", message: "This will remove unused swipes from ALL character messages. Are you sure?" });
        if (!confirm.confirmed) {
            return;
        }
        frontend_1.swipeScrubberState.busy = true;
        (0, ui_1.toggleButtonsBusy)(true);
        const chat = ctx.getActiveChat();
        if (!chat) {
            displayToastError(ctx, buildErrorMessage("No open chat, or couldn't retrive chat info", chat));
        }
        await toBackendPromise(ctx, { op: txt_const_1.OPERATIONS.SCRUBALL, args: { chat_id: chat.chatId } });
    }
    catch (err) {
        const errMsg = (0, utils_1.concreteError)(err);
        displayToastError(ctx, buildErrorMessage("Could not scrub swipes", errMsg));
        console.error(errMsg);
    }
    finally {
        (0, ui_1.toggleButtonsBusy)(false);
        frontend_1.swipeScrubberState.busy = false;
    }
}
async function scrubOneAction(ctx, target) {
    try {
        if (frontend_1.swipeScrubberState.busy) {
            return;
        } //NOP
        frontend_1.swipeScrubberState.busy = true;
        (0, ui_1.toggleButtonsBusy)(true);
        const msgId = target.getAttribute("data-swipescrubber-msgid");
        const chatId = target.getAttribute("data-swipescrubber-chatId");
        if (!chatId || !msgId) {
            return;
        }
        await keepSwipeBtnAct(ctx, chatId, msgId);
    }
    catch (err) {
        const errMsg = (0, utils_1.concreteError)(err);
        displayToastError(ctx, buildErrorMessage("Could not scrub message swipes", errMsg));
        console.error(errMsg);
    }
    finally {
        (0, ui_1.toggleButtonsBusy)(false);
        frontend_1.swipeScrubberState.busy = false;
    }
}
async function scrubReasoningAction(ctx) {
    try {
        if (frontend_1.swipeScrubberState.busy) {
            return;
        }
        const confirm = await ctx.ui.showConfirm({ title: "Clean All Think Blocks", message: "This will remove reasoning blocks from ALL character messages. Are you sure?" });
        if (!confirm.confirmed) {
            return;
        }
        const chat = ctx.getActiveChat();
        if (!chat) {
            return;
        } //Nothing to do
        frontend_1.swipeScrubberState.busy = true;
        (0, ui_1.toggleButtonsBusy)(true);
        const reasonScrubReq = {
            op: txt_const_1.OPERATIONS.SCRUBTHINK,
            args: {
                chat_id: chat.chatId
            }
        };
        await toBackendPromise(ctx, reasonScrubReq);
    }
    catch (err) {
        const errMsg = (0, utils_1.concreteError)(err);
        displayToastError(ctx, buildErrorMessage("Could not clear reasoning", errMsg));
        console.error(errMsg);
    }
    finally {
        (0, ui_1.toggleButtonsBusy)(false);
        frontend_1.swipeScrubberState.busy = false;
    }
}
/** Preview always runs first. Only a second, explicitly confirmed request mutates history. */
async function trackerCleanupAction(ctx, apply) {
    if (frontend_1.swipeScrubberState.busy)
        return;
    const chat = ctx.getActiveChat();
    if (!chat?.chatId)
        return displayToastError(ctx, buildErrorMessage('No active chat'));
    frontend_1.swipeScrubberState.busy = true;
    (0, ui_1.toggleButtonsBusy)(true);
    try {
        const preview = await toBackendPromise(ctx, {
            op: txt_const_1.OPERATIONS.TRACKER_PREVIEW, args: { chat_id: chat.chatId }
        }, 30000);
        if (!preview.data?.success)
            throw new Error('Tracker preview failed');
        const { messages, blocks, characters, retained } = preview.data;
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
        if (!confirm.confirmed)
            return;
        // Do not allow changing chats between preview and confirmation.
        if (ctx.getActiveChat().chatId !== chat.chatId)
            throw new Error('Active chat changed; cleanup cancelled');
        const result = await toBackendPromise(ctx, {
            op: txt_const_1.OPERATIONS.TRACKER_CLEAN, args: { chat_id: chat.chatId }
        }, 120000);
        if (!result.data?.success)
            throw new Error(`${result.data?.errors ?? 0} message updates failed`);
        displayToastInfo(ctx, `[Tracker cleanup] Removed ${result.data?.blocks ?? 0} blocks from ${result.data?.messages ?? 0} messages.`);
    }
    catch (err) {
        displayToastError(ctx, buildErrorMessage('Tracker cleanup failed', (0, utils_1.concreteError)(err)));
    }
    finally {
        (0, ui_1.toggleButtonsBusy)(false);
        frontend_1.swipeScrubberState.busy = false;
    }
}
//---- END UI Handlers
function displayToastError(ctx, err) {
    const errRequest = {
        op: txt_const_1.EVENTS.TOASTERROR,
        args: {
            errorMsg: err.data.errorMsg,
            debugMsg: err.data.debugMsg,
            debugObj: err.data.debugObj
        }
    };
    (0, debugging_1.debug)("ERROR", (err.data.debugMsg ? err.data.debugMsg : "") + "\n", (err.data.debugObj ? err.data.debugObj : null));
    eventToBackend(ctx, errRequest);
}
function displayToastInfo(ctx, outMsg = "No Message Specified") {
    const request = {
        op: txt_const_1.OPERATIONS.TOASTINFO,
        args: {
            outputMsg: outMsg
        }
    };
    eventToBackend(ctx, request);
}
async function getEligibleMessages(ctx) {
    const msgs_request = { op: "get_eligible_msgs", args: {} };
    const active_chat = ctx.getActiveChat();
    if (!active_chat?.chatId) {
        return [];
    }
    msgs_request.args.chat_id = active_chat?.chatId;
    return await toBackendPromise(ctx, msgs_request);
}
async function keepSwipeBtnAct(ctx, chat_id, msg_id) {
    const keep_request = {
        op: txt_const_1.OPERATIONS.KEEP1,
        args: {
            msg_id: msg_id,
            chat_id: chat_id
        }
    };
    await toBackendPromise(ctx, keep_request);
}
async function hasPerms(ctx) {
    const permResp = await toBackendPromise(ctx, {
        op: txt_const_1.OPERATIONS.PERMCHECK
    });
    if (!permResp.data?.passed) {
        displayToastError(ctx, buildErrorMessage("Missing Required Permissions: [" + permResp.data.missing.join(", ") + "]"));
    }
    return permResp.data.passed;
}
async function commitSettings(ctx, patch) {
    try {
        const settingSaveReq = {
            op: txt_const_1.OPERATIONS.SETTING_CHANGED,
            args: {
                changes: patch.changed
            }
        };
        await toBackendPromise(ctx, settingSaveReq);
        (0, ui_1.applyUISettings)(ctx);
    }
    catch (err) {
        const errMsg = (0, utils_1.concreteError)(err);
        displayToastError(ctx, buildErrorMessage("Failed to commit settings", errMsg));
        console.error(errMsg);
    }
}
async function readSettings(ctx) {
    try {
        (0, debugging_1.debug)("SETTINGS LOAD", "Attempting to load user settings", frontend_1.swipeScrubberState);
        const readSettingsReq = {
            op: txt_const_1.OPERATIONS.GET_SETTINGS,
        };
        const response = await toBackendPromise(ctx, readSettingsReq);
        const loaded = (response.success && response.data?.settings)
            ? response.data.settings
            : types_1.defaultSettings;
        Object.assign(frontend_1.userSettings, loaded);
        (0, debugging_1.debug)("SETTINGS LOAD", "User Settings Loaded", { userSettings: frontend_1.userSettings, swipeScrubberState: frontend_1.swipeScrubberState });
        frontend_1.swipeScrubberState.userSettingsLoaded = true;
        await (0, settings_1.updateSettingsPanel)(ctx);
    }
    catch (err) {
        const errMsg = (0, utils_1.concreteError)(err);
        displayToastError(ctx, buildErrorMessage("Error while read settings. Resetting to Default Values.", errMsg));
        Object.assign(frontend_1.userSettings, types_1.defaultSettings);
        console.error(errMsg);
    }
}
function toBackendPromise(ctx, payload, timeout_ms = 5000) {
    if (!payload || payload.op.trim().length === 0) {
        displayToastError(ctx, buildErrorMessage("Missing or Invalid Operation in request", payload));
    }
    return new Promise((resolve, reject) => {
        const request_id = ctx.uuid.v4();
        payload.request_id = request_id;
        (0, debugging_1.logHandoffs)("FRONTEND RAW OUTBOUND", "", {
            op: payload?.op,
            request_id: payload?.request_id,
            full: { ...payload }
        });
        if (payload.op === txt_const_1.OPERATIONS.PERMCHECK) {
            console.log("PERMCHECK BUG", "Sending Permissions Check", payload);
            console.trace();
        }
        const timer = setTimeout(() => {
            (0, debugging_1.logHandoffs)("TIMEOUT", request_id, {
                op: payload?.op,
                payload: { ...payload },
                request_id,
                pendingBeforeResolve: { ...frontend_1.pendingRequests }
            });
            (0, debugging_1.debug)("TIMEOUT", `${payload.op} timed out`, payload);
            delete frontend_1.pendingRequests[request_id];
            reject(new Error(`Backend request ${request_id} for '${payload.op}' timed out after ${timeout_ms}ms`));
        }, timeout_ms);
        frontend_1.pendingRequests[request_id] = {
            resolve: (value) => {
                (0, debugging_1.logHandoffs)("RESOLVED", "request_id", {
                    op: payload?.op,
                    payload: { ...payload },
                    request_id,
                    pendingBeforeResolve: { ...frontend_1.pendingRequests }
                });
                clearTimeout(timer);
                delete frontend_1.pendingRequests[request_id];
                resolve(value);
            },
            reject: (err) => {
                (0, debugging_1.logHandoffs)("[REJECTED]", request_id, {
                    op: payload?.op,
                    payload: { ...payload },
                    request_id,
                    pendingBeforeResolve: { ...frontend_1.pendingRequests }
                });
                clearTimeout(timer);
                delete frontend_1.pendingRequests[request_id];
                reject(err);
            }
        };
        ctx.sendToBackend(payload);
    });
}
//Fire-and-forget, no return expected
function eventToBackend(ctx, payload) {
    if (!payload || payload.op.trim().length === 0) {
        displayToastError(ctx, buildErrorMessage("Missing or Invalid Operation in request", payload));
    }
    (0, debugging_1.logHandoffs)("FRONTEND FIRE-AND-FORGET RAW OUTBOUND", "", {
        op: payload?.op,
        request_id: payload?.request_id,
        full: { ...payload }
    });
    ctx.sendToBackend(payload);
}

},
"src/frontend/ui.ts": function(module, exports, __require){
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.injectMsgActionBar = injectMsgActionBar;
exports.injectAllActionBars = injectAllActionBars;
exports.removeAllButtons = removeAllButtons;
exports.toggleButtonsBusy = toggleButtonsBusy;
exports.makeToggleSwitch = makeToggleSwitch;
exports.makeLabelledTextbox = makeLabelledTextbox;
exports.makeUISettingsDirty = makeUISettingsDirty;
exports.applyUISettings = applyUISettings;
exports.injectScrubAllMenu = injectScrubAllMenu;
exports.injectScrubReasoningMenu = injectScrubReasoningMenu;
const icons_1 = __require("src/frontend/icons.ts");
const dom_diving_1 = __require("src/frontend/dom_diving.ts");
const dom_diving_2 = __require("src/frontend/dom_diving.ts");
const txt = __importStar(__require("src/txt_const.ts"));
const handoffs_1 = __require("src/frontend/handoffs.ts");
const frontend_1 = __require("src/frontend.ts");
let uiUpdateTimer;
function injectMsgActionBar(ctx, messageBlock, msgId) {
    if ((0, dom_diving_1.getTotalSwipes)(messageBlock) < 2) {
        return;
    }
    const msgABar = (0, dom_diving_1.getActionBar)(messageBlock);
    if (!msgABar) {
        return;
    }
    //Make sure we don't double button
    if (msgABar.querySelector('[data-swipescrubber-btn]')) {
        return;
    }
    //Only add the button if the message has more than 1 swipe - have to domdive for this
    addKeepSwipeBtn(ctx, msgABar, msgId);
}
function addKeepSwipeBtn(ctx, actBar, msgId) {
    //Build the button (finally!)
    const chatId = ctx.getActiveChat().chatId;
    if (!chatId) {
        return;
    }
    const keepBtn = document.createElement('button');
    keepBtn.type = 'button';
    keepBtn.setAttribute('data-swipescrubber-btn', msgId);
    keepBtn.setAttribute('data-swipescrubber-chatid', chatId);
    keepBtn.setAttribute('data-swipescrubber-msgid', msgId);
    keepBtn.setAttribute('aria-label', txt.KEEP_LABEL);
    keepBtn.setAttribute('data-component', "keepswipe-btn");
    keepBtn.setAttribute('data-state', 'ready');
    keepBtn.className = "data-swipescrubber-btn";
    keepBtn.title = txt.KEEP_LABEL;
    const keepIcon = document.createElement('span');
    keepIcon.className = "swipescrubber-btn-icon swipescrubber-btn-icon-ready";
    keepIcon.innerHTML = icons_1.KEEP_ICON_SVG;
    keepIcon.setAttribute('aria-hidden', "true");
    const busyIcon = document.createElement('span');
    busyIcon.className = "swipescrubber-btn-icon swipescrubber-btn-icon-busy";
    busyIcon.innerHTML = icons_1.BUSY_ICON_SVG;
    busyIcon.setAttribute('aria-hidden', "true");
    keepBtn.appendChild(keepIcon);
    keepBtn.appendChild(busyIcon);
    keepBtn.addEventListener('click', (e) => {
        const target = e.currentTarget;
        return (0, handoffs_1.scrubOneAction)(ctx, target);
    });
    actBar.appendChild(keepBtn);
}
async function injectAllActionBars(ctx) {
    const eligibleMessages = await (0, handoffs_1.getEligibleMessages)(ctx);
    if (!Array.isArray(eligibleMessages)) {
        (0, handoffs_1.displayToastError)(ctx, (0, handoffs_1.buildErrorMessage)("Something went really wrong - returned messages invalid, but not caught", eligibleMessages));
    }
    const msgList = (0, dom_diving_2.getMessageList)();
    if (!msgList) {
        (0, handoffs_1.displayToastError)(ctx, (0, handoffs_1.buildErrorMessage)("Failed to find MessageList element"));
        return;
    }
    for (const msgId of eligibleMessages) {
        //let chatId = getChatId
        let msg = (0, dom_diving_2.getMessageById)(ctx, msgList, msgId);
        if (!msg) {
            continue;
        }
        injectMsgActionBar(ctx, msg, msgId);
    }
    (0, frontend_1.updateObserver)(ctx);
}
function removeAllButtons(ctx) {
    const msgList = (0, dom_diving_2.getMessageList)();
    if (msgList) {
        const buttons = msgList.querySelectorAll('button[class*="data-swipescrubber-btn"]');
        for (const button of buttons) {
            button.remove();
        }
    }
}
function toggleButtonsBusy(busy = true) {
    const sendBtns = document.documentElement.querySelectorAll('button[class*="_sendBtn_"]');
    document.documentElement.style.setProperty("--swipescrubber-busy", busy ? "1" : "0");
    sendBtns.forEach(sendBtn => {
        if (sendBtn instanceof HTMLButtonElement && sendBtn.disabled !== busy) {
            sendBtn.disabled = busy;
            sendBtn.style.opacity = busy ? "0.5" : "1";
        }
    });
}
//Settings
function makeToggleSwitch(ctx, optionsObj, key, id, classes, label, tooltip, toggleCallback) {
    //Make sure that "classes" doesn't contain "--scrubber-on" - no forcing toggles, by setting value only
    classes = classes.filter(c => c !== "--scrubber-on");
    const switchRow = document.createElement("div");
    switchRow.className = "swipescrubber-settings-row " + classes.join(" ");
    const lbl = document.createElement("label");
    lbl.textContent = label;
    lbl.title = tooltip;
    lbl.className = "swipesrubber-settings-row-label";
    lbl.setAttribute("for", id);
    const toggleBtn = document.createElement("div");
    toggleBtn.id = id;
    toggleBtn.className = "swipescrubber-toggle";
    if (optionsObj[key]) {
        toggleBtn.classList.add("--scrubber-on");
    }
    switchRow.appendChild(toggleBtn);
    switchRow.appendChild(lbl);
    toggleBtn.addEventListener('click', (ev) => {
        return toggleCallback(ctx, ev);
    });
    return switchRow;
}
function makeLabelledTextbox(ctx, optionsObj, key, id, rowClasses, boxClasses, label, tooltip, isNumberBox, toggleCallback) {
    const switchRow = document.createElement("div");
    switchRow.className = "swipescrubber-input-row " + rowClasses.join(" ");
    const lbl = document.createElement("label");
    lbl.textContent = label;
    lbl.title = tooltip;
    lbl.className = "swipesrubber-settings-row-label";
    lbl.setAttribute("for", id);
    switchRow.appendChild(lbl);
    const textBox = document.createElement("input");
    textBox.id = id;
    textBox.className = "swipescrubber-textbox " + boxClasses.join(" ");
    if (isNumberBox) {
        textBox.type = "number";
    }
    textBox.value = (optionsObj[key] ? optionsObj[key] : "").toString();
    textBox.addEventListener("input", (ev) => {
        return toggleCallback(ctx, ev);
    });
    switchRow.appendChild(textBox);
    return switchRow;
}
function makeUISettingsDirty(ctx) {
    clearTimeout(uiUpdateTimer);
    uiUpdateTimer = window.setTimeout(() => {
        applyUISettings(ctx); // your expensive UI refresh
    }, 150); // 100–200ms feels perfect
}
function applyUISettings(ctx) {
    if (!frontend_1.userSettings.enable_scrubAll) {
        const fn = frontend_1.cleanups.get("scrub_all");
        if (fn) {
            fn();
            frontend_1.cleanups.delete("scrub_all");
        }
    }
    else {
        if (!frontend_1.cleanups.has("scrub_all")) { //Use existence of cleanup function to identify double-injection
            const inject = injectScrubAllMenu(ctx);
            const scrub_unsub = inject.unsub;
            const scrub_handle = inject.handle;
            frontend_1.cleanups.set("scrub_all", () => {
                scrub_unsub();
                scrub_handle.destroy();
            });
        }
    }
    if (!frontend_1.userSettings.enable_reasonScrub) {
        const fn = frontend_1.cleanups.get("scrub_reasoning");
        if (fn) {
            fn();
            frontend_1.cleanups.delete("scrub_reasoning");
        }
    }
    else {
        if (!frontend_1.cleanups.has("scrub_reasoning")) { //Use existence of cleanup function to identify double-injection
            const reason_inject = injectScrubReasoningMenu(ctx);
            const reason_unsub = reason_inject.unsub;
            const reason_handle = reason_inject.handle;
            frontend_1.cleanups.set("scrub_reasoning", () => {
                reason_unsub();
                reason_handle.destroy();
            });
        }
    }
    for (const row of document.querySelectorAll(".swipescrubber-settings-autodelay-child")) {
        row.classList.toggle("hidden-child", !frontend_1.userSettings.enable_autoScrub);
    }
    for (const row of document.querySelectorAll('.swipescrubber-settings-tracker-child')) {
        row.classList.toggle('hidden-child', !frontend_1.userSettings.tracker_cleanup_enabled);
    }
    for (const id of ['swipescrubber-trackerPreview', 'swipescrubber-trackerClean']) {
        const button = document.getElementById(id);
        if (button)
            button.disabled = !frontend_1.userSettings.tracker_cleanup_enabled;
    }
    for (const row of document.querySelectorAll(".swipescrubber-setting-debug-child")) {
        row.classList.toggle("hidden-child", !frontend_1.userSettings.debug_mode);
    }
}
function injectScrubAllMenu(ctx) {
    const handle = ctx.ui.registerInputBarAction({
        id: 'scrub_all',
        iconSvg: icons_1.SCRUB_ICON_SVG,
        label: txt.SCRUB_LABEL,
        enabled: frontend_1.userSettings.enable_scrubAll,
    });
    const unsub = handle.onClick(async () => {
        await (0, handoffs_1.scrubAllAction)(ctx);
    });
    return { handle: handle, unsub: unsub };
}
function injectScrubReasoningMenu(ctx) {
    const handle = ctx.ui.registerInputBarAction({
        id: 'scrub_reasoning_all',
        iconSvg: icons_1.SCRUB_ICON_SVG,
        label: txt.SCRUB_REASONING_LABEL,
        enabled: frontend_1.userSettings.enable_reasonScrub,
    });
    const unsub = handle.onClick(async () => {
        await (0, handoffs_1.scrubReasoningAction)(ctx);
    });
    return { handle: handle, unsub: unsub };
}

},
"src/frontend/icons.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BUSY_ICON_SVG = exports.SCRUB_ICON_SVG = exports.KEEP_ICON_SVG = void 0;
exports.KEEP_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-tabler icons-tabler-outline icon-tabler-message-pin"><path stroke="none" d="M0 0h24v24H0z" fill="none" /><path d="M8 9h8" /><path d="M8 13h6" /><path d="M12.007 18.596l-4.007 2.404v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v4.5" /><path d="M21.121 20.121a3 3 0 1 0 -4.242 0c.418 .419 1.125 1.045 2.121 1.879c1.051 -.89 1.759 -1.516 2.121 -1.879" /><path d="M19 18v.01" /></svg>`;
exports.SCRUB_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-brush-cleaning-icon lucide-brush-cleaning"><path d="m16 22-1-4"/><path d="M19 14a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2h-3a1 1 0 0 1-1-1V4a2 2 0 0 0-4 0v5a1 1 0 0 1-1 1H6a2 2 0 0 0-2 2v1a1 1 0 0 0 1 1"/><path d="M19 14H5l-1.973 6.767A1 1 0 0 0 4 22h16a1 1 0 0 0 .973-1.233z"/><path d="m8 22 1-4"/></svg>`;
exports.BUSY_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-stop-circle"><circle cx="12" cy="12" r="10"></circle><rect x="9" y="9" width="6" height="6"></rect></svg>`;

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
"src/frontend/debugging.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.featureFlags = void 0;
exports.debug = debug;
exports.warn = warn;
exports.logHandoffs = logHandoffs;
const frontend_1 = __require("src/frontend.ts");
const OVERRIDE = false;
exports.featureFlags = {
    reasoningCleaning: true, // API-blocked
    autoScrub: true
};
function debug(label, msg, debugObj) {
    if (!((frontend_1.userSettings.debug_mode && frontend_1.swipeScrubberState.userSettingsLoaded) || OVERRIDE)) {
        return;
    }
    const lbl = "[SWIPESCRUBBER - " + label + "] ";
    console.debug(lbl, msg, JSON.stringify(debugObj));
    console.trace();
}
function warn(label, msg, debugObj) {
    const lbl = "[SWIPESCRUBBER - " + label + "] ";
    console.warn(lbl, msg, JSON.stringify(debugObj));
}
function logHandoffs(label, msg, debugObj) {
    if (!(frontend_1.userSettings.debug_mode && frontend_1.userSettings.debug_handoffs && frontend_1.swipeScrubberState.userSettingsLoaded)) {
        return;
    }
    const lbl = "[SWIPESCRUBBER - HANDOFF: " + label + "] ";
    console.debug(lbl, msg, JSON.stringify(debugObj));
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
"src/frontend/settings.ts": function(module, exports, __require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateSettingsPanel = updateSettingsPanel;
exports.createSettingsPane = createSettingsPane;
exports.receiveSettings = receiveSettings;
exports.buildSettingsDom = buildSettingsDom;
const ui_1 = __require("src/frontend/ui.ts");
const frontend_1 = __require("src/frontend.ts");
const handoffs_1 = __require("src/frontend/handoffs.ts");
const txt_const_1 = __require("src/txt_const.ts");
const permissions_1 = __require("src/permissions.ts");
const debugging_1 = __require("src/frontend/debugging.ts");
const utils_1 = __require("src/shared/utils.ts");
let saveTimer;
let mountPoint;
const settings_update = {
    changed: {}
};
async function updateSettingsPanel(ctx) {
    const mp = await (async () => {
        const deadline = Date.now() + 2000; // 2 second max wait
        while (!mountPoint) {
            if (Date.now() > deadline) {
                (0, debugging_1.warn)('UI', 'WARNING: Settings UI update called before settings panel was initialized. Timed out');
                return null;
            }
            await new Promise(r => setTimeout(r, 50)); // 50ms between checks
        }
        return mountPoint;
    })();
    if (!mp) {
        return;
    }
    const enableScrubAll = mp.querySelector("#swipescrubber-enableScrubAll");
    const enableScrubReason = mp.querySelector("#swipescrubber-enableReasonScrub");
    const enableAutoScrub = mp.querySelector("#swipescrubber-enableAutoScrub");
    const delayBox = mp.querySelector("#swipescrubber-autoScrubDelay");
    const bufferBox = mp.querySelector("#swipescrubber-autoScrubBuffer");
    const autoscrubQuiet = mp.querySelector("#swipescrubber-toggleAutoQuiet");
    const autoscrubThink = mp.querySelector("#swipescrubber-toggleAutoThink");
    const autoscrubRows = mp.querySelectorAll(".swipescrubber-settings-autodelay-child");
    const trackerEnabled = mp.querySelector('#swipescrubber-trackerEnabled');
    const trackerAuto = mp.querySelector('#swipescrubber-trackerAuto');
    const trackerRetain = mp.querySelector('#swipescrubber-trackerRetain');
    const trackerChildren = mp.querySelectorAll('.swipescrubber-settings-tracker-child');
    trackerEnabled?.classList.toggle('--scrubber-on', frontend_1.userSettings.tracker_cleanup_enabled);
    trackerAuto?.classList.toggle('--scrubber-on', frontend_1.userSettings.tracker_cleanup_auto);
    if (trackerRetain)
        trackerRetain.value = String(frontend_1.userSettings.tracker_cleanup_retain);
    trackerChildren.forEach(child => child.classList.toggle('hidden-child', !frontend_1.userSettings.tracker_cleanup_enabled));
    const previewBtn = mp.querySelector('#swipescrubber-trackerPreview');
    const cleanBtn = mp.querySelector('#swipescrubber-trackerClean');
    if (previewBtn)
        previewBtn.disabled = !frontend_1.userSettings.tracker_cleanup_enabled;
    if (cleanBtn)
        cleanBtn.disabled = !frontend_1.userSettings.tracker_cleanup_enabled;
    const enableDebug = mp.querySelector("#swipescrubber-toggleDebugMode");
    const debugChildren = mp.querySelectorAll(".swipescrubber-setting-debug-child");
    const enableHandoffs = mp.querySelector("#swipescrubber-toggleDebugHandoffs");
    if (enableScrubAll) {
        if (frontend_1.userSettings.enable_scrubAll) {
            enableScrubAll.classList.add("--scrubber-on");
        }
        else {
            enableScrubAll.classList.remove("--scrubber-on");
        }
    }
    if (enableScrubReason) {
        if (frontend_1.userSettings.enable_reasonScrub) {
            enableScrubReason.classList.add("--scrubber-on");
        }
        else {
            enableScrubReason.classList.remove("--scrubber-on");
        }
    }
    if (enableAutoScrub) {
        if (frontend_1.userSettings.enable_autoScrub) {
            enableAutoScrub.classList.add("--scrubber-on");
            if (autoscrubRows) {
                autoscrubRows.forEach((row) => {
                    row.classList.remove("hidden-child");
                });
            }
        }
        else {
            enableAutoScrub.classList.remove("--scrubber-on");
            if (autoscrubRows) {
                autoscrubRows.forEach((row) => {
                    row.classList.add("hidden-child");
                });
            }
        }
    }
    if (autoscrubQuiet) {
        if (frontend_1.userSettings.autoscrub_quiet) {
            autoscrubQuiet.classList.add("--scrubber-on");
        }
        else {
            autoscrubQuiet.classList.remove("--scrubber-on");
        }
    }
    if (autoscrubThink) {
        if (frontend_1.userSettings.autoscrub_reason) {
            autoscrubThink.classList.add("--scrubber-on");
        }
        else {
            autoscrubThink.classList.remove("--scrubber-on");
        }
    }
    if (delayBox) {
        delayBox.value = frontend_1.userSettings.autoscrub_delay.toString();
    }
    if (bufferBox) {
        bufferBox.value = frontend_1.userSettings.autoscrub_buffer.toString();
    }
    if (enableDebug) {
        if (frontend_1.userSettings.debug_mode) {
            enableDebug.classList.add("--scrubber-on");
        }
        else {
            enableDebug.classList.remove("--scrubber-on");
        }
        if (debugChildren) {
            switch (frontend_1.userSettings.debug_mode) {
                case true:
                    debugChildren.forEach((row) => { row.classList.remove("hidden-child"); });
                    break;
                case false:
                    debugChildren.forEach((row) => { row.classList.add("hidden-child"); });
            }
        }
    }
    if (enableHandoffs) {
        if (frontend_1.userSettings.debug_handoffs) {
            enableHandoffs.classList.add("--scrubber-on");
        }
        else {
            enableHandoffs.classList.remove("--scrubber-on");
        }
    }
}
function scheduleSettingsSave(ctx) {
    (0, debugging_1.debug)("SETTINGS UI", "Debouncing settings update", settings_update);
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(async () => {
        await (0, handoffs_1.commitSettings)(ctx, settings_update);
    }, 500); // 300–800ms is typical
}
function createSettingsPane(ctx) {
    mountPoint = ctx.ui.mount("settings_extensions");
    mountPoint.appendChild(buildSettingsDom(ctx));
}
function receiveSettings(ctx, payload) {
    if (!payload.data?.settings) {
        (0, handoffs_1.displayToastError)(ctx, (0, handoffs_1.buildErrorMessage)(`Missing settings from backend '${payload.type}' payload`, payload));
        return;
    }
    Object.assign(frontend_1.userSettings, payload.data.settings);
    (0, debugging_1.debug)("FRONTEND SETTINGS", "Received settings from backend", frontend_1.userSettings);
    void updateSettingsPanel(ctx);
    void (0, ui_1.applyUISettings)(ctx);
}
function toggleSwitchSettingAction(ctx, target, obj, key) {
    const state = !(obj[key]);
    if (state) {
        target.classList.add("--scrubber-on");
    }
    else {
        target.classList.remove("--scrubber-on");
    }
    settings_update.changed[key.toString()] = state;
    //(obj as Record<K,boolean>)[key] = state;
}
function buildSettingsDom(ctx) {
    const root = document.createElement("div");
    root.className = "swipescrubber-settings";
    const header = document.createElement("div");
    header.className = "swipescrubber-settings-header";
    const title = document.createElement(("h2"));
    title.textContent = "Swipe Scrubber";
    header.appendChild(title);
    root.appendChild(header);
    const settings_switches = document.createElement("div");
    settings_switches.className = "swipescrubber-settings-panel";
    root.appendChild(settings_switches);
    const scrubAllToggle = (0, ui_1.makeToggleSwitch)(ctx, frontend_1.userSettings, "enable_scrubAll", "swipescrubber-enableScrubAll", ["swipescrubber-setting-toggle"], 'Enable "Scrub All"', 'Add the "Scrub All" function to the "Extras" menu', (ctx, e) => {
        const targ = e.currentTarget;
        if (!targ) {
            return;
        }
        toggleSwitchSettingAction(ctx, targ, frontend_1.userSettings, "enable_scrubAll");
        (0, ui_1.makeUISettingsDirty)(ctx);
        scheduleSettingsSave(ctx);
    });
    settings_switches.appendChild(scrubAllToggle);
    if (debugging_1.featureFlags.reasoningCleaning) {
        const scrubReasonToggle = (0, ui_1.makeToggleSwitch)(ctx, frontend_1.userSettings, "enable_reasonScrub", "swipescrubber-enableReasonScrub", ["swipescrubber-setting-toggle", "--scrubber-on"], 'Enable "Scrub Reasoning"', 'Add the "Scrub Reasoning" function to the "Extras" menu', (ctx, e) => {
            const targ = e.currentTarget;
            if (!targ) {
                return;
            }
            /*
            if (!semver_gte(swipeScrubberState.version.frontend, "1.0.6")){
                displayToastInfo(ctx, `Think-block scrubbing requires Lumiverse v1.0.6 or later (or staging built after 2026-06-28)
Current Version: ${swipeScrubberState.version.frontend}`);
                userSettings.enable_reasonScrub = true; //To turn it off when the toggle triggers.
            }
             */
            toggleSwitchSettingAction(ctx, targ, frontend_1.userSettings, "enable_reasonScrub");
            (0, ui_1.makeUISettingsDirty)(ctx);
            scheduleSettingsSave(ctx);
        });
        settings_switches.appendChild(scrubReasonToggle);
    }
    const autoscrubToggle = (0, ui_1.makeToggleSwitch)(ctx, frontend_1.userSettings, "enable_autoScrub", "swipescrubber-enableAutoScrub", ["swipescrubber-setting-toggle"], `Enable "Auto-Scrubbing"`, '', async (ctx, e) => {
        try {
            const targ = e.currentTarget;
            if (!targ) {
                return;
            }
            const genperm = await (0, handoffs_1.toBackendPromise)(ctx, { op: txt_const_1.OPERATIONS.HAS_GENPERM });
            if (!genperm.data?.passed) {
                //userSettings.enable_autoScrub = true; //Set it to true so the next command turns it off
                //toggleSwitchSettingAction(ctx, targ, userSettings, "enable_autoScrub");
                (0, handoffs_1.displayToastError)(ctx, (0, handoffs_1.buildErrorMessage)(`Optional Permission '${permissions_1.EXT_PERMS.GENERATION}' is required but not granted`));
                return;
            }
            toggleSwitchSettingAction(ctx, targ, frontend_1.userSettings, "enable_autoScrub");
            (0, ui_1.makeUISettingsDirty)(ctx);
            scheduleSettingsSave(ctx);
        }
        catch (err) {
            const errMsg = (0, utils_1.concreteError)(err);
            (0, handoffs_1.displayToastError)(ctx, (0, handoffs_1.buildErrorMessage)(`Unexpected Exception in autoscrub toggle handler`, errMsg));
        }
    });
    settings_switches.appendChild(autoscrubToggle);
    const autoscrubChildClasses = ["swipescrubber-settings-row", "swipescrubber-settings-autodelay-child"];
    if (!frontend_1.userSettings.enable_autoScrub) {
        autoscrubChildClasses.push("hidden-child");
    }
    const delayTextClasses = ["swipescrubber-textbox", "swipescrubber-settings-numberBox"];
    const autoDelayTB = (0, ui_1.makeLabelledTextbox)(ctx, frontend_1.userSettings, "autoscrub_delay", "swipescrubber-autoScrubDelay", autoscrubChildClasses, delayTextClasses, "➧➧➧ Auto-Scrub Delay (# Msgs)", "Run Auto-Scrub every N messages (1-20, default 5)", true, (ctx, ev) => {
        const el = ev.target;
        const val = Number(el.value);
        if (val < 1 || val > 20) {
            el.value = "5";
            return (0, handoffs_1.displayToastError)(ctx, (0, handoffs_1.buildErrorMessage)("Auto-Scrub Delay must be > 1"));
        }
        clearTimeout(el._debounceTimer);
        settings_update.changed['autoscrub_delay'] = val;
        el._debounceTimer = setTimeout(() => {
            frontend_1.userSettings.autoscrub_delay = Number(el.value);
        }, 200);
        scheduleSettingsSave(ctx);
    });
    settings_switches.appendChild(autoDelayTB);
    const autoBufferTB = (0, ui_1.makeLabelledTextbox)(ctx, frontend_1.userSettings, "autoscrub_buffer", "swipescrubber-autoScrubBuffer", autoscrubChildClasses, delayTextClasses, "➧➧➧ Auto-Scrub Buffer (# Msgs)", "Skip the last N messages when auto-scrubbing (0-10, default 3)", true, (ctx, ev) => {
        const el = ev.target;
        const val = Number(el.value);
        if (val < 0 || val > 10) {
            el.value = "3";
            return (0, handoffs_1.displayToastError)(ctx, (0, handoffs_1.buildErrorMessage)("Auto-Scrub Buffer must be >= 0"));
        }
        settings_update.changed['autoscrub_buffer'] = val;
        clearTimeout(el._debounceTimer);
        el._debounceTimer = setTimeout(() => {
            frontend_1.userSettings.autoscrub_buffer = Number(el.value);
        }, 200);
        scheduleSettingsSave(ctx);
    });
    settings_switches.appendChild(autoBufferTB);
    const autoQuietToggle = (0, ui_1.makeToggleSwitch)(ctx, frontend_1.userSettings, "autoscrub_quiet", "swipescrubber-toggleAutoQuiet", autoscrubChildClasses, "Quiet Mode", "Suppress Successful Autoscrub toasts (still shows errors/warnings)", (ctx, e) => {
        const targ = e.currentTarget;
        if (!targ) {
            return;
        }
        toggleSwitchSettingAction(ctx, targ, frontend_1.userSettings, "autoscrub_quiet");
        (0, ui_1.makeUISettingsDirty)(ctx);
        scheduleSettingsSave(ctx);
    });
    settings_switches.appendChild(autoQuietToggle);
    const autoThinkToggle = (0, ui_1.makeToggleSwitch)(ctx, frontend_1.userSettings, "autoscrub_reason", "swipescrubber-toggleAutoThink", autoscrubChildClasses, "Include Reason Scrubber", "Autoscrubber also Scrubs 'Think' Blocks", (ctx, e) => {
        const targ = e.currentTarget;
        if (!targ) {
            return;
        }
        /*
        if (!semver_gte(swipeScrubberState.version.frontend, "1.0.6")){
            displayToastInfo(ctx, `Think-block scrubbing requires Lumiverse v1.0.6 or later (or staging built after 2026-06-28)
Current Version: ${swipeScrubberState.version.frontend}`);
            userSettings.autoscrub_reason = true; //To turn it off when the toggle triggers.
        }
         */
        toggleSwitchSettingAction(ctx, targ, frontend_1.userSettings, "autoscrub_reason");
        (0, ui_1.makeUISettingsDirty)(ctx);
        scheduleSettingsSave(ctx);
    });
    settings_switches.appendChild(autoThinkToggle);
    // Historical tracker cleanup is opt-in and independent of swipe auto-scrubbing.
    const trackerHeader = document.createElement('h3');
    trackerHeader.textContent = 'Historical Tracker Cleanup';
    settings_switches.appendChild(trackerHeader);
    const trackerToggle = (0, ui_1.makeToggleSwitch)(ctx, frontend_1.userSettings, 'tracker_cleanup_enabled', 'swipescrubber-trackerEnabled', ['swipescrubber-setting-toggle'], 'Enable SimTracker cleanup', 'Allow manual removal of complete <tracker type="sim"> blocks from older stored assistant messages', (ctx, event) => {
        const target = event.currentTarget;
        toggleSwitchSettingAction(ctx, target, frontend_1.userSettings, 'tracker_cleanup_enabled');
        (0, ui_1.makeUISettingsDirty)(ctx);
        scheduleSettingsSave(ctx);
    });
    settings_switches.appendChild(trackerToggle);
    const trackerClasses = ['swipescrubber-settings-row', 'swipescrubber-settings-tracker-child'];
    if (!frontend_1.userSettings.tracker_cleanup_enabled)
        trackerClasses.push('hidden-child');
    const trackerAutoToggle = (0, ui_1.makeToggleSwitch)(ctx, frontend_1.userSettings, 'tracker_cleanup_auto', 'swipescrubber-trackerAuto', trackerClasses, 'Automatically clean after normal generations', 'Requires Generation permission; runs independently of swipe autoscrubbing', async (ctx, event) => {
        const target = event.currentTarget;
        if (!frontend_1.userSettings.tracker_cleanup_auto) {
            const perm = await (0, handoffs_1.toBackendPromise)(ctx, { op: txt_const_1.OPERATIONS.HAS_GENPERM });
            if (!perm.data?.passed) {
                (0, handoffs_1.displayToastError)(ctx, (0, handoffs_1.buildErrorMessage)(`Optional permission '${permissions_1.EXT_PERMS.GENERATION}' is required for automatic tracker cleanup`));
                return;
            }
        }
        toggleSwitchSettingAction(ctx, target, frontend_1.userSettings, 'tracker_cleanup_auto');
        (0, ui_1.makeUISettingsDirty)(ctx);
        scheduleSettingsSave(ctx);
    });
    settings_switches.appendChild(trackerAutoToggle);
    const trackerRetain = (0, ui_1.makeLabelledTextbox)(ctx, frontend_1.userSettings, 'tracker_cleanup_retain', 'swipescrubber-trackerRetain', trackerClasses, ['swipescrubber-settings-numberBox'], 'Retain latest tracker-bearing messages', 'Keep complete trackers in the most recent 1–15 assistant messages that contain a tracker (default 5)', true, (ctx, event) => {
        const el = event.target;
        const value = Number(el.value);
        if (!Number.isInteger(value) || value < 1 || value > 15)
            return;
        settings_update.changed['tracker_cleanup_retain'] = value;
        scheduleSettingsSave(ctx);
    });
    settings_switches.appendChild(trackerRetain);
    const actionRow = document.createElement('div');
    actionRow.className = 'swipescrubber-settings-tracker-actions swipescrubber-settings-tracker-child';
    if (!frontend_1.userSettings.tracker_cleanup_enabled)
        actionRow.classList.add('hidden-child');
    const previewButton = document.createElement('button');
    previewButton.type = 'button';
    previewButton.id = 'swipescrubber-trackerPreview';
    previewButton.textContent = 'Preview cleanup';
    previewButton.disabled = !frontend_1.userSettings.tracker_cleanup_enabled;
    previewButton.addEventListener('click', () => void (0, handoffs_1.trackerCleanupAction)(ctx, false));
    const cleanButton = document.createElement('button');
    cleanButton.type = 'button';
    cleanButton.id = 'swipescrubber-trackerClean';
    cleanButton.textContent = 'Clean older trackers…';
    cleanButton.disabled = !frontend_1.userSettings.tracker_cleanup_enabled;
    cleanButton.addEventListener('click', () => void (0, handoffs_1.trackerCleanupAction)(ctx, true));
    actionRow.appendChild(previewButton);
    actionRow.appendChild(cleanButton);
    settings_switches.appendChild(actionRow);
    const warning = document.createElement('p');
    warning.className = 'swipescrubber-settings-tracker-child';
    warning.textContent = 'Cleanup permanently edits stored assistant messages and inactive swipes. Export or fork the chat first.';
    if (!frontend_1.userSettings.tracker_cleanup_enabled)
        warning.classList.add('hidden-child');
    settings_switches.appendChild(warning);
    const debugModeToggle = (0, ui_1.makeToggleSwitch)(ctx, frontend_1.userSettings, "debug_mode", "swipescrubber-toggleDebugMode", ["swipescrubber-setting-toggle"], "Enable Debug Logging", "Spams Web Console and Backend Console with SWIPESCRUBBER breadcrumbs", (ctx, e) => {
        const targ = e.currentTarget;
        if (!targ) {
            return;
        }
        toggleSwitchSettingAction(ctx, targ, frontend_1.userSettings, "debug_mode");
        (0, ui_1.makeUISettingsDirty)(ctx);
        scheduleSettingsSave(ctx);
    });
    settings_switches.appendChild(debugModeToggle);
    const debugModeChildClasses = ["swipescrubber-setting-toggle", "swipescrubber-setting-row", "swipescrubber-setting-debug-child"];
    if (!frontend_1.userSettings.debug_mode) {
        debugModeChildClasses.push("hidden-child");
    }
    const handoffLogToggle = (0, ui_1.makeToggleSwitch)(ctx, frontend_1.userSettings, "debug_handoffs", "swipescrubber-toggleDebugHandoffs", debugModeChildClasses, "Enable Handoff Logging", "Spams Web Console and Backend Console with even more; Logs every SWIPESCRUBBER request passed between FE/BE", (ctx, e) => {
        const targ = e.currentTarget;
        if (!targ) {
            return;
        }
        toggleSwitchSettingAction(ctx, targ, frontend_1.userSettings, "debug_handoffs");
        (0, ui_1.makeUISettingsDirty)(ctx);
        scheduleSettingsSave(ctx);
    });
    settings_switches.appendChild(handoffLogToggle);
    return root;
}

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
"src/frontend/css.ts": function(module, exports, __require){
"use strict";
//Add Toolbar button for "Keep Action"
Object.defineProperty(exports, "__esModule", { value: true });
exports.SETTINGS_STYLE = exports.TOGGLESWITCH_STYLE = exports.INJECTOR_STYLE = void 0;
exports.INJECTOR_STYLE = `

.data-swipescrubber-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.data-swipescrubber-btn {
 width: 26px;
  height: 26px;
  padding: 0;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: var(--lumiverse-text-dim, rgba(230, 230, 240, 0.55));
  cursor: pointer;
  display: inline-flex;  
  align-items: center;
  justify-content: center;
  position: relative;  
  background: var(--lumiverse-fill-subtle, rgba(255, 255, 255, 0.08));    
}

:root:not([style*="--swipescrubber-busy: 1"]) 
  .data-swipescrubber-btn:not([style*="--swipescrubber-off: 1"]):hover { 
  background: var(--lumiverse-fill-subtle, rgba(255, 255, 255, 0.15)) !important;
  color: var(--lumiverse-text, inherit) !important;
}

.data-swipescrubber-btn[style*="--swipescrubber-off: 1"],
:root[style*="--swipescrubber-busy: 1"] .data-swipescrubber-btn {  
  opacity: 0.5 !important;
  cursor: not-allowed !important;
  pointer-events: none !important;
}

button[data-swipescrubber-btn] .swipescrubber-btn-icon {
    
}

.data-swipescrubber-btn .swipescrubber-btn-icon {
    background: transparent;  
    position: absolute;
    inset: 0; /* top:0; right:0; bottom:0; left:0 */
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
}


.data-swipescrubber-btn .swipescrubber-btn-icon-ready {        
    opacity: calc(1 - var(--swipescrubber-busy, 0)) !important;
}

.data-swipescrubber-btn .swipescrubber-btn-icon-busy {	    	
    opacity: var(--swipescrubber-busy, 0);
}

`;
//Based on mousepad's "Hone" CSS, used with permission
exports.TOGGLESWITCH_STYLE = `
.swipescrubber-toggle {
  position: relative;
  width: 36px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 10px;
  background: var(--lumiverse-border);
  border: 1px solid var(--lumiverse-border);
  cursor: pointer;
  box-sizing: border-box;
  transition: background var(--lumiverse-transition-fast, 150ms),
              border-color var(--lumiverse-transition-fast, 150ms);
}

.swipescrubber-toggle.--scrubber-on {
  background: var(--lumiverse-primary, #4a90e2);
  border-color: var(--lumiverse-primary, #4a90e2);
}

.swipescrubber-toggle::after {
  content: '';
  position: absolute;
  top: 1px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: white;
  transition: transform var(--lumiverse-transition-fast, 150ms);
}

.swipescrubber-toggle.--scrubber-on::after {
  transform: translateX(16px);
}

.swipescrubber-toggle.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
`;
exports.SETTINGS_STYLE = `
.swipescrubber-settings-tracker-actions { display: flex; gap: 8px; flex-wrap: wrap; margin: 8px 0; }
.swipescrubber-settings-tracker-actions button { padding: 6px 11px; border-radius: 6px; border: 1px solid var(--lumiverse-border, #777); background: var(--lumiverse-fill-subtle, #242424); color: inherit; cursor: pointer; }
.swipescrubber-settings-tracker-actions button:disabled { opacity: .4; cursor: not-allowed; }
.swipescrubber-settings-tracker-child.hidden-child { display: none; }

.swipescrubber-settings-panel {
    display: flex;
    flex-direction: column;    
    max-width: 30%;
}
.swipescrubber-settings-row {
    margin-bottom: 5px;
    display: flex;
    align-items: center;
    justify-content: space-between
}

.swipesrubber-settings-row-label {
    flex-shrink:0;    
    padding: 5px;
}

.swipescrubber-textbox {
    appearance: none;
    -webkit-appearance: none;
    -moz-appearance: none;
    border-radius: var(--lumiverse-radius, 4px);
    border: 1px solid var(--lumiverse-border);
    background: var(--lumiverse-bg, transparent);
    color: var(--lumiverse-text, #222);     
  
    box-sizing: border-box;    

    padding: 4px 6px;
    margin: 0;

    font-size: 13px;
    font-family: inherit;        
        
    outline: none;
    transition: border-color 120ms;
}

.swipescrubber-input:focus {
    border-color: var(--lumiverse-primary, #4a90e2);
}
    
}
.swipescrubber-settings-textBox {    
    
}

.swipescrubber-settings-numberBox {    
    width: fit-content;       
    min-width: 40px;
    max-width: 8ch;
    text-align: right;
}

.removed-from-autodelay-child{
    overflow: hidden;
}

.swipescrubber-settings-autodelay-child {
    height: auto;
    opacity: 1;
    pointer-events: auto;
    transition: height 150ms ease, opacity 120ms ease;
}

.swipescrubber-settings-autodelay-child.hidden-child {        
    height: 0;
    opacity: 0;
    pointer-events: none;    
}

.swipescrubber-setting-debug-child {

}

.swipescrubber-setting-debug-child.hidden-child {        
    height: 0;
    opacity: 0;
    pointer-events: none;    
}

`;

}
};
const __cache=Object.create(null);
function __require(id){ if (__cache[id]) return __cache[id].exports; const fn=__modules[id]; if (!fn) throw Error('Missing module '+id); const module={exports:{}}; __cache[id]=module; fn(module,module.exports,__require); return module.exports;}
return __require("src/frontend.ts");
})();
export const setup = __entry.setup;
export const cleanups = __entry.cleanups;
export const deleteObserver = __entry.deleteObserver;
export const pendingRequests = __entry.pendingRequests;
export const swipeScrubberState = __entry.swipeScrubberState;
export const updateObserver = __entry.updateObserver;
export const userSettings = __entry.userSettings;
