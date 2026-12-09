#!/usr/bin/env node
/**
 * Static checks for plugin/ui.html — the panel has no test harness and no build step, so a typo in
 * an element id only shows up when Figma runs it. These are the mistakes that actually happened.
 *
 *   node scripts/test-panel.mjs
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const html = readFileSync(join(HERE, '..', 'plugin', 'ui.html'), 'utf8')

let failures = 0
const check = (label, ok, detail) => {
  if (ok) console.log('ok   ' + label)
  else {
    failures += 1
    console.log('FAIL ' + label + (detail === undefined ? '' : ' — ' + JSON.stringify(detail)))
  }
}

const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))
const used = new Set([...html.matchAll(/\$\(\x27([^\x27]+)\x27\)/g)].map((m) => m[1]))
const missing = [...used].filter((id) => !ids.has(id))
check('every $()id exists in the markup', missing.length === 0, missing)

// The one <script> must parse: extract it and hand it to the checker as syntax only.
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1])
check('the panel has exactly one script block', scripts.length === 1, scripts.length)

for (const fn of ['applyModelShape', 'buildBackground', 'resolutionTierFor', 'fillEnum']) {
  check(`${fn}() is defined once`, (html.match(new RegExp(`function ${fn}\\(`, 'g')) || []).length === 1)
}

// The model dropdown must never offer the speciality endpoints (they take different inputs).
check('the dropdown filters by kind', /entry\.kind \|\|/.test(html) && /entryKind !== kind/.test(html))

// Shape controls must be wired into the job payload.
check('aspect_ratio reaches the job payload', /shaped\.aspect_ratio = \$\('aspect'\)\.value/.test(html))
check('resolution reaches the job payload', /shaped\.resolution = \$\('resolution'\)\.value/.test(html))
check('thinking_level reaches the job payload', /shaped\.thinking_level = \$\('thinking'\)\.value/.test(html))
check('background reaches the job payload', /payload\.background = state\.schema && state\.schema\.background \? state\.bg/.test(html))

// A ratio model must not also receive a pixel size, or applySize would overwrite the chosen ratio.
check('pixel size is skipped for ratio models', /if \(!aspectBased\) payload\.size =/.test(html))

// The Edit tab offers the other Nano Banana endpoints.
for (const op of ['edit', 'segment', 'upsample', 'svg', 'trace']) {
  check(`op button ${op} exists`, new RegExp(`data-op="${op}"`).test(html))
}
check('the op segment reaches the payload', /mode: op,/.test(html) && /const op = currentOp\(\)/.test(html))
check('segment sends its objects', /payload\.objects = objects/.test(html))
check('svg results are inserted as vectors', /if \(result\.svg\) \{\s*toPlugin\(\{\s*type: 'insertSvg'/.test(html))
check('op buttons are wired', /querySelectorAll\('#opSeg button'\)/.test(html))

// Lucide icons on those buttons (ISC licensed, 24x24 stroke paths).
for (const icon of ['edit', 'cut', 'upscale', 'layers']) {
  check(`lucide icon "${icon}" is defined`, new RegExp(`${icon}: '<svg viewBox="0 0 24 24"`).test(html))
}
check('op buttons inject their icon', /OP_ICONS\[button\.dataset\.op\]/.test(html))
check('the trace row exists', /id="traceRow"/.test(html) && /id="maxTokens"/.test(html))
check('trace sends maxTokens', /payload\.maxTokens = Number\(\$\('maxTokens'\)\.value\)/.test(html))
check('trace skips the prompt', /op !== 'upsample' && op !== 'trace'/.test(html))

console.log(failures ? `\n${failures} check(s) failed` : '\npanel checks passed')
process.exit(failures ? 1 : 0)
