/**
 * lazy-instantiation-support — Phase 2 transform (35 §6/§4.1).
 *
 * Workbench startup optimization (W2.5 Q51): SyncDescriptor carries a fourth flag
 * `supportsLazyInstantiation`; the InstantiationService threads it through and arms
 * the idle-time instantiation only for aggressively lazy singletons (the existing
 * `lazy-singleton-registration` transform flips selected Delayed singletons to this
 * mode).
 *
 * Absorbs 2 patches: 205 (descriptors.ts), 207 (instantiationService.ts).
 */
const RULES = {
  "src/vs/platform/instantiation/common/descriptors.ts": [
    ["\treadonly supportsDelayedInstantiation: boolean;\n", "\treadonly supportsDelayedInstantiation: boolean;\n\treadonly supportsLazyInstantiation: boolean;\n"],
    ["constructor(ctor: new (...args: any[]) => T, staticArguments: unknown[] = [], supportsDelayedInstantiation: boolean = false) {", "constructor(ctor: new (...args: any[]) => T, staticArguments: unknown[] = [], supportsDelayedInstantiation: boolean = false, supportsLazyInstantiation: boolean = false) {"],
    ["\t\tthis.supportsDelayedInstantiation = supportsDelayedInstantiation;\n", "\t\tthis.supportsDelayedInstantiation = supportsDelayedInstantiation;\n\t\tthis.supportsLazyInstantiation = supportsLazyInstantiation;\n"],
  ],
  "src/vs/platform/instantiation/common/instantiationService.ts": [
    ["data.desc.supportsDelayedInstantiation, data._trace);", "data.desc.supportsDelayedInstantiation, data.desc.supportsLazyInstantiation, data._trace);"],
    ["private _createServiceInstanceWithOwner<T>(id: ServiceIdentifier<T>, ctor: any, args: unknown[] = [], supportsDelayedInstantiation: boolean, _trace: Trace): T {", "private _createServiceInstanceWithOwner<T>(id: ServiceIdentifier<T>, ctor: any, args: unknown[] = [], supportsDelayedInstantiation: boolean, supportsLazyInstantiation: boolean, _trace: Trace): T {"],
    ["return this._createServiceInstance(id, ctor, args, supportsDelayedInstantiation, _trace, this._servicesToMaybeDispose);", "return this._createServiceInstance(id, ctor, args, supportsDelayedInstantiation, supportsLazyInstantiation, _trace, this._servicesToMaybeDispose);"],
    ["return this._parent._createServiceInstanceWithOwner(id, ctor, args, supportsDelayedInstantiation, _trace);", "return this._parent._createServiceInstanceWithOwner(id, ctor, args, supportsDelayedInstantiation, supportsLazyInstantiation, _trace);"],
    ["private _createServiceInstance<T>(id: ServiceIdentifier<T>, ctor: any, args: unknown[] = [], supportsDelayedInstantiation: boolean, _trace: Trace, disposeBucket: Set<any>): T {\n\t\tif (!supportsDelayedInstantiation) {", "private _createServiceInstance<T>(id: ServiceIdentifier<T>, ctor: any, args: unknown[] = [], supportsDelayedInstantiation: boolean, supportsLazyInstantiation: boolean, _trace: Trace, disposeBucket: Set<any>): T {\n\t\tif (!supportsDelayedInstantiation && !supportsLazyInstantiation) {"],
    ["\t\t\t});\n\t\t\treturn <T>new Proxy(Object.create(null), {", "\t\t\t});\n\t\t\tif (supportsLazyInstantiation) {\n\t\t\t\t// W2.5 Q51: true lazy — cancel idle-time instantiation; first actual use (idle.value) instantiates on demand.\n\t\t\t\tidle.dispose();\n\t\t\t}\n\t\t\treturn <T>new Proxy(Object.create(null), {"],
  ],
}

export function apply(rel, text) {
  const rules = RULES[String(rel).replace(/\\/g, '/')]
  if (!rules) return text
  let out = text
  for (const [from, to] of rules) {
    if (out.includes(from)) out = out.split(from).join(to)
  }
  return out
}

export default { apply }
