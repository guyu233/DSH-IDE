/**
 * Registers the directory browser factories for Host-backed and caller-supplied listings. The automatic
 * picker selects the provider at boot.
 * @see [Understand the implementation](../../README.md#understand-the-implementation)
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import type { DirectoryFlowOwnerProps } from '@deepseek-ai/dsh-client-ui-workspace/client';
import type { BrowseFlowInjected, DirectoryBrowserDialogProps } from './flow.ts';
import { NS } from './locales.ts';
export type { DirectoryBrowserDialogProps } from './flow.ts';
export type { DirectoryBrowserListing } from './DirectoryBrowser.tsx';
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
    interface SlotFactoryMap {
        /**
         * In-app browse picking interaction, from an owner's `open` request to its
         * one outcome. Input props are the owner conversation of a directory-flow
         * hole; the Factory injects the Host listing/creation primitives and its
         * own copy. A confirmed directory reaches `onPicked`, dismissal reaches
         * `onCancel`, and browse failures stay inside the dialog's alert surfaces
         * rather than driving `onError`.
         */
        'directory.browser.web': {
            scope: 'root';
            props: DirectoryFlowOwnerProps;
            inject: BrowseFlowInjected;
        };
        /**
         * Reusable in-app directory dialog for an owner with its own directory
         * source. Input props carry the listing call, optional child creation,
         * dialog state, and pick callbacks; the Factory injects its localized copy.
         * Nothing renders where the provider is not composed.
         */
        'directory.browser.dialog': {
            scope: 'root';
            props: DirectoryBrowserDialogProps;
            inject: {
                t: TranslateNS<typeof NS>;
            };
        };
    }
}
/** Required services (cordis fiber inject): the slot registry, workspace UI service, and locale. */
export declare const inject: string[];
/**
 * Client plugin body: register the dialog's dictionaries and both Factory
 * definitions, all owned by this plugin's fiber.
 * @param ctx - client root context.
 */
export declare function apply(ctx: ClientContext): void;
//# sourceMappingURL=index.d.ts.map