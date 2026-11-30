# Add links to current note
This plugin adds a command which allows to add a link to the current note at the bottom of selected notes
## How to use
- Put the cursor on a line with links (`[[WikiLinks]]` or `[Markdown](links.md)`), or select text containing links.
- Open the command palette (Ctrl/Cmd+P) and run **Add link to this note in the notes linked from the line or selection**.
    - You can assign a hotkey in `Settings → Hotkeys`.
- A link to the current note is appended at the bottom of each linked note.
- To pick the target note from a list instead, run **Add link to this note in a note picked from the list**.

Links are resolved the same way Obsidian resolves them: aliases, headings, relative paths and differences in letter case are all handled. Each note is updated once, even if it is linked several times.

### Template
In the plugin settings you can change the line that gets appended. `$link` is replaced with the link to the current note (default: `- $link`). The link follows your "Use [[Wikilinks]]" and "New link format" settings.
## Compatibility
Requires Obsidian 1.1.0 or newer. Works on desktop and mobile.
## How to install
You can install the plugin via the Community Plugins tab within Obsidian. Just search for "Add links to current note." when it'll be available.
### Manual installation
You can install the plugin manually by downloading files from [Latest Release](https://github.com/mrjackphil/obsidian-crosslink-between-notes/releases/latest). Unzip the contents into your `<vault>/.obsidian/plugins/mrj-crosslink-between-notes` directory. [More info](https://forum.obsidian.md/t/plugins-mini-faq/7737).
## Donation
- [Patreon](https://patreon.com/mrjackphil)
- [Paypal](https://www.paypal.com/paypalme/mrjackphil)
