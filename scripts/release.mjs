// Prepara una nuova versione Android in public/app/: npm run release [-- 1.2.0]
// Dopo commit e push, Vercel la pubblica e le app installate si aggiornano.
import { execFileSync, execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { ANDROID_HOME, JAVA_HOME } = process.env
if (!ANDROID_HOME || !JAVA_HOME) throw new Error('Imposta ANDROID_HOME e JAVA_HOME.')

const confPath = join(root, 'src-tauri', 'tauri.conf.json')
const conf = readFileSync(confPath, 'utf8')
const current = JSON.parse(conf).version
const version = process.argv[2] ?? current.replace(/\d+$/, (n) => Number(n) + 1)
if (!/^\d+\.\d{1,3}\.\d{1,3}$/.test(version)) throw new Error(`Versione non valida: ${version}`)
// Stessa formula usata da Tauri.
const code = (v) => v.split('.').reduce((total, n) => total * 1000 + Number(n), 0)
if (code(version) <= code(current)) throw new Error(`La versione deve superare la ${current}.`)

writeFileSync(confPath, conf.replace(`"version": "${current}"`, `"version": "${version}"`))
try {
  execSync('npm run android', {
    cwd: root,
    stdio: 'inherit',
    env: {
      ...process.env,
      VITE_SERVER_URL: process.env.VITE_SERVER_URL ?? 'https://whist-segnapunti.onrender.com',
      VITE_WEB_URL: process.env.VITE_WEB_URL ?? 'https://whist-segnapunti.vercel.app',
    },
  })

  const out = join(root, process.env.WHIST_OUT ?? join('public', 'app'))
  mkdirSync(out, { recursive: true })
  const apk = join(out, 'whist.apk')
  // La chiave deve restare sempre la stessa, altrimenti Android rifiuta l'aggiornamento.
  execFileSync(join(JAVA_HOME, 'bin', 'java'), [
    '-jar', join(ANDROID_HOME, 'build-tools', '36.0.0', 'lib', 'apksigner.jar'), 'sign',
    '--ks', process.env.WHIST_KEYSTORE ?? join(homedir(), '.android', 'debug.keystore'),
    '--ks-pass', process.env.WHIST_KEYSTORE_PASS ? 'env:WHIST_KEYSTORE_PASS' : 'pass:android',
    '--v4-signing-enabled', 'false', '--out', apk,
    join(root, 'src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk'),
  ], { stdio: 'inherit' })

  const bytes = readFileSync(apk)
  const info = { version, versionCode: code(version), size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }
  writeFileSync(join(out, 'version.json'), JSON.stringify(info, null, 2) + '\n')
  console.log(`\nVersione ${version} pronta in ${out}. Per pubblicarla: commit e push.`)
} catch (e) {
  writeFileSync(confPath, conf) // versione non uscita: si torna al numero di prima
  throw e
}
