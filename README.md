<p align="center">
  <img src="docs/icon.png" width="128" height="128" alt="BetrNotes icon">
</p>

<h1 align="center">BetrNotes</h1>

<p align="center">
  A fast, quiet notes app for macOS, Windows and Linux.<br>
  Your notes are plain Markdown files in a folder you choose, readable in any editor, forever.
</p>

<p align="center">
  <a href="https://github.com/ckmontesano/BetrNotes/releases/latest"><b>Download</b></a> ·
  <a href="#features">Features</a> ·
  <a href="#keyboard-shortcuts">Shortcuts</a> ·
  <a href="#building-from-source">Build from source</a>
</p>

![BetrNotes editor, light theme](docs/screenshots/editor-light.jpg)

## Features

- **Files first.** Every note is a `.md` file in `~/Documents/BetrNotes` (or any folder you pick). No database, no import, no lock-in. Edits made in other apps show up right away.
- **Rich or raw.** Write in a clean formatted editor, or flip to the Markdown source with one click (⌘⇧M). Notes you open but don't edit are never rewritten.
- **Tabs.** Keep several notes open; ⌘T opens a tab with a note picker that searches titles and contents as you type.
- **Checklists.** Tick tasks inline, or check or uncheck a whole list at once.
- **Favorites and recents** in the sidebar, and open tabs that come back after a restart.
- **Print-ready output.** Prints the note alone, without the app around it, on Letter or A4, with optional page numbers and link addresses.
- **Images.** Paste or drop an image and it's saved next to your notes, in an attachments folder.
- **Your look.** Light, dark or match-system themes, five accent colors, three note fonts, adjustable width and interface size.
- **Your keys.** Every shortcut can be changed, and BetrNotes warns you about clashes.

<table>
  <tr>
    <td><img src="docs/screenshots/editor-dark.jpg" alt="Dark theme"></td>
    <td><img src="docs/screenshots/picker.jpg" alt="Note picker"></td>
  </tr>
  <tr>
    <td align="center">Dark theme</td>
    <td align="center">⌘T note picker</td>
  </tr>
</table>

![Settings](docs/screenshots/settings.jpg)

## Download

Get the latest build from the [Releases page](https://github.com/ckmontesano/BetrNotes/releases/latest):

| System | File |
| --- | --- |
| macOS, Apple silicon (M1 and later) | `BetrNotes_<version>_aarch64.dmg` |
| macOS, Intel | `BetrNotes_<version>_x64.dmg` |
| Windows 10 and 11 | `BetrNotes_<version>_x64-setup.exe` (or the `.msi`) |
| Linux | `.AppImage`, `.deb` (Debian, Ubuntu) or `.rpm` (Fedora) |

> [!NOTE]
> The builds aren't signed with an Apple or Microsoft developer certificate yet, so the first launch needs one extra step:
>
> - **macOS:** open the `.dmg` and drag BetrNotes to Applications. The first time you open it, macOS says it can't verify the developer: click **Done**, then go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. You only need to do this once.
>   If you prefer the Terminal, `xattr -dr com.apple.quarantine /Applications/BetrNotes.app` does the same.
> - **Windows:** if SmartScreen appears, click **More info → Run anyway**.

## Where things live

| What | Where |
| --- | --- |
| Notes | `~/Documents/BetrNotes` by default; change it in Settings → Notes & files |
| Pasted images | `_attachments/` inside the notes folder |
| Settings, favorites, recents, open tabs | `~/Documents/BetrNotes/.settings.json` (always here, even if your notes live elsewhere) |

Deleted notes go to the system Trash or Recycle Bin, so you can restore them.

## Keyboard shortcuts

On Windows and Linux, read ⌘ as Ctrl and ⌥ as Alt. Press ⌘/ in the app to see them all, or change them in Settings → Keyboard shortcuts.

| Action | Keys | | Action | Keys |
| --- | --- | --- | --- | --- |
| New note | ⌘N | | Bold | ⌘B |
| New tab with note picker | ⌘T | | Italic | ⌘I |
| Close tab | ⌘W | | Strikethrough | ⌘⇧X |
| Next / previous tab | ⌃Tab / ⌃⇧Tab | | Link | ⌘K |
| Collapse sidebar | ⌘\ | | Inline code | ⌘E |
| Switch Rich / Markdown | ⌘⇧M | | Heading 1–3 | ⌘⌥1–3 |
| Favorite / unfavorite | ⌘⇧D | | Bulleted / numbered list | ⌘⇧8 / ⌘⇧7 |
| Print | ⌘P | | Checklist | ⌘⇧9 |
| Settings | ⌘, | | Check / uncheck all | ⌘⇧L |
| Keyboard shortcuts | ⌘/ | | Quote / code block | ⌘⇧B / ⌘⌥C |

Markdown typed inline converts as you go: `#` heading, `-` bullet, `[]` checkbox, `>` quote, ```` ``` ```` code block.

## Building from source

BetrNotes is a [Tauri 2](https://tauri.app) app: a Rust backend handles files, search, the file watcher and the native menu, and the interface is Svelte 5 with the [Milkdown](https://milkdown.dev) editor.

You'll need:

- [Rust](https://rustup.rs) 1.94 or newer
- [Node.js](https://nodejs.org) 22 or newer, and [pnpm](https://pnpm.io)
- The Tauri [system prerequisites](https://tauri.app/start/prerequisites/) for your platform (on Linux, `libwebkit2gtk-4.1-dev` and friends)

```sh
pnpm install
pnpm tauri dev      # run the desktop app with hot reload
pnpm tauri build    # build installers into src-tauri/target/release/bundle
```

`pnpm dev` runs the interface alone in a browser, with sample notes stored in the browser instead of on disk. It's handy for working on the UI.

Checks:

```sh
pnpm check                          # Svelte and TypeScript
cargo test --manifest-path src-tauri/Cargo.toml
```

### Project layout

```
src/                 Svelte interface
  components/        screens and controls
  lib/app.svelte.ts  app state: tabs, notes, saving, shortcuts
  lib/editor.ts      Milkdown editor setup
  lib/mock.ts        in-browser sample backend for `pnpm dev`
src-tauri/src/
  commands.rs        everything the interface can ask the backend to do
  notes.rs           listing, reading and atomically writing notes
  search.rs          ranked search over titles and contents
  watcher.rs         picks up changes made by other apps
  settings.rs        .settings.json
  menu.rs            native menu with the user's shortcuts
```

### Releasing

Bump the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, then push a tag:

```sh
git tag v0.2.0 && git push origin v0.2.0
```

The [Release workflow](.github/workflows/release.yml) builds for macOS (Apple silicon and Intel), Windows and Linux and publishes the installers as a GitHub release.

## License

[MIT](LICENSE)
