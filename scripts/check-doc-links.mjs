import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const files = [
  'README.md',
  'docs/demo-script.md',
  'docs/deployment-checklist.md',
  'docs/submission-checklist.md',
  'docs/evidence/codex-summary.md',
  'docs/review-report.md',
  'docs/local-auth.md',
  'docs/local-lifecycle.md',
  'supabase/README.md',
]
let checked = 0
let missing = 0
for (const file of files) {
  const body = readFileSync(file, 'utf8')
  for (const match of body.matchAll(/!?(?:\[[^\]]*\])\(([^)]+)\)/g)) {
    const target = match[1].split('#')[0].trim()
    if (!target || /^(?:https?:|mailto:)/i.test(target)) continue
    const path = resolve(dirname(file), decodeURIComponent(target))
    checked += 1
    if (!existsSync(path)) {
      console.error('Missing local link:', file, '=>', target)
      missing += 1
    }
  }
}
if (missing) process.exitCode = 1
else console.log('PASS: ' + checked + ' local documentation links resolve across ' + files.length + ' files.')
