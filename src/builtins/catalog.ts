import entries from './builtin-catalog.json';

// Adapted from the OpenSCAD Language catalog (4973703) and the bundled
// OpenSCAD cheat sheet. Profiles: 2021.01 and the 2026.11.30 snapshot.
export type BuiltinKind =
    'function' | 'module' | 'variable' | 'keyword' | 'constant';
export type BuiltinTarget = '2021.01' | 'nightly';

type Availability = BuiltinTarget | 'both' | 'roof';

export interface Entry {
    readonly kind: BuiltinKind;
    readonly name: string;
    readonly synopsis: string;
    readonly description: string;
    readonly usage: readonly string[];
    readonly deprecated: boolean;
    readonly manual: string;
    readonly availability: Availability;
    readonly parameters?: string;
    readonly named?: string;
}

function isKind(value: string): value is BuiltinKind {
    return ['function', 'module', 'variable', 'keyword', 'constant'].includes(
        value
    );
}

function isAvailability(value: string): value is Availability {
    return ['both', '2021.01', 'nightly', 'roof'].includes(value);
}

export const catalog: readonly Entry[] = entries.map((entry) => {
    const { kind, availability } = entry;
    if (
        !isKind(kind) ||
        !isAvailability(availability) ||
        !entry.description?.trim() ||
        !entry.usage?.length ||
        entry.usage.some((example) => !example.trim()) ||
        typeof entry.deprecated !== 'boolean'
    ) {
        throw new Error('Invalid built-in catalog entry for ' + entry.name);
    }
    return { ...entry, kind, availability };
});
