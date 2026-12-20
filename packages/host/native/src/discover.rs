//! R2 — Win32 Registry API discovery (no reg.exe child).
use napi_derive::napi;

#[napi(object)]
pub struct RegistryDiscovery {
	pub app_paths: Option<String>,
	pub uninstall: Option<String>,
}

#[cfg(windows)]
fn app_paths_impl() -> Option<String> {
	use windows_registry::CURRENT_USER;
	let key = CURRENT_USER
		.open("Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\DeepSeek Harness.exe")
		.ok()?;
	match key.get_string("") {
		Ok(value) if !value.trim().is_empty() => Some(value.trim().trim_matches('"').to_string()),
		_ => None,
	}
}

#[cfg(windows)]
fn uninstall_impl() -> Option<String> {
	use windows_registry::CURRENT_USER;
	let root = CURRENT_USER
		.open("Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall")
		.ok()?;
	let keys = root.keys().ok()?;
	for name in keys {
		let key = match root.open(&name) { Ok(k) => k, Err(_) => continue };
		let display = key.get_string("DisplayName").unwrap_or_default();
		if !name.contains("DeepSeek Harness") && !display.contains("DeepSeek Harness") {
			continue;
		}
		if let Ok(location) = key.get_string("InstallLocation") {
			if !location.trim().is_empty() {
				return Some(location.trim().to_string());
			}
		}
		if let Ok(icon) = key.get_string("DisplayIcon") {
			let text = icon.trim();
			if !text.is_empty() {
				let path = match text.rfind(',') {
					Some(idx) if text[idx + 1..].trim().parse::<u32>().is_ok() => &text[..idx],
					_ => text,
				};
				return Some(path.trim().trim_matches('"').to_string());
			}
		}
	}
	None
}

#[napi]
pub fn discover_registry() -> RegistryDiscovery {
	#[cfg(windows)]
	{
		RegistryDiscovery { app_paths: app_paths_impl(), uninstall: uninstall_impl() }
	}
	#[cfg(not(windows))]
	{
		RegistryDiscovery { app_paths: None, uninstall: None }
	}
}
