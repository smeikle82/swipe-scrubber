import type { SpindleFrontendContext } from 'lumiverse-spindle-types'
import { KEEP_ICON_SVG, SCRUB_ICON_SVG, BUSY_ICON_SVG } from './icons';
import {getActionBar, getTotalSwipes} from './dom_diving';
import {getMessageList, getMessageById} from './dom_diving';
import * as txt from '../txt_const';
import {
    buildErrorMessage,
    displayToastError,
    getEligibleMessages,
    scrubAllAction,
    scrubOneAction,
    scrubReasoningAction
} from "./handoffs";
import {cleanups, updateObserver, userSettings} from "../frontend";
import {booleanKey, textKey} from "../types";
import {debug} from "./debugging";

let uiUpdateTimer: number | undefined;


export function injectMsgActionBar(ctx:SpindleFrontendContext, messageBlock: Element, msgId: string){
    if (getTotalSwipes(messageBlock) < 2) { return; }
    const msgABar = getActionBar(messageBlock);
    if (!msgABar){ return; }
    //Make sure we don't double button
    if (msgABar.querySelector('[data-swipescrubber-btn]')) { return; }
    //Only add the button if the message has more than 1 swipe - have to domdive for this
    addKeepSwipeBtn(ctx, msgABar, msgId);
}


function addKeepSwipeBtn(ctx: SpindleFrontendContext, actBar: Element, msgId: string){
    //Build the button (finally!)
    const chatId = ctx.getActiveChat().chatId;
    if (!chatId) { return; }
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
    keepIcon.innerHTML = KEEP_ICON_SVG;
    keepIcon.setAttribute('aria-hidden', "true");
    const busyIcon = document.createElement('span');
    busyIcon.className = "swipescrubber-btn-icon swipescrubber-btn-icon-busy";
    busyIcon.innerHTML = BUSY_ICON_SVG;
    busyIcon.setAttribute('aria-hidden', "true");

    keepBtn.appendChild(keepIcon);
    keepBtn.appendChild(busyIcon);

    keepBtn.addEventListener('click', (e)=>{
        const target = e.currentTarget as Element;
        return scrubOneAction(ctx, target);
    });

    actBar.appendChild(keepBtn);
}

export async function injectAllActionBars(ctx: SpindleFrontendContext) {
    const eligibleMessages = await getEligibleMessages(ctx);
    if (!Array.isArray(eligibleMessages)){
        displayToastError(ctx, buildErrorMessage("Something went really wrong - returned messages invalid, but not caught",eligibleMessages));
    }
    const msgList = getMessageList();
    if (!msgList){
        displayToastError(ctx, buildErrorMessage("Failed to find MessageList element"));
        return;
    }
    for (const msgId of eligibleMessages){
        //let chatId = getChatId
        let msg = getMessageById(ctx, msgList, msgId);
        if (!msg){
            continue;
        }
        injectMsgActionBar(ctx, msg, msgId);
    }
    updateObserver(ctx);
}

export function removeAllButtons(ctx:SpindleFrontendContext){
    const msgList = getMessageList();
    if (msgList) {
        const buttons = msgList.querySelectorAll('button[class*="data-swipescrubber-btn"]');
        for (const button of buttons){
            button.remove();
        }
    }
}

export function toggleButtonsBusy(busy: boolean = true) {
    const sendBtns = document.documentElement.querySelectorAll('button[class*="_sendBtn_"]');
    document.documentElement.style.setProperty("--swipescrubber-busy", busy?"1":"0");
    sendBtns.forEach(sendBtn => {
        if (sendBtn instanceof HTMLButtonElement && sendBtn.disabled !== busy){
            sendBtn.disabled = busy;
            sendBtn.style.opacity = busy?"0.5":"1";
        }
    })
}

//Settings

export function makeToggleSwitch<T extends object>(ctx: SpindleFrontendContext,
         optionsObj: T,
         key: booleanKey<T>,
         id:string,
         classes:string[],
         label: string,
         tooltip: string,
         toggleCallback:(ctx:SpindleFrontendContext, e:Event) => void) :Element {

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
    toggleBtn.addEventListener('click', (ev: PointerEvent) => {
        return toggleCallback(ctx, ev);
    });
    return switchRow;
}

