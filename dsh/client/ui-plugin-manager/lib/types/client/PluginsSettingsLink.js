/** The Settings navigation entry that leaves Settings for the Plugins page. */
import { useEffect } from 'react';
/**
 * Selecting the entry closes Settings and opens the Plugins page; the entry has no page of its own.
 * @param props - the shell's close action and the injected navigation.
 * @returns nothing; the entry renders no content.
 */
export function PluginsSettingsLink({ close, openPlugins }) {
    // Mounting is the selection: the shell mounts a page only when its navigation entry is chosen.
    useEffect(() => {
        close();
        openPlugins();
    }, [close, openPlugins]);
    return null;
}
//# sourceMappingURL=PluginsSettingsLink.js.map