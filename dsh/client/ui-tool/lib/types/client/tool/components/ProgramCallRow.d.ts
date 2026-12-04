/** Header row of a program call: its description and sub-call count above the rows it discloses. */
import { type ReactNode } from 'react';
import type { ToolCallBlock } from '@deepseek-ai/dsh-client-ui-chat/client';
import { type ToolRowProps } from './ToolRow.tsx';
type ProgramCallRowProps = Pick<ToolRowProps, 't'> & {
    /** Wire name of the program tool. */
    readonly toolName: string;
    readonly block: ToolCallBlock;
    /** Whether this row shows its nested rows. */
    readonly expanded: boolean;
    /** Opens or closes this row. */
    readonly onToggle: () => void;
    /** The program source row and the sub-call rows, mounted only while this row is open. */
    readonly children: ReactNode;
};
/**
 * Render the row that names a program call by its description and discloses its nested rows.
 * The count of dispatched sub-calls follows the description; a failed or interrupted call shows
 * that state there instead, and an Auto-denied call the denial. An Auto-denied call and a call
 * whose description has not arrived show the generic tool title. Preparation has no disclosure.
 * @param props - Program call stage, open state, and the nested rows.
 * @returns The header row with its nested rows while open.
 */
export declare function ProgramCallRow({ t, toolName, block, expanded, onToggle, children }: ProgramCallRowProps): import("react").JSX.Element;
export {};
//# sourceMappingURL=ProgramCallRow.d.ts.map