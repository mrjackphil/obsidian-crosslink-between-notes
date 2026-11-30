import {
    App, Editor, FuzzySuggestModal,
    MarkdownFileInfo, MarkdownView,
    Notice,
    parseLinktext,
    Plugin, PluginSettingTab, Setting,
    TFile
} from 'obsidian';

interface PluginSettings {
    template: string
}

const DEFAULT_SETTINGS: PluginSettings = {
    template: '- $link'
}

const WIKI_LINK = /!?\[\[([^\]]+?)]]/g
const MD_LINK = /!?\[[^\]]*]\(([^)]+)\)/g
const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i

export default class AddLinkToCurrentNotePlugin extends Plugin {
    settings: PluginSettings;

    async onload() {
        await this.loadSettings();

        this.addSettingTab(new CrosslinkSettingsTab(this.app, this));

        this.addCommand({
            id: 'add-link-to-current',
            name: 'add links to the notes from the line or selection',
            editorCallback: (editor: Editor, ctx: MarkdownView | MarkdownFileInfo) => {
                const source = ctx.file
                if (!source) return
                void this.addBacklink(source, this.getFilesFromLineOrSelection(editor, source))
            }
        })

        this.addCommand({
            id: 'add-link-from-quick-switcher',
            name: 'add links to the note from the quick switcher',
            checkCallback: (checking: boolean) => {
                const source = this.app.workspace.getActiveFile()
                if (!source || source.extension !== 'md') return false
                if (!checking) new FilesModal(this.app, this, source).open()
                return true
            }
        })
    }

    async addBacklink(source: TFile, targets: TFile[]) {
        const unique = Array.from(new Set(targets))
            .filter(file => file.extension === 'md' && file.path !== source.path)

        if (!unique.length) {
            new Notice('No linked notes found to add a link to.')
            return
        }

        const succeeded: TFile[] = []
        const failed: TFile[] = []

        await Promise.all(unique.map(async (file) => {
            // Build the link relative to the note it is written into.
            const link = this.app.fileManager.generateMarkdownLink(source, file.path)
            const line = this.settings.template.split('$link').join(link)

            try {
                await this.app.vault.process(file, (data) => {
                    if (!data.length) return line
                    return data.endsWith('\n') ? data + line : data + '\n' + line
                })
                succeeded.push(file)
            } catch (e) {
                console.error(`Crosslink: failed to update ${file.path}`, e)
                failed.push(file)
            }
        }))

        if (succeeded.length) {
            new Notice(`Added link to "${source.basename}" in: ${succeeded.map(f => f.basename).join(', ')}`)
        }
        if (failed.length) {
            new Notice(`Could not update: ${failed.map(f => f.basename).join(', ')}`)
        }
    }

    getFilesFromLineOrSelection(editor: Editor, source: TFile): TFile[] {
        const text = editor.getSelection() || editor.getLine(editor.getCursor().line)

        const linkpaths: string[] = []

        for (const match of text.matchAll(WIKI_LINK)) {
            linkpaths.push(match[1].split('|')[0])
        }

        for (const match of text.matchAll(MD_LINK)) {
            let target = match[1].trim()
            // [text](<path with spaces.md> "title")
            if (target.startsWith('<')) {
                target = target.slice(1, target.indexOf('>') === -1 ? undefined : target.indexOf('>'))
            } else {
                target = target.split(/\s+/)[0]
            }
            if (URL_SCHEME.test(target)) continue
            try {
                target = decodeURI(target)
            } catch {
                // keep the raw target if it is not valid URI encoding
            }
            linkpaths.push(target)
        }

        const files: TFile[] = []
        for (const linktext of linkpaths) {
            const {path} = parseLinktext(linktext.trim())
            if (!path) continue
            // Same resolution Obsidian uses for links (relative paths, case-insensitive names).
            const file = this.app.metadataCache.getFirstLinkpathDest(path, source.path)
            if (file) files.push(file)
        }
        return files
    }

    async loadSettings() {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    }

    async saveSettings() {
        await this.saveData(this.settings);
    }
}

class FilesModal extends FuzzySuggestModal<TFile> {
    files: TFile[];
    noSuggestion: boolean;
    plugin: AddLinkToCurrentNotePlugin;

    EMPTY_TEXT = 'Files not found';

    source: TFile;

    constructor(app: App, plugin: AddLinkToCurrentNotePlugin, source: TFile) {
        super(app);
        this.plugin = plugin;
        this.source = source;
        this.init();
    }

    init() {
        this.files = this.app.vault.getMarkdownFiles();
        this.emptyStateText = this.EMPTY_TEXT;
        // this.setPlaceholder(PLACEHOLDER_TEXT);
        this.setInstructions(
            [
                {command: '↑↓', purpose: 'to navigate'},
                {command: '↵', purpose: 'to append link to the file'},
                {command: 'esc', purpose: 'to dismiss'}
            ]
        );
    }

    getItems(): TFile[] {
        return this.files;
    }

    getItemText(item: TFile): string {
        this.noSuggestion = false;
        return item.basename;
    }

    onNoSuggestion() {
        this.noSuggestion = true;
    }

    onChooseItem(item: TFile, _evt: MouseEvent | KeyboardEvent): void {
        if (this.noSuggestion) {
            // this.modalNoteCreation.create(this.inputEl.value);
        } else {
            void this.plugin.addBacklink(this.source, [item])
        }
    }

}

class CrosslinkSettingsTab extends PluginSettingTab {
    plugin: AddLinkToCurrentNotePlugin;

    constructor(app: App, plugin: AddLinkToCurrentNotePlugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display(): void {
        let {containerEl} = this;

        containerEl.empty();

        new Setting(containerEl)
            .setName('Template')
            .setDesc('The line appended to each note. $link is replaced with the link to the current note.')
            .addText(text => text
                .setPlaceholder(DEFAULT_SETTINGS.template)
                .setValue(this.plugin.settings.template)
                .onChange(async (value) => {
                    this.plugin.settings.template = value || DEFAULT_SETTINGS.template;
                    await this.plugin.saveSettings();
                }));
    }
}
