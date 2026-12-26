import z from "@deepseek-ai/schemastery";
//#region lib/types/index.js
/**
* Workspace picker plugin, node half. The browser half ships via
* exports["./client"], discovered through the package.json dsh.client
* declaration. The Host behavior is this plugin's configuration: its volatile
* fields are the live values the browser receives through its synced Config.
*/
/** Live Workspace navigation preferences projected to the browser. */
const Config = z.object({
	recentViewLimit: z.natural().default(10).volatile(),
	searchRetryMs: z.natural().min(100).max(6e4).default(2e3).volatile(),
	searchRetryMaxMs: z.natural().min(100).max(3e5).default(3e4).volatile()
});
/** Register the browser plugin without Host behavior. */
function apply() {}
//#endregion
export { Config, apply };
