// Run: node --test tests/cab-setup-help.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const src = new URL('../src/', import.meta.url)
const setup = new URL('components/auth/cab/setup/', src)
const code = readdirSync(setup).map((file) => readFileSync(new URL(file, setup), 'utf8')).join('\n')
const fields = [...new Set([...code.matchAll(/<SetupHelp field="([\w.]+)"/g)].map((m) => m[1]))]
const config = readFileSync(new URL('config/cabSetupTour.ts', src), 'utf8')
const stops = [...config.matchAll(/^ {2}(\w+): \[(.*)\],$/gm)].flatMap(([, screen, ids]) =>
  [...ids.matchAll(/'(\w+)'/g)].map(([, id]) => [screen, id])
)

for (const language of ['en', 'ar']) {
  test(`every help button and tour stop of the CAB onboarding has its text (${language})`, () => {
    const texts = JSON.parse(readFileSync(new URL(`i18n/locales/${language}.json`, src), 'utf8')).cab.setup
    const at = (path) => path.split('.').reduce((node, part) => node?.[part], texts)
    assert.ok(fields.length > 60 && stops.length > 20)
    assert.deepEqual(fields.filter((field) => !at(field) || !at(`help.${field}`)), [])
    assert.deepEqual(stops.filter(([s, id]) => !at(`tour.${s}.${id}.title`) || !at(`tour.${s}.${id}.text`)), [])
  })
}

test('every tour stop exists on a screen', () => {
  assert.deepEqual(stops.filter(([, id]) => !code.includes(`<SetupTourStop id="${id}"`) && !code.includes(`'${id}' : ''`)), [])
})
