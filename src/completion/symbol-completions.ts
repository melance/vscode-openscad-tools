import type { BuiltinOptions } from '../hover/builtin-hover';
import { findBracketPairs } from '../parser/bracket-parser';
import { type Token, tokenize } from '../parser/tokenizer';
import { builtinCompletions } from './builtin-completions';
import { importsFrom } from './imported-completions';
import { argumentPosition } from './named-arguments';
import { visibleValues } from './visible-values';

export interface LocalCallable {
    kind: 'module' | 'function';
    name: string;
    signature: string;
    parameters: string;
    declaration: number;
}

// Keep references to the enclosing scopes so later declarations are visible too.
// Track braces separately from calls, which are often incomplete while typing.
function localCallables(
    tokens: readonly Token[],
    text: string,
    offset: number,
    kind: LocalCallable['kind']
) {
    const closes = new Map(
        findBracketPairs(tokens).map((pair) => [pair.open, pair.close])
    );
    type Scope = Map<string, LocalCallable>;
    const scopes: Scope[] = [new Map()];
    let visible: Scope[] | undefined;
    for (const [index, token] of tokens.entries()) {
        if (!visible && token.start >= offset) visible = scopes.slice();
        if (token.value === '{') scopes.push(new Map());
        if (token.value === '}' && scopes.length > 1) scopes.pop();
        if (token.value !== kind) continue;
        const name = tokens[index + 1];
        const open = tokens[index + 2];
        if (name?.kind !== 'identifier' || open?.value !== '(') continue;
        const close = closes.get(open);
        if (!close) continue;
        scopes[scopes.length - 1].set(name.value, {
            kind,
            name: name.value,
            signature: text.slice(token.start, close.end),
            parameters:
                tokens[index + 3] === close
                    ? ''
                    : text.slice(open.end, close.start),
            declaration: name.start,
        });
    }
    return new Map((visible ?? scopes).flatMap((scope) => [...scope]));
}

export function symbolCompletions(
    text: string,
    offset: number,
    options: BuiltinOptions = {}
) {
    const context = builtinCompletions(text, offset, options);
    if (!context) return;
    const tokens = tokenize(text).filter(
        (t) => t.kind !== 'lineComment' && t.kind !== 'blockComment'
    );
    const special = text[context.start] === '$';
    const locals = special
        ? new Map<string, LocalCallable>()
        : localCallables(
              tokens,
              text,
              offset,
              context.statement ? 'module' : 'function'
          );
    const values = visibleValues(tokens, offset);
    for (const name of values.keys()) {
        if (special && !name.startsWith('$')) values.delete(name);
        else if (!context.statement) locals.delete(name);
    }
    const builtins = context.entries.filter((entry) => {
        if (entry.kind === 'module') return !locals.has(entry.name);
        if (entry.kind === 'keyword') return true;
        return (
            !values.has(entry.name) &&
            !(entry.kind === 'function' && locals.has(entry.name))
        );
    });
    const position = argumentPosition(tokens, context.start, context.end);
    const caller =
        position && builtinCompletions(text, position.callee.start, options);
    const kind = caller?.statement
        ? ('module' as const)
        : ('function' as const);
    const call =
        position && caller
            ? {
                  position,
                  kind,
                  local: localCallables(
                      tokens,
                      text,
                      position.callee.start,
                      kind
                  ).get(position.callee.value),
                  builtin: caller.entries.find(
                      (e) => e.kind === kind && e.name === position.callee.value
                  ),
              }
            : undefined;
    return {
        ...context,
        call,
        special,
        imports: importsFrom(tokens),
        entries: [...values.values(), ...locals.values(), ...builtins],
    };
}
