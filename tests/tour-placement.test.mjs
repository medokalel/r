import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const code = readFileSync(new URL('../src/lib/tourPlacement.ts', import.meta.url), 'utf8')
const { litArea, placeTourBox } = await import(`data:text/javascript,${encodeURIComponent(ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText)}`)

test('the tour box is always fully in the window, and beside its element when there is room', () => {
  for (const view of [{ width: 1366, height: 768 }, { width: 390, height: 800 }]) {
    const size = { width: Math.min(360, view.width - 32), height: 240 }
    for (const side of ['top', 'right', 'bottom', 'left']) for (const atEnd of [true, false])
      for (let x = -200; x < view.width; x += 90) for (let y = -900; y < view.height; y += 70)
        for (const [w, h] of [[40, 30], [300, 200], [1200, 90], [1200, 2000]]) {
          const lit = litArea({ left: x, top: y, right: x + w, bottom: y + h }, view)
          if (!lit) continue
          const { left, top } = placeTourBox(lit, size, view, side, atEnd)
          assert.ok(left >= 16 && top >= 16 && left + size.width <= view.width - 16 && top + size.height <= view.height - 16, JSON.stringify({ view, side, x, y, w, h, left, top }))
          const over = left < lit.right && left + size.width > lit.left && top < lit.bottom && top + size.height > lit.top
          if (h <= 200 && w <= 300 && view.height > 700 && lit.bottom < 500) assert.ok(!over, 'covers a small element')
        }
  }
  assert.equal(litArea({ left: 0, top: -500, right: 100, bottom: -20 }, { width: 1000, height: 700 }), null)
})
