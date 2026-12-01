import {buildErrorResponse, displayToastError} from "./handoffs";
import {SpindleFrontendContext} from "lumiverse-spindle-types";


export interface SwipeData { totalSwipes: number; currentSwipe: number; }

export function getMessageList(): Element | null {
        return document.querySelector('[data-component="MessageList"]');
}

export function getPart(msgEntry: Element): string | null{
    if (!msgEntry) { return null; }
    return msgEntry.getAttribute("data-part");
}

export function partIs(msgEntry: Element, target: string): boolean {
    if (!msgEntry){ return false;}
    return (getPart(msgEntry) === target);
}

export function getActionBar(msgEntry: Element): Element | null {
    if (!msgEntry) {
        return null; }
    //Quick check - only works in bubble mode 
    const bubble = msgEntry.querySelector('[data-component="BubbleActions"]');
    if (bubble) {        
        return bubble;
    } 

    //otherwise, get the parent of the "Delete" button
    const delBtn = msgEntry.querySelector('button[aria-label="Delete"]');
    if (delBtn && delBtn.parentElement) {                        
        return delBtn.parentElement;
    } else {
        return null;
    }
}

export function getKeepButton(actionBar: Element): Element | null {
    if (!actionBar){
        return null;
    }
    const btn = actionBar.querySelector('[data-component="keepswipe-btn"]');
    if (!btn){
        return null;
    } 
    return btn;
}

export function getButtonIcon(button: Element, state: string): Element | null {
    if (!button){
        return null;
    }
    const icon = button.querySelector('.scrubswipe-keep-icon-' + state);
    if (!icon){
        return null;
    }
    return icon;
}

export function getMessageId(msgEntry: Element): string | null {
    if (!msgEntry) { return null; }
    return msgEntry.getAttribute("data-message-id") ?? null;    
}

export function getMessageById(ctx: SpindleFrontendContext,messageList: Element, targetMsgId: string): Element | null {

    if ( !targetMsgId || targetMsgId.trim() === "") {
        return null;
    }
    if (!messageList){
        displayToastError(ctx, buildErrorResponse("","Invalid MessageList element passed to getMessageById"));
        return null;
    }
    const targetMsg = messageList.querySelector('[data-message-id="' + targetMsgId + '"]');
    if (!targetMsg){
        return null; //Keep Quiet - Not finding the message is entirely expected if it's been aged out of the "Latest n"
    }
    return targetMsg;
}

export function getCharVisibleMessages(msgList: Element): Element[] {
    const charMsgs: Element[] = [];

    const messages = msgList.querySelectorAll("[data-message-id]");
    messages.forEach((msg) => {
        if (getMessageId(msg) && partIs(msg, "character")){
            charMsgs.push(msg);
        }
    });

    return charMsgs;
}

export function getTotalSwipes(msg: Element): number {
        const text = msg.querySelector('[data-component="SwipeControls"] [class*="counter"]')
        ?.textContent?.trim();
        if (!text){return 0;}

        //Please don't break me, Prolix
        const match = text.match(/^\s*\d+\s*\/\s*(\d+)\s*$/);
        if (!match) {
            throw new Error(`Invalid swipe counter format: "${text}"`);
        }
        return Number(match[1]);
}