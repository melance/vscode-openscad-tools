import type { PathCandidate } from './path-candidate';
import type { PathEntry } from './path-entry';

export function getPathCandidates(
    entries: readonly PathEntry[],
    prefix: string
): PathCandidate[] {
    const candidates: PathCandidate[] = [];
    const seen = new Set<string>();
    const normalizedPrefix = prefix.toLowerCase();

    for (const entry of entries) {
        const { name, kind } = entry;
        const normalizedName = name.toLowerCase();

        if (!normalizedName.startsWith(normalizedPrefix)) {
            continue;
        }

        if (kind === 'file' && !normalizedName.endsWith('.scad')) {
            continue;
        }

        if (seen.has(name)) {
            continue;
        }

        seen.add(name);

        candidates.push({
            label: name,
            insertText: kind === 'directory' ? `${name}/` : name,
            kind,
        });
    }

    return candidates.sort((a, b) => {
        if (a.kind !== b.kind) {
            return a.kind === 'directory' ? -1 : 1;
        }

        return a.label.localeCompare(b.label);
    });
}
