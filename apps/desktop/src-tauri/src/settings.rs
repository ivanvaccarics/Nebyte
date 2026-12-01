use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// "system" | "it" | "en"
    pub language: String,
    /// "system" | "light" | "dark"
    pub theme: String,
    /// "auto" | "decimal" | "binary"
    pub units: String,
    /// Absolute paths that must never be scanned.
    pub exclusions: Vec<String>,
    pub redact_paths: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            language: "system".to_string(),
            theme: "system".to_string(),
            units: "auto".to_string(),
            exclusions: Vec::new(),
            redact_paths: false,
        }
    }
}

impl Settings {
    pub fn validate(&self) -> Result<(), String> {
        if !matches!(self.language.as_str(), "system" | "it" | "en") {
            return Err("settings.invalidLanguage".to_string());
        }
        if !matches!(self.theme.as_str(), "system" | "light" | "dark") {
            return Err("settings.invalidTheme".to_string());
        }
        if !matches!(self.units.as_str(), "auto" | "decimal" | "binary") {
            return Err("settings.invalidUnits".to_string());
        }
        Ok(())
    }
}

pub fn load(path: &Path) -> Settings {
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<Settings>(&raw).ok())
        .unwrap_or_default()
}

pub fn save(path: &Path, settings: &Settings) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|err| err.to_string())?;
    }
    let json = serde_json::to_string_pretty(settings).map_err(|err| err.to_string())?;
    let temporary = path.with_extension("json.tmp");
    fs::write(&temporary, json).map_err(|err| err.to_string())?;
    fs::rename(&temporary, path).map_err(|err| err.to_string())?;
    Ok(())
}
