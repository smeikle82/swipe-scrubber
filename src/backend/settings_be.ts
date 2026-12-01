import {
    backendErrorResponse, backToFrontPayload,
    backToFrontResponse,
    defaultSettings,
    frontToBackPayload,
    isValidSettings,
    swipeScrubberSettings, VALID_SETTING_KEYS
} from "../types";
import {
    dispatchToFront,
    returnErrorToFront,
    swipescrubberBEState,
    userSettingsBE
} from "../backend";
import {EVENTS, RESPONSES} from "../txt_const";
import {EXT_PERMS} from "../permissions";
import {buildError, buildInfoRequest, displayError, displayInfo} from "./errors";
import {concreteError, deepEqual, semver_gte} from "../shared/utils";
import {debug, warn} from "./debugging";



declare const spindle: import('lumiverse-spindle-types').SpindleAPI;
const CONFIG_FILE = "swipescrubber.json";

export async function updateSettings(updatePatch: Partial<swipeScrubberSettings>, userId:string){
    //If nothing's changed, treat it as a success
    if (Object.keys(updatePatch).every(key => {
            const k = key as keyof swipeScrubberSettings;
            return deepEqual(userSettingsBE[k], updatePatch[k]);
    })){
        return true;
    }

    const currentSettings = {...userSettingsBE}
    Object.assign(currentSettings, updatePatch);
    if (await writeSettings(currentSettings, userId)){
        Object.assign(userSettingsBE, currentSettings);
        return true;
    }
    return false;
}

export async function readSettingsFile( userId: string){
    //if (!payload.request_id){ return; }//Another SNH
    try {
        const settingsData = await spindle.userStorage.read(CONFIG_FILE, userId);
        const loadedSettings: swipeScrubberSettings = {...defaultSettings, ...JSON.parse(settingsData)} ;

        if (!isValidSettings(loadedSettings)){
            await displayInfo({op: "toast_info", args:{ outputMsg: `Invalid loaded settings. Falling back to defaults`}});
            //return await dispatchToFront(failResponse, userId);
            await displayError(buildError(undefined,"Invalid settings loaded from settings file. Falling back to defaults",loadedSettings));
            //return await dispatchToFront(settingsUpdatepayload);
            await dispatchSettings(undefined, userId);
        }

        // Require staging or 1.0.6 to enable reasoning
        /*
        const backendVer = await spindle.version.getBackend();
        const tooOld = !semver_gte(backendVer, "1.0.6");
        if (tooOld && (loadedSettings.autoscrub_reason || loadedSettings.enable_reasonScrub)){
            void displayInfo(buildInfoRequest(`Think-block scrubbing requires Lumiverse v1.0.6 or later (or staging built after 2026-06-28)
Current Version: ${backendVer}`));
            loadedSettings.enable_reasonScrub = false;
            loadedSettings.autoscrub_reason = false;
        }
         */

        if (loadedSettings.enable_autoScrub && !spindle.permissions.has(EXT_PERMS.GENERATION)){
            //Autoscrub is enabled but we don't have permission.
            loadedSettings.enable_autoScrub = false;
            //await settingsCommit(undefined, loadedSettings, userId);
            await displayError(buildError("",`Optional Permission '${EXT_PERMS.GENERATION}' not granted. Disabling Auto-Scrub`));
        }

        // Automatic tracker cleanup uses the generation event, just like auto-scrubbing.
        if (loadedSettings.tracker_cleanup_enabled && loadedSettings.tracker_cleanup_auto &&
            !spindle.permissions.has(EXT_PERMS.GENERATION)) {
            loadedSettings.tracker_cleanup_auto = false;
            await displayInfo(buildInfoRequest("Automatic tracker cleanup disabled: generation permission not granted. Manual preview and cleanup remain available."));
        }
        Object.assign(userSettingsBE, loadedSettings);

        swipescrubberBEState.userSettingsBELoaded = true;
        await dispatchSettings(undefined, userId);
    } catch (err){
        const errMsg = concreteError(err);
        Object.assign(userSettingsBE, defaultSettings);
        console.error(errMsg);
        await displayInfo(buildInfoRequest("Creating Settings File with Default Values"));
        if (!await settingsCommit(undefined, userSettingsBE, userId)){
            returnErrorToFront(buildError("Could not create settings file. File Permissions issue?"), userId);
        } else {
            const defaultSettingsPayload : backToFrontPayload = {
                type: EVENTS.SETTINGS_UPDATED,
                data: {
                    settings: userSettingsBE
                }
            }
            return dispatchToFront(defaultSettingsPayload, userId);
        }
    }
}

