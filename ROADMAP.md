# OpenSCAD Tools — Updated Roadmap

**Current version:** `1.3.2`  
**Language core:** `openscad-language-core@0.1.0`

The original roadmap is considerably behind our implementation. Most of the foundational language features are now complete.

## Phase 1 — Editor foundations ✅

- [x] Syntax highlighting
- [x] Stable and Nightly target versions
- [x] Experimental feature configuration
- [x] Built-in symbol dimming
- [x] Bracket folding
- [x] Configurable region folding
- [x] Region highlighting
- [x] OpenSCAD preview (`F5`)
- [x] Output channel
- [x] Export functionality
- [x] Cheatsheet

## Phase 2 — Language intelligence ✅

- [x] Shared language parser
- [x] Symbol indexing
- [x] Nested scope resolution
- [x] Library document caching
- [x] Recursive library resolution
- [x] Distinct `include` and `use` visibility rules
- [x] Built-in catalog stored in JSON
- [x] Version-aware built-in availability
- [x] Standalone language-core npm package

## Phase 3 — Hover and documentation ✅

- [x] Module and function declarations
- [x] Variables and parameters
- [x] Local and imported symbols
- [x] Built-in documentation
- [x] BOSL2 documentation formatting
- [x] Standard preceding comments
- [x] Argument tables
- [x] Usage and examples
- [x] Deprecated built-in metadata
- [x] Clickable source locations
- [x] Configurable library prefixes
- [x] Built-in prefixes

## Phase 4 — IntelliSense and navigation ✅

- [x] Built-in autocomplete
- [x] Local symbol autocomplete
- [x] Imported symbol autocomplete
- [x] Named argument completion
- [x] Library path completion
- [x] Signature help
- [x] Go to Definition (`F12`)
- [x] Find All References (`Shift+F12`)
- [x] Rename Symbol (`F2`)
- [x] Document Symbols
- [x] Outline view
- [x] Breadcrumbs

## Phase 5 — Editing productivity ✅

- [x] Wrap with Region
- [x] Respect disabled region settings
- [x] Insert documentation comment
- [x] Configurable documentation templates
- [x] Default BOSL2 documentation template
- [x] Prevent duplicate documentation insertion

## Phase 6 — Architecture and distribution ✅

- [x] Separate language core repository
- [x] Publish language core to npm
- [x] Replace local package dependency
- [x] Resolve pnpm supply-chain configuration
- [x] Clean ESLint results
- [x] 317 passing unit tests
- [x] 4 passing integration tests
- [x] Production Webpack builds
- [x] VSIX packaging and installation verification

---

# Remaining roadmap

## Phase 7 — Workspace and library intelligence

- [ ] Workspace Symbols (`Ctrl+T`)
  - [ ] Search modules, functions and variables
  - [ ] Display containing file and scope
  - [ ] Support multi-root workspaces
  - [ ] Respect workspace exclusions
  - [ ] Update indexes incrementally
- [ ] Configurable additional library search directories
- [ ] Library-level documentation hover (`LibFile`)
- [ ] Go to Definition on import paths, if not already covered
- [ ] Library indexing performance improvements
- [ ] Review cross-file rename safeguards
- [ ] Protect external libraries from unintended renames

## Phase 8 — Diagnostics and linter integration

- [ ] Integrate my existing OpenSCAD linter
- [ ] Problems panel integration
- [ ] Configurable diagnostic severity
- [ ] Respect `.openscadlintrc.json`
- [ ] Quick fixes
- [ ] Fix all applicable problems
- [ ] Folder-level exclusions
- [ ] Inline suppression
- [ ] Missing library diagnostics
- [ ] Unresolved symbol diagnostics
- [ ] Invalid named argument diagnostics
- [ ] Deprecated built-in warnings
- [ ] Unmatched region diagnostics

## Phase 9 — Customizer support

- [x] Detect Customizer-exposed variables
- [x] Identify Customizer sections
- [x] Parse Customizer metadata
- [x] Display Customizer information in hover
- [x] Display allowed values and ranges
- [ ] Offer autocomplete for enumerated values
- [ ] Customizer metadata validation

## Phase 10 — Advanced editing

- [ ] OpenSCAD document formatting
- [ ] Format selection
- [ ] Format on save
- [ ] Extract selection into module
- [ ] Extract selection into function
- [ ] Extract expression into variable
- [ ] Organize library imports
- [ ] Identify unused imports
- [ ] Additional configurable snippets
- [ ] Inlay hints for positional arguments

## Phase 11 — Preview and rendering

- [ ] Automatic preview refresh on save
- [ ] Improved compiler error navigation
- [ ] Clickable output channel diagnostics
- [ ] Rendering progress indication
- [ ] Render cancellation
- [ ] Configurable rendering backend
- [ ] Customizer preset selection
- [ ] Batch export

## Phase 12 — Marketplace release

- [ ] Update README
- [ ] Update roadmap
- [ ] Document all configuration settings
- [ ] Document keyboard shortcuts
- [ ] Feature screenshots and demonstrations
- [ ] Review extension packaging exclusions
- [ ] GitHub Actions CI
- [ ] Automated VSIX generation
- [ ] Marketplace publishing
- [ ] Open VSX publishing

---

## Deferred ideas

These are worth retaining without committing to implementation yet.

- Expandable hover documentation using `+/-`
- Full semantic highlighting
- Integrated Customizer panel
- Library dependency visualization
- User-defined documentation parsers
- CodeLens reference counts
- Integrated OpenSCAD rendering preview

## Recommended development order

| Priority | Feature | Estimated effort |
|---|---|---|
| 1 | Workspace Symbols | Medium |
| 2 | Additional library search paths | Small |
| 3 | Library documentation hover | Small |
| 4 | Rename safeguards review | Medium |
| 5 | Linter integration | Medium–Large |
| 6 | Customizer awareness | Medium |
| 7 | Marketplace preparation | Medium |
| 8 | Advanced editing | Large |
| 9 | Preview enhancements | Medium–Large |

I'd consider **Phases 7 and 8 the primary targets for our next substantial release**. Customizer awareness would also be a particularly useful differentiating feature.

This is a proposed updated roadmap based on the repository and our previous discussions. I haven't modified `ROADMAP.md` yet.