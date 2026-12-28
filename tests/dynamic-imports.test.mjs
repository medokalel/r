import test from 'node:test'
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'

// The build renames what such an import returns when the module is also part of the main bundle:
// the page then stops with "x is not a function", only on the live site.
test('own modules under lib are imported at the top of the file', () => {
  const files = globSync('src/**/*.{ts,tsx}').filter((file) => /import\(\s*'@\/lib\//.test(readFileSync(file, 'utf8').replace(/typeof import\(/g, '')))
  assert.deepEqual(files, [])
})
