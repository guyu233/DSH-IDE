/**
 * stock-mcp-sync-peel — Phase 2 transform (35 §6/§4.1).
 *
 * DSH-IDE does not sync MCP servers through the stock settings-sync pipeline (DSH owns
 * tool/MCP registration; upstream MCP sync is peeled). Two files carry that decision:
 * the SyncResource list loses `Mcp`, and the synchroniser factory stops importing and
 * instantiating `McpSynchroniser` (the resource id stays declared so persisted sync data
 * is still recognised as unknown rather than silently dropped).
 *
 * Absorbs 2 patches: 235 (ALL_SYNC_RESOURCES), 237 (userDataSyncService factory).
 */
const RULES = {
  'src/vs/platform/userDataSync/common/userDataSync.ts': [
    ['SyncResource.Profiles, SyncResource.Mcp];', 'SyncResource.Profiles];'],
  ],
  'src/vs/platform/userDataSync/common/userDataSyncService.ts': [
    ["import { McpSynchroniser } from './mcpSync.js';\n", ''],
    [
      'case SyncResource.Mcp: return this.instantiationService.createInstance(McpSynchroniser, this.profile, this.collection);',
      "case SyncResource.Mcp: throw new Error('VS Code MCP sync removed in DSH-IDE');",
    ],
  ],
}

export function apply(rel, text) {
  const rules = RULES[String(rel).replace(/\\/g, '/')]
  if (!rules) return text
  let out = text
  for (const [from, to] of rules) out = out.split(from).join(to)
  return out
}

export default { apply }
