import * as assert from 'node:assert/strict';
import { posix, win32 } from 'node:path';

import { libraryLabels } from '../../hover/library-labels';

suite('Library labels', () => {
    test('matches Windows directory boundaries, case and mixed separators', () => {
        const prefix = libraryLabels(
            [{ path: 'C:\\Libs\\BOSL2\\', library: 'BOSL2' }],
            win32
        );
        assert.equal(prefix('c:/libs/Bosl2/sub/move.scad'), '(BOSL2) ');
        assert.equal(prefix('C:/Libs/BOSL2-extra/move.scad'), '');
        assert.equal(prefix('C:/Libs/BOSL2/../local.scad'), '');
        assert.equal(prefix('D:/Libs/BOSL2/move.scad'), '');
    });
    test('prefers the most specific directory and keeps the first duplicate', () => {
        const prefix = libraryLabels(
            [
                { path: '/libs', library: 'All' },
                { path: '/libs/tools', library: 'Tools' },
                { path: '/libs/tools/', library: 'Other' },
            ],
            posix
        );
        assert.equal(prefix('/libs/tools/nested/test.scad'), '(Tools) ');
        assert.equal(prefix('/libs/Tools/test.scad'), '(All) ');
        assert.equal(prefix('/Libs/tools/test.scad'), '');
    });
    test('ignores malformed settings and unmatched files', () => {
        for (const settings of [
            undefined,
            {},
            [],
            [
                null,
                { path: 'relative', library: 'Relative' },
                { path: '/libs', library: '   ' },
                { path: '/libs', library: 4 },
            ],
        ]) {
            assert.equal(libraryLabels(settings, posix)('/libs/file.scad'), '');
        }
    });
});
