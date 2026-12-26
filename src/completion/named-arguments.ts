import { type Token, tokenize } from '../parser/tokenizer';

function code(t: Token) {
    return t.kind !== 'lineComment' && t.kind !== 'blockComment';
}

// Split only at commas owned by this call, including when the closing ')' is missing.
export function parts(tokens: readonly Token[], first: number) {
    const groups: Token[][] = [[]];
    let depth = 0;
    for (let i = first; i < tokens.length; i++) {
        const t = tokens[i];
        if (!depth && [';', ')', ']', '}'].includes(t.value)) break;
        if (!depth && t.value === ',') {
            groups.push([]);
            continue;
        }
        if (['(', '[', '{'].includes(t.value)) depth++;
        if ([')', ']', '}'].includes(t.value)) depth--;
        groups[groups.length - 1].push(t);
    }
    return groups;
}

export function argumentPosition(
    tokens: readonly Token[],
    start: number,
    end: number
) {
    const stack: number[] = [];
    let i = 0;
    for (; i < tokens.length && tokens[i].start < start; i++) {
        const t = tokens[i];
        if (['(', '[', '{'].includes(t.value)) stack.push(i);
        else if ([')', ']', '}'].includes(t.value)) stack.pop();
    }
    const open = stack.at(-1);
    if (
        open === undefined ||
        tokens[open].value !== '(' ||
        !['(', ','].includes(tokens[i - 1]?.value)
    )
        return;
    const callee = tokens[open - 1];
    if (
        callee?.kind !== 'identifier' ||
        ['module', 'function', '.'].includes(tokens[open - 2]?.value)
    )
        return;
    const groups = parts(tokens, open + 1);
    const used = new Set<string>();
    let positional = 0;
    let existingEquals = false;
    for (const group of groups) {
        const first = group[0];
        if (!first) continue;
        if (
            (first.start === start && first.end === end) ||
            (first === tokens[i] && first.value === '=')
        ) {
            const next = first.value === '=' ? first : group[1];
            if (next && next.value !== '=') return;
            existingEquals = next?.value === '=';
            continue;
        }
        if (first.kind === 'identifier' && group[1]?.value === '=')
            used.add(first.value);
        else if (first.start < start) positional++;
    }
    return { callee, used, positional, existingEquals };
}

export interface ArgumentItem {
    kind: 'argument';
    name: string;
    detail: string;
    insertion: string;
    parameters?: undefined;
}

export function argumentItems(
    position: NonNullable<ReturnType<typeof argumentPosition>>,
    signature: { parameters?: string; named?: string }
): ArgumentItem[] {
    const items: ArgumentItem[] = [];
    const seen = new Set(position.used);
    function add(text: string, skip: number) {
        for (const [index, group] of parts(
            tokenize(text).filter(code),
            0
        ).entries()) {
            const first = group[0];
            if (
                index < skip ||
                first?.kind !== 'identifier' ||
                seen.has(first.value)
            )
                continue;
            const name = first.value;
            seen.add(name);
            items.push({
                kind: 'argument',
                name: name + '=',
                detail: text.slice(first.start, group[group.length - 1].end),
                insertion: position.existingEquals ? name : name + '=',
            });
        }
    }
    add(signature.parameters ?? '', position.positional);
    add(signature.named ?? '', 0);
    return items;
}
