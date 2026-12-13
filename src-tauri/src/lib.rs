mod commands;
mod error;
mod menu;
mod notes;
mod search;
mod settings;
mod watcher;

use std::collections::HashMap;

use tauri::{Manager, Runtime};

use commands::AppState;

/// Debug builds only: forwards the web view's errors and load state to the terminal,
/// since problems inside the window are otherwise invisible from `tauri dev`.
const DIAGNOSTICS_JS: &str = r#"
(() => {
  const send = (level, message) => {
    try { window.__TAURI_INTERNALS__.invoke('frontend_log', { level, message: String(message).slice(0, 2000) }) } catch (_) {}
  };
  addEventListener('error', (e) => {
    const t = e.target;
    if (t && t !== window && (t.src || t.href)) send('error', 'failed to load ' + (t.src || t.href));
    else send('error', (e.message || e) + ' at ' + (e.filename || '?') + ':' + (e.lineno || '?'));
  }, true);
  addEventListener('unhandledrejection', (e) => send('error', 'unhandled rejection: ' + (e.reason && e.reason.stack || e.reason)));
  document.addEventListener('securitypolicyviolation', (e) => send('error', 'CSP blocked ' + e.blockedURI + ' (' + e.violatedDirective + ')'));
  const ce = console.error.bind(console);
  console.error = (...a) => { send('error', a.map(String).join(' ')); ce(...a) };
  const cw = console.warn.bind(console);
  console.warn = (...a) => { send('warn', a.map(String).join(' ')); cw(...a) };
  send('info', 'page starting: ' + location.href);
  setTimeout(() => {
    const root = document.getElementById('app');
    send('info', 'after 4s: readyState=' + document.readyState + ', #app children=' + (root ? root.children.length : 'missing') + ', text=' + JSON.stringify((document.body && document.body.innerText || '').slice(0, 160)));
  }, 4000);
})();
"#;

fn diagnostics<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("diagnostics").js_init_script(DIAGNOSTICS_JS.to_string()).build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();
    if cfg!(debug_assertions) {
        builder = builder.plugin(diagnostics());
    }
    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::load())
        .setup(|app| {
            if cfg!(debug_assertions) {
                // Development logs go to the terminal only; no log files are written.
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .clear_targets()
                        .target(tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::Stdout))
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            // The front end replaces this with the user's shortcuts once settings load.
            menu::install(app.handle(), &HashMap::new())?;
            menu::forward_events(app.handle());
            let state = app.state::<AppState>();
            commands::refresh_folder_access(app.handle(), &state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::save_settings,
            commands::ensure_notes_folder,
            commands::list_notes,
            commands::read_note,
            commands::write_note,
            commands::create_note,
            commands::rename_note,
            commands::delete_note,
            commands::search_notes,
            commands::count_markdown,
            commands::display_path,
            commands::save_attachment,
            commands::copy_attachment,
            commands::reveal_note,
            commands::set_menu_shortcuts,
            commands::print_window,
            commands::frontend_log,
        ])
        .run(tauri::generate_context!())
        .expect("error while running BetrNotes");
}
