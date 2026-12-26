/**-----------------------------------------------------------------------------
 * Extension
 *
 * Main file for activating extension
 *----------------------------------------------------------------------------*/

import * as vscode from 'vscode';

import { Cheatsheet } from 'src/cheatsheet/cheatsheet-panel';
import { OpenscadExecutableManager } from 'src/preview/openscad-exe';
import { PreviewManager } from 'src/preview/preview-manager';
import { registerBuiltinDimming } from './builtins/builtin-dimming';
import { registerSymbolCompletion } from './completion/builtin-provider';
import { registerPathCompletion } from './completion/path-completion-provider';
import { registerSignatureHelp } from './completion/signature-provider';
import { registerFolding } from './folding/folding-provider';
import { registerHover } from './hover/hover-provider';
import { registerDefinition } from './language/definition-provider';
import { registerDocumentSymbols } from './language/document-symbol-provider';
import { registerReferences } from './language/reference-provider';
import { registerRename } from './language/rename-provider';
import { LoggingService } from './logging-service';
import { registerRegionCompletion } from './snippets/region-completion';
import { registerSnippets } from './snippets/snippet-commands';

const extensionName = process.env.EXTENSION_NAME || 'lb.openscad-tools';
const extensionVersion = process.env.EXTENSION_VERSION || '0.0.0';

/** Called when extension is activated */
export function activate(context: vscode.ExtensionContext): void {
    const loggingService = new LoggingService();

    loggingService.logInfo(`Activating ${extensionName} v${extensionVersion}`);

    /** New launch object */
    const executableManager = new OpenscadExecutableManager(
        loggingService,
        context
    );

    const previewManager = new PreviewManager(
        loggingService,
        context,
        executableManager
    );

    // Register commands
    const commands = [
        vscode.commands.registerCommand(Cheatsheet.csCommandId, () =>
            Cheatsheet.createOrShowPanel(context.extensionUri)
        ),
        vscode.commands.registerCommand(
            'openscad.preview',
            (mainUri, allUris) => previewManager.openFile(mainUri, allUris)
        ),
        vscode.commands.registerCommand(
            'openscad.exportByType',
            (mainUri, allUris) => previewManager.exportFile(mainUri, allUris)
        ),
        vscode.commands.registerCommand(
            'openscad.exportByConfig',
            (mainUri, allUris) =>
                previewManager.exportFile(mainUri, allUris, 'auto')
        ),
        vscode.commands.registerCommand(
            'openscad.exportWithSaveDialogue',
            (mainUri, allUris) =>
                previewManager.exportFile(mainUri, allUris, 'auto', true)
        ),
        vscode.commands.registerCommand('openscad.kill', () =>
            previewManager.kill()
        ),
        vscode.commands.registerCommand('openscad.autoKill', () =>
            previewManager.kill(true)
        ),
        vscode.commands.registerCommand('openscad.killAll', () =>
            previewManager.killAll()
        ),
        vscode.commands.registerCommand('openscad.showOutput', () => {
            loggingService.show();
        }),
    ];

    registerFolding(context);
    registerRegionCompletion(context);
    registerSnippets(context);
    registerBuiltinDimming(context, executableManager);
    registerDocumentSymbols(context);
    registerHover(context, executableManager);
    registerDefinition(context, executableManager);
    registerReferences(context, executableManager);
    registerRename(context, executableManager);
    registerSymbolCompletion(context, executableManager);
    registerSignatureHelp(context, executableManager);
    registerPathCompletion(context, executableManager);

    // Register commands, event listeners, and status bar item
    context.subscriptions.push(
        ...commands,
        Cheatsheet.getStatusBarItem(),
        vscode.window.onDidChangeActiveTextEditor(onDidChangeActiveTextEditor),
        vscode.workspace.onDidChangeConfiguration(onDidChangeConfiguration)
    );
    // onDidChangeConfiguration();

    // Update status bar item once at start
    Cheatsheet.updateStatusBar();

    // Register serializer event action to recreate webview panel if vscode restarts
    if (vscode.window.registerWebviewPanelSerializer) {
        // Make sure we register a serializer in action event
        vscode.window.registerWebviewPanelSerializer(Cheatsheet.viewType, {
            async deserializeWebviewPanel(
                webviewPanel: vscode.WebviewPanel,
                state: unknown
            ) {
                loggingService.logInfo(
                    `Got webview state: ${state}. Reviving Cheatsheet`
                );
                Cheatsheet.revive(webviewPanel, context.extensionUri);
            },
        });
    }

    /** Run on active change text editor */
    function onDidChangeActiveTextEditor() {
        Cheatsheet.onDidChangeActiveTextEditor();
    }

    /** Run when configuration is changed */
    function onDidChangeConfiguration() {
        const config = vscode.workspace.getConfiguration('openscad'); // Get new config
        Cheatsheet.onDidChangeConfiguration(config); // Update the cheatsheet with new config
        previewManager.onDidChangeConfiguration(config); // Update launcher with new config
        loggingService.logDebug('Config change!');
        loggingService.setOutputLevel(config.get('logLevel') ?? 'NONE');
    }
}

/** Called when extension is deactivated */
// export function deactivate() {}
