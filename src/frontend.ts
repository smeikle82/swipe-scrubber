import type { SpindleFrontendContext } from 'lumiverse-spindle-types'

import {
	getMessageList
} from './frontend/dom_diving';
import {
	buildErrorMessage,
	displayToastError,
	responseHandler,
	eventToBackend
} from "./frontend/handoffs";
import {INJECTOR_STYLE, SETTINGS_STYLE, TOGGLESWITCH_STYLE} from "./frontend/css";
import {
	injectMsgActionBar,
	removeAllButtons
} from "./frontend/ui";

import {defaultSettings, frontToBackPayload, isBackToFrontPayload, swipeScrubberSettings} from "./types";
import {debug, logHandoffs} from "./frontend/debugging";
import {EVENTS, OPERATIONS} from "./txt_const";
import {createSettingsPane} from "./frontend/settings";
import {concreteError, semver_gte} from "./shared/utils";

export const pendingRequests:Record<string, any> = Object.create(null);

export const swipeScrubberState:Record<string, any> = {
	busy: false as boolean,
	autoscrub_delay: 0 as number,
	userSettingsLoaded: false as boolean,
	version: {
		frontend: "0.0.0",
		backend: "0.0.0"
	} as Record<string, string>
};

export const userSettings: swipeScrubberSettings = defaultSettings;


let observer: MutationObserver | null = null;
export const cleanups: Map<string, () => void> = new Map<string, () => void>();


export function deleteObserver(){
	if(observer){
		observer.disconnect();
		observer = null;
	}
}

export function updateObserver(ctx: SpindleFrontendContext) {
	const activeChat = ctx.getActiveChat();

	const msgList = getMessageList();

	if (msgList) {
		observer = observeNewMessages(ctx, msgList);
		return
	} else {
		// Otherwise, wait for it to appear
		const ipsosCustodes = new MutationObserver(() => {
			const msgListYet = getMessageList();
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

function observeNewMessages(ctx: SpindleFrontendContext, msgList: Element) {
	const observer = new MutationObserver(mutations => {
		for (const mutation of mutations) {
			//Swiping doesn't add nodes, but it still has to be observed. data-part changes to "streaming" (or something not "character") during gen
			if (mutation.type === 'attributes' && mutation.attributeName === 'data-part') {
				const node = mutation.target;
				if (node instanceof HTMLElement
					&& node.hasAttribute('data-message-id')
					&& node.getAttribute('data-part') === 'character') {
					const msgId = node.getAttribute('data-message-id');
					if (msgId) injectMsgActionBar(ctx, node, msgId);
				}
				continue; // attribute mutations have no addedNodes, skip the rest of this iteration
			}

			for (const node of mutation.addedNodes) {
				if (!(node instanceof HTMLElement)) continue;

				// Case 1: A single message block was added
				if (node.hasAttribute('data-message-id') && node.getAttribute('data-part') === "character") {
					const msgId = node.getAttribute('data-message-id');
					if (msgId)  { injectMsgActionBar(ctx, node, msgId); }
				}

				// Case 2: The action bar was rerendered
				if (node.className.includes('_actionsWrap_') // Minimal mode
				|| node.getAttribute('data-component') ==="BubbleActions" //Bubble Mode
				){
					// Find the parent message element
					const msg = node.closest('[data-message-id][data-part="character"]');
					if (msg) {
						const msgId = msg.getAttribute('data-message-id');
						if (msgId) injectMsgActionBar(ctx, msg, msgId);
					}
				}

				// Case 3: A container was added that *contains* messages
				node.querySelectorAll?.('[data-message-id][data-part="character"]').forEach(msg => {
					const msgId = msg.getAttribute('data-message-id');
					if (msgId) { injectMsgActionBar(ctx, msg, msgId); }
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

export function setup(ctx: SpindleFrontendContext){
	try {
		ctx.onBackendMessage(async (payload: any) => {
			logHandoffs("BACKEND RAW INBOUND","", {
				type: payload?.type,
				request_id: payload?.request_id,
				full: { ...payload }
			});
			if (isBackToFrontPayload(payload)) {
				return await responseHandler(ctx, payload);
			} else {
				displayToastError(ctx, buildErrorMessage("Invalid or unexpected response from backend.", payload));
				return;
			}
		});
		ctx.ready();

		console.log(`[SWIPESCRUBBER] Setting up Swipe Scrubber (v${ctx.manifest.version})`);
		createSettingsPane(ctx);
		cleanups.set("injector_css", ctx.dom.addStyle(INJECTOR_STYLE));
		cleanups.set("togglebtn_css", ctx.dom.addStyle(TOGGLESWITCH_STYLE));
		cleanups.set("settings_css", ctx.dom.addStyle(SETTINGS_STYLE));

		const chat_id =ctx.getActiveChat().chatId;

		eventToBackend(ctx, {op: EVENTS.CLIENT_STARTUP, args: { chat_id: chat_id?chat_id:undefined}})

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

			for (const cleanup of cleanups.values()){
				if (cleanup){ cleanup(); }
			}
			ctx.dom.cleanup();
			removeAllButtons(ctx);
		};
	} catch (err){
		const errMsg = concreteError(err);
		console.error("Caught Exception in Setup", errMsg);
	}
}


