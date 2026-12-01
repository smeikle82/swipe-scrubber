import {EXT_PERMS} from "../permissions";

declare const spindle: import('lumiverse-spindle-types').SpindleAPI;

import {
    backendErrorResponse, backToFrontPayload,
    backToFrontResponse,
    defaultSettings,
    frontToBackPayload,
    isValidSettings,
    swipeScrubberSettings
} from "../types";
import {
    dispatchToFront,
    returnErrorToFront, swipescrubberBEState,
    userSettingsBE
} from "../backend";
import {EVENTS, OPERATIONS, RESPONSES} from "../txt_const";
import {debug} from "./debugging";
import {buildError, buildInfoRequest, displayError, displayInfo} from "./errors";
import {concreteError} from "../shared/utils";


const CONFIG_FILE = "swipescrubber.json";

export async function getEligibleMessageIds(chat_id: string):Promise<string[] | null>{
    try {
        const msgList = await spindle.chat.getMessages(chat_id);
        if (!msgList) {
            return null;
        }
        //returns all assistant messages, regardless of swipe count
        //return msgList.filter((msg: any) => (msg.role === "assistant")).map(msg => msg.id);
        return msgList.filter((msg: any) => (msg.role === "assistant" && msg.swipes.length > 1)).map(msg => msg.id);
    } catch (err) {
        const errMsg = concreteError(err);
        debug("MESSAGE EXCEPTION","Caught exception in lookups/getEligibleMessages on chat " + chat_id, errMsg);
        return null;
    }
}







