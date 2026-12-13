//! Native menu bar. Accelerators come from the front end (defaults plus the
//! user's overrides), so a customised shortcut shows up in the menus too.
//! Clicking an item emits a `menu` event carrying the action id.

use std::collections::HashMap;

use tauri::menu::{Menu, MenuBuilder, MenuItemBuilder, PredefinedMenuItem, Submenu, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Runtime};

const REVEAL_LABEL: &str = if cfg!(target_os = "macos") {
    "Reveal in Finder"
} else if cfg!(target_os = "windows") {
    "Show in File Explorer"
} else {
    "Show in File Manager"
};

enum Entry {
    Item(&'static str, &'static str),
    Sep,
}
use Entry::{Item, Sep};

fn item<R: Runtime>(app: &AppHandle<R>, id: &str, label: &str, keys: &HashMap<String, String>) -> tauri::Result<tauri::menu::MenuItem<R>> {
    if let Some(accel) = keys.get(id).filter(|a| !a.is_empty()) {
        // A shortcut the menu system can't parse shouldn't take the whole menu down.
        if let Ok(built) = MenuItemBuilder::with_id(id, label).accelerator(accel).build(app) {
            return Ok(built);
        }
    }
    MenuItemBuilder::with_id(id, label).build(app)
}

fn submenu<R: Runtime>(app: &AppHandle<R>, title: &str, entries: &[Entry], keys: &HashMap<String, String>) -> tauri::Result<Submenu<R>> {
    let mut b = SubmenuBuilder::new(app, title);
    for e in entries {
        b = match e {
            Item(id, label) => b.item(&item(app, id, label, keys)?),
            Sep => b.separator(),
        };
    }
    b.build()
}

pub fn build<R: Runtime>(app: &AppHandle<R>, keys: &HashMap<String, String>) -> tauri::Result<Menu<R>> {
    let mac = cfg!(target_os = "macos");
    let mut menu = MenuBuilder::new(app);

    if mac {
        let app_menu = SubmenuBuilder::new(app, "BetrNotes")
            .item(&PredefinedMenuItem::about(app, Some("About BetrNotes"), None)?)
            .separator()
            .item(&item(app, "settings", "Settings…", keys)?)
            .separator()
            .item(&PredefinedMenuItem::services(app, None)?)
            .separator()
            .item(&PredefinedMenuItem::hide(app, None)?)
            .item(&PredefinedMenuItem::hide_others(app, None)?)
            .item(&PredefinedMenuItem::show_all(app, None)?)
            .separator()
            .item(&PredefinedMenuItem::quit(app, None)?)
            .build()?;
        menu = menu.item(&app_menu);
    }

    let mut file = SubmenuBuilder::new(app, "File")
        .item(&item(app, "newNote", "New Note", keys)?)
        .item(&item(app, "newTab", "New Tab", keys)?)
        .separator()
        .item(&item(app, "closeTab", "Close Tab", keys)?)
        .separator()
        .item(&item(app, "renameNote", "Rename Note…", keys)?)
        .item(&item(app, "toggleFavorite", "Add to / Remove from Favorites", keys)?)
        .item(&item(app, "revealNote", REVEAL_LABEL, keys)?)
        .item(&item(app, "deleteNote", "Delete Note…", keys)?)
        .separator()
        .item(&item(app, "print", "Print…", keys)?);
    if !mac {
        file = file
            .separator()
            .item(&item(app, "settings", "Settings…", keys)?)
            .separator()
            .item(&PredefinedMenuItem::quit(app, Some("Quit"))?);
    }
    menu = menu.item(&file.build()?);

    let mut edit = SubmenuBuilder::new(app, "Edit");
    if mac {
        edit = edit
            .item(&PredefinedMenuItem::undo(app, None)?)
            .item(&PredefinedMenuItem::redo(app, None)?)
            .separator();
    }
    edit = edit
        .item(&PredefinedMenuItem::cut(app, None)?)
        .item(&PredefinedMenuItem::copy(app, None)?)
        .item(&PredefinedMenuItem::paste(app, None)?)
        .item(&PredefinedMenuItem::select_all(app, None)?)
        .separator()
        .item(&item(app, "find", "Find Note…", keys)?);
    menu = menu.item(&edit.build()?);

    menu = menu.item(&submenu(
        app,
        "Format",
        &[
            Item("bold", "Bold"),
            Item("italic", "Italic"),
            Item("strike", "Strikethrough"),
            Item("inlineCode", "Inline Code"),
            Item("link", "Link…"),
            Sep,
            Item("paragraph", "Paragraph"),
            Item("heading1", "Heading 1"),
            Item("heading2", "Heading 2"),
            Item("heading3", "Heading 3"),
            Sep,
            Item("bulletList", "Bulleted List"),
            Item("orderedList", "Numbered List"),
            Item("taskList", "Checklist"),
            Item("toggleAllChecks", "Check / Uncheck All"),
            Sep,
            Item("quote", "Quote"),
            Item("codeBlock", "Code Block"),
            Item("table", "Table"),
            Item("image", "Image…"),
            Item("divider", "Divider"),
        ],
        keys,
    )?);

    let mut view = SubmenuBuilder::new(app, "View")
        .item(&item(app, "toggleSidebar", "Toggle Sidebar", keys)?)
        .item(&item(app, "toggleView", "Toggle Rich / Markdown", keys)?)
        .separator()
        .item(&item(app, "nextTab", "Next Tab", keys)?)
        .item(&item(app, "prevTab", "Previous Tab", keys)?);
    if mac {
        view = view.separator().item(&PredefinedMenuItem::fullscreen(app, None)?);
    }
    menu = menu.item(&view.build()?);

    if mac {
        let window = SubmenuBuilder::new(app, "Window")
            .item(&PredefinedMenuItem::minimize(app, None)?)
            .item(&PredefinedMenuItem::maximize(app, Some("Zoom"))?)
            .build()?;
        menu = menu.item(&window);
    }

    menu = menu.item(&submenu(
        app,
        "Help",
        &[Item("showShortcuts", "Keyboard Shortcuts"), Item("openRepo", "BetrNotes Repository")],
        keys,
    )?);

    menu.build()
}

pub fn install<R: Runtime>(app: &AppHandle<R>, keys: &HashMap<String, String>) -> tauri::Result<()> {
    let menu = build(app, keys)?;
    app.set_menu(menu)?;
    Ok(())
}

pub fn forward_events<R: Runtime>(app: &AppHandle<R>) {
    app.on_menu_event(|app, event| {
        let _ = app.emit("menu", event.id().0.clone());
    });
}
