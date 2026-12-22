/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Workbench mirror of the DSH-IDE catalog copy (wave 3 / M5).
 *
 * `packages/host/catalog/src/10-i18n.ts` stays the Host source for the Desktop
 * catalog; this module is the Workbench-side mirror used by the migrated
 * settings-section UI and surface-owned labels. Key sets are kept identical and
 * are checked by `scripts/probe-workbench-wave3-migration.test.mjs` (no drift).
 * No new locale channel is introduced: DSH `locale.register` remains the only
 * registry used at runtime.
 */

export const DSH_IDE_NLS = Object.freeze({
	zh: Object.freeze({
		menu: '编辑器',
		settingsNav: 'DSH-IDE',
		settingsOpenIde: '打开 IDE 设置',
		settingsOpenIdeHint: '打开上一次的 DSH-IDE 窗口并显示设置标签页。',
		startupTitle: '启动时打开',
		startupHint: '决定 DeepSeek Harness 启动时默认打开哪个窗口。',
		startupIde: 'DSH-IDE',
		startupIdeHint: '总是打开编辑器窗口。',
		startupDesktop: 'DeepSeek Harness 桌面端',
		startupDesktopHint: '只打开桌面端，不自动打开编辑器。',
		startupLast: '上次最后关闭的窗口',
		startupLastHint: '接着上次用的界面：上次停在编辑器就重开编辑器（恢复上次那个窗口），否则只开桌面端。',
		startupSaveFailed: '无法保存启动设置',
		startupLoadFailed: '无法读取启动设置',
		editorAiTitle: '编辑器 AI 模型',
		editorAiHint: 'Tab 补全与单次生成各自独立选模型。Fix 等单次 ctx.llm 生成复用单次生成槽；内联编辑浮窗已退场，选区统一加入 DSH 会话。默认取目录首个模型及其最低思考强度，无需打开会话。',
		editorAiTab: 'Tab 补全',
		editorAiInlineEdit: '单次生成（Fix 等）',
		editorAiModel: '模型',
		editorAiEffort: '思考强度',
		editorAiEffortDefault: '默认',
		editorAiCatalogEmpty: '当前没有可用模型，请先在「模型」页配置提供商。',
		editorAiSaveFailed: '无法保存编辑器 AI 设置',
		editorAiLoadFailed: '无法读取编辑器 AI 设置',
		opening: '正在打开编辑器…',
		failure: '无法打开编辑器',
		failureTransport: '无法打开编辑器，请检查连接后重试。',
		failureWithReason: '无法打开编辑器：{reason}',
		failureNoDirectory: '所选对象没有可打开的工作目录。',
		failureBusy: '编辑器正在打开。',
		failureForbidden: '访问被拒绝，请重新连接 DeepSeek Harness 后重试。',
		failureInvalidRequest: '编辑器无法打开该目录。',
		failureLaunch: '编辑器窗口启动失败。',
		retry: '重试',
		errorNoModel: '没有可用的 DSH 模型：请先在「模型」页配置提供商，或在 DSH-IDE 设置中选择模型。',
		errorLlmUnavailable: 'DSH 模型服务不可用。',
		errorEmptyPrompt: 'complete 请求缺少 user 文本。',
		errorSlotsUnavailable: '无法读取编辑器 AI 模型设置（{reason}）；已保留已保存的槽，不回退默认。',
	}),
	en: Object.freeze({
		menu: 'Editor',
		settingsNav: 'DSH-IDE',
		settingsOpenIde: 'Open IDE Settings',
		settingsOpenIdeHint: 'Opens the last DSH-IDE window and shows its settings tab.',
		startupTitle: 'Open at startup',
		startupHint: 'Choose which window DeepSeek Harness opens when it starts.',
		startupIde: 'DSH-IDE',
		startupIdeHint: 'Always open the editor window.',
		startupDesktop: 'DeepSeek Harness app',
		startupDesktopHint: 'Open the app window only; never open the editor.',
		startupLast: 'Last closed window',
		startupLastHint: 'Resume where you left off: reopen the editor (with its last window) if that is where you were.',
		startupSaveFailed: 'Could not save the startup setting',
		startupLoadFailed: 'Could not read the startup setting',
		editorAiTitle: 'Editor AI models',
		editorAiHint: 'Tab completions and single-shot generation each use their own model. Fix and other one-shot ctx.llm generations follow the single-shot slot; the Inline Edit popover is retired and selections are added to the DSH session. Defaults to the first catalog model and its lowest reasoning effort — no Conversation session required.',
		editorAiTab: 'Tab completions',
		editorAiInlineEdit: 'Single-shot generation (Fix, etc.)',
		editorAiModel: 'Model',
		editorAiEffort: 'Reasoning effort',
		editorAiEffortDefault: 'Default',
		editorAiCatalogEmpty: 'No models in the DSH catalog yet. Configure a provider under Models.',
		editorAiSaveFailed: 'Could not save editor AI settings',
		editorAiLoadFailed: 'Could not read editor AI settings',
		opening: 'Opening the editor…',
		failure: 'Could not open the editor',
		failureTransport: 'Could not open the editor. Check the connection and try again.',
		failureWithReason: 'Could not open the editor: {reason}',
		failureNoDirectory: 'The selected item has no workspace directory to open.',
		failureBusy: 'The editor is already opening.',
		failureForbidden: 'Access was refused. Reconnect to DeepSeek Harness and try again.',
		failureInvalidRequest: 'The editor could not open that directory.',
		failureLaunch: 'The editor window could not be started.',
		retry: 'Retry',
		errorNoModel: 'No DSH model is available. Configure a provider under Models, or pick one in DSH-IDE settings.',
		errorLlmUnavailable: 'The DSH model service is unavailable.',
		errorEmptyPrompt: 'The completion request is missing user text.',
		errorSlotsUnavailable: 'Could not read the editor AI model settings ({reason}); saved slots are kept and no default is applied.',
	}),
});
