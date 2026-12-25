import { dirname, isAbsolute, normalize, resolve } from 'node:path';

import type { PathEntry } from './path-entry';
import type { ReadDirectory } from './read-directory';

/**
 * Retrieves directory entries from all applicable
 * OpenSCAD import locations.
 */
export async function getPathEntries(
    sourceFile: string,
    directory: string,
    libraryPaths: readonly string[],
    readDirectory: ReadDirectory
): Promise<PathEntry[]> {
    const directories = isAbsolute(directory)
        ? [normalize(directory)]
        : [dirname(sourceFile), ...libraryPaths].map((root) =>
              resolve(root, directory)
          );

    const uniqueDirectories = [...new Set(directories)];

    const results = await Promise.allSettled(
        uniqueDirectories.map((candidate) => readDirectory(candidate))
    );

    const entries: PathEntry[] = [];

    for (const result of results) {
        if (result.status === 'fulfilled') {
            entries.push(...result.value);
        }
    }

    return entries;
}
