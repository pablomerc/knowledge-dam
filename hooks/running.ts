// The small Python console: runs the student's code on their own computer.
// Nothing runs until they press Run (or Enter in the code field).

import type { EngineInterface } from 'claude-code'

import type { Exercise, Run } from '../types'
import { clip } from './prompts'
import { edit, focusField, getExercise, memory, prepareFolder, readAnswer, settings } from './session'

const TIME_LIMIT_S = 60
const SETUP_LIMIT_MS = 45 * 60 * 1000

// The checks are written by a model, so they may only compute and compare.
const UNSAFE = /\b(os|sys|subprocess|shutil|socket|pathlib|requests|urllib|http|ctypes|importlib|pickle|builtins)\b|\b(open|exec|eval|compile|input|getattr|setattr|globals|locals|vars)\s*\(|__\w+__/

/** Keeps the checks only if they are plain Python that touches nothing else. */
export const safeChecks = (checks: string): string => (UNSAFE.test(checks) ? '' : checks)

/** The conda environment from environment.yml, wherever conda put it. */
async function ownEnvironment($: EngineInterface): Promise<string | null> {
  const home = (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE')) ?? ''
  // Conda writes down every environment it makes here.
  const known = await $.fs.read(`${home}/.conda/environments.txt`).catch(() => '')
  return known.split(/\r?\n/).map(line => line.trim()).find(line => /[\\/]knowledge-dam$/.test(line)) ?? null
}

/** Makes that environment. Returns what to tell the student. */
export async function setUpPython($: EngineInterface): Promise<string> {
  const home = (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE')) ?? ''
  const places = [
    (await $.env.get('CONDA_EXE')) ?? '',
    ...['miniforge3', 'miniconda3', 'anaconda3', 'mambaforge'].flatMap(name => [`${home}/${name}/bin/conda`, `${home}/${name}/Scripts/conda.exe`]),
    '/opt/homebrew/bin/conda', '/usr/local/bin/conda',
  ]
  let conda = 'conda'
  for (const path of places) {
    if (path !== '' && (await $.fs.exists(path).catch(() => false))) {
      conda = path
      break
    }
  }
  try {
    const ran = await $.process.run([conda, 'env', 'create', '-y', '-f', `${$.plugin.root}/environment.yml`], { timeoutMs: SETUP_LIMIT_MS })
    memory.packages = null
    return ran.exitCode === 0
      ? 'Python is ready for the exercises, with NumPy, PyTorch and JAX.'
      : `Conda could not make the environment: ${clip(ran.stderr.trim(), 300)}`
  } catch (error) {
    return /ENOENT|not found|cannot start/i.test(String(error))
      ? 'Conda was not found. Install Miniforge first, or set "Python to run exercises with" in the plugin settings.'
      : 'Conda did not finish in time. Try again, or run the command in environment.yml yourself.'
  }
}

export async function hasOwnPython($: EngineInterface): Promise<boolean> {
  return (await ownEnvironment($)) !== null
}

/** The Python to use: the setting, else the plugin's environment, else the project's, else the system's. */
export async function findPython($: EngineInterface): Promise<string> {
  if (settings.python !== '') return settings.python
  const root = await $.session.root()
  const active = [await $.env.get('VIRTUAL_ENV'), await $.env.get('CONDA_PREFIX')]
  const folders = [(await ownEnvironment($)) ?? undefined, active[0], `${root}/.venv`, `${root}/venv`, active[1]]
  for (const one of folders) {
    if (one === undefined || one === '') continue
    for (const path of [`${one}/bin/python`, `${one}/Scripts/python.exe`, `${one}/python.exe`]) {
      if (await $.fs.exists(path).catch(() => false)) return path
    }
  }
  return 'python3'
}

const PACKAGES = ['numpy', 'torch', 'jax', 'pandas', 'scipy', 'sklearn', 'matplotlib'] as const

/** Which common packages the student's Python has, or null if it cannot be asked. */
export async function installedPackages($: EngineInterface): Promise<string[] | null> {
  if (memory.packages !== null) return memory.packages
  const code = `import importlib.util as u; print(*[p for p in ${JSON.stringify(PACKAGES)} if u.find_spec(p)])`
  try {
    const ran = await $.process.run([await findPython($), '-c', code], { timeoutMs: 15_000 })
    if (ran.exitCode !== 0) return null
    memory.packages = ran.stdout.trim().split(/\s+/).filter(name => name !== '')
    return memory.packages
  } catch {
    return null
  }
}

/** Packages the code imports that this Python does not have. */
export const missingPackages = (code: string, installed: readonly string[]): string[] =>
  PACKAGES.filter(name => new RegExp(`^\\s*(import|from)\\s+${name}\\b`, 'm').test(code) && !installed.includes(name))

async function runPython($: EngineInterface, one: Exercise, code: string): Promise<Run> {
  const base = `${await prepareFolder($)}/run/${one.id}`
  await $.fs.write(`${base}.py`, code)
  const files = [`${base}.py`]
  if (one.checks !== '') {
    await $.fs.write(`${base}_checks.py`, one.checks)
    files.push(`${base}_checks.py`)
  }
  const python = await findPython($)
  const script = `${$.plugin.root}/python/run_answer.py`
  try {
    const ran = await $.process.run([python, '-u', script, ...files], {
      timeoutMs: TIME_LIMIT_S * 1000,
      env: { PYTHONIOENCODING: 'utf-8' },
    })
    const output = [ran.stdout.trimEnd(), ran.stderr.trimEnd()].filter(part => part !== '').join('\n')
    return { code, output: clip(output, 6000) || '(no output)', isOk: ran.exitCode === 0 }
  } catch (error) {
    const why = String(error)
    const isMissing = /ENOENT|not found|cannot start/i.test(why)
    const output = isMissing
      ? `Python was not found (${python}). Install it, or set "Python to run exercises with" in the plugin settings.`
      : `Stopped: the code was still running after ${TIME_LIMIT_S} seconds, or could not run. Is there a loop that never ends?`
    return { code, output, isOk: false }
  }
}

/** Runs what is in the field, or in the answer file, and shows the output. */
export async function runAnswer($: EngineInterface): Promise<void> {
  const one = await getExercise($)
  if (one === null || one.phase !== 'answering' || one.isRunning) return
  const code = await readAnswer($, one)
  if (code.trim() === '') {
    await edit($, one.id, now => ({ ...now, problem: 'There is no code to run yet.' }))
    return
  }
  await edit($, one.id, now => ({ ...now, isRunning: true, problem: '' }))
  const run = await runPython($, one, code)
  // The code goes back into a fresh field: a terminal empties one on Enter.
  memory.draft = one.answerFile === '' ? code : memory.draft
  await edit($, one.id, now => ({ ...now, isRunning: false, run, runs: now.runs + 1 }))
  if (one.answerFile === '') {
    await focusField($, one.id)
  }
}
