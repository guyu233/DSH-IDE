import { toolFileInject } from "./tool/file-menu.js";
import { ToolCallTree } from "./tool/ToolCallTree.js";
import { CONVERSATION_NS as NS } from "./locale.js";
import { askQuestionToolview } from "./tool/toolviews/ask-question-row.js";
import { bashToolviewSample } from "./tool/toolviews/bash-sample.js";
import { fileMutationToolview } from "./tool/toolviews/file-mutation-row.js";
import { readToolview } from "./tool/toolviews/read-row.js";
import { readImageToolview } from "./tool/toolviews/read-image-row.js";
import { officeToolview } from "./tool/toolviews/office-row.js";
import { searchToolview } from "./tool/toolviews/search-row.js";
import { sourceCodeToolview } from "./tool/toolviews/source-code-row.js";
import { detailsToolview } from "./tool/toolviews/details-row.js";
import { todoToolview } from "./tool/toolviews/todo-row.js";
import { webToolview } from "./tool/toolviews/web-row.js";
/** Required services: Slots, live Session paths, and the Remote face carrying the Host home used for POSIX `~`. */
export const inject = ['slots', 'remote', 'sessions'];
/**
 * Mount the whole-Tool renderers and built-in atomic Tool registrations.
 * @param ctx - Client root context.
 */
export function apply(ctx) {
    // Every Tool row subscribes, so one Cordis listener fans out instead of one per row.
    const remote = ctx.remote;
    const hostListeners = new Set();
    ctx.on('connection/reset', () => {
        for (const listener of [...hostListeners])
            listener();
    });
    const hostInfo = {
        getSnapshot: () => remote.$host,
        subscribe: (listener) => {
            hostListeners.add(listener);
            return () => { hostListeners.delete(listener); };
        },
    };
    const fileInject = toolFileInject(ctx);
    const toolInject = (sessionId) => ({ ...fileInject(sessionId), hooks: { hostInfo } });
    ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
        name: 'conversation.chat.node',
        key: 'tool-call',
        locale: NS,
        children: {
            'tool.call.toolview': { kind: 'keyed', scope: 'session' },
        },
        inject: toolInject,
    }, ToolCallTree));
    ctx.plugin(bashToolviewSample);
    ctx.plugin(readToolview);
    ctx.plugin(readImageToolview);
    ctx.plugin(officeToolview);
    ctx.plugin(fileMutationToolview);
    ctx.plugin(searchToolview);
    ctx.plugin(sourceCodeToolview);
    ctx.plugin(webToolview);
    ctx.plugin(todoToolview);
    ctx.plugin(detailsToolview);
    ctx.plugin(askQuestionToolview);
}
//# sourceMappingURL=apply.js.map