import * as assert from 'assert';

import { DirectoryCache } from '../../completion/directory-cache';
import type { PathEntry } from '../../completion/path-entry';
import type { ReadDirectory } from '../../completion/read-directory';

suite('Directory Cache Test Suite', () => {
    const entries: PathEntry[] = [
        { name: 'std.scad', kind: 'file' },
        { name: 'shapes3d.scad', kind: 'file' },
    ];

    function createReader() {
        const calls: string[] = [];

        const reader: ReadDirectory = async (directory) => {
            calls.push(directory);
            return entries;
        };

        return { reader, calls };
    }

    suite('Caching', () => {
        test('Returns directory entries', async () => {
            const { reader } = createReader();
            const cache = new DirectoryCache(reader);

            const result = await cache.read('BOSL2');

            assert.deepStrictEqual(result, entries);
        });

        test('Caches repeated directory reads', async () => {
            const { reader, calls } = createReader();
            const cache = new DirectoryCache(reader);

            await cache.read('BOSL2');
            await cache.read('BOSL2');
            await cache.read('BOSL2');

            assert.strictEqual(calls.length, 1);
        });

        test('Caches directories independently', async () => {
            const { reader, calls } = createReader();
            const cache = new DirectoryCache(reader);

            await cache.read('BOSL2');
            await cache.read('Tools');
            await cache.read('BOSL2');
            await cache.read('Tools');

            assert.deepStrictEqual(calls, ['BOSL2', 'Tools']);
        });

        test('Shares concurrent requests', async () => {
            const { reader, calls } = createReader();
            const cache = new DirectoryCache(reader);

            const first = cache.read('BOSL2');
            const second = cache.read('BOSL2');

            assert.strictEqual(first, second);

            await Promise.all([first, second]);

            assert.strictEqual(calls.length, 1);
        });

        test('Caches empty directory listings', async () => {
            let calls = 0;

            const cache = new DirectoryCache(async () => {
                calls++;
                return [];
            });

            await cache.read('empty');
            await cache.read('empty');

            assert.strictEqual(calls, 1);
        });
    });

    suite('Expiration', () => {
        test('Uses cached entries before expiration', async () => {
            const { reader, calls } = createReader();
            let time = 0;

            const cache = new DirectoryCache(reader, 5000, () => time);

            await cache.read('BOSL2');

            time = 4999;

            await cache.read('BOSL2');

            assert.strictEqual(calls.length, 1);
        });

        test('Refreshes entries at expiration', async () => {
            const { reader, calls } = createReader();
            let time = 0;

            const cache = new DirectoryCache(reader, 5000, () => time);

            await cache.read('BOSL2');

            time = 5000;

            await cache.read('BOSL2');

            assert.strictEqual(calls.length, 2);
        });

        test('Refreshes entries after expiration', async () => {
            const { reader, calls } = createReader();
            let time = 0;

            const cache = new DirectoryCache(reader, 5000, () => time);

            await cache.read('BOSL2');

            time = 6000;

            await cache.read('BOSL2');

            assert.strictEqual(calls.length, 2);
        });

        test('Restarts expiration after refreshing', async () => {
            const { reader, calls } = createReader();
            let time = 0;

            const cache = new DirectoryCache(reader, 5000, () => time);

            await cache.read('BOSL2');

            time = 6000;
            await cache.read('BOSL2');

            time = 10_000;
            await cache.read('BOSL2');

            assert.strictEqual(calls.length, 2);
        });

        test('Supports a custom cache lifetime', async () => {
            const { reader, calls } = createReader();
            let time = 0;

            const cache = new DirectoryCache(reader, 100, () => time);

            await cache.read('BOSL2');

            time = 101;

            await cache.read('BOSL2');

            assert.strictEqual(calls.length, 2);
        });

        test('Disables caching with a zero lifetime', async () => {
            const { reader, calls } = createReader();

            const cache = new DirectoryCache(reader, 0);

            await cache.read('BOSL2');
            await cache.read('BOSL2');

            assert.strictEqual(calls.length, 2);
        });
    });

    suite('Invalidation', () => {
        test('Invalidates a specific directory', async () => {
            const { reader, calls } = createReader();
            const cache = new DirectoryCache(reader);

            await cache.read('BOSL2');

            cache.invalidate('BOSL2');

            await cache.read('BOSL2');

            assert.strictEqual(calls.length, 2);
        });

        test('Preserves other cached directories', async () => {
            const { reader, calls } = createReader();
            const cache = new DirectoryCache(reader);

            await cache.read('BOSL2');
            await cache.read('Tools');

            cache.invalidate('BOSL2');

            await cache.read('BOSL2');
            await cache.read('Tools');

            assert.deepStrictEqual(calls, ['BOSL2', 'Tools', 'BOSL2']);
        });

        test('Clears all cached directories', async () => {
            const { reader, calls } = createReader();
            const cache = new DirectoryCache(reader);

            await cache.read('BOSL2');
            await cache.read('Tools');

            cache.clear();

            await cache.read('BOSL2');
            await cache.read('Tools');

            assert.strictEqual(calls.length, 4);
        });

        test('Allows invalidating an unknown directory', () => {
            const { reader } = createReader();
            const cache = new DirectoryCache(reader);

            assert.doesNotThrow(() => cache.invalidate('unknown'));
        });
    });

    suite('Error handling', () => {
        test('Propagates directory read errors', async () => {
            const cache = new DirectoryCache(async () => {
                throw new Error('Access denied');
            });

            await assert.rejects(cache.read('restricted'), /Access denied/);
        });

        test('Does not cache failed reads', async () => {
            let calls = 0;

            const cache = new DirectoryCache(async () => {
                calls++;

                if (calls === 1) {
                    throw new Error('Directory unavailable');
                }

                return entries;
            });

            await assert.rejects(cache.read('BOSL2'));

            const result = await cache.read('BOSL2');

            assert.deepStrictEqual(result, entries);
            assert.strictEqual(calls, 2);
        });

        test('Preserves a newer entry when an older request fails', async () => {
            let rejectFirst!: (error: Error) => void;
            let calls = 0;

            const cache = new DirectoryCache(() => {
                calls++;

                if (calls === 1) {
                    return new Promise<readonly PathEntry[]>((_, reject) => {
                        rejectFirst = reject;
                    });
                }

                return Promise.resolve(entries);
            });

            const first = cache.read('BOSL2');

            cache.invalidate('BOSL2');

            await cache.read('BOSL2');

            rejectFirst(new Error('Old request failed'));

            await assert.rejects(first);

            await cache.read('BOSL2');

            assert.strictEqual(calls, 2);
        });
    });
});
