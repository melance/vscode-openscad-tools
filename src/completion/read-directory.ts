import type { PathEntry } from './path-entry';

export type ReadDirectory = (
    directory: string
) => Promise<readonly PathEntry[]>;
