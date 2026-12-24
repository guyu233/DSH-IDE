import type { ReactNode } from 'react';
import type { PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { DocumentPreviewProps } from '../document/contract.ts';
/** Document owner props and Factory renderer used to delegate code presentation. */
export type CodeBodyProps = DocumentPreviewProps & PropsRenderFactories;
/**
 * Render accumulated text pages through the `code.viewer` Factory, falling back to plain text on absence or failure.
 * @param props - accumulated file contents and framework props.
 * @returns code viewer occurrence, plain-text fallback, or nothing for non-text contents.
 */
export declare function CodeBody(props: CodeBodyProps): ReactNode;
//# sourceMappingURL=CodeBody.d.ts.map