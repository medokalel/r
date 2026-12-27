import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

process.env.TZ = 'Africa/Cairo' // the clock of the device; the CAB below is elsewhere
const code = ts.transpileModule(readFileSync(new URL('../src/lib/timeZone.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2023 } }).outputText
const tz = await import(`data:text/javascript,${encodeURIComponent(code)}`)
let zone = null
tz.followTimeZone(() => zone)
const day = (date) => date.toLocaleDateString('sv-SE')
const time = { hour: '2-digit', minute: '2-digit', hour12: false }

test('only real zones are accepted, also from what older profiles hold', () => {
  assert.deepEqual(['Africa/Cairo UTC+2', 'Asia/Riyadh UTC+8', 'UTC+20', 'UTC+0', '', null].map(tz.zoneName), ['Africa/Cairo', 'Asia/Riyadh', '', '', '', ''])
})

test('a moment is shown in the time zone of the CAB, in every way of formatting it', () => {
  const at = new Date('2026-12-27T22:30:00Z')
  for (const [name, clock, date] of [[null, '00:30', '2026-12-28'], ['America/New_York', '17:30', '2026-12-27'], ['Asia/Tokyo', '07:30', '2026-12-28']]) {
    zone = name
    assert.equal(at.toLocaleTimeString('en-GB', time), clock)
    assert.equal(new Intl.DateTimeFormat('en-GB', time).format(at), clock)
    assert.equal(Intl.DateTimeFormat('en-GB', time).formatToParts(at).map((p) => p.value).join(''), clock)
    assert.equal(day(at), date)
  }
  zone = 'Asia/Tokyo'
  assert.equal(at.toLocaleTimeString('en-GB', { ...time, timeZone: 'UTC' }), '22:30') // a zone that is asked for wins
  assert.equal(new Intl.DateTimeFormat().resolvedOptions().timeZone, 'Africa/Cairo') // the device is still known
  assert.equal(new Date('nothing').toLocaleDateString(), 'Invalid Date')
})

test('a calendar day never moves, whichever zone the CAB is in', () => {
  for (const name of [null, 'America/Los_Angeles', 'Africa/Cairo', 'Pacific/Auckland']) {
    zone = name
    assert.equal(day(new Date('2026-12-27T00:00:00.000Z')), '2026-12-27') // from the server
    assert.equal(day(new Date(2026, 11, 27)), '2026-12-27') // picked in a calendar
  }
})

test('the day something happened is the day it was for the CAB', () => {
  zone = 'America/New_York'
  assert.deepEqual(['2026-12-27T03:00:00Z', '2026-12-27', new Date(2026, 11, 27), ''].map(tz.isoDay), ['2026-12-26', '2026-12-27', '2026-12-27', ''])
})

test('the name of a zone carries the clock change of the day it is shown for', () => {
  assert.deepEqual([tz.zoneLabel('Africa/Cairo', '2026-12-27'), tz.zoneLabel('Africa/Cairo', '2026-07-01'), tz.zoneLabel('')].map((l) => l.replace(/[\u2066\u2069]/g, '')), ['Africa/Cairo (UTC+2)', 'Africa/Cairo (UTC+3)', ''])
})

test('today is the day it is for the CAB', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-27T22:30:00Z') })
  zone = 'America/New_York'
  assert.deepEqual([tz.isoToday(), tz.isoNow(), tz.today().getDate()], ['2026-12-27', '2026-12-27 17:30', 27])
  zone = 'Asia/Riyadh'
  assert.deepEqual([tz.isoToday(), tz.isoNow(), tz.today().getDate()], ['2026-12-28', '2026-12-28 01:30', 28])
})

test('the list starts with the zones of the country and keeps the saved one', () => {
  assert.equal(tz.zoneOfCountry('SA'), 'Asia/Riyadh')
  assert.equal(tz.zoneOfCountry('US'), '') // several: the CAB has to choose
  const list = tz.timeZoneOptions('KW', 'Asia/Kolkata')
  assert.match(list[0].label, /Asia\/Kuwait \(UTC\+3\)/)
  assert.ok(list.some((o) => o.value === 'Asia/Kolkata') && list.length > 400 && new Set(list.map((o) => o.value)).size === list.length)
})
