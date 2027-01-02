import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

test('web addresses in a note become links, nothing else does', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  try {
    const { LinkedText } = await vite.ssrLoadModule('/src/components/ui/LinkedText.tsx')
    const html = (text) => renderToStaticMarkup(createElement(LinkedText, { text }))
    const links = (text) => [...html(text).matchAll(/href="([^"]*)"/g)].map((match) => match[1])
    assert.deepEqual(links('Join https://zoom.us/j/82?pwd=Nj.1 and (https://zoom.us/n).'), ['https://zoom.us/j/82?pwd=Nj.1', 'https://zoom.us/n'])
    assert.deepEqual(links('javascript:alert(1) <a href=x>'), [])
    assert.ok(html('a <b> c').includes('a &lt;b&gt; c'))
  } finally {
    await vite.close()
  }
})