export function makeLabelledTextbox<T extends object>(ctx: SpindleFrontendContext,
                                                   optionsObj: T,
                                                   key: textKey<T>,
                                                   id:string,
                                                   rowClasses: string[],
                                                   boxClasses:string[],
                                                   label: string,
                                                   tooltip: string,
                                                   isNumberBox: boolean,
                                                   toggleCallback:(ctx:SpindleFrontendContext, e:Event) => void) :Element {

    const switchRow = document.createElement("div");
    switchRow.className = "swipescrubber-input-row " + rowClasses.join(" ");
    const lbl = document.createElement("label");
    lbl.textContent = label;
    lbl.title = tooltip;
    lbl.className = "swipesrubber-settings-row-label";
    lbl.setAttribute("for", id);
    switchRow.appendChild(lbl);
    const textBox: HTMLInputElement = document.createElement("input") as HTMLInputElement;
    textBox.id = id;
    textBox.className = "swipescrubber-textbox " + boxClasses.join(" ");
    if (isNumberBox){
        textBox.type = "number";
    }
    textBox.value = (optionsObj[key]?optionsObj[key]:"").toString();
    textBox.addEventListener("input", (ev:Event) => {
        return toggleCallback(ctx, ev);
    })
    switchRow.appendChild(textBox);
    return switchRow;
}

export function makeUISettingsDirty(ctx: SpindleFrontendContext) {
    clearTimeout(uiUpdateTimer);

    uiUpdateTimer = window.setTimeout(() => {
        applyUISettings(ctx); // your expensive UI refresh
    }, 150); // 100–200ms feels perfect
}



export function applyUISettings(ctx:SpindleFrontendContext ){
    if (!userSettings.enable_scrubAll){
        const fn = cleanups.get("scrub_all");
        if (fn){
            fn();
            cleanups.delete("scrub_all");
        }
    } else {
        if (!cleanups.has("scrub_all")) { //Use existence of cleanup function to identify double-injection
            const inject = injectScrubAllMenu(ctx);
            const scrub_unsub = inject.unsub;
            const scrub_handle = inject.handle;
            cleanups.set("scrub_all", () => {
                scrub_unsub();
                scrub_handle.destroy();
            });
        }
    }
    if (!userSettings.enable_reasonScrub){
        const fn = cleanups.get("scrub_reasoning");
        if (fn){
            fn();
            cleanups.delete("scrub_reasoning");
        }
    } else {
        if (!cleanups.has("scrub_reasoning")) { //Use existence of cleanup function to identify double-injection
            const reason_inject = injectScrubReasoningMenu(ctx);
            const reason_unsub = reason_inject.unsub;
            const reason_handle = reason_inject.handle;
            cleanups.set("scrub_reasoning", () => {
                reason_unsub();
                reason_handle.destroy();
            });
        }
    }
    for (const row of document.querySelectorAll(".swipescrubber-settings-autodelay-child")) {
        row.classList.toggle("hidden-child", !userSettings.enable_autoScrub);
    }
    for (const row of document.querySelectorAll('.swipescrubber-settings-tracker-child')) {
        row.classList.toggle('hidden-child', !userSettings.tracker_cleanup_enabled);
    }
    for (const id of ['swipescrubber-trackerPreview', 'swipescrubber-trackerClean']) {
        const button = document.getElementById(id) as HTMLButtonElement | null;
        if (button) button.disabled = !userSettings.tracker_cleanup_enabled;
    }
    for (const row of document.querySelectorAll(".swipescrubber-setting-debug-child")) {
        row.classList.toggle("hidden-child", !userSettings.debug_mode);
    }
}

export function injectScrubAllMenu(ctx:SpindleFrontendContext){
    const handle = ctx.ui.registerInputBarAction({
        id: 'scrub_all',
        iconSvg: SCRUB_ICON_SVG,
        label: txt.SCRUB_LABEL,
        enabled: userSettings.enable_scrubAll,
    });
    const unsub = handle.onClick(async() => {
        await scrubAllAction(ctx);
    });
    return {handle: handle, unsub: unsub};
}

export function injectScrubReasoningMenu(ctx:SpindleFrontendContext){
    const handle = ctx.ui.registerInputBarAction({
        id: 'scrub_reasoning_all',
        iconSvg: SCRUB_ICON_SVG,
        label: txt.SCRUB_REASONING_LABEL,
        enabled: userSettings.enable_reasonScrub,
    });
    const unsub = handle.onClick(async() => {
        await scrubReasoningAction(ctx);
    });
    return {handle: handle, unsub: unsub};
}
