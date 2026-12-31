import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { readFileSync } from 'node:fs'

/** The `country-state-city` data is 8 MB: it is served as one small file per country, plus the names of all cities for searching. */
function places(): Plugin {
  type City = [name: string, country: string, state: string, latitude: string, longitude: string]
  const file = (name: string) => JSON.parse(readFileSync(path.resolve(__dirname, `node_modules/country-state-city/lib/assets/${name}.json`), 'utf8'))
  const make = () => {
    const countries: Record<string, { states: string[][]; cities: string[][] }> = {}
    const of = (country: string) => (countries[country] ??= { states: [], cities: [] })
    for (const { name, isoCode, countryCode } of file('state') as Record<string, string>[]) of(countryCode).states.push([isoCode, name])
    const cities = file('city') as City[]
    for (const [name, country, state, latitude, longitude] of cities) of(country).cities.push([name, state, latitude, longitude])
    const names = [...new Set(cities.map(([name, country, state]) => `${country}:${state}:${name}`))]
    return new Map<string, unknown>([...Object.entries(countries), ['cities', names]].map(([name, data]) => [`places/${name}.json`, data]))
  }
  let made: Map<string, unknown> | undefined
  return {
    name: 'places',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const name = request.url?.split('?')[0].slice(1) ?? ''
        if (!name.startsWith('places/')) return next()
        const data = (made ??= make()).get(name)
        response.statusCode = data ? 200 : 404
        response.setHeader('Content-Type', 'application/json')
        response.end(JSON.stringify(data ?? null))
      })
    },
    generateBundle() {
      for (const [fileName, data] of make()) this.emitFile({ type: 'asset', fileName, source: JSON.stringify(data) })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), places()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
