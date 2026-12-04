/** Immutable system-only interpretation of the loaded Session surface. */
import { extractTextContent } from '@deepseek-ai/dsh-llm/message';
import { isSurfaceEvent } from '@deepseek-ai/dsh-session/surface';
/** Trimmed text of the block at `index`; empty for a missing or non-text block. */
function blockText(event, index) {
    const block = event.data.message.content[index];
    return block?.type === 'text' ? block.text.trim() : '';
}
/**
 * Classify each source one system message names against the instructions in force before it.
 * @param event - System message to read.
 * @param baseline - Instructions in force before the message; undefined when unknown, which classifies as none.
 * @returns The section reading and its source records, or undefined without section metadata.
 */
function readSections(event, baseline) {
    const source = event.data.message.source;
    if (source.sections === undefined)
        return undefined;
    const before = new Map((baseline ?? []).map(section => [section.name, section]));
    const attributed = new Set();
    const active = [];
    const retired = [];
    const positioned = [];
    for (const section of source.sections) {
        const noticeIndex = section.noticeIndex ?? [];
        for (const index of noticeIndex)
            attributed.add(index);
        const notices = noticeIndex.map(index => blockText(event, index)).filter(Boolean);
        if (section.state === 'retired') {
            retired.push(section.name);
            positioned.push({
                at: Math.min(...noticeIndex, Infinity),
                change: { name: section.name, change: 'removed', text: '', notices },
            });
            continue;
        }
        attributed.add(section.contentIndex);
        const text = blockText(event, section.contentIndex);
        const previous = before.get(section.name);
        let change;
        if (previous === undefined)
            change = 'added';
        else if (previous.text !== text)
            change = text === '' ? 'cleared' : 'updated';
        else if (previous.order !== section.order)
            change = 'reordered';
        else
            change = 'unchanged';
        active.push({ name: section.name, order: section.order, text });
        positioned.push({
            at: Math.min(section.contentIndex, ...noticeIndex),
            change: { name: section.name, change, text, notices },
        });
    }
    const reset = source.reset === true;
    return {
        message: {
            changes: positioned.sort((a, b) => a.at - b.at).map(item => item.change),
            notices: event.data.message.content
                .map((_block, index) => attributed.has(index) ? '' : blockText(event, index))
                .filter(Boolean),
            reset,
        },
        records: { reset, active, retired },
    };
}
/**
 * Fold the retained system messages into the instructions in force per source.
 * @param nodes - Retained system nodes in surface order.
 * @returns Sources by prompt order then name, or undefined when a nonempty message without section metadata still applies.
 */
function effectiveSections(nodes) {
    let sections = new Map();
    for (const { node, records } of nodes) {
        if (records === undefined) {
            if (node.text !== '')
                sections = undefined;
            continue;
        }
        if (records.reset)
            sections = new Map();
        if (sections === undefined)
            continue;
        for (const section of records.active)
            sections.set(section.name, section);
        for (const name of records.retired)
            sections.delete(name);
    }
    if (sections === undefined)
        return undefined;
    return [...sections.values()].sort((a, b) => a.order - b.order || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
/** Whether two per-source lists name the same sources with the same order and text. */
function sameSections(left, right) {
    if (left === right)
        return true;
    if (left === undefined || right === undefined || left.length !== right.length)
        return false;
    return left.every((section, index) => {
        const other = right[index];
        return other !== undefined && other.name === section.name && other.order === section.order && other.text === section.text;
    });
}
/** Insert one system node at its surface position. */
function withNode(nodes, entry) {
    return [...nodes, entry].sort((a, b) => a.position - b.position);
}
/**
 * Apply a system event or positional replacement without retaining ordinary messages.
 * Replacement positions inherit their start endpoint, not their chronological seq.
 * Unknown older endpoint order withholds the prompt until prepend replay resolves it.
 * Messages carrying section metadata also yield the instructions in force per source, also attached to the node the
 * message introduces; an in-history update additionally yields its per-source reading against the instructions in
 * force before it. The effective prompt changes when either its text or its per-source instructions change.
 * @param previous - Interpretation at the preceding relevant event in the loaded window.
 * @param event - System message or surface replacement already admitted by Session.
 * @returns Immutable surviving system facts and the effective nonempty prompt.
 */
export function inspectSystemPrompt(previous, event) {
    const op = isSurfaceEvent(event) ? event.surfaceOp : undefined;
    const firstSeq = previous?.firstSeq ?? event.seq;
    let nodes = previous?.nodes ?? [];
    let replacements = previous?.replacements ?? new Map();
    const unknownEndpoint = (seq) => seq < firstSeq && !replacements.has(seq);
    const uncertain = previous?.uncertain === true || (op !== undefined && op !== 'append'
        && (unknownEndpoint(op.startSeq) || unknownEndpoint(op.endSeq)));
    if (uncertain) {
        return {
            firstSeq, uncertain, nodes: [], replacements: new Map(), effective: undefined, introduced: undefined,
            sections: undefined,
        };
    }
    let position = event.seq;
    if (op !== undefined && op !== 'append') {
        position = replacements.get(op.startSeq) ?? op.startSeq;
        const end = replacements.get(op.endSeq) ?? op.endSeq;
        nodes = nodes.filter(item => item.position < position || item.position > end);
        const retained = new Map([...replacements].filter(([, value]) => value < position || value > end));
        retained.set(event.seq, position);
        replacements = retained;
    }
    let introduced;
    let sections;
    if (event.type === 'system/message') {
        const read = readSections(event, previous?.sections);
        const update = op === 'append' && previous?.nodes.some(item => item.node.text !== '') === true;
        const records = read?.records;
        const node = {
            seq: event.seq,
            time: event.time,
            turn: event.data.turn,
            step: event.data.step,
            text: extractTextContent(event.data.message.content, { separator: '\n\n', trim: true }),
            update,
            ...(update && read !== undefined ? { message: read.message } : {}),
        };
        const entry = (value) => ({
            position, node: value, ...(records === undefined ? {} : { records }),
        });
        // The fold reads only texts and records, so the instructions in force can be attached to the node it inserts.
        sections = effectiveSections(withNode(nodes, entry(node)));
        introduced = sections === undefined ? node : { ...node, sections };
        nodes = withNode(nodes, entry(introduced));
    }
    else {
        sections = effectiveSections(nodes);
    }
    const nonEmpty = nodes.filter(item => item.node.text !== '');
    const surviving = nonEmpty.at(-1)?.node;
    const text = nonEmpty.map(item => item.node.text).join('\n\n');
    let effective = previous?.effective;
    // An empty prompt never becomes the first effective prompt; afterwards, a text-less update that clears or
    // reorders a source still changes the instructions in force.
    const changed = effective === undefined
        ? text !== ''
        : effective.text !== text || !sameSections(effective.sections, sections);
    if (changed) {
        effective = {
            seq: event.seq,
            time: event.time,
            turn: surviving?.turn ?? 0,
            step: surviving?.step ?? 0,
            text,
            update: introduced?.update === true,
            ...(op !== undefined && op !== 'append' ? { rebuilt: true } : {}),
            ...(sections === undefined ? {} : { sections }),
            ...(introduced?.message === undefined ? {} : { message: introduced.message }),
        };
    }
    return { firstSeq, uncertain, nodes, replacements, effective, introduced, sections };
}
//# sourceMappingURL=system-prompt.js.map