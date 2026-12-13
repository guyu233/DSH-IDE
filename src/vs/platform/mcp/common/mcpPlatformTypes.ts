/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Platform-facing name for the MCP configuration contract.
 *
 * The definitions themselves live in `chatContracts/common/mcpConfigTypes.ts`;
 * this module re-exports them so platform imports keep their historical path
 * without a second, structurally identical declaration drifting away from the
 * shared one (two copies made `normalizeMcpServerConfiguration`'s return type
 * unassignable to this module's type).
 */
export * from '../../chatContracts/common/mcpConfigTypes.js';
