// A Pages build never posts login credentials to github.io.
const pages = import.meta.env.BASE_URL === '/Taal/'
export const apiOrigin = pages ? import.meta.env.VITE_API_ORIGIN || '' : ''
export const localOnly = pages && (!apiOrigin || location.hash === '#practice')
export async function request(options) {
  if (localOnly) {
    const { practice } = await import('./practice')
    return practice(JSON.parse(options.body))
  }
  // Avoid a preflight per pick. Only the exact allowlisted Pages origin can use this JSON transport.
  if (apiOrigin) options.headers = { 'Content-Type': 'text/plain;charset=UTF-8' }
  return fetch(apiOrigin + '/api', { ...options, credentials: 'include', redirect: 'error' })
}
