import * as assert from 'node:assert/strict';

import { symbolCompletions } from '../../completion/symbol-completions';

suite('Value autocomplete', () => {
    function values(code: string) {
        return (
            symbolCompletions(code.replace('|', ''), code.indexOf('|'))
                ?.entries ?? []
        ).filter(
            (e) =>
                'declaration' in e &&
                (e.kind === 'variable' || e.kind === 'parameter')
        );
    }
    function names(code: string) {
        return values(code)
            .map((e) => e.name)
            .sort();
    }
    test('separates anonymous parameters from the assigned variable', () => {
        assert.deepEqual(names('f=function(x) x+|;'), ['x']);
        assert.deepEqual(names('f=function(x) x; echo(|);'), ['f']);
    });
    test('includes enclosing scopes and later declarations', () => {
        assert.deepEqual(
            names(
                'a=1; module m(p,q=[1,2]){ b=3; if(true){echo(|);} c=4;} z=0;'
            ),
            ['a', 'b', 'c', 'p', 'q', 'z']
        );
    });
    test('hides siblings and expired parameters', () => {
        assert.deepEqual(
            names(
                'module m(a){x=3;} module n(b) cube(b); function f(t)=t; echo(|);'
            ),
            []
        );
    });
    test('retains defaulted parameters in an unfinished function body', () => {
        assert.deepEqual(names('function f(a,b=max(1,2))=sin(a+|'), ['a', 'b']);
    });
    test('keeps named arguments out of scope', () => {
        assert.deepEqual(names('x=1; cube(size=[x,2,3], center=|);'), ['x']);
    });
    test('prefers a parameter to a global and a builtin', () => {
        const code = 'PI=3; function f(PI)=|;';
        const matches = values(code).filter((e) => e.name === 'PI');
        assert.equal(matches.length, 1);
        assert.equal(matches[0].kind, 'parameter');
    });
    test('keeps the outer value visible inside an initializer', () => {
        const item = values('x=3; module m(){x=|+1;}')[0];
        assert.ok(item && 'declaration' in item);
        assert.equal(item.declaration, 0);
    });
    test('includes earlier bindings and drops them after the body', () => {
        assert.deepEqual(names('x=let(a=1,b=|) b;'), ['a']);
        assert.deepEqual(names('x=[for(i=[1:3]) let(j=i+1) |];'), ['i', 'j']);
        assert.deepEqual(names('for(i=[1:3]) {a=i;} echo(|);'), []);
    });
    test('filters special variables and replaces builtins without adding call snippets', () => {
        const code = '$fn=12; $custom=5; ordinary=3; echo($|);';
        assert.deepEqual(names(code), ['$custom', '$fn']);
        const items = symbolCompletions(
            code.replace('|', ''),
            code.indexOf('|')
        )?.entries.filter((e) => e.name === '$fn');
        assert.equal(items?.length, 1);
        assert.equal(items?.[0].parameters, undefined);
    });
});
