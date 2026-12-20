//! R3 — Job Object control plane + window close + waitForExit (H22=A, H23=A).
use napi::bindgen_prelude::{AbortSignal, AsyncTask, Task};
use napi::{Env, Result};
use napi_derive::napi;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};

#[cfg(windows)]
mod win {
	use std::sync::atomic::{AtomicBool, Ordering};
	use windows_sys::Win32::Foundation::{CloseHandle, HANDLE, INVALID_HANDLE_VALUE};
	use windows_sys::Win32::System::JobObjects::{
		AssignProcessToJobObject, CreateJobObjectW, IsProcessInJob, JobObjectExtendedLimitInformation,
		SetInformationJobObject, TerminateJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
		JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
	};
	use windows_sys::Win32::System::Threading::{
		OpenProcess, TerminateProcess, WaitForSingleObject, PROCESS_QUERY_LIMITED_INFORMATION,
		PROCESS_SET_QUOTA, PROCESS_TERMINATE, PROCESS_SYNCHRONIZE,
	};
	use windows_sys::Win32::UI::WindowsAndMessaging::{
		EnumWindows, GetWindowThreadProcessId, PostMessageW, WM_CLOSE,
	};

	pub fn open_process(pid: u32, access: u32) -> Option<HANDLE> {
		let handle = unsafe { OpenProcess(access, 0, pid) };
		if handle.is_null() || handle == INVALID_HANDLE_VALUE {
			None
		} else {
			Some(handle)
		}
	}

	pub fn create_kill_on_close_job() -> Option<HANDLE> {
		let job = unsafe { CreateJobObjectW(std::ptr::null(), std::ptr::null()) };
		if job.is_null() || job == INVALID_HANDLE_VALUE {
			return None;
		}
		let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = unsafe { std::mem::zeroed() };
		info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
		let ok = unsafe {
			SetInformationJobObject(
				job,
				JobObjectExtendedLimitInformation,
				&info as *const _ as *const std::ffi::c_void,
				std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
			)
		};
		if ok == 0 {
			unsafe { CloseHandle(job) };
			return None;
		}
		Some(job)
	}

	pub fn assign(job: HANDLE, pid: u32) -> bool {
		let Some(proc) = open_process(pid, PROCESS_SET_QUOTA | PROCESS_TERMINATE | PROCESS_QUERY_LIMITED_INFORMATION) else {
			return false;
		};
		let ok = unsafe { AssignProcessToJobObject(job, proc) };
		unsafe { CloseHandle(proc) };
		ok != 0
	}

	pub fn terminate_job(job: HANDLE) -> bool {
		let ok = unsafe { TerminateJobObject(job, 1) };
		ok != 0
	}

	pub fn in_job(job: HANDLE, pid: u32) -> Option<bool> {
		let proc = open_process(pid, PROCESS_QUERY_LIMITED_INFORMATION)?;
		let mut result = 0i32;
		let ok = unsafe { IsProcessInJob(proc, job, &mut result) };
		unsafe { CloseHandle(proc) };
		if ok == 0 { None } else { Some(result != 0) }
	}

	pub fn close_windows(pid: u32) -> u32 {
		struct Ctx { pid: u32, count: u32 }
		unsafe extern "system" fn enum_proc(hwnd: windows_sys::Win32::Foundation::HWND, lparam: windows_sys::Win32::Foundation::LPARAM) -> windows_sys::core::BOOL {
			let ctx = &mut *(lparam as *mut Ctx);
			let mut win_pid: u32 = 0;
			unsafe { GetWindowThreadProcessId(hwnd, &mut win_pid) };
			if win_pid == ctx.pid {
				let ok = unsafe { PostMessageW(hwnd, WM_CLOSE, 0, 0) };
				if ok != 0 { ctx.count += 1; }
			}
			1
		}
		let mut ctx = Ctx { pid, count: 0 };
		unsafe { EnumWindows(Some(enum_proc), &mut ctx as *mut _ as _) };
		ctx.count
	}

	pub fn kill_pid(pid: u32) -> bool {
		let Some(proc) = open_process(pid, PROCESS_TERMINATE) else { return false };
		let ok = unsafe { TerminateProcess(proc, 1) };
		unsafe { CloseHandle(proc) };
		ok != 0
	}

