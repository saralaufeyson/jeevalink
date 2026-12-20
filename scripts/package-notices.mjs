import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const source = 'THIRD_PARTY_NOTICES.md'
const output = join('dist', source)
if (!existsSync(source) || !existsSync('dist')) {
  throw new Error('Generate the notices and build before packaging')
}
mkdirSync('dist', { recursive: true })
copyFileSync(source, output)
console.log('Packaged third-party notices in dist/')