export async function readSettings(userId: string){
    try {
        if (!await spindle.userStorage.exists(CONFIG_FILE,userId)){
            Object.assign(userSettingsBE, defaultSettings);
            if (!await writeSettings(defaultSettings, userId)){
                returnErrorToFront(buildError("Could not create settings file. File Permissions issue?"));
                return false;
            }
        }

        const settingsData:Partial<swipeScrubberSettings> = JSON.parse(await spindle.userStorage.read(CONFIG_FILE, userId));
        const loadedSettings: swipeScrubberSettings = {...defaultSettings, ...settingsData} ;

        if (!isValidSettings(loadedSettings)){
            return false;
        }
        if (loadedSettings.enable_autoScrub){
            //Autoscrub is enabled. Make sure we have permission
            if (!spindle.permissions.has(EXT_PERMS.GENERATION)){
                loadedSettings.enable_autoScrub = false;
                if (!await updateSettings({enable_autoScrub: false}, userId)){
                    returnErrorToFront(buildError("Could not update settings file. File Permissions issue? Falling back to default settings"));
                    Object.assign(userSettingsBE, defaultSettings);
                    return false;
                }
                await displayError(buildError("",`Optional Permission '${EXT_PERMS.GENERATION}' not granted. Disabling Auto-Scrub`));
            }
        }

        Object.assign(userSettingsBE, loadedSettings);
        swipescrubberBEState.userSettingsBELoaded = true;
        if (!isValidSettings(userSettingsBE)){
            returnErrorToFront(buildError(undefined, "Invalid settings loaded from file. Falling back to default settings",userSettingsBE));
            Object.assign(userSettingsBE, defaultSettings);
            return false;
        }
        return true;
    } catch (err){
        const errMsg = concreteError(err);
        await displayError(buildError(undefined,`Unexpected Error reading settings file. Falling back to default settings See Console for details`,errMsg));
        Object.assign(userSettingsBE, defaultSettings);
        if (!await writeSettings(defaultSettings, userId)){
            returnErrorToFront(buildError(undefined,"Could not save settings file. File Permissions issue?",errMsg),userId);
        }
        return false;
    }
}

export async function writeSettingsFile(payload: frontToBackPayload, userId:string){
    let i = 0;
    if (!payload.request_id){
        return; //SNH - request_id is already verified present before the request is routed to this point, but TypeScript is dumb. Theoretically, This will make the request timeout
    }
    const currentSettings = {...userSettingsBE};
    const successResponse: backToFrontResponse ={
        type: RESPONSES.WRITE_SETTINGS,
        success: true,
        request_id: payload.request_id
    }

    const newSettings = payload.args?.settings;
    if (!newSettings){
        return await displayError(buildError(payload.request_id, "Invalid Settings Update Payload", payload));
    }


    //If nothing's changed, treat it as a success
    if (Object.keys(currentSettings)
        .every(key => currentSettings[key as keyof swipeScrubberSettings] === newSettings[key as keyof swipeScrubberSettings])){

        return await dispatchToFront(successResponse, userId);
    }

    Object.assign(currentSettings, newSettings);
    if (!await settingsCommit(payload.request_id, currentSettings, userId)){
        await displayError(buildError(payload.request_id, "Failed to write settings after 3 tries. See backend console log.", {obj:payload}));
        const failResponse: backToFrontResponse = {
            type: RESPONSES.WRITE_SETTINGS,
            success: false,
            request_id: payload.request_id,
            data: {
                errorMsg: "Failed to write settings after 3 tries",
                debugMsg: "Failed to write settings after 3 tries",
                debugObj: {payload: payload}
            }
        }
        await dispatchToFront(failResponse, userId);
    }
    return await dispatchToFront(successResponse, userId);
}


//The actual write to disk
async function writeSettings(currentSettings: swipeScrubberSettings, userId:string): Promise<boolean>{
    const writeSettings: Record<keyof swipeScrubberSettings, any> = Object.create(null);

    VALID_SETTING_KEYS.forEach((key: keyof swipeScrubberSettings) => {
        writeSettings[key] = currentSettings[key];
    });
    if (!isValidSettings(writeSettings)){
        void displayError(buildError(undefined, `Refusing to Write Invalid Settings. See console log for details`, writeSettings));
        return false;
    }

    let i=0;
    while (i < 3){
        try {
            await spindle.userStorage.write(CONFIG_FILE, JSON.stringify(currentSettings), userId);
            return true;
        } catch (err) {
            const warn = concreteError(err);
            console.warn("Could not write/update settings file:", warn);
            if (i === 2){
                const errMsg = concreteError(err);
                console.error("Failed to write/update settings after 3 attempts. Giving up", errMsg);
                return false;
            }
            await new Promise(r => setTimeout(r, 250 * (1+(i*i))));
        } finally {
            i += 1;
        }
    }
    return false; // SNH, but shuts typescript up
}

export async function dispatchSettings(request_id: string | undefined, userId: string){

    const settingsRefresh: backToFrontPayload = {
        type: EVENTS.SETTINGS_UPDATED,
        request_id: request_id,
        data: {
            settings: userSettingsBE
        }
    }
    await dispatchToFront(settingsRefresh, userId);
}

//export async function settingsCommit(request_id:string | undefined, patch: { changed:Map<string,any> } | swipeScrubberSettings, userId:string): Promise<boolean>{
export async function settingsCommit(request_id:string | undefined, patch: swipeScrubberSettings, userId:string): Promise<boolean>{
    const newSettings = Object.create(null); //Apparently better than = {} because prototype poisoning is still a thing? At least LLM security scan claims so
    Object.assign(newSettings, userSettingsBE);


    //Apply patches
    Object.assign(newSettings, patch);
    if (isValidSettings(newSettings)){
        Object.assign(userSettingsBE, newSettings);
        if (await writeSettings(userSettingsBE, userId)){
            void dispatchSettings(request_id, userId);
            return true;
        } else {
            await displayError(buildError(undefined, "Failed to write settings file", userSettingsBE));
            return false;
        }
    } else {
        debug("Invalid Update Patch", `Invalid Settings update Patch`, {patch, newSettings});
        throw new Error("Invalid settings after patch");
    }

}
