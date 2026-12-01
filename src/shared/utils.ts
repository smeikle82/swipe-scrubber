
//Deep-compare objects (used for checking patches, e.g.)
export function deepEqual(a: any, b: any): boolean {
    if (a === b) { return true; }
    if (typeof a !== typeof b) return false;
    if (typeof a !== 'object' || a === null || b === null) {
        return Object.is(a, b);
    }

    // Use JSON for arrays/objects
    try {
        return JSON.stringify(a) === JSON.stringify(b);
    } catch {
        return false;
    }
}

//Semver handling

function parseSemver(v: string) {
    const [major, minor, patchAndMeta] = v.split(".");
    const [patch, meta] = patchAndMeta.split("-", 2);
    return {
        major: parseInt(major, 10),
        minor: parseInt(minor, 10),
        patch: parseInt(patch, 10),
        metadata: meta ?? null
    };
}

export function semver_gte(a: string, b: string){
    const va = parseSemver(a);
    const vb = parseSemver(b);

    for (const slot of ["major", "minor", "patch"] as const){
        if (va[slot] !== vb[slot]){ return va[slot] > vb[slot]; }
    }

    //If we got here, versions match. Check for tags
    if (va.metadata === null){ return true; }
    if (vb.metadata === null){ return false;}
    return va.metadata >= vb.metadata;
}

export function concreteError(err: unknown){
    return err instanceof Error
        ? { name: err.name, message: err.message, stack: err.stack }
        : String(err);
}

export async function runWithConcurrencyLimit<T, R>(
    items: T[],
    limit: number,
    fn: (item: T) => Promise<R>
): Promise<PromiseSettledResult<R>[]> {
    if (!Number.isFinite(limit) || limit <= 0) {
        throw new RangeError("limit must be a positive integer");
    }

    const results: PromiseSettledResult<R>[] = new Array(items.length);
    const iterator = items.entries();

    async function worker() {
        for (let next = iterator.next(); !next.done; next = iterator.next()) {
            const [index, item] = next.value;
            try {
                const value = await fn(item);
                results[index] = { status: "fulfilled", value };
            } catch (reason) {
                results[index] = { status: "rejected", reason };
            }
        }
    }

    await Promise.all(Array.from({ length: limit }, worker));
    return results;
}

