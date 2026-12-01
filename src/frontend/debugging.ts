import {swipeScrubberState, userSettings} from "../frontend";

const OVERRIDE = false;

export const featureFlags: Record<string, boolean> = {
    reasoningCleaning: true,  // API-blocked
    autoScrub: true
}

export function debug(label: string, msg:string, debugObj?: any) {
    if (!((userSettings.debug_mode && swipeScrubberState.userSettingsLoaded) || OVERRIDE)) { return; }
    const lbl = "[SWIPESCRUBBER - " + label + "] ";
    console.debug(lbl, msg, JSON.stringify(debugObj));
    console.trace();
}

export function warn(label: string, msg:string, debugObj?: any) {
    const lbl = "[SWIPESCRUBBER - " + label + "] ";
    console.warn(lbl, msg, JSON.stringify(debugObj));
}

export function logHandoffs(label: string, msg:string, debugObj?: any) {
    if (!(userSettings.debug_mode && userSettings.debug_handoffs && swipeScrubberState.userSettingsLoaded) ) { return; }
    const lbl = "[SWIPESCRUBBER - HANDOFF: " + label + "] ";
    console.debug(lbl, msg, JSON.stringify(debugObj));
}
