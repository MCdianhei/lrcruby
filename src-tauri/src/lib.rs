use std::path::PathBuf;
use tauri_plugin_fs::FsExt;

/// 用户主动拖入的文件需要按次加入 fs scope。
/// 这比在 capability 中开放整个磁盘更克制，也让打包后的应用仍可读取任意拖入文件。
#[tauri::command]
fn allow_dropped_paths(app: tauri::AppHandle, paths: Vec<String>) -> Result<(), String> {
    let scope = app.fs_scope();

    for raw_path in paths {
        let path = PathBuf::from(raw_path);
        if path.is_file() {
            scope
                .allow_file(&path)
                .map_err(|error| format!("无法授权文件 {}：{error}", path.display()))?;
        } else if path.is_dir() {
            scope
                .allow_directory(&path, true)
                .map_err(|error| format!("无法授权目录 {}：{error}", path.display()))?;
        }
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![allow_dropped_paths])
        .run(tauri::generate_context!())
        .expect("error while running LrcRuby");
}
