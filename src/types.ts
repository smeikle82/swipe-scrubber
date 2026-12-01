import {OPERATIONS, RESPONSES} from "./txt_const";

export interface frontToBackPayload {
    op: string,
    request_id?: string,
    args?: Record<string, any>
}

export function isFrontToBackPayload(payload:unknown): payload is frontToBackPayload {
    if (typeof payload !== "object" || !payload ) {
        return false; }

    const {op, request_id, args} = payload as Record<string, unknown>;

    if (typeof op !== "string" || op.trim().length < 2){ return false; }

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

export interface backToFrontPayload {
    type: string,
    request_id?: string,
    data?:Record<string, unknown>
}

export interface backToFrontResponse extends backToFrontPayload {
    success: boolean,
    request_id: string
}

export interface permissionsResponse extends backToFrontPayload {
    type: typeof RESPONSES.PERMRESULT,
    request_id: string,
    data: {
        missing: string[],
        passed: boolean,
    }
}

export interface permchangeNotify extends backToFrontPayload {
    type: typeof RESPONSES.PERMS_CHANGED_EVENT,
    data: {
        missing: string[],
        passed: boolean,
    }
}

export interface scrubResult {
    success: boolean,
    exception?: boolean,
    exceptionMsg?: string,
    total_msgs?: number,
    updated_msgs?: number,
    errors?: number,
    swipes_removed?: number,
    thinks_removed?: number,
    msg:string,
}

export function isBackToFrontPayload(payload:any) {
    if (typeof payload !== "object" || !payload ) {
        return false; }
    const {type, request_id, data} = payload as Record<string, unknown>;
    if (typeof type !== "string" || type.length < 2){
        return false; }
    if (request_id !== undefined && (typeof request_id !== "string")){ return false; }
    if (data !== undefined) {
        if (typeof data !== "object" || data === null || Array.isArray(data)) {
            return false;
        }
    }
    return true;
}

export interface errorMessage{
    data: {
        errorMsg: string,
        debugMsg?: string,
        debugObj?: any
    }
}

export interface backendErrorResponse extends errorMessage {
    type: typeof RESPONSES.BACKENDERROR,
    request_id?: string,
    data: {
        errorMsg: string,
        debugMsg?: string,
        debugObj?: any
    }
}

export interface infoRequest extends frontToBackPayload {
    op: typeof OPERATIONS.TOASTINFO,
    args: {
        outputMsg: string
    }
}

export interface lvMessage {
    id: string,
    role: "system" | "user" | "assistant",
    content: string,
    extra: Record<string, unknown>,
    metadata?: Record<string, unknown>,
    swipe_id: number,
    swipes: string[],
    swipe_dates: number[]
}

export type booleanKey<T> = {
    [K in keyof T]: T[K] extends boolean ? K : never
}[keyof T];

export type textKey<T> = {
    [K in keyof T]: T[K] extends string | number ? K : never
}[keyof T];

export interface swipeScrubberSettings {
    enable_scrubAll: boolean,
    enable_reasonScrub: boolean,
    enable_autoScrub: boolean,
    autoscrub_buffer: number,
    autoscrub_delay: number,
    autoscrub_quiet: boolean,
    autoscrub_reason: boolean,
    tracker_cleanup_enabled: boolean,
    tracker_cleanup_auto: boolean,
    tracker_cleanup_retain: number,
    debug_mode: boolean,
    debug_handoffs: boolean,
}

//Used to whitelist config file writes
export const VALID_SETTING_KEYS = [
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
] as const;

export function isValidSettings(obj: any): obj is swipeScrubberSettings {
    if (!obj) { return false;}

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


export const defaultSettings: swipeScrubberSettings= {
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
}

export interface chatMetadataPatch  {
    metadata: {
        swipescrubber: {
            delay_msgs?: number;
        }
    }
}

export interface chatDelayPatch extends chatMetadataPatch  {
    metadata: {
        swipescrubber: {
            delay_msgs: number;
        }
    }
}

export interface updateChatMetadataPayload extends frontToBackPayload {
    data: chatMetadataPatch
}

export interface updateChatDelayMsgsPayload extends updateChatMetadataPayload {
    data: chatDelayPatch
}

//Not sure why this isn't defined in spindle?
export interface updateMessagePatch {
    content?: string
    metadata?: Record<string, unknown>
    swipes?: string[]
    swipe_id?: number
    swipe_dates?: number[]
    reasoning?: {
        text?: string | null       // null clears extra.reasoning
        duration?: number | null   // null clears extra.reasoningDuration
    }
    skipChunkRebuild?: boolean
}

export interface updateReasoningPatch extends updateMessagePatch {
    reasoning: {
        text?: string | null,
        duration?: number | null
    }
    skipChunkRebuild: boolean
}

export interface updateSwipesPatch extends updateMessagePatch {
    swipes: string[],
    swipe_dates: number[],
    skipChunkRebuild: boolean
}
