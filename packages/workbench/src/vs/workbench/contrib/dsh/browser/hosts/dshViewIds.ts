/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * DSH-owned chat view identifiers.
 *
 * These two ids used to be imported from `contrib/chat` (`chat.ts:654-655`),
 * which makes the DSH surface depend on a package the S3 refactor removes
 * (`docs/known-issues.md` AL-040, plan R-22). They are re-declared here so the
 * DSH layer owns its own layout keys.
 *
 * **The string values must never change.** They are persisted view/container
 * ids: `ChatViewContainerId` is the container a user's panel layout is stored
 * against, and `ChatViewId` is the view inside it. Renaming either would orphan
 * every existing layout in `IStorageService`.
 *
 * Values mirror:
 *   - `contrib/chat/browser/chat.ts:654` → ChatViewId
 *   - `contrib/chat/browser/chat.ts:655` → ChatViewContainerId
 *   - `contrib/chat/common/participants/chatParticipantContribTypes.ts:40` → CHAT_PROVIDER_ID = 'copilot'
 */

/** Provider segment used by the panel chat view id. */
export const DSH_CHAT_PROVIDER_ID = 'copilot';

/** `workbench.panel.chat.view.copilot` — the panel chat view. */
export const DSH_CHAT_VIEW_ID = `workbench.panel.chat.view.${DSH_CHAT_PROVIDER_ID}`;

/** `workbench.panel.chat` — the panel container that hosts the chat view. */
export const DSH_CHAT_VIEW_CONTAINER_ID = 'workbench.panel.chat';
