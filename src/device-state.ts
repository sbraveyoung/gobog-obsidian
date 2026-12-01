import type { DeviceBaseline, DeleteIntent } from './sync-types';

export type DeviceCache = Record<string, {
    mtime: number;
    size: number;
    sha: string;
}>;

export interface DeviceState {
    baseline?: DeviceBaseline;
    cache?: DeviceCache;
    deletes: DeleteIntent[];
    pendingCommit?: string;
    pendingParent?: string;
    mirrors?: Array<{
        path: string;
        sha: string;
        beforeSha?: string;
    }>;
}

const fallback = new Map<string, string>();
const stateKey = (repo: string) => 'gobog-device-state-v1:' + repo;
const cacheKey = (repo: string) => 'gobog-device-cache-v1:' + repo;

function readStorage(storageKey: string): string | null | undefined {
    return typeof localStorage === 'undefined'
        ? fallback.get(storageKey)
        : localStorage.getItem(storageKey);
}

function isQuotaError(err: unknown): boolean {
    if (!err || typeof err !== 'object')
        return false;
    const rec = err as { name?: string; code?: number; message?: string };
    return rec.name === 'QuotaExceededError' || rec.code === 22 || (typeof rec.message === 'string' && /quota/i.test(rec.message));
}

export function loadDeviceState(repoKey: string): DeviceState {
    const raw = readStorage(stateKey(repoKey));
    if (!raw)
        return { deletes: [] };
    try {
        const value = JSON.parse(raw);
        if (!value || !Array.isArray(value.deletes) || (value.baseline && value.baseline.repoKey !== repoKey))
            throw new Error();
        const { cache: _legacyCache, ...core } = value;
        return core as DeviceState;
    }
    catch {
        return { deletes: [] };
    }
}

export function saveDeviceState(repoKey: string, state: DeviceState): void {
    const { cache: _drop, ...core } = state;
    const raw = JSON.stringify(core);
    if (typeof localStorage === 'undefined') {
        fallback.set(stateKey(repoKey), raw);
        return;
    }
    try {
        localStorage.setItem(stateKey(repoKey), raw);
    }
    catch (err) {
        if (!isQuotaError(err))
            throw err;
        // Evict disposable binary hash cache first so baseline and pending-commit recovery remain durable.
        localStorage.removeItem(cacheKey(repoKey));
        localStorage.setItem(stateKey(repoKey), raw);
    }
}

export function loadDeviceCache(repoKey: string): DeviceCache {
    const raw = readStorage(cacheKey(repoKey));
    if (raw) {
        try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
                return parsed as DeviceCache;
        }
        catch {
            return {};
        }
    }
    const legacyRaw = readStorage(stateKey(repoKey));
    if (!legacyRaw)
        return {};
    try {
        const parsed = JSON.parse(legacyRaw);
        if (parsed?.cache && typeof parsed.cache === 'object' && !Array.isArray(parsed.cache))
            return { ...parsed.cache };
    }
    catch { /* ignore invalid legacy state */ }
    return {};
}

export function saveDeviceCache(repoKey: string, cache: DeviceCache): void {
    const raw = JSON.stringify(cache);
    if (typeof localStorage === 'undefined') {
        fallback.set(cacheKey(repoKey), raw);
        return;
    }
    try {
        localStorage.setItem(cacheKey(repoKey), raw);
    }
    catch (err) {
        if (!isQuotaError(err))
            throw err;
        localStorage.removeItem(cacheKey(repoKey));
    }
}
