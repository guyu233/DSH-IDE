import { readFileSync, writeFileSync, copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..')

// --- types navigation.js ---
const navPath = join(repo, 'dsh/client/ui-workspace/lib/types/client/navigation.js')
let nav = readFileSync(navPath, 'utf8')
nav = nav.replace(
	'const summary = saved.sessionId === undefined ? undefined : sessions.byId[saved.sessionId];',
	'let summary = saved.sessionId === undefined ? undefined : sessions.byId[saved.sessionId];',
)
nav = nav.replace(
	'const workspace = summary === undefined ? undefined\n            : workspaces.items.find(item => item.sessionIds.includes(summary.id));',
	'let workspace = summary === undefined ? undefined\n            : workspaces.items.find(item => item.sessionIds.includes(summary.id));',
)
if (nav.includes('if (norm(workspace.path) !== norm(idePath)) {\n                return;\n            }')) {
	nav = nav.replace(
		'if (norm(workspace.path) !== norm(idePath)) {\n                return;\n            }',
		'if (norm(workspace.path) !== norm(idePath)) {\n                summary = undefined;\n                workspace = undefined;\n            }',
	)
	console.log('types: foreign fallthrough')
}
if (!nav.includes("initial === 'done' && this.mainReference === undefined && isDshIdeShell()")) {
	const anchor = `if (ideBlocksHostRestore()) {
            if (this.mainReference !== undefined)
                this.clearMain();
            return;
        }
        if (initial !== 'waiting' || this.restorationNavigation?.aborted === true)
            return;`
	const insert = `if (ideBlocksHostRestore()) {
            if (this.mainReference !== undefined)
                this.clearMain();
            return;
        }
        if (initial === 'done' && this.mainReference === undefined && isDshIdeShell()) {
            const idePath = ideWorkspacePath();
            if (idePath !== undefined) {
                const list = this.workspaces.list.getSnapshot();
                if (list.phase === 'ready') {
                    const norm = (p) => p.replace(/[\\\\/]+$/u, '').toLowerCase();
                    const want = norm(idePath);
                    if (list.items.some(item => norm(item.path) === want)) {
                        initial = 'waiting';
                    }
                }
            }
        }
        if (initial !== 'waiting' || this.restorationNavigation?.aborted === true)
            return;`
	if (!nav.includes(anchor)) throw new Error('types rearm anchor missing')
	nav = nav.replace(anchor, insert)
	console.log('types: rearm')
}
writeFileSync(navPath, nav)

// --- minified client.js ---
const clientPath = join(repo, 'dsh/client/ui-workspace/lib/client.js')
let c = readFileSync(clientPath, 'utf8')

c = c.replace(
	'const summary=saved.sessionId===void 0?void 0:sessions.byId[saved.sessionId];const workspace=summary===void 0?void 0:workspaces.items.find(item=>item.sessionIds.includes(summary.id));',
	'let summary=saved.sessionId===void 0?void 0:sessions.byId[saved.sessionId];let workspace=summary===void 0?void 0:workspaces.items.find(item=>item.sessionIds.includes(summary.id));',
)

{
	const needle = 'if(norm(workspace.path)!==norm(idePath))return}'
	if (c.includes(needle) && !c.includes('if(norm(workspace.path)!==norm(idePath)){summary=void 0;workspace=void 0}')) {
		c = c.replace(needle, 'if(norm(workspace.path)!==norm(idePath)){summary=void 0;workspace=void 0}')
		console.log('client: foreign fallthrough')
	}
}

{
	const needle = 'if(ideBlocksHostRestore()){if(this.mainReference!==void 0)this.clearMain();return}if(initial!==`waiting`||this.restorationNavigation?.aborted===true)return'
	const insert = 'if(ideBlocksHostRestore()){if(this.mainReference!==void 0)this.clearMain();return}if(initial===`done`&&this.mainReference===void 0&&(0,_deepseek_ai_dsh_client_ui_primitives_client.isDshIdeShell)()){const idePath=ideWorkspacePath();if(idePath!==void 0){const list=this.workspaces.list.getSnapshot();if(list.phase===`ready`){const norm=p=>p.replace(/[\\\\/]+$/u,``).toLowerCase();const want=norm(idePath);if(list.items.some(item=>norm(item.path)===want))initial=`waiting`}}}if(initial!==`waiting`||this.restorationNavigation?.aborted===true)return'
	if (c.includes(needle) && !c.includes('initial===`done`&&this.mainReference===void 0')) {
		c = c.replace(needle, insert)
		console.log('client: rearm')
	} else {
		console.log('client rearm skip', c.includes(needle), c.includes('initial===`done`&&this.mainReference===void 0'))
	}
}
writeFileSync(clientPath, c)

function copy(src, dest) {
	mkdirSync(dirname(dest), { recursive: true })
	copyFileSync(src, dest)
	console.log('copied', dest)
}

const profileApp = join(homedir(), '.dsh/profiles/desktop/node_modules/dsh-ide')
copy(clientPath, join(repo, 'dsh-ide-plugin/app/dsh/client/ui-workspace/lib/client.js'))
copy(navPath, join(repo, 'dsh-ide-plugin/app/dsh/client/ui-workspace/lib/types/client/navigation.js'))
if (existsSync(profileApp)) {
	copy(clientPath, join(profileApp, 'app/dsh/client/ui-workspace/lib/client.js'))
	copy(navPath, join(profileApp, 'app/dsh/client/ui-workspace/lib/types/client/navigation.js'))
	copy(join(repo, 'dsh-ide-plugin/catalog/client.js'), join(profileApp, 'catalog/client.js'))
}

console.log('done')
