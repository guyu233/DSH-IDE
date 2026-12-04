# Sync dsh/client/* from github.com/deepseek-ai/deepseek-harness packages/client
# Usage: powershell -File scripts/sync-dsh-client.ps1
$ErrorActionPreference = 'Stop'
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$Dest = Join-Path $RepoRoot 'dsh/client'
$Sparse = Join-Path $env:TEMP ("dsh-harness-sparse-" + [guid]::NewGuid().ToString('N').Substring(0, 8))

$Pkgs = @(
	'packages/client/modules',
	'packages/client/ui-slots',
	'packages/client/ui-conversation',
	'packages/client/ui-chat',
	'packages/client/ui-sidebar',
	'packages/client/ui-workspace',
	'packages/client/ui-layout',
	'packages/client/connection',
	'packages/client/shortcuts',
	'packages/client/ui-theme',
	'packages/client/ui-session',
	'packages/client/ui-session-status',
	'packages/client/ui-session-panel',
	'packages/client/ui-primitives',
	'packages/client/ui-renderer',
	'packages/client/ui-tool',
	'packages/client/store',
	'packages/client/web',
	'packages/client/locale',
	'packages/client/config',
	'packages/client/ui-dockkit',
	'packages/client/ui-responsive',
	'packages/client/ui-brand-official',
	'packages/client/ui-context-menu',
	'packages/client/ui-input-trigger',
	'packages/client/ui-attachment',
	'packages/client/ui-reference',
	'packages/client/ui-commands',
	'packages/client/ui-model-selection',
	'packages/client/ui-trajectory',
	'packages/client/ui-approval',
	'packages/client/ui-user-questions',
	'packages/client/ui-secret-mask',
	'packages/client/ui-message-feedback',
	'packages/client/file-upload',
	'packages/client/resources'
)

Write-Host "Cloning sparse into $Sparse"
New-Item -ItemType Directory -Force -Path $Sparse | Out-Null
git -C $Sparse clone --filter=blob:none --sparse --depth 1 --no-checkout https://github.com/deepseek-ai/deepseek-harness.git .
git -C $Sparse sparse-checkout init --cone
git -C $Sparse sparse-checkout set @Pkgs
git -C $Sparse checkout
$commit = git -C $Sparse rev-parse HEAD

foreach ($d in Get-ChildItem (Join-Path $Sparse 'packages/client') -Directory) {
	$target = Join-Path $Dest $d.Name
	if (Test-Path $target) { Remove-Item -Recurse -Force $target }
	Write-Host "copy $($d.Name)"
	robocopy $d.FullName $target /E /XD node_modules .turbo dist out coverage /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
	if ($LASTEXITCODE -ge 8) { throw "robocopy failed for $($d.Name): $LASTEXITCODE" }
}

$meta = @"
# Provenance

- Upstream: https://github.com/deepseek-ai/deepseek-harness
- Path: packages/client/<name>
- Commit: $commit
- Copied: $(Get-Date -Format o)
- Method: scripts/sync-dsh-client.ps1 (git sparse-checkout)

Do not invent packages from the IDE tree. Re-sync from GitHub when upgrading.
"@
Set-Content -Path (Join-Path $Dest 'SOURCE.md') -Value $meta -Encoding utf8
Write-Host "Synced commit $commit -> $Dest"
Remove-Item -Recurse -Force $Sparse -ErrorAction SilentlyContinue
