/**
 * lazy-singleton-registration — Phase 2 transform (35 §6/§4.1).
 *
 * Workbench startup optimization (W2.5 Q51): selected singletons that upstream registers
 * with `InstantiationType.Delayed` are registered as `InstantiationType.Lazy` so nothing
 * instantiates them at startup. Pure single-line rewrite per target; the trailing comment
 * records the reason and is part of the rewritten line.
 *
 * Absorbs 8 patches: 201, 208, 823, 824, 829, 836, 837, 838.
 */
const REWRITES = {
  'src/vs/platform/extensionResourceLoader/common/extensionResourceLoaderService.ts': {
    from: 'registerSingleton(IExtensionResourceLoaderService, ExtensionResourceLoaderService, InstantiationType.Delayed);',
    to: 'registerSingleton(IExtensionResourceLoaderService, ExtensionResourceLoaderService, InstantiationType.Lazy); // W2.5 Q51: lazy — its ctor _init() reads the gallery manifest',
  },
  'src/vs/workbench/services/extensionManagement/electron-browser/extensionManagementServerService.ts': {
    from: 'registerSingleton(IExtensionManagementServerService, ExtensionManagementServerService, InstantiationType.Delayed);',
    to: 'registerSingleton(IExtensionManagementServerService, ExtensionManagementServerService, InstantiationType.Lazy); // W2.5 Q51: lazy — no startup instantiation',
  },
  'src/vs/workbench/services/extensionManagement/electron-browser/extensionTipsService.ts': {
    from: 'registerSingleton(IExtensionTipsService, NativeExtensionTipsService, InstantiationType.Delayed);',
    to: 'registerSingleton(IExtensionTipsService, NativeExtensionTipsService, InstantiationType.Lazy); // W2.5 Q51: lazy — no startup instantiation',
  },
  'src/vs/workbench/services/integrity/electron-browser/integrityService.ts': {
    from: 'registerSingleton(IIntegrityService, IntegrityService, InstantiationType.Delayed);',
    to: 'registerSingleton(IIntegrityService, IntegrityService, InstantiationType.Lazy); // W2.5 Q51: lazy — no startup instantiation',
  },
  'src/vs/workbench/services/tunnel/electron-browser/tunnelService.ts': {
    from: 'registerSingleton(ITunnelService, TunnelService, InstantiationType.Delayed);',
    to: 'registerSingleton(ITunnelService, TunnelService, InstantiationType.Lazy); // W2.5 Q51: lazy — no startup instantiation',
  },
  'src/vs/workbench/services/userDataSync/browser/userDataSyncWorkbenchService.ts': {
    from: 'registerSingleton(IUserDataSyncWorkbenchService, UserDataSyncWorkbenchService, InstantiationType.Eager /* Eager because it initializes settings sync accounts */);',
    to: 'registerSingleton(IUserDataSyncWorkbenchService, UserDataSyncWorkbenchService, InstantiationType.Lazy); // W2.5 Q51: lazy — settings sync is out of scope (Q15/Q45); no startup init',
  },
  'src/vs/platform/ipc/electron-browser/services.ts': {
    from: 'registerSingleton(id, new SyncDescriptor(SharedProcessRemoteServiceStub, [channelName, options], true));',
    to: "// W2.5 Q51: lazy — a shared-process remote stub must not be constructed in idle time\n\tregisterSingleton(id, new SyncDescriptor(SharedProcessRemoteServiceStub, [channelName, options], false, true));",
  },
  'src/vs/workbench/services/userDataSync/electron-browser/userDataAutoSyncService.ts': {
    from: 'registerSingleton(IUserDataAutoSyncService, UserDataAutoSyncService, InstantiationType.Delayed);',
    to: 'registerSingleton(IUserDataAutoSyncService, UserDataAutoSyncService, InstantiationType.Lazy); // W2.5 Q51: lazy — no startup instantiation',
  },
}

export function apply(rel, text) {
  const r = REWRITES[String(rel).replace(/\\/g, '/')]
  if (!r) return text
  return text.split(r.from).join(r.to)
}

export default { apply }
