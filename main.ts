import {
    App, Editor, FuzzySuggestModal,
    MarkdownFileInfo, MarkdownView,
    Notice,
    Plugin, PluginSettingTab, Setting,
    TFile
} from 'obsidian';

interface PluginSettings {
    template: string
}

const DEFAULT_SETTINGS: PluginSettings = {
    template: '- $link'
}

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
                void this.addBacklink(source, this.getFilesFromLineOrSelection(editor))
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
        const currentFileLink = this.app.fileManager.generateMarkdownLink(source, source.path)
        const lineToPaste = this.settings.template.replace('$link', currentFileLink)

        let succeed = [] as TFile[]

        await Promise.all(targets.map(async (file) => {
            if (file) {
                await this.app.vault.process(file, (data) => data + `\n` + lineToPaste)
                succeed.push(file)
            }
        }))
        new Notice(`Add link [[${source.basename}]] to ${succeed.map(e => e.basename).join(',')}`)
    }

    getFilesFromLineOrSelection(cm: Editor): TFile[] {
        const cursor = cm.getCursor()
        const selectedRange = cm.getSelection()
        const line = selectedRange || cm.getLine(cursor.line)

        const regexpMD = /(\[.+?])\(.+?\)/gi
        const regexpWiki = /\[\[.+?]]/gi

        const linksWiki = line.match(regexpWiki) || []
        const linksMD = line.match(regexpMD) || []

        const ar = [linksWiki, linksMD].filter(e => e.length)

        return ar.flat().map((lnk) => {
            const wikiName = lnk
                .replace(/(\[\[|]])/g, '')
                .replace(/\|.+/, '')
                .replace(/#.+/, '')

            const mdName = decodeURI(lnk.match(/\(.+?\)/)?.[0]
                ?.replace('.md', '')
                ?.replace(/[()]/g, ''))

            return this.getFilesByName(wikiName) || this.getFilesByName(mdName)

        })
    }

    getFilesByName(name: string | string[]) {
        const files = this.app.vault.getFiles()

        if (Array.isArray(name)) {
            return files.filter(e => name.includes(e.name)
                || name.includes((e.path))
                || name.includes(e.basename)
            )[0]
        }

        return files.filter(e => e.name === name
            || e.path === name
            || e.basename === name
        )[0]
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
            .setDesc('How the link will be pasted. `$link` will be replaced with link itself.')
            .addText(text => text
                .setValue(this.plugin.settings.template)
                .onChange(async (value) => {
                    this.plugin.settings.template = value;
                    await this.plugin.saveSettings();
                }));
    }
}
