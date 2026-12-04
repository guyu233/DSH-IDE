/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Product chat sidebar is `DshChatViewPane` (see chatParticipant.contribution).
 * It has no `widget` / `loadSession` / `startNewLocalSession`.
 *
 * Do not reintroduce a ChatViewPane facade. Open the product surface via
 * `revealDshProductChat` in `contrib/dsh/browser/hosts/dshChatHost.ts`.
 * Editor/extension `IChatWidget` hosts are unchanged.
 */
