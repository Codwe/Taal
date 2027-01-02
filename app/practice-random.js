// Web Crypto is available in Node 24 and in secure browser contexts.
export const randomUUID = () => crypto.randomUUID()
const sample = new Uint32Array(1)
export function randomInt(n) {
  if (!Number.isSafeInteger(n) || n < 1 || n > 2 ** 32) throw RangeError('Invalid range')
  const ceiling = 2 ** 32 - (2 ** 32 % n)
  do {
    crypto.getRandomValues(sample)
  } while (sample[0] >= ceiling)
  return sample[0] % n
}
