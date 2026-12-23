// Orca probe: assessment blank-submit warning, submit anyway, result reading. TOPIC=<id>
import { chromium } from '@playwright/test'
import { execSync } from 'node:child_process'
const key = (k) => { execSync(`xdotool key --clearmodifiers ${k}`); return new Promise((r) => setTimeout(r, 900)) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await chromium.launch({ headless: false, args: ['--force-renderer-accessibility', '--no-first-run'] })
const p = await (await b.newContext({ viewport: { width: 1200, height: 850 } })).newPage()
await p.request.post('http://127.0.0.1:8000/api/auth/login', { data: { email: 'demo.student@saarthi.app', password: 'saarthi-demo-2026' }, headers: { 'X-Requested-With': 'saarthi' } })
const step = (s) => console.log('### STEP ' + s + ' @' + Date.now())
await p.goto('http://127.0.0.1:8000/topics/' + process.env.TOPIC + '/assessment')
await p.waitForSelector('h1'); await wait(2500)
try { execSync('xdotool search --onlyvisible --class chrom | tail -1 | xargs -I{} xdotool windowactivate {}') } catch {}
await wait(1500)
step('Tab into page'); await key('Tab'); await key('Tab')
step('focus Submit assessment'); await p.getByRole('button', { name: 'Submit assessment' }).focus(); await wait(2000)
step('Return (blank submit)'); await key('Return'); await wait(4000)
step('focus Submit anyway'); await p.getByRole('button', { name: 'Submit anyway' }).focus(); await wait(2000)
step('Return (submit)'); await key('Return'); await wait(6000)
step('Down x6 (read result)'); for (let i = 0; i < 6; i++) await key('Down')
await wait(3000); await b.close()
