// Types for the registry, library and sandbox operations served by the
// Python API (`gamecomposer.api.request`).  Every call returns an envelope.
/** Repository that hosts the public registry index. */
export const REGISTRY_REPO = "EnzoVezzaro/game-composer-registry";
/** Raw index URL for one registry commit; clients should pin a commit, not a branch. */
export function registryIndexUrl(commit, repo = REGISTRY_REPO) {
    if (!/^[0-9a-f]{7,40}$/.test(commit))
        throw new TypeError(`registry commit must be a hex SHA: ${commit}`);
    return `https://raw.githubusercontent.com/${repo}/${commit}/index.json`;
}
/**
 * Platforms an entry covers, sorted: `platform` for consoles and games,
 * `consoles` for templates (they list platforms), and every key of a
 * controller's `defaultMapping`.
 */
export function entryPlatforms(entry) {
    const found = new Set();
    if ("platform" in entry && typeof entry.platform === "string" && entry.platform)
        found.add(entry.platform);
    if (entry.kind === "template")
        for (const id of entry.consoles ?? [])
            found.add(id);
    if (entry.kind === "controller")
        for (const id of Object.keys(entry.defaultMapping ?? {}))
            found.add(id);
    return [...found].sort();
}
/** Same matching rules as the Python `Registry.entries` and `kitty registry ls`. */
export function filterEntries(entries, filter = {}) {
    const platform = filter.platform?.toLowerCase();
    const needle = filter.query?.trim().toLowerCase() ?? "";
    return entries.filter((entry) => {
        if (filter.kind && entry.kind !== filter.kind)
            return false;
        const platforms = entryPlatforms(entry);
        if (platform) {
            const consoles = entry.kind === "game" ? entry.consoles ?? [] : [];
            if (!platforms.includes(platform) && !consoles.includes(platform))
                return false;
        }
        if (!needle)
            return true;
        const extra = entry.kind === "console" ? [entry.model ?? "", entry.core ?? ""] : [];
        const haystack = [entry.id, entry.name, entry.description ?? "", entry.publisher ?? "", ...extra,
            ...platforms, ...(entry.tags ?? [])].join(" ").toLowerCase();
        return haystack.includes(needle);
    });
}
/** Default controller for a platform: dedicated pads first, generic pads next, virtual pads last. */
export function defaultController(entries, platform) {
    const pads = entries.filter((e) => e.kind === "controller" && entryPlatforms(e).includes(platform));
    const rank = (pad) => (pad.virtual || /phone|virtual/i.test(pad.id) ? 1000 : 0) + entryPlatforms(pad).length;
    return pads.map((pad, index) => ({ pad, index })).sort((a, b) => rank(a.pad) - rank(b.pad) || a.index - b.index)[0]?.pad;
}
//# sourceMappingURL=registry.js.map