import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
export default defineConfig({
  oxc: { jsx: { runtime: 'automatic' } },
  build: { target: 'es2022' },
  resolve: { alias: { 'node:crypto': fileURLToPath(new URL('./app/practice-random.js', import.meta.url)) } },
  plugins: [pages()],
})
function pages() {
  let base
  return {
    name: 'taal-pages',
    configResolved(config) {
      base = config.base
      const api = config.env.VITE_API_ORIGIN
      if (api && (!api.startsWith('https://') || new URL(api).origin !== api))
        throw Error('VITE_API_ORIGIN must be an HTTPS origin without a trailing slash')
    },
    transformIndexHtml(html) {
      return base === '/Taal/'
        ? html.replaceAll('https://taal.skyhost.tech/', 'https://codwe.github.io/Taal/')
        : html
    },
  }
}
