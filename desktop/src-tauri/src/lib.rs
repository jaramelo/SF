// Soberania de Ferro — casca nativa (Tauri 2)
// Comandos expostos ao jogo (window.__TAURI__.core.invoke):
//   save_game(slot, data)  → grava saves/<slot>.json ao lado do executável
//   load_game(slot)        → lê saves/<slot>.json
//   list_saves()           → lista slots com data de modificação
//   list_mods()            → lê mods/<mod>/mod.json + tabelas *.json (mods em tempo de execução)
//   game_dir()             → pasta do jogo (para mostrar ao jogador)

use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::time::UNIX_EPOCH;

fn base_dir() -> PathBuf {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."))
}

fn safe_slot(slot: &str) -> Result<String, String> {
    let s: String = slot.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-').collect();
    if s.is_empty() || s.len() > 40 { return Err("nome de slot inválido".into()); }
    Ok(s)
}

#[tauri::command]
fn save_game(slot: String, data: String) -> Result<String, String> {
    let dir = base_dir().join("saves");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(format!("{}.json", safe_slot(&slot)?));
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, data).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())?; // gravação atômica
    Ok(path.display().to_string())
}

#[tauri::command]
fn load_game(slot: String) -> Result<String, String> {
    let path = base_dir().join("saves").join(format!("{}.json", safe_slot(&slot)?));
    fs::read_to_string(&path).map_err(|e| format!("{}: {}", path.display(), e))
}

#[derive(Serialize)]
struct SaveInfo { slot: String, modified: u64, size: u64 }

#[tauri::command]
fn list_saves() -> Vec<SaveInfo> {
    let mut out = vec![];
    if let Ok(rd) = fs::read_dir(base_dir().join("saves")) {
        for e in rd.flatten() {
            let p = e.path();
            if p.extension().and_then(|x| x.to_str()) != Some("json") { continue; }
            let meta = match e.metadata() { Ok(m) => m, Err(_) => continue };
            let modified = meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
            out.push(SaveInfo { slot: p.file_stem().unwrap_or_default().to_string_lossy().into(), modified, size: meta.len() });
        }
    }
    out.sort_by(|a, b| b.modified.cmp(&a.modified));
    out
}

#[derive(Serialize)]
struct ModPack { dir: String, meta: serde_json::Value, tables: serde_json::Map<String, serde_json::Value>, errors: Vec<String> }

#[tauri::command]
fn list_mods() -> Vec<ModPack> {
    let mut out = vec![];
    let root = base_dir().join("mods");
    let Ok(rd) = fs::read_dir(&root) else { return out };
    for e in rd.flatten() {
        let dir = e.path();
        if !dir.is_dir() { continue; }
        let meta_path = dir.join("mod.json");
        let Ok(meta_txt) = fs::read_to_string(&meta_path) else { continue };
        let mut errors = vec![];
        let meta: serde_json::Value = serde_json::from_str(&meta_txt).unwrap_or_else(|err| { errors.push(format!("mod.json: {}", err)); serde_json::Value::Null });
        let mut tables = serde_json::Map::new();
        if let Ok(files) = fs::read_dir(&dir) {
            for f in files.flatten() {
                let p = f.path();
                let name = p.file_name().unwrap_or_default().to_string_lossy().to_string();
                if !name.ends_with(".json") || name == "mod.json" { continue; }
                match fs::read_to_string(&p).map_err(|e| e.to_string()).and_then(|t| serde_json::from_str::<serde_json::Value>(&t).map_err(|e| e.to_string())) {
                    Ok(v) => { tables.insert(name.trim_end_matches(".json").to_string(), v); }
                    Err(err) => errors.push(format!("{}: {}", name, err)),
                }
            }
        }
        out.push(ModPack { dir: dir.file_name().unwrap_or_default().to_string_lossy().into(), meta, tables, errors });
    }
    out
}

#[tauri::command]
fn game_dir() -> String { base_dir().display().to_string() }

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_game, load_game, list_saves, list_mods, game_dir])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar Soberania de Ferro");
}
