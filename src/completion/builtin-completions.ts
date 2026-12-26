import { availableBuiltins, type BuiltinOptions } from '../hover/builtin-hover';
import { tokenize } from '../parser/tokenizer';

const statementKeywords = new Set([
    'include',
    'use',
    'module',
    'function',
    'intersection_for',
    'else',
]);
const expressionKeywords = new Set(['each', 'true', 'false', 'undef']);

export function builtinCompletions(
    text: string,
    offset: number,
    options: BuiltinOptions = {}
) {
    const prefix =
        /\$?[A-Za-z_]\w*$|\$$/.exec(text.slice(0, offset))?.[0] ?? '';
    const start = offset - prefix.length;
    const end = offset + (/^\w+/.exec(text.slice(offset))?.[0].length ?? 0);
    const tokens = tokenize(text.slice(0, start));
    const last = tokens.at(-1);
    if (
        last?.end === start &&
        (last.kind === 'lineComment' ||
            (last.kind === 'blockComment' && !last.value.endsWith('*/')) ||
            (last.kind === 'includePath' && !last.value.endsWith('>')) ||
            (last.kind === 'string' &&
                !/^"(?:\\[\s\S]|[^"\\])*"$/.test(last.value)))
    )
        return;
    let statement = true;
    const stack: boolean[] = [];
    let previous = '';
    // Closing a transform restores statement context for its child.
    for (const t of tokens) {
        if (t.kind === 'lineComment' || t.kind === 'blockComment') continue;
        previous = t.value;
        if (t.value === '(' || t.value === '[' || t.value === '{') {
            stack.push(statement);
            statement = t.value === '{';
        } else if ([')', ']', '}'].includes(t.value))
            statement = stack.pop() ?? true;
        else if (t.value === ';' || t.kind === 'includePath') statement = true;
        else if (t.value === '=') statement = false;
    }
    if (['.', 'module', 'function', 'include', 'use'].includes(previous))
        return;
    const hasCall = /^\s*\(/.test(text.slice(end));
    const entries = availableBuiltins(options).filter((e) => {
        if (prefix.startsWith('$')) return e.name.startsWith('$');
        if (e.kind === 'keyword')
            return !(statement ? expressionKeywords : statementKeywords).has(
                e.name
            );
        if (e.kind === 'variable') return true;
        return statement ? e.kind === 'module' : e.kind !== 'module';
    });
    return { start, end, hasCall, statement, entries };
}
