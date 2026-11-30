import {
    App,
    Editor,
    FuzzySuggestModal,
    MarkdownFileInfo,
    MarkdownView,
    Notice,
    parseLinktext,
    Plugin,
    PluginSettingTab,
    Setting,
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

        // Command ids are kept unchanged so existing user hotkeys keep working.
        this.addCommand({
            id: 'add-link-to-current',
            name: 'Add link to this note in the notes linked from the line or selection',
            editorCallback: (editor: Editor, ctx: MarkdownView | MarkdownFileInfo) => {
                const source = ctx.file
                if (!source) return
                void this.addBacklink(source, this.getFilesFromLineOrSelection(editor, source))
            }
        })

        this.addCommand({
            id: 'add-link-from-quick-switcher',
            name: 'Add link to this note in a note picked from the list',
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
    constructor(app: App, private plugin: AddLinkToCurrentNotePlugin, private source: TFile) {
        super(app);
        this.emptyStateText = 'No notes found';
        this.setPlaceholder(`Pick a note to add a link to "${source.basename}"`);
        this.setInstructions([
            {command: '↑↓', purpose: 'to navigate'},
            {command: '↵', purpose: 'to append the link to the note'},
            {command: 'esc', purpose: 'to dismiss'}
        ]);
    }

    getItems(): TFile[] {
        return this.app.vault.getMarkdownFiles().filter(f => f.path !== this.source.path);
    }

    getItemText(item: TFile): string {
        return item.path.replace(/\.md$/, '');
    }

    onChooseItem(item: TFile): void {
        void this.plugin.addBacklink(this.source, [item])
    }
}

class CrosslinkSettingsTab extends PluginSettingTab {
    constructor(app: App, private plugin: AddLinkToCurrentNotePlugin) {
        super(app, plugin);
    }

    display(): void {
        const {containerEl} = this;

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
