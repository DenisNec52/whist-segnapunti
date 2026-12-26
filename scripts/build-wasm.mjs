// Compila crates/wasm e genera src/wasm/ (richiede cargo e wasm-bindgen-cli).
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const env = { ...process.env }
// Su Windows la variabile può chiamarsi "Path": si modifica quella esistente.
const pathKey = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
env[pathKey] = [join(homedir(), '.cargo', 'bin'), env[pathKey]].join(delimiter)

// wasm-bindgen legge le sezioni del binario: i nomi li toglie lui, non il linker.
env.CARGO_PROFILE_RELEASE_STRIP = 'none'

const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'], env, encoding: 'utf8' })

try {
  run('cargo', ['build', '--release', '--locked', '-p', 'whist-wasm', '--target', 'wasm32-unknown-unknown'])
  const { target_directory } = JSON.parse(run('cargo', ['metadata', '--format-version', '1', '--no-deps']))
  run('wasm-bindgen', [
    join(target_directory, 'wasm32-unknown-unknown', 'release', 'whist_wasm.wasm'),
    '--target', 'web', '--remove-name-section', '--out-dir', join('src', 'wasm'),
  ])
  console.log('WASM generato in src/wasm/')
} catch (e) {
  if (e.code === 'ENOENT') console.error(`Comando non trovato: ${e.path}. Servono Rust e wasm-bindgen-cli.`)
  process.exit(1)
}
