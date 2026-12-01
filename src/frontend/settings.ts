import type { SpindleFrontendContext } from "lumiverse-spindle-types";
import {
    backToFrontPayload,
    booleanKey,
} from "../types";
import {applyUISettings, makeLabelledTextbox, makeToggleSwitch, makeUISettingsDirty} from "./ui";
import {userSettings} from "../frontend";

import {buildErrorMessage, commitSettings, displayToastError, displayToastInfo, toBackendPromise, trackerCleanupAction} from "./handoffs";
import {OPERATIONS} from "../txt_const";
import {EXT_PERMS} from "../permissions";
import {debug, featureFlags, warn} from "./debugging";
import {concreteError} from "../shared/utils";

let saveTimer: number | undefined;
let mountPoint: Element;
const settings_update = {
    changed: {} as Record<string,any>
};

export async function updateSettingsPanel(ctx:SpindleFrontendContext){
    const mp = await (async (): Promise<Element | null> => {
        const deadline = Date.now() + 2000; // 2 second max wait
        while (!mountPoint) {
            if (Date.now() > deadline) {
                warn('UI','WARNING: Settings UI update called before settings panel was initialized. Timed out');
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
    const delayBox = mp.querySelector("#swipescrubber-autoScrubDelay") as HTMLInputElement;
    const bufferBox = mp.querySelector("#swipescrubber-autoScrubBuffer") as HTMLInputElement;
    const autoscrubQuiet = mp.querySelector("#swipescrubber-toggleAutoQuiet");
    const autoscrubThink = mp.querySelector("#swipescrubber-toggleAutoThink");
    const autoscrubRows = mp.querySelectorAll(".swipescrubber-settings-autodelay-child");
    const trackerEnabled = mp.querySelector('#swipescrubber-trackerEnabled');
    const trackerAuto = mp.querySelector('#swipescrubber-trackerAuto');
    const trackerRetain = mp.querySelector('#swipescrubber-trackerRetain') as HTMLInputElement | null;
    const trackerChildren = mp.querySelectorAll('.swipescrubber-settings-tracker-child');
    trackerEnabled?.classList.toggle('--scrubber-on', userSettings.tracker_cleanup_enabled);
    trackerAuto?.classList.toggle('--scrubber-on', userSettings.tracker_cleanup_auto);
    if (trackerRetain) trackerRetain.value = String(userSettings.tracker_cleanup_retain);
    trackerChildren.forEach(child => child.classList.toggle('hidden-child', !userSettings.tracker_cleanup_enabled));
    const previewBtn = mp.querySelector('#swipescrubber-trackerPreview') as HTMLButtonElement | null;
    const cleanBtn = mp.querySelector('#swipescrubber-trackerClean') as HTMLButtonElement | null;
    if (previewBtn) previewBtn.disabled = !userSettings.tracker_cleanup_enabled;
    if (cleanBtn) cleanBtn.disabled = !userSettings.tracker_cleanup_enabled;
    const enableDebug = mp.querySelector("#swipescrubber-toggleDebugMode");
    const debugChildren = mp.querySelectorAll(".swipescrubber-setting-debug-child");
    const enableHandoffs = mp.querySelector("#swipescrubber-toggleDebugHandoffs");

    if (enableScrubAll){
        if (userSettings.enable_scrubAll) {
            enableScrubAll.classList.add("--scrubber-on");
        } else {
            enableScrubAll.classList.remove("--scrubber-on");
        }
    }

    if (enableScrubReason){
        if (userSettings.enable_reasonScrub){
            enableScrubReason.classList.add("--scrubber-on");
        } else {
            enableScrubReason.classList.remove("--scrubber-on");
        }
    }
    if (enableAutoScrub){
        if (userSettings.enable_autoScrub) {
            enableAutoScrub.classList.add("--scrubber-on");
            if (autoscrubRows) {
                autoscrubRows.forEach((row) => {
                    row.classList.remove("hidden-child");
                })
            }
        } else {
            enableAutoScrub.classList.remove("--scrubber-on");
            if (autoscrubRows) {
                autoscrubRows.forEach((row) => {
                    row.classList.add("hidden-child");
                })
            }
        }
    }
    if (autoscrubQuiet){
        if (userSettings.autoscrub_quiet){
            autoscrubQuiet.classList.add("--scrubber-on");
        } else {
            autoscrubQuiet.classList.remove("--scrubber-on");
        }
    }
    if (autoscrubThink){
        if (userSettings.autoscrub_reason){
            autoscrubThink.classList.add("--scrubber-on");
        } else {
            autoscrubThink.classList.remove("--scrubber-on");
        }
    }

    if (delayBox){
        delayBox.value = userSettings.autoscrub_delay.toString();
    }
    if (bufferBox){
        bufferBox.value = userSettings.autoscrub_buffer.toString();
    }

    if (enableDebug){
        if (userSettings.debug_mode) {
            enableDebug.classList.add("--scrubber-on");
        } else {
            enableDebug.classList.remove("--scrubber-on");
        }
        if (debugChildren){
            switch (userSettings.debug_mode){
                case true:
                    debugChildren.forEach((row) => {row.classList.remove("hidden-child");})
                    break;
                case false:
                    debugChildren.forEach((row) => {row.classList.add("hidden-child");})
            }
        }
    }
    if (enableHandoffs){
        if (userSettings.debug_handoffs){
            enableHandoffs.classList.add("--scrubber-on");
        } else {
            enableHandoffs.classList.remove("--scrubber-on");
        }
    }
}

function  scheduleSettingsSave(ctx:SpindleFrontendContext) {
    debug("SETTINGS UI","Debouncing settings update", settings_update);
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(async () => {
        await commitSettings(ctx, settings_update);
    }, 500); // 300–800ms is typical
}

export function createSettingsPane(ctx:SpindleFrontendContext){
    mountPoint = ctx.ui.mount("settings_extensions");
    mountPoint.appendChild(buildSettingsDom(ctx));

}

export function receiveSettings(ctx: SpindleFrontendContext, payload:backToFrontPayload){
    if (!payload.data?.settings){
        displayToastError(ctx,buildErrorMessage(`Missing settings from backend '${payload.type}' payload`, payload));
        return;
    }
    Object.assign(userSettings, payload.data.settings);
    debug("FRONTEND SETTINGS", "Received settings from backend", userSettings);
    void updateSettingsPanel(ctx);
    void applyUISettings(ctx);
}

function toggleSwitchSettingAction<T extends Record<string, any>, K extends booleanKey<T>>(ctx:SpindleFrontendContext, target:Element, obj:T, key:K ){
    const state = !(obj[key]);
    if (state){
        target.classList.add("--scrubber-on");
    } else {
        target.classList.remove("--scrubber-on");
    }

    settings_update.changed[key.toString()] = state;
    //(obj as Record<K,boolean>)[key] = state;
}

export function buildSettingsDom(ctx: SpindleFrontendContext){
    const root=document.createElement("div");
    root.className = "swipescrubber-settings";
    const header= document.createElement("div");
    header.className = "swipescrubber-settings-header";
    const title = document.createElement(("h2"));
    title.textContent = "Swipe Scrubber";
    header.appendChild(title);
    root.appendChild(header);
    const settings_switches = document.createElement("div");
    settings_switches.className = "swipescrubber-settings-panel";
    root.appendChild(settings_switches);
    const scrubAllToggle = makeToggleSwitch(
            ctx,
            userSettings,
            "enable_scrubAll",
        "swipescrubber-enableScrubAll",
            ["swipescrubber-setting-toggle"],
            'Enable "Scrub All"',
            'Add the "Scrub All" function to the "Extras" menu',
            (ctx: SpindleFrontendContext, e:Event)=>{
                const targ = e.currentTarget as Element | null;
                if (!targ) { return; }
                toggleSwitchSettingAction(ctx, targ, userSettings, "enable_scrubAll");
                makeUISettingsDirty(ctx);
                scheduleSettingsSave(ctx);
            });
    settings_switches.appendChild(scrubAllToggle);
    if (featureFlags.reasoningCleaning){
        const scrubReasonToggle = makeToggleSwitch(
            ctx,
            userSettings,
            "enable_reasonScrub",
            "swipescrubber-enableReasonScrub",
            ["swipescrubber-setting-toggle", "--scrubber-on"],
            'Enable "Scrub Reasoning"',
            'Add the "Scrub Reasoning" function to the "Extras" menu',
            (ctx: SpindleFrontendContext, e:Event)=>{
                const targ = e.currentTarget as Element | null;
                if (!targ) { return; }
                /*
                if (!semver_gte(swipeScrubberState.version.frontend, "1.0.6")){
                    displayToastInfo(ctx, `Think-block scrubbing requires Lumiverse v1.0.6 or later (or staging built after 2026-06-28)
Current Version: ${swipeScrubberState.version.frontend}`);
                    userSettings.enable_reasonScrub = true; //To turn it off when the toggle triggers.
                }
                 */

                toggleSwitchSettingAction(ctx, targ, userSettings, "enable_reasonScrub");
                makeUISettingsDirty(ctx);
                scheduleSettingsSave(ctx);
            });
        settings_switches.appendChild(scrubReasonToggle);
    }
    const autoscrubToggle = makeToggleSwitch(
        ctx,
        userSettings,
        "enable_autoScrub",
        "swipescrubber-enableAutoScrub",
        ["swipescrubber-setting-toggle"],
        `Enable "Auto-Scrubbing"`,
        '',
        async (ctx: SpindleFrontendContext, e:Event)=>{
            try {
                const targ = e.currentTarget as Element | null;
                if (!targ) {
                    return;
                }
                const genperm = await toBackendPromise(ctx, {op: OPERATIONS.HAS_GENPERM});
                if (!genperm.data?.passed) {
                    //userSettings.enable_autoScrub = true; //Set it to true so the next command turns it off
                    //toggleSwitchSettingAction(ctx, targ, userSettings, "enable_autoScrub");
                    displayToastError(ctx, buildErrorMessage(`Optional Permission '${EXT_PERMS.GENERATION}' is required but not granted`));
                    return;
                }
                toggleSwitchSettingAction(ctx, targ, userSettings, "enable_autoScrub");
                makeUISettingsDirty(ctx);
                scheduleSettingsSave(ctx);
            } catch (err) {
                const errMsg = concreteError(err);
                displayToastError(ctx, buildErrorMessage(`Unexpected Exception in autoscrub toggle handler`, errMsg));
            }
        });
    settings_switches.appendChild(autoscrubToggle);
    const autoscrubChildClasses: string[] = ["swipescrubber-settings-row", "swipescrubber-settings-autodelay-child"];
    if (!userSettings.enable_autoScrub){
        autoscrubChildClasses.push("hidden-child");
    }
    const delayTextClasses: string[] = ["swipescrubber-textbox", "swipescrubber-settings-numberBox"];
    const autoDelayTB = makeLabelledTextbox(ctx,
        userSettings,
        "autoscrub_delay",
        "swipescrubber-autoScrubDelay",
        autoscrubChildClasses,
        delayTextClasses,
        "➧➧➧ Auto-Scrub Delay (# Msgs)",
        "Run Auto-Scrub every N messages (1-20, default 5)", true,
        (ctx: SpindleFrontendContext, ev:Event)=>{
            const el = ev.target as HTMLInputElement;
            const val = Number(el.value);
            if (val < 1 || val > 20){
                el.value = "5";
                return displayToastError(ctx, buildErrorMessage("Auto-Scrub Delay must be > 1"));
            }

            clearTimeout((el as any)._debounceTimer);
            settings_update.changed['autoscrub_delay'] = val;

            (el as any)._debounceTimer = setTimeout(() => {
                userSettings.autoscrub_delay = Number(el.value);
            }, 200);
            scheduleSettingsSave(ctx);
        });
    settings_switches.appendChild(autoDelayTB);
    const autoBufferTB = makeLabelledTextbox(ctx,
        userSettings,
        "autoscrub_buffer",
        "swipescrubber-autoScrubBuffer",
        autoscrubChildClasses,
        delayTextClasses,
        "➧➧➧ Auto-Scrub Buffer (# Msgs)",
        "Skip the last N messages when auto-scrubbing (0-10, default 3)", true,
        (ctx: SpindleFrontendContext, ev:Event)=>{
            const el = ev.target as HTMLInputElement;
            const val = Number(el.value);

            if (val < 0 || val > 10){
                el.value = "3";
                return displayToastError(ctx, buildErrorMessage("Auto-Scrub Buffer must be >= 0"));
            }

            settings_update.changed['autoscrub_buffer'] = val;
            clearTimeout((el as any)._debounceTimer);

            (el as any)._debounceTimer = setTimeout(() => {
                userSettings.autoscrub_buffer = Number(el.value);
            }, 200);
            scheduleSettingsSave(ctx);
        });
    settings_switches.appendChild(autoBufferTB);
    const autoQuietToggle = makeToggleSwitch(ctx,
        userSettings,
        "autoscrub_quiet",
        "swipescrubber-toggleAutoQuiet",
        autoscrubChildClasses,
        "Quiet Mode",
        "Suppress Successful Autoscrub toasts (still shows errors/warnings)",
        (ctx: SpindleFrontendContext, e:Event)=>{
            const targ = e.currentTarget as Element | null;
            if (!targ) { return; }
            toggleSwitchSettingAction(ctx, targ, userSettings, "autoscrub_quiet");
            makeUISettingsDirty(ctx);
            scheduleSettingsSave(ctx);
        }
    );
    settings_switches.appendChild(autoQuietToggle);
    const autoThinkToggle = makeToggleSwitch(ctx,
        userSettings,
        "autoscrub_reason",
        "swipescrubber-toggleAutoThink",
        autoscrubChildClasses,
        "Include Reason Scrubber",
        "Autoscrubber also Scrubs 'Think' Blocks",
        (ctx: SpindleFrontendContext, e:Event)=>{
            const targ = e.currentTarget as Element | null;
            if (!targ) { return; }
            /*
            if (!semver_gte(swipeScrubberState.version.frontend, "1.0.6")){
                displayToastInfo(ctx, `Think-block scrubbing requires Lumiverse v1.0.6 or later (or staging built after 2026-06-28)
Current Version: ${swipeScrubberState.version.frontend}`);
                userSettings.autoscrub_reason = true; //To turn it off when the toggle triggers.
            }
             */
            toggleSwitchSettingAction(ctx, targ, userSettings, "autoscrub_reason");
            makeUISettingsDirty(ctx);
            scheduleSettingsSave(ctx);
        }
    );
    settings_switches.appendChild(autoThinkToggle);
    // Historical tracker cleanup is opt-in and independent of swipe auto-scrubbing.
    const trackerHeader = document.createElement('h3');
    trackerHeader.textContent = 'Historical Tracker Cleanup';
    settings_switches.appendChild(trackerHeader);
    const trackerToggle = makeToggleSwitch(ctx, userSettings, 'tracker_cleanup_enabled',
        'swipescrubber-trackerEnabled', ['swipescrubber-setting-toggle'],
        'Enable SimTracker cleanup',
        'Allow manual removal of complete <tracker type="sim"> blocks from older stored assistant messages',
        (ctx, event) => {
            const target = event.currentTarget as Element;
            toggleSwitchSettingAction(ctx, target, userSettings, 'tracker_cleanup_enabled');
            makeUISettingsDirty(ctx);
            scheduleSettingsSave(ctx);
        });
    settings_switches.appendChild(trackerToggle);
    const trackerClasses = ['swipescrubber-settings-row', 'swipescrubber-settings-tracker-child'];
    if (!userSettings.tracker_cleanup_enabled) trackerClasses.push('hidden-child');
    const trackerAutoToggle = makeToggleSwitch(ctx, userSettings, 'tracker_cleanup_auto',
        'swipescrubber-trackerAuto', trackerClasses,
        'Automatically clean after normal generations',
        'Requires Generation permission; runs independently of swipe autoscrubbing',
        async (ctx, event) => {
            const target = event.currentTarget as Element;
            if (!userSettings.tracker_cleanup_auto) {
                const perm = await toBackendPromise(ctx, {op: OPERATIONS.HAS_GENPERM});
                if (!perm.data?.passed) {
                    displayToastError(ctx, buildErrorMessage(`Optional permission '${EXT_PERMS.GENERATION}' is required for automatic tracker cleanup`));
                    return;
                }
            }
            toggleSwitchSettingAction(ctx, target, userSettings, 'tracker_cleanup_auto');
            makeUISettingsDirty(ctx);
            scheduleSettingsSave(ctx);
        });
    settings_switches.appendChild(trackerAutoToggle);
    const trackerRetain = makeLabelledTextbox(ctx, userSettings, 'tracker_cleanup_retain',
        'swipescrubber-trackerRetain', trackerClasses, ['swipescrubber-settings-numberBox'],
        'Retain latest tracker-bearing messages',
        'Keep complete trackers in the most recent 1–15 assistant messages that contain a tracker (default 5)',
        true, (ctx, event) => {
            const el = event.target as HTMLInputElement;
            const value = Number(el.value);
            if (!Number.isInteger(value) || value < 1 || value > 15) return;
            settings_update.changed['tracker_cleanup_retain'] = value;
            scheduleSettingsSave(ctx);
        });
    settings_switches.appendChild(trackerRetain);
    const actionRow = document.createElement('div');
    actionRow.className = 'swipescrubber-settings-tracker-actions swipescrubber-settings-tracker-child';
    if (!userSettings.tracker_cleanup_enabled) actionRow.classList.add('hidden-child');
    const previewButton = document.createElement('button');
    previewButton.type = 'button';
    previewButton.id = 'swipescrubber-trackerPreview';
    previewButton.textContent = 'Preview cleanup';
    previewButton.disabled = !userSettings.tracker_cleanup_enabled;
    previewButton.addEventListener('click', () => void trackerCleanupAction(ctx, false));
    const cleanButton = document.createElement('button');
    cleanButton.type = 'button';
    cleanButton.id = 'swipescrubber-trackerClean';
    cleanButton.textContent = 'Clean older trackers…';
    cleanButton.disabled = !userSettings.tracker_cleanup_enabled;
    cleanButton.addEventListener('click', () => void trackerCleanupAction(ctx, true));
    actionRow.appendChild(previewButton);
    actionRow.appendChild(cleanButton);
    settings_switches.appendChild(actionRow);
    const warning = document.createElement('p');
    warning.className = 'swipescrubber-settings-tracker-child';
    warning.textContent = 'Cleanup permanently edits stored assistant messages and inactive swipes. Export or fork the chat first.';
    if (!userSettings.tracker_cleanup_enabled) warning.classList.add('hidden-child');
    settings_switches.appendChild(warning);

    const debugModeToggle = makeToggleSwitch(ctx,
        userSettings,
        "debug_mode",
        "swipescrubber-toggleDebugMode",
        ["swipescrubber-setting-toggle"],
        "Enable Debug Logging",
        "Spams Web Console and Backend Console with SWIPESCRUBBER breadcrumbs",
        (ctx: SpindleFrontendContext, e:Event)=>{
            const targ = e.currentTarget as Element | null;
            if (!targ) { return; }
            toggleSwitchSettingAction(ctx, targ, userSettings, "debug_mode");
            makeUISettingsDirty(ctx);
            scheduleSettingsSave(ctx);
        }
    );
    settings_switches.appendChild(debugModeToggle);
    const debugModeChildClasses =["swipescrubber-setting-toggle", "swipescrubber-setting-row", "swipescrubber-setting-debug-child"]
    if (!userSettings.debug_mode){
        debugModeChildClasses.push("hidden-child");
    }
    const handoffLogToggle = makeToggleSwitch(ctx,
        userSettings,
        "debug_handoffs",
        "swipescrubber-toggleDebugHandoffs",
        debugModeChildClasses,
        "Enable Handoff Logging",
        "Spams Web Console and Backend Console with even more; Logs every SWIPESCRUBBER request passed between FE/BE",
        (ctx: SpindleFrontendContext, e:Event)=>{
            const targ = e.currentTarget as Element | null;
            if (!targ) { return; }
            toggleSwitchSettingAction(ctx, targ, userSettings, "debug_handoffs");
            makeUISettingsDirty(ctx);
            scheduleSettingsSave(ctx);
        }
    );
    settings_switches.appendChild(handoffLogToggle);

    return root;
}
