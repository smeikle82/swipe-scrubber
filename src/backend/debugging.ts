import {userSettingsBE} from "../backend";
import {concreteError} from "../shared/utils";
declare const spindle: import('lumiverse-spindle-types').SpindleAPI;

const DEBUGLOG = "swipescrubber.debug.log";

async function append_to_debuglog(line:string){
    let i:number=0;
    while (i < 3){
        try {
            await spindle.storage.write (`${Date.now()}.${DEBUGLOG}`, JSON.stringify(line));
            return true;
        } catch (err) {
            const errMsg = concreteError(err);
            console.warn("Could not write debug log file:", errMsg);
            if (i === 2){
                console.error("Failed to write debug after 3 attempts. Giving up", errMsg);
                return false;
            }
            await new Promise(r => setTimeout(r, 250 * (1+(i*i))));
        } finally {
            i += 1;
        }
    }
}

export function debug(label: string, msg:string, debugObj?: any) {
    if (!userSettingsBE.debug_mode) { return; }
    const lbl = "[SWIPESCRUBBER - " + label + "] ";
    let obj = Object.create(null);
    try {
        obj = JSON.stringify(debugObj) ?? "";
    } catch (err) {
        obj = debugObj;
        console.warn(lbl, "Failed to stringify debug object");
    }
    console.debug(lbl, msg, obj);

    //console.trace();
    if (label === "LOGFILE" && spindle.manifest.dev_mode){
        const trace = (new Error().stack ?? '').split('\n').slice(1).join('\n');
        const logoutput = `${msg}\n${obj}\nTrace:\n${trace}`;
        void append_to_debuglog(logoutput);
    }

}

export function warn(label: string, msg:string, debugObj?: any) {
    const lbl = "[SWIPESCRUBBER - " + label + "] ";
    let obj = Object.create(null);
    try {
        obj = JSON.stringify(debugObj) ?? "";
    } catch (err) {
        obj = debugObj;
        console.warn(lbl, "Failed to stringify debug object");
    }
    console.warn(lbl, msg, obj);
    //console.trace();
    if (label === "LOGFILE" && spindle.manifest.dev_mode){
        const trace = (new Error().stack ?? '').split('\n').slice(1).join('\n');
        const logoutput = `${msg}\n${obj}\nTrace:\n${trace}`;
        void append_to_debuglog(logoutput);
    }
}

export function logHandoffs(label: string, msg:string, debugObj?: any) {
    if (!(userSettingsBE.debug_mode && userSettingsBE.debug_handoffs)) {
        return;
    }
    const lbl = "[SWIPESCRUBBER - HANDOFF: " + label + "] ";
    console.debug(lbl, msg, JSON.stringify(debugObj));
}
