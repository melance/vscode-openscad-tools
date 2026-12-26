import type { Token } from '../parser/tokenizer';

export interface Value {
    kind: 'variable' | 'parameter';
    name: string;
    signature: string;
    declaration: number;
    parameters?: undefined;
}

type Bindings = Map<string, Value>;
interface Frame {
    delimiter: string;
    bindings: Bindings;
    // Bindings introduced by a header apply to the following body only.
    body: Bindings;
    header?: Value['kind'];
    pending?: Value;
}

function frame(delimiter: string, header?: Value['kind']): Frame {
    return { delimiter, header, bindings: new Map(), body: new Map() };
}

function commit(scope: Frame) {
    const value = scope.pending;
    if (value) scope.bindings.set(value.name, value);
    scope.pending = undefined;
}

// Work from tokens so suggestions survive an unfinished call or missing brace.
export function visibleValues(tokens: readonly Token[], offset: number) {
    const stack = [frame('{')];
    let active: Bindings[] | undefined;
    for (const [i, t] of tokens.entries()) {
        const scope = stack[stack.length - 1];
        if (!active && t.start >= offset) {
            for (const open of stack) open.pending = undefined;
            active = stack.flatMap((s) => [
                s.delimiter === '{' ? s.bindings : new Map(s.bindings),
                new Map(s.body),
            ]);
        }
        const prev = tokens[i - 1]?.value;
        const before = tokens[i - 2]?.value;
        if (t.value === '(' || t.value === '[' || t.value === '{') {
            const header =
                t.value !== '('
                    ? undefined
                    : before === 'module' ||
                        before === 'function' ||
                        prev === 'function'
                      ? 'parameter'
                      : ['let', 'for', 'intersection_for', 'assign'].includes(
                              prev
                          )
                        ? 'variable'
                        : undefined;
            stack.push(frame(t.value, header));
        } else if ([')', ']', '}'].includes(t.value)) {
            if (stack.length === 1) continue;
            stack.pop();
            const parent = stack[stack.length - 1];
            if (scope.header) {
                commit(scope);
                for (const [name, value] of scope.bindings)
                    parent.body.set(name, value);
            }
            if (t.value === '}') parent.body.clear();
        } else if (t.value === ',' || t.value === ';') {
            commit(scope);
            scope.body.clear();
        } else if (t.kind === 'identifier') {
            const assignment = tokens[i + 1]?.value === '=';
            const binding =
                scope.header &&
                (prev === '(' || prev === ',' || prev === ';') &&
                (assignment || scope.header === 'parameter');
            const variable =
                scope.delimiter === '{' &&
                assignment &&
                (!prev ||
                    [';', '{', '}'].includes(prev) ||
                    tokens[i - 1]?.kind === 'includePath');
            if (!binding && !variable) continue;
            const kind = binding && scope.header ? scope.header : 'variable';
            const value: Value = {
                name: t.value,
                kind,
                signature: kind + ' ' + t.value,
                declaration: t.start,
            };
            // Delay visibility until after the initializer so an outer value remains accessible.
            if (t.start !== offset) scope.pending = value;
        }
    }
    const visible = active ?? stack.flatMap((s) => [s.bindings, s.body]);
    return new Map(visible.flatMap((s) => [...s]));
}
