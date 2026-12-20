# dsh-ide-native

napi-rs 3.x single crate for the DSH-IDE Host module (H6/H13=A/H14=A).

- sampler (R1): sysinfo RSS + Win32 GetProcessHandleCount — synchronous export `sampleProcesses(pids)`
- discover (R2): Win32 Registry API direct read — `discoverRegistry()`
- control (R3): Job Object control plane (wave 4)

Build: `C:/Users/xiaow/.cargo/bin/cargo build --release` + `napi build --platform --release`
(the .node is not committed; built artifacts land in this directory and packages/win32-x64-msvc).
