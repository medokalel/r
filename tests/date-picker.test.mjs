// Run: node --test tests/date-picker.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('a date field keeps no date of its own, so an empty record never shows the date of another one', () => {
  const source = readFileSync(new URL('../src/components/ui/DatePicker.tsx', import.meta.url), 'utf8')
  assert.ok(!/useState<Date/.test(source))
  assert.match(source, /value: Date \| null \| undefined/)
})