	pub fn wait_exit(pid: u32, aborted: &AtomicBool, poll_ms: u64) -> bool {
		let Some(proc) = open_process(pid, PROCESS_SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION) else {
			return true; // process already gone
		};
		loop {
			if aborted.load(Ordering::Relaxed) {
				unsafe { CloseHandle(proc) };
				return false;
			}
			let status = unsafe { WaitForSingleObject(proc, poll_ms as u32) };
			// WAIT_OBJECT_0 = 0x0 (signalled), WAIT_TIMEOUT = 0x102
			if status == 0 {
				unsafe { CloseHandle(proc) };
				return true;
			}
		}
	}
}

fn jobs() -> &'static Mutex<HashMap<u32, usize>> {
	static JOBS: OnceLock<Mutex<HashMap<u32, usize>>> = OnceLock::new();
	JOBS.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Create a Job Object with KILL_ON_JOB_CLOSE and assign the process to it.
/// Keeps the job handle alive (close on terminate_job / process exit by handle close).
#[napi]
pub fn attach_job(pid: u32) -> bool {
	#[cfg(windows)]
	{
		if let Some(&existing) = jobs().lock().unwrap().get(&pid) {
			return existing != 0;
		}
		let Some(job) = win::create_kill_on_close_job() else { return false };
		if !win::assign(job, pid) {
			unsafe { windows_sys::Win32::Foundation::CloseHandle(job) };
			return false;
		}
		jobs().lock().unwrap().insert(pid, job as usize);
		true
	}
	#[cfg(not(windows))]
	{
		let _ = pid;
		false
	}
}

/// Force-terminate the whole Job (every descendant in the job dies with it).
#[napi]
pub fn terminate_job(pid: u32) -> bool {
	#[cfg(windows)]
	{
		let handle = jobs().lock().unwrap().get(&pid).copied();
		let Some(raw) = handle else { return false };
		let ok = win::terminate_job(raw as windows_sys::Win32::Foundation::HANDLE);
		ok
	}
	#[cfg(not(windows))]
	{
		let _ = pid;
		false
	}
}

/// True when the process is in our Job (None when the process is gone/unqueryable).
#[napi]
pub fn is_process_in_job(pid: u32) -> Option<bool> {
	#[cfg(windows)]
	{
		let raw = jobs().lock().unwrap().get(&pid).copied()?;
		win::in_job(raw as windows_sys::Win32::Foundation::HANDLE, pid)
	}
	#[cfg(not(windows))]
	{
		let _ = pid;
		None
	}
}

/// Graceful close: EnumWindows + PostMessageW(WM_CLOSE) to the pid's top-level windows.
#[napi]
pub fn close_windows_for_pid(pid: u32) -> u32 {
	#[cfg(windows)]
	{
		win::close_windows(pid)
	}
	#[cfg(not(windows))]
	{
		let _ = pid;
		0
	}
}

/// Kill a list of pids (detached processes reported by the windows-process-tree observer).
#[napi]
pub fn kill_pids(pids: Vec<u32>) -> u32 {
	let mut killed = 0u32;
	for pid in pids {
		#[cfg(windows)]
		if win::kill_pid(pid) { killed += 1; }
		#[cfg(not(windows))]
		let _ = pid;
	}
	killed
}

pub struct WaitExitTask { pid: u32, aborted: Arc<AtomicBool> }

impl Task for WaitExitTask {
	type Output = bool;
	type JsValue = bool;

	fn compute(&mut self) -> Result<Self::Output> {
		#[cfg(windows)]
		{
			Ok(win::wait_exit(self.pid, &self.aborted, 50))
		}
		#[cfg(not(windows))]
		{
			let _ = self.pid;
			Ok(true)
		}
	}

	fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
		Ok(output)
	}
}

/// Wait for a pid to exit (AsyncTask + AbortSignal, H23=A). Resolves true on exit,
/// false when the signal aborted first.
#[napi]
pub fn wait_for_exit(pid: u32, signal: Option<AbortSignal>) -> AsyncTask<WaitExitTask> {
	let aborted = Arc::new(AtomicBool::new(false));
	if let Some(sig) = signal.as_ref() {
		let flag = aborted.clone();
		sig.on_abort(move || flag.store(true, Ordering::Relaxed));
	}
	let task = WaitExitTask { pid, aborted };
	AsyncTask::with_optional_signal(task, signal)
}
