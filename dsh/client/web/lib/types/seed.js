/** Initial module manifests; owned Client libraries are compiled before shell assembly. */
import * as React from 'react';
import * as ReactJsxRuntime from 'react/jsx-runtime';
import * as ReactDom from 'react-dom';
import * as ReactDomClient from 'react-dom/client';
import * as Cordis from '@deepseek-ai/cordis';
import * as Zod from 'zod';
import * as ReactVirtual from '@tanstack/react-virtual';
import * as ClientStore from '@deepseek-ai/dsh-client-store';
import { STATIC_MODULE_MANIFEST_EXPORT } from "./platform.js";
/** Read the manifest a `staticLinked` library exports beside its ordinary exports. */
function compiledModule(id, namespace) {
    const manifest = Reflect.get(namespace, STATIC_MODULE_MANIFEST_EXPORT);
    if (typeof manifest !== 'object' || manifest === null
        || !('id' in manifest) || manifest.id !== id
        || !('factory' in manifest) || typeof manifest.factory !== 'function'
        || ('meta' in manifest && manifest.meta !== undefined && typeof manifest.meta !== 'function')) {
        throw new Error(`web boot: ${id} must be built with staticLinked before shell assembly`);
    }
    return manifest;
}
function platform(id, exports) {
    return { id, factory: () => exports };
}
/**
 * Supply shared third-party identities and package-generated manifests through one protocol.
 * @returns Initial module registrations; JavaScript and metadata factories are not evaluated here.
 */
export function getStaticModules() {
    return Object.values({
        'react': platform('react', React),
        'react/jsx-runtime': platform('react/jsx-runtime', ReactJsxRuntime),
        'react-dom': platform('react-dom', ReactDom),
        'react-dom/client': platform('react-dom/client', ReactDomClient),
        '@deepseek-ai/cordis': platform('@deepseek-ai/cordis', Cordis),
        'zod': platform('zod', Zod),
        '@tanstack/react-virtual': platform('@tanstack/react-virtual', ReactVirtual),
        '@deepseek-ai/dsh-client-store': compiledModule('@deepseek-ai/dsh-client-store', ClientStore),
    });
}
//# sourceMappingURL=seed.js.map