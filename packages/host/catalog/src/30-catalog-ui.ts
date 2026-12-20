// Host catalog part 30 (Desktop registration shell).
// The DSH settings-section / hero-option React UI now lives in Workbench:
//   packages/workbench/src/vs/dsh/surfaces/settings/browser/settingsSectionUi.ts
// and is embedded into catalog/client.js at build time (single source of truth).
// Only the Host-owned brand glyph stays here.

function EditorMenuIcon() {
	return React.createElement('svg', {
		viewBox: '0 0 64 64', width: 16, height: 16, 'aria-hidden': true,
		focusable: false, fill: 'none', style: { display: 'block', flex: 'none' },
	},
		React.createElement('rect', { x: 6, y: 10, width: 40, height: 30, rx: 3.5, fill: '#3D5A80' }),
		React.createElement('rect', { x: 9, y: 13, width: 34, height: 22, rx: 1.5, fill: '#E8F1FF' }),
		React.createElement('path', {
			d: 'M14 18.5 L17.5 22 L14 25.5', stroke: '#4D6BFE', strokeWidth: 1.8,
			strokeLinecap: 'round', strokeLinejoin: 'round',
		}),
		React.createElement('path', {
			d: 'M22 18.5 L18.5 22 L22 25.5', stroke: '#4D6BFE', strokeWidth: 1.8,
			strokeLinecap: 'round', strokeLinejoin: 'round',
		}),
		React.createElement('path', {
			d: 'M25.5 27.5h6.5M25.5 30.5h10M25.5 33.5h8', stroke: '#6B8CFF', strokeWidth: 1.6,
			strokeLinecap: 'round',
		}),
		React.createElement('path', {
			d: 'M4 40.5 H48 C49.2 40.5 50 41.3 50 42.2 C50 43.3 49 44 47.6 44 H6.4 C5 44 4 43.3 4 42.2 C4 41.3 4.8 40.5 6 40.5 Z',
			fill: '#2F4566',
		}),
		React.createElement('path', {
			d: 'M38.2 28.5 C42.8 25.2 49.5 26.8 54.2 30.6 C56.4 32.4 57.8 35.1 58.2 38.1 C58.5 40.6 57.6 43.1 55.8 44.7 C53.2 47 49.4 47.6 46 46.4 C42.8 45.3 40.4 43 38.2 40.1 C36.5 37.8 35.4 35.1 35.8 32.2 C36.1 30.6 36.8 29.3 38.2 28.5 Z',
			fill: '#0B1220',
		}),
		React.createElement('path', {
			d: 'M41.2 38.8 C43.6 42.2 47.5 44.4 51.4 44.2 C53.6 44.1 55.4 43.1 56.4 41.4 C54.8 43.6 51.8 44.5 48.8 43.6 C45.8 42.6 43.5 40.6 41.8 38.2 C41.5 38.4 41.3 38.6 41.2 38.8 Z',
			fill: '#F5F8FF',
		}),
		React.createElement('path', {
			d: 'M45.6 32.2 C46.9 31.4 48.6 31.8 49.2 33.1 C49.7 34.2 49.1 35.5 47.9 35.9 C46.6 36.4 45.2 35.6 44.8 34.3 C44.5 33.3 44.9 32.6 45.6 32.2 Z',
			fill: '#F5F8FF',
		}),
		React.createElement('circle', { cx: 46.6, cy: 34.1, r: 1.15, fill: '#0B1220' }),
		React.createElement('path', {
			d: 'M50.2 29.8 C52.4 27.2 55.8 26.4 58.2 27.8 C55.6 28.2 53.2 29.6 51.4 31.8 C50.9 31 50.5 30.3 50.2 29.8 Z',
			fill: '#0B1220',
		}),
		React.createElement('path', {
			d: 'M35.6 34.6 C33.2 33.2 30.6 34.4 29.4 36.6 C31.4 35.8 33.6 36.2 35.2 37.6 C35.5 36.5 35.6 35.5 35.6 34.6 Z',
			fill: '#0B1220',
		}),
	)
}
