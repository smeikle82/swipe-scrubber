/** Pure planning functions for the optional, irreversible historical tracker cleanup. */

// Match only fully closed <tracker type="sim"> blocks. Other XML/HTML-like tags are untouched.
const SIM_TRACKER = /<tracker\b(?=[^>]*\btype\s*=\s*(?:"sim"|'sim'|sim)(?=[\s/>]))[^>]*>[\s\S]*?<\/tracker\s*>/gi;

export interface TrackerMessage {
    id: string;
    role: string;
    index_in_chat: number;
    content: string;
    swipes?: string[];
    swipe_id?: number;
}

export interface TrackerUpdate {
    id: string;
    content: string;
    swipes?: string[];
    blocks: number;
    characters: number;
}

export interface TrackerCleanupPlan {
    scanned: number;
    containing: number;
    retained: number;
    messages: number;
    blocks: number;
    characters: number;
    updates: TrackerUpdate[];
}

function strip(text: string): {text: string, blocks: number, characters: number} {
    const matches = text.match(SIM_TRACKER);
    if (!matches?.length) return {text, blocks: 0, characters: 0};
    return {
        text: text.replace(SIM_TRACKER, ''),
        blocks: matches.length,
        characters: matches.reduce((n, match) => n + match.length, 0)
    };
}

export function planHistoricalTrackerCleanup(messages: TrackerMessage[], retainLatest: number): TrackerCleanupPlan {
    if (!Number.isInteger(retainLatest) || retainLatest < 1 || retainLatest > 15) {
        throw new RangeError('Tracker retention must be an integer between 1 and 15');
    }
    const assistants = messages.filter(m => m.role === 'assistant')
        .sort((a, b) => a.index_in_chat - b.index_in_chat);
    const eligible = assistants.filter(m =>
        strip(m.content ?? '').blocks > 0 || (m.swipes ?? []).some(s => strip(s ?? '').blocks > 0)
    );
    const old = eligible.slice(0, Math.max(0, eligible.length - retainLatest));
    const plan: TrackerCleanupPlan = {
        scanned: assistants.length, containing: eligible.length,
        retained: eligible.length - old.length, messages: 0,
        blocks: 0, characters: 0, updates: []
    };

    for (const message of old) {
        const current = strip(message.content ?? '');
        const swipeOriginal = Array.isArray(message.swipes) ? message.swipes : undefined;
        const swipes = swipeOriginal?.map(s => strip(s ?? ''));
        const changedSwipes = swipes?.some(s => s.blocks > 0) ?? false;
        if (!current.blocks && !changedSwipes) continue;

        // Active content normally duplicates the active swipe. Count that block only once
        // when estimating how much story data is removed.
        const activeIndex = message.swipe_id ?? 0;
        const activeSwipe = swipes?.[activeIndex];
        const extraFromCurrent = activeSwipe && swipeOriginal?.[activeIndex] === (message.content ?? '')
            ? 0 : current.blocks;
        const extraCharsFromCurrent = activeSwipe && swipeOriginal?.[activeIndex] === (message.content ?? '')
            ? 0 : current.characters;
        const blocks = (swipes?.reduce((n, s) => n + s.blocks, 0) ?? 0) + extraFromCurrent;
        const characters = (swipes?.reduce((n, s) => n + s.characters, 0) ?? 0) + extraCharsFromCurrent;

        plan.updates.push({
            id: message.id,
            content: current.text,
            ...(changedSwipes ? {swipes: swipes!.map(s => s.text)} : {}),
            blocks, characters
        });
        plan.messages += 1;
        plan.blocks += blocks;
        plan.characters += characters;
    }
    return plan;
}
