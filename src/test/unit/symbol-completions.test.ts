import * as assert from 'node:assert/strict';

import { symbolCompletions } from '../../completion/symbol-completions';

suite('Current file autocomplete', () => {
    function entries(source: string) {
        return (
            symbolCompletions(source.replace('|', ''), source.indexOf('|'))
                ?.entries ?? []
        );
    }
    function names(source: string) {
        return entries(source)
            .filter(
                (e) =>
                    'signature' in e &&
                    (e.kind === 'module' || e.kind === 'function')
            )
            .map((e) => e.name);
    }
    test('finds forward declarations and unbraced modules', () => {
        assert.deepEqual(
            names(
                'cu| \nmodule custom(x=[1,2]) cube(x); function customF()=1;'
            ),
            ['custom']
        );
    });
    test('separates same-name functions and modules in incomplete expressions', () => {
        const result = entries(
            'module shape(){} function shape(x=sin(3))=x; cube([sh|'
        ).find((e) => e.name === 'shape');
        assert.equal(result?.kind, 'function');
        assert.equal(result?.parameters, 'x=sin(3)');
    });
    test('keeps enclosing and recursive calls but excludes sibling blocks', () => {
        assert.deepEqual(
            names(
                'module a(){module hidden(){}} module b(){ if(true){ | } module child(){} }'
            ),
            ['a', 'b', 'child']
        );
        assert.deepEqual(names('module a(){module hidden(){}} |'), ['a']);
    });
    test('prefers innermost declaration over file and built-in names', () => {
        const matches = entries(
            'module cube(a){} module outer(){module cube(b){} cu|}'
        ).filter((e) => e.name === 'cube');
        assert.equal(matches.length, 1);
        assert.equal(matches[0].parameters, 'b');
    });
    test('ignores comments, strings, anonymous functions and unfinished declarations', () => {
        assert.deepEqual(
            names(
                '/* module fake(){} */ echo("module fake(){}"); module bad( ; |'
            ),
            []
        );
        assert.deepEqual(names('f=function(x)x; x=|'), []);
    });
    test('respects special variable and path contexts', () => {
        for (const position of [
            'x=$|',
            'include <foo|',
            '// |',
            'module |',
            'obj.|',
        ])
            assert.deepEqual(
                names('function f()=1; module m(){} ' + position),
                []
            );
    });
});
