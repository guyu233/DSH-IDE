/**
 * Registering read_image replaces the generic fallback for every outcome. Show only the summary while
 * running and handle refusals and cancellations without image metadata. Pass durable references and the
 * authorized loader to the attachment renderer.
 * @see [Rendering contract](../../../../README.md#rendering-contract)
 */
import { toolFileInject } from "../file-menu.js";
import { imageCardModel } from "../models/image-card-model.js";
import { readFamilyRow } from "./read-family-row.js";
import { CONVERSATION_NS as NS } from "../../locale.js";
/**
 * read_image row: the read-family chrome with the durably committed image as the
 * row's collapsed-by-default card body, rendered through the `tool.call.images`
 * slot this entry declares.
 */
export function ReadImageRow(props) {
    const { block, renderSlot, loadImage } = props;
    const { getTriggerProps } = props.useContextMenu();
    return readFamilyRow(props, {
        image: imageCardModel(block),
        renderSlot,
        loadImage,
    }, getTriggerProps);
}
/**
 * The read_image row as a plain registrant plugin following the atomic Tool-view
 * declaration across independent activation and reload lifetimes. Declaring
 * `tool.call.images` as a child slot authorizes this entry's `renderSlot` to
 * dispatch the gallery.
 */
export const readImageToolview = {
    name: 'read-image-toolview',
    inject: ['slots', 'sessions'],
    /**
     * Register the read_image row into the Tool-owned keyed view slot.
     * @param ctx - registrant context (disposal rides ctx.effect inside slots.register).
     */
    apply(ctx) {
        ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
            name: 'tool.call.toolview',
            key: 'read_image',
            locale: NS,
            inject: toolFileInject(ctx),
            children: { 'tool.call.images': { kind: 'single', scope: 'session' } },
        }, ReadImageRow));
    },
};
//# sourceMappingURL=read-image-row.js.map