//! R1 — process sampler: sysinfo RSS + Win32 GetProcessHandleCount (no PowerShell child).
use napi_derive::napi;

#[napi(object)]
pub struct ProcessSample {
	pub pid: u32,
	pub rss_bytes: Option<i64>,
	pub handles: Option<u32>,
}

#[napi(object)]
pub struct SampleBatch {
	pub at: f64,
	pub samples: Vec<ProcessSample>,
}

#[cfg(windows)]
fn handle_count(pid: u32) -> Option<u32> {
	use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
	use windows_sys::Win32::System::Threading::{GetProcessHandleCount, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
	let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
	if handle.is_null() || handle == INVALID_HANDLE_VALUE {
		return None;
	}
	let mut count: u32 = 0;
	let ok = unsafe { GetProcessHandleCount(handle, &mut count) };
	unsafe { CloseHandle(handle) };
	if ok == 0 { None } else { Some(count) }
}

#[cfg(not(windows))]
fn handle_count(_pid: u32) -> Option<u32> { None }

#[napi]
pub fn sample_processes(pids: Vec<u32>) -> SampleBatch {
	use sysinfo::{Pid, PidExt, ProcessExt, System, SystemExt};
	let mut system = System::new();
	system.refresh_processes();
	let at = std::time::SystemTime::now()
		.duration_since(std::time::UNIX_EPOCH)
		.map(|d| d.as_millis() as f64)
		.unwrap_or(0.0);
	let samples = pids
		.into_iter()
		.map(|pid| {
			let process = system.process(Pid::from_u32(pid));
			let rss_bytes = process.map(|p| p.memory() as i64);
			let handles = handle_count(pid);
			ProcessSample { pid, rss_bytes, handles }
		})
		.collect();
	SampleBatch { at, samples }
}
