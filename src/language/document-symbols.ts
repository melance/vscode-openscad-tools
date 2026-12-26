import { type ParseResult, symbols } from 'openscad-language-core';

export interface OutlineSymbol {
    name: string;
    kind: 'module' | 'function' | 'variable';
    start: number;
    end: number;
    nameStart: number;
    nameEnd: number;
    children: OutlineSymbol[];
}

interface Statement {
    span: { end: { char: number } };
    child?: Statement | null;
    thenBranch?: Statement | null;
    elseBranch?: Statement | null;
}

// A transform's own span ends at its argument list. Follow its child to
// include the complete statement, including an unbraced conditional body.
function statementEnd(statement: Statement): number {
    const last =
        statement.elseBranch ?? statement.thenBranch ?? statement.child;
    return last ? statementEnd(last) : statement.span.end.char;
}

export function documentSymbols(result: ParseResult): OutlineSymbol[] {
    if (!result.ast) return [];
    const roots: OutlineSymbol[] = [];
    const parents: OutlineSymbol[] = [];
    for (const site of symbols(result.ast).declarations) {
        const {
            kind,
            name,
            declarationNode: node,
            assignmentNode: assignment,
        } = site;
        if (kind === 'parameter') continue;
        // Skip temporary bindings in let(), loops and comprehensions.
        if (!node && !assignment?.tokens.semicolon) continue;
        const span = site.token.span;
        const start = node?.span.start.char ?? span.start.char;
        const end = node
            ? 'stmt' in node
                ? statementEnd(node.stmt)
                : node.span.end.char
            : assignment?.tokens.semicolon?.span.end.char;
        if (end === undefined || start > span.start.char || end < span.end.char)
            continue;
        const item: OutlineSymbol = {
            name,
            kind,
            start,
            end,
            nameStart: span.start.char,
            nameEnd: span.end.char,
            children: [],
        };
        // The symbol index visits declarations in source order, parent first.
        while (parents.length && parents[parents.length - 1].end < end)
            parents.pop();
        (parents.at(-1)?.children ?? roots).push(item);
        if (kind === 'module') parents.push(item);
    }
    return roots;
}
