/**
 * Parses only KaTeX output through DOMParser to preserve SVG and MathML attributes. Retry strict failures
 * in permissive mode before rendering an error. React 18 creates the assistive MathML elements in the HTML
 * namespace.
 * @see [Rendering agent output](../../../README.md#rendering-agent-output)
 */
import type { ReactNode } from 'react';
/**
 * Whether KaTeX typesets TeX source without a parse error.
 * @param value - The TeX source.
 * @param displayMode - Display (block) versus inline rendering; some commands, such as `\tag`, parse in one only.
 * @returns `false` for source that {@link renderTexToReact} would render as an error.
 */
export declare function texParses(value: string, displayMode: boolean): boolean;
/**
 * Render TeX source to React elements through KaTeX.
 * @param value - The TeX source (math node value; fenced `math` blocks append
 * their trailing newline to match the replaced pipeline's text extraction).
 * @param displayMode - Display (block) versus inline rendering.
 * @returns KaTeX's element tree, or the error span when the source does not
 * parse (colored with KaTeX's stock `errorColor`, matching rehype-katex).
 */
export declare function renderTexToReact(value: string, displayMode: boolean): ReactNode;
//# sourceMappingURL=katex.d.ts.map