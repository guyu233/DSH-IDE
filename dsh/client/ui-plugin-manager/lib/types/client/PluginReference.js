import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { PluginArtworkDefault, Tag } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './PluginReference.module.css';
/**
 * Render one plugin reference as a neutral capsule with the plugin artwork.
 * @param props - resolved mention data and the original wire spelling.
 * @returns the inline plugin chip.
 */
export function PluginReference({ node, raw }) {
    return (_jsx("span", { className: css.chip, title: raw, children: _jsx(Tag, { tone: "neutral", children: _jsxs("span", { className: css.content, children: [_jsx(PluginArtworkDefault, { size: 14 }), _jsx("span", { children: node.data.label })] }) }) }));
}
//# sourceMappingURL=PluginReference.js.map