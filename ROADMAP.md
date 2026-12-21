# OpenSCAD Tools roadmap

Draft for discussion. Milestones describe dependencies, not release dates.

## 1. Version-aware highlighting

- [ ] Add a workspace setting for stable releases and development snapshots. Default to stable. Keep the language target independent of the executable used for preview.
- [ ] Maintain one catalog of built-in modules, functions, special variables and keywords. Record availability and source versions so snapshot support is reproducible.
- [ ] Keep TextMate highlighting as a fallback. Add semantic tokens so themes can distinguish built-ins from user declarations and calls, including functions versus modules. Document example color overrides.
- [ ] Refresh open editors when the target changes. A snapshot-only name must remain usable as a user-defined identifier in stable mode.

**Acceptance test** — Switch targets with a file open. Check a stable built-in, a snapshot-only built-in and a user function. Only the affected classification should change. Test with semantic highlighting on and off, documenting fallback limits.

## 2. Go to Definition and Find All References

- [ ] Extend the existing tokenizer and declaration parser into a shared symbol index. Start with modules and functions in one file, then add parameters, variables and nested scopes.
- [ ] Resolve names by scope and context. Use the same resolution for highlighting, navigation, hover and rename.
- [ ] Follow `include` and `use` according to their distinct visibility rules. Support relative paths and configured library directories. Handle cycles, missing files and unsaved edits.
- [ ] Support F12, Peek Definition, Shift+F12 and opening an included file from its path.

**Acceptance test** — Two files define the same helper. Navigating from a call opens the correct declaration. Reference results exclude unrelated helpers, comments and strings. Editing a dependency updates results without reloading.

## 3. Definition and documentation hover

- [ ] Show the signature, linked source file and one-based line number. Show a short definition inline when it fits.
- [ ] Attach contiguous preceding line or block comments. Stop at blank lines, region markers or intervening code. Preserve Markdown and code examples.
- [ ] Render BOSL2 documentation sections for usage, arguments and examples. Show built-in signatures and target availability from the catalog.

**Acceptance test** — Hover over an imported helper and follow its source link. The hover shows the helper's documentation without picking up the previous declaration's comments.

## 4. Rename Symbol

- [ ] Use F2 and the same resolved references as Shift+F12. Preview edits across files. Include named arguments when renaming parameters.
- [ ] Before applying a rename that affects other files, warn the user and show how many other files will change. Offer to review the affected files, proceed or cancel. Skip the warning for single-file renames.
- [ ] Reject invalid names, scope collisions, ambiguous references and edits to protected dependencies. Explain why a rename cannot proceed.

**Acceptance test** — Rename a parameter shared by name with another module's parameter. Only the intended declaration, uses and matching named arguments change. One undo restores the workspace.

**Cross-file warning test** — Rename a helper used in two other files. The warning reports two other files before any edits occur. Cancel leaves all files unchanged. Renaming a file-local helper shows no warning.

## 5. Suggested follow-ups

1. **Completion and signature help** — Suggest visible symbols, named arguments and library paths. Highlight the active parameter and show its default.
2. **Outline and workspace symbols** — Navigate large libraries by module or function name.
3. **Region assistance** — Offer a paired region snippet and flag unmatched markers with a quick fix.
4. **Linter integration** — Coordinate diagnostics and quick fixes with the standalone OpenSCAD linter to avoid duplicate reports.

## Quality checks for each milestone

Add parser fixtures and VS Code provider tests. Cover incomplete code while typing, large libraries and both desktop and web where supported. Keep folding, preview and export working. Document settings and any desktop-only limitations.
