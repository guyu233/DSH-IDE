import { describe, expect, it } from 'vitest'
import { clampWidth, computeColumns, resolveSidebarCollapsed } from '../src/client/columns.ts'

describe('clampWidth', () => {
  it('clamps into the range and rounds', () => {
    expect(clampWidth(250.4, 240, 420)).toBe(250)
    expect(clampWidth(100, 240, 420)).toBe(240)
    expect(clampWidth(9999, 240, 420)).toBe(420)
  })
})

describe('computeColumns', () => {
  it('solves the sidebar and the centre when there is no right column any more', () => {
    expect(computeColumns(1920, 280, 0)).toEqual({ sidebar: 280, center: 1640, rightbar: 0 })
  })

  it('keeps only the 56px rail when the sidebar is closed', () => {
    expect(computeColumns(1920, 0, 0)).toEqual({ sidebar: 56, center: 1864, rightbar: 0 })
  })

  it('aligns an expanded sidebar to the fold midpoint without widening a collapsed rail', () => {
    expect(computeColumns(951, 280, 0, 56, true)).toEqual({ sidebar: 475.5, center: 475.5, rightbar: 0 })
    expect(computeColumns(951, 0, 0, 56, true)).toEqual({ sidebar: 56, center: 895, rightbar: 0 })
  })

  it('clamps sidebar preferences into the contract range', () => {
    expect(computeColumns(3000, 9999, 0)).toEqual({ sidebar: 420, center: 2580, rightbar: 0 })
    expect(computeColumns(1920, 1, 0)).toEqual({ sidebar: 264, center: 1656, rightbar: 0 })
  })

  it.each([
    [1920, 280, 1640],
    [1024, 420, 604],
    [768, 264, 504],
    [455, 264, 191],
    [20, 264, 0],
  ])('solves frame %i and sidebar %i to center %i', (viewport, sidebar, center) => {
    expect(computeColumns(viewport, sidebar, 0)).toEqual({ sidebar, center, rightbar: 0 })
  })
})

describe('resolveSidebarCollapsed', () => {
  const wide = { sidebar: 280, viewportWidth: 1920, narrowExpanded: false }

  it('is collapsed when no plugin occupies the sidebar', () => {
    expect(resolveSidebarCollapsed(wide, false)).toBe(true)
  })

  it('follows the width preference on a wide frame', () => {
    expect(resolveSidebarCollapsed(wide, true)).toBe(false)
    expect(resolveSidebarCollapsed({ ...wide, sidebar: 0 }, true)).toBe(true)
  })

  it('auto-collapses below 1024px unless the user re-expanded it', () => {
    const narrow = { sidebar: 280, viewportWidth: 1023, narrowExpanded: false }
    expect(resolveSidebarCollapsed(narrow, true)).toBe(true)
    expect(resolveSidebarCollapsed({ ...narrow, narrowExpanded: true }, true)).toBe(false)
    expect(resolveSidebarCollapsed({ ...narrow, viewportWidth: 1024 }, true)).toBe(false)
  })
})
