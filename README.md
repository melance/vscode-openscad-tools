# OpenSCAD Tools

Maintained by Lance Boudreaux.

OpenSCAD Tools (`lb.openscad-tools`) is an independent fork of [OpenSCAD for VS Code](https://github.com/Antyos/vscode-openscad). It retains the `openscad.*` settings and commands. Disable the original extension before enabling this one to avoid conflicts.

This extension builds upon the "scad" extension by `Erik Benson` and later expanded upon by GitHub user `atnbueno` <https://github.com/atnbueno/vscode-lang-scad>

## Features

This extension features:

- Syntax highlighting for:
    - Built-in OpenSCAD and user modules/functions
    - Includes customizer syntax support for Drop down boxes, Sliders, and Tabs
- Preview and Export buttons to Preview/Export files with a single click
- Snippets
- Built-in access to the OpenSCAD cheatsheet
- Code folding for modules, code blocks, arrays, parameter lists and comments
- Configurable region folding and highlighting

## Highlighting comparison

VSCode with OpenSCAD Plugin| OpenSCAD Editor
:-------------------------:|:-------------------------:
![comparison-vsc](media/screenshots/comparison-vsc.png) | ![comparison-os](media/screenshots/comparison-os.png)

Code: <https://files.openscad.org/examples/Basics/intersection.html>

## Customizer Syntax

Highlights customizer keywords in comments! As of OpenSCAD v2019.5, OpenSCAD itself does not currently do this.

![customizer-highlights](media/screenshots/customizer-highlights.png)

## Code Folding

The extension supports folding of multiline code blocks, module declarations, arrays, parameter lists, block comments and consecutive single-line comments.

Folding is based on OpenSCAD syntax and works independently of indentation.

![Code Folding](media/screenshots/code-folding.gif)

### Regions

use `// #region` and `// #endregion` comments to create custom folding regions. Regions can be named and nested.

Whitespace between the `//` and the region marker is optional. Both `//#region` and `// #region` are supported.

Region markers must appear on their own line. Leading whitespace is allowed.

Region folding and highlighting are enabled by default. To disable them, add the following to your `settings.json` file:

``` json
{
    "openscad.regions.enabled": false
}
```

### Region Colors

Region markers use the current theme's text link color by default, except in high contrast themes where the editor foreground color is used.

You can customize the color through `workbench.colorCustomizations` in your `settings.json` file:

``` json
{
    "workbench.colorCustomizations": {
        "openscad.regionForeground": "#C586C0"
    }
}
```

## Preview Files

Click the **Preview in OpenSCAD** button to instantly launch and preview your file in OpenSCAD!

Check [**usage**](#usage) section for more information.

![openscad-preview](media/screenshots/openscad-preview.gif)

## Export Files

Click the **Export Model** button to export your model to any of the supported file types! (`stl`, `3mf`, `dxf`, etc.)

You can also set a naming scheme to automatically name exported files. See [Auto-Exporting](https://github.com/Antyos/vscode-openscad/wiki/Auto-Exporting).

![openscad-export](media/screenshots/openscad-export.gif)

## Regions and documentation snippets

In a writable OpenSCAD editor, use the context menu or Command Palette.

- **OpenSCAD: Wrap with Region** wraps the selected lines (or current line) in `//#region` and `//#endregion`. Type `region` for an empty region snippet. Set `openscad.regions.enabled` to `false` to hide the command and snippet.
- **OpenSCAD: Insert Documentation Comment** inserts a comment above the module, function or variable at the cursor. You can also place the cursor on a blank line directly above it. Use Tab to move between editable fields.

The default templates use BOSL2 conventions. Override individual templates in user or workspace settings. For example, use this compact format for functions.

```json
{
    "openscad.documentationTemplates": {
        "function": [
            "/** {{name}}({{parameters}})",
            " * {{edit:Summary}}",
            "{{arguments}}",
            " */"
        ],
        "argumentsHeader": "",
        "argument": " * @param {{argument}} {{edit:Description}}"
    }
}
```

The `module`, `function` and `variable` templates are arrays of lines. Use `{{kind}}`, `{{name}}`, `{{parameters}}` (comma-separated names), `{{usage}}` and `{{edit:placeholder}}`. Put `{{arguments}}` on its own line to insert the shared heading and one row per parameter. The row also supports `{{argument}}` and `{{default}}`. With no parameters, both heading and rows disappear. Changing templates affects new comments only.

## Built-in highlighting

On dark themes, built-in modules, functions, special variables and constants use 85% opacity by default. Set `openscad.builtinDimming` to a percentage from 0 to 50 in user or workspace settings. Use `0` to disable dimming. Light and high-contrast themes keep their original colors. Local and imported overrides retain normal styling.

## Built-in hover

Hover over a built-in such as `cube()`, `sin()`, `$fn`, or `include` to see its syntax, description, and documentation link. Local declarations and imported symbols take precedence. Named-only arguments appear below the signature.

The `openscad.targetVersion` setting defaults to `2021.01`. Select `nightly` for snapshot features such as `object()` and `is_object()`. The Nightly catalog targets 2026.11.30. Add `roof` to `openscad.experimentalFeatures` to show its experimental hover. These settings do not change the preview executable or enable features in OpenSCAD.

## Library labels

Use `openscad.libraryLabels` in user or workspace settings to identify the source of declarations in hover and autocomplete documentation.

```json
{
    "openscad.libraryLabels": [
        { "path": "C:/OpenSCAD/Libraries", "library": "Local" },
        { "path": "C:/OpenSCAD/Libraries/BOSL2", "library": "BOSL2" }
    ]
}
```

The most specific absolute directory containing the declaration wins, including subdirectories. The first entry wins ties. In this example, `move()` from BOSL2 appears as `(BOSL2) module move(...)`. Unmatched files keep their existing headers. Labels do not change import paths.

## Built-in Cheatsheet

Launch the built-in OpenSCAD cheatsheet with the command `Open OpenSCAD Cheatsheet` or with the button in the status bar!

![open-cheatsheet](media/screenshots/open-cheatsheet.gif)

## Usage

**Make sure you have installed OpenSCAD here:** <https://www.openscad.org/downloads.html>

If you install OpenSCAD to the default location for you system, the extension should automatically detect it. If not, you will need to set the `openscad.launchPath` configuration option in **Settings > Extensions > OpenSCAD > Launch Path** or by adding the following line to your `settings.json` file:

``` json
{
    "someSetting": "",
    "openscad.launchPath": "path/to/openscad"
}
```

> _Note: If you are using Windows, make sure to specify the path to `openscad.exe` so the extension can properly manage open previews and exports._

To preview a `.scad` file, you can use the **Preview in OpenSCAD** command which can be accessed via the Command Pallette, the button in the editor title bar, or by right clicking the file in the title bar or explorer and choosing it from the context menu.

In OpenSCAD, make sure to have **Automatic Reload and Preview** checked under **Design > Automatic Reload and Preview**. You may also want to hide the editor and customizer panels in OpenSCAD by checking **View > Hide Editor** and **View > Hide Customizer**.

When you save your file in VSCode, OpenSCAD will automatically reload and preview the updated file.

For more information, see: [Using an external Editor with OpenSCAD](https://en.wikibooks.org/wiki/OpenSCAD_User_Manual/Using_an_external_Editor_with_OpenSCAD)

## To-Do

- Add to syntax highlighting
- Auto-naming export
    - Include ${var:x} in export format
    - Add configurable export map for each file format
    - Launch file with args (get user input for args)
- Add snippets for common things in the OpenSCAD cheat sheet
- Create language server
    - _Parameters in functions should be highlighted in contents as well_
    - _Block comment new lines keep '*' at the beginning of the line (comment continuation patterns)_
    - _Recognize modifier characters (* ! # %)_
- _Create shortcut to open `.scad` files with VSCode by default but has OpenSCAD icon_
- _Extension auto-installs its own copy of OpenSCAD_

> _Note: Italicized items on the to-do list are more challenging and I do not know when (if ever) I will get to them._

## Changelog

See the changelog [here](CHANGELOG.md).

## Contributing

Install [pnpm](https://pnpm.io/installation) and run `pnpm install` from the repository root.

### Developing with a local language core

The default install uses the pinned npm release of `openscad-language-core`. To test changes from a sibling checkout, run these commands from the extension root after installing the extension dependencies.

    pnpm --dir ../openscad-language-core install --frozen-lockfile
    pnpm --dir ../openscad-language-core build
    pnpm link ../openscad-language-core

Rebuild the core after changing its source. To return to the registry package, run the following commands.

    pnpm unlink openscad-language-core
    pnpm install --frozen-lockfile

Check `git diff -- package.json pnpm-workspace.yaml pnpm-lock.yaml` before committing. Keep local link overrides out of the release.

### Running Unit Tests

Run the unit tests from the repository root:

```sh
pnpm run test-unit
```

Unit tests are located in `src/test/unit/` and can be run without launching the VS Code Extension Development Host.

### Contributing to the Grammar

VSCode can only read tmLanguage files in `xml` or `json` format. If you want to make changes to the grammar in the `.yaml-tmlanguage` file, you will need to convert it to `.json` before VSCode can use it.

Assuming you have followed the steps above to obtain a local copy of the extension, run the `update-grammar` script to convert `syntaxes/scad.yaml-tmlanguage` to `syntaxes/scad.tmlanguage.json`
