import type { PathEntry } from './path-entry';
import type { ReadDirectory } from './read-directory';

interface CacheEntry {
    readonly expiresAt: number;
    readonly entries: Promise<readonly PathEntry[]>;
}

export class DirectoryCache {
    private readonly cache = new Map<string, CacheEntry>();

    public constructor(
        private readonly readDirectory: ReadDirectory,
        private readonly lifetime = 5000,
        private readonly now: () => number = Date.now
    ) {}

    public read(directory: string): Promise<readonly PathEntry[]> {
        const currentTime = this.now();
        const cached = this.cache.get(directory);

        if (cached && cached.expiresAt > currentTime) {
            return cached.entries;
        }

        const entries = this.readDirectory(directory).catch((error) => {
            if (this.cache.get(directory)?.entries === entries) {
                this.cache.delete(directory);
            }

            throw error;
        });

        this.cache.set(directory, {
            expiresAt: currentTime + this.lifetime,
            entries,
        });

        return entries;
    }

    public invalidate(directory: string): void {
        this.cache.delete(directory);
    }

    public clear(): void {
        this.cache.clear();
    }
}
