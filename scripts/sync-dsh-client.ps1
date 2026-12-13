# Sync dsh/client/* from DSH packages/client (upstream repo historically named deepseek-harness).
# DSH-IDE has no harness — this only copies UI package sources into the IDE tree.
# Usage:
#   powershell -File scripts/sync-dsh-client.ps1 -LocalRoot <DSH checkout>
#   powershell -File scripts/sync-dsh-client.ps1 -Ref dsh-v0.2.3-alpha.4
param(
	[string]$Ref = 'dsh-v0.2.3-alpha.4',
	[string]$LocalRoot = ''
)
$ErrorActionPreference = 'Stop'
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$Dest = Join-Path $RepoRoot 'dsh/client'

$PkgNames = @(
	'modules',
	'ui-slots',
	'ui-conversation',
	'ui-chat',
	'ui-sidebar',
	'ui-sidebar-right',
	'ui-workspace',
	'ui-layout',
	'connection',
	'shortcuts',
	'ui-theme',
	'ui-session',
	'ui-session-status',
	'ui-session-panel',
	'ui-primitives',
	'ui-renderer',
	'ui-tool',
	'store',
	'web',
	'locale',
	'config',
	'ui-dockkit',
	'ui-responsive',
	'ui-brand-official',
	'ui-context-menu',
	'ui-input-trigger',
	'ui-attachment',
	'ui-reference',
	'ui-commands',
	'ui-model-selection',
	'ui-trajectory',
	'ui-approval',
	'ui-user-questions',
	'ui-secret-mask',
	'ui-message-feedback',
	'file-upload',
	'resources',
	# graduated from host-asar (2026-12-06)
	'ui-plugin-market',
	'ui-plugin-manager',
	'ui-plugin-recommendations',
	'ui-sidebar-terminal',
	'ui-settings',
	'ui-settings-general',
	'ui-settings-account',
	'ui-settings-models',
	'ui-settings-session-log',
	'ui-settings-shell',
	'ui-settings-subagent',
	'ui-settings-web-search',
	'ui-settings-agent-loop',
	'ui-directory-picker-browse',
	'ui-directory-picker-native'
)

function Copy-ClientPkgs([string]$ClientSrc, [string]$Commit, [string]$Method) {
	if (-not (Test-Path $ClientSrc)) {
		throw "packages/client missing at $ClientSrc"
	}
	foreach ($name in $PkgNames) {
		$from = Join-Path $ClientSrc $name
		if (-not (Test-Path $from)) {
			Write-Warning "skip missing package: $name"
			continue
		}
		$target = Join-Path $Dest $name
		if (Test-Path $target) { Remove-Item -Recurse -Force $target }
		Write-Host "copy $name"
		robocopy $from $target /E /XD node_modules .turbo dist out coverage /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
		if ($LASTEXITCODE -ge 8) { throw "robocopy failed for ${name}: $LASTEXITCODE" }
	}

	$meta = @"
# Provenance

- Upstream: https://github.com/deepseek-ai/deepseek-harness
- Path: packages/client/<name>
- Commit: $Commit
- Tag: $Ref
- Copied: $(Get-Date -Format o)
- Method: $Method

Do not invent packages from the IDE tree. Re-sync from GitHub when upgrading.

Built ``lib/``: ``node scripts/build-dsh-client.mjs``. See ``LIB_SOURCE.md``.
"@
	Set-Content -Path (Join-Path $Dest 'SOURCE.md') -Value $meta -Encoding utf8
	Write-Host "Synced commit $Commit -> $Dest"
	Write-Host 'Applying IDE client overlays'
	& node (Join-Path $RepoRoot 'scripts/apply-ide-client-overlays.mjs')
	if ($LASTEXITCODE -ne 0) { throw "apply-ide-client-overlays failed: $LASTEXITCODE" }
}

if ($LocalRoot -ne '') {
	$root = Resolve-Path $LocalRoot
	$commit = 'unknown'
	if (Test-Path (Join-Path $root '.git')) {
		$commit = (git -C $root rev-parse HEAD).Trim()
	}
	Write-Host "Local sync from $root ($commit)"
	Copy-ClientPkgs (Join-Path $root 'packages/client') $commit "scripts/sync-dsh-client.ps1 -LocalRoot $root"
	exit 0
}

$Sparse = Join-Path $env:TEMP ("dsh-harness-sparse-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
$Pkgs = $PkgNames | ForEach-Object { "packages/client/$_" }

Write-Host "Cloning sparse into $Sparse (ref=$Ref)"
New-Item -ItemType Directory -Force -Path $Sparse | Out-Null
git -C $Sparse clone --filter=blob:none --sparse --depth 1 --no-checkout https://github.com/deepseek-ai/deepseek-harness.git .
git -C $Sparse sparse-checkout init --cone
git -C $Sparse sparse-checkout set @Pkgs
git -C $Sparse fetch --depth 1 origin "refs/tags/${Ref}:refs/tags/${Ref}" 2>$null
if ($LASTEXITCODE -ne 0) {
	git -C $Sparse fetch --depth 1 origin $Ref
}
git -C $Sparse checkout --force $Ref
$commit = git -C $Sparse rev-parse HEAD
Copy-ClientPkgs (Join-Path $Sparse 'packages/client') $commit 'scripts/sync-dsh-client.ps1 (git sparse-checkout)'
Remove-Item -Recurse -Force $Sparse -ErrorAction SilentlyContinue
