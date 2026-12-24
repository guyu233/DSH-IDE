/**
 * Component Factory definitions owned by the browse picker package. The
 * in-package `DirectoryBrowser.tsx` dialog is the implementation behind two
 * definitions: `directory.browser.web`, which adapts a workspace directory-flow
 * owner onto it, and `directory.browser.dialog`, which lets any owner supply its
 * own listing source without importing this package's component. Same-package
 * tests exercise these modules directly.
 */
import { createElement } from 'react';
import { DirectoryBrowser, } from "./DirectoryBrowser.js";
/**
 * The visible copy of the dialog, from this package's namespace.
 * @param t - the namespace-bound translator.
 * @returns every fixed label the dialog shows.
 */
function labelsOf(t) {
    return {
        title: t('browser.title'),
        home: t('browser.home'),
        cancel: t('browser.cancel'),
        open: t('browser.open'),
        editPath: t('browser.editPath'),
        loading: t('browser.loading'),
        truncated: t('browser.truncated'),
        showHidden: t('browser.showHidden'),
    };
}
/**
 * The optional folder-creation face: the owner's call and this namespace's copy.
 * @param directory - the owner's create call.
 * @param t - the namespace-bound translator.
 * @returns the create face the dialog renders when its owner offers creation.
 */
function createOf(directory, t) {
    return {
        directory,
        labels: {
            newFolder: t('browser.newFolder'),
            folderName: t('browser.folderName'),
            untitledFolder: t('browser.untitledFolder'),
            createIn: name => t('browser.createIn', { name }),
            create: t('browser.create'),
        },
    };
}
/**
 * Adapts a workspace directory-flow owner onto the dialog — a confirmed
 * directory is the picked path, dismissal is the cancellation. Browse failures
 * (unreadable targets, create conflicts) stay inside the dialog's own alert
 * surfaces, so the owner's `onError` arm is never driven here.
 * @param props - Factory input props (the owner conversation) plus the injected browse face.
 * @returns the dialog element (renders nothing while closed).
 */
export function BrowseDirectoryFlow(props) {
    return createElement(DirectoryBrowser, {
        open: props.open,
        busy: props.busy,
        listDirectory: props.listDirectory,
        create: createOf(props.createDirectory, props.t),
        onOpen: props.onPicked,
        onClose: props.onCancel,
        labels: labelsOf(props.t),
    });
}
/**
 * Definition of the reusable `directory.browser.dialog` Component Factory. It
 * renders the package-local DirectoryBrowser over any owner-provided listing
 * source; owners reach it through the slot renderer, never by importing the
 * component.
 * @param props - owner input props plus the injected namespace translator.
 * @returns the dialog element (renders nothing while closed).
 */
export function DirectoryBrowserDialog(props) {
    const { createDirectory, title, t, ...input } = props;
    const labels = labelsOf(t);
    return createElement(DirectoryBrowser, {
        ...input,
        labels: title === undefined ? labels : { ...labels, title },
        ...(createDirectory === undefined ? {} : { create: createOf(createDirectory, t) }),
    });
}
//# sourceMappingURL=flow.js.map