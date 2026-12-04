import { jsx as _jsx } from "react/jsx-runtime";
import { IconCodeOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { formatResultImage, toolRowModel } from "../models/tool-call-model.js";
import { ToolRow } from "../components/ToolRow.js";
import { CONVERSATION_NS as NS } from "../../locale.js";
/** Shows a program call's source code and output; the program call's header row shows its description. */
export function SourceCodeRow({ toolName, block, inspect, useDisclosure, t }) {
    const model = toolRowModel(toolName, block, undefined, undefined, image => formatResultImage(image, t));
    return (_jsx(ToolRow, { useDisclosure: useDisclosure, t: t, variant: model.variant, toolName: toolName, icon: _jsx(IconCodeOutlineRegular, { size: 14 }), title: t(model.titleKey), summary: "", bodyRaw: model.bodyRaw, output: model.output, errorSummary: model.errorSummary, state: model.state, inspect: inspect }));
}
/** Registers the source rows of the program tools. */
export const sourceCodeToolview = {
    name: 'source-code-toolview',
    inject: ['slots'],
    apply(ctx) {
        ctx.slots.inject('tool.call.toolview', function* () {
            yield ctx.slots.register({ name: 'tool.call.toolview', key: 'run_code', locale: NS }, SourceCodeRow);
            yield ctx.slots.register({ name: 'tool.call.toolview', key: 'cua_run_code', locale: NS }, SourceCodeRow);
        });
    },
};
//# sourceMappingURL=source-code-row.js.map