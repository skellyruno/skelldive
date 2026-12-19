/* Real packaged Electron on Windows. Install playwright-core outside the repo and set NODE_PATH. */
const { _electron } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { performance } = require('node:perf_hooks')

const args = process.argv.slice(2)
const workspaceFirst = args.at(-1) === '--workspace-first'
if (workspaceFirst) args.pop()
const [exeArg, output, revision, countArg = '7'] = args
if (args.length > 4 || !exeArg || !output || !/^[a-f0-9]{40}$/.test(revision) || !/^[1-9]\d*$/.test(countArg)) {
  throw Error('Usage: node desktop/benchmark_windows.cjs SkellDive.exe results.json COMMIT [runs] [--workspace-first]')
}
const exe = path.resolve(exeArg)
const count = Number(countArg)
const idleMs = Number(process.env.SKELLDIVE_BENCH_IDLE_MS || 2000)

function wave(filename, mib, gain) {
  const block = Buffer.alloc(1024 * 1024)
  for (let i = 0; i < block.length; i += 4) {
    block.writeInt16LE(Math.round(gain * (i % 400 - 200) * 48), i)
    block.writeInt16LE(Math.round(gain * (i % 264 - 132) * 72), i + 2)
  }
  const header = Buffer.alloc(44)
  for (const [i, text] of [[0, 'RIFF'], [8, 'WAVE'], [12, 'fmt '], [36, 'data']]) header.write(text, i)
  for (const [i, n] of [[4, mib * block.length + 36], [16, 16], [24, 48000], [28, 192000], [40, mib * block.length]]) header.writeUInt32LE(n, i)
  for (const [i, n] of [[20, 1], [22, 2], [32, 4], [34, 16]]) header.writeUInt16LE(n, i)
  const fd = fs.openSync(filename, 'wx')
  try {
    fs.writeSync(fd, header)
    for (let i = 0; i < mib; i++) fs.writeSync(fd, block)
  } finally { fs.closeSync(fd) }
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
async function measure(work) {
  const start = performance.now()
  await work()
  return performance.now() - start
}

async function run(root, files, trial) {
  const profile = fs.mkdtempSync(path.join(root, 'profile-'))
  const results = { trial, coldDefinition: 'new process and profile; OS caches uncontrolled' }
  const errors = []
  const started = performance.now()
  const electron = await _electron.launch({
    executablePath: exe, cwd: path.dirname(exe),
    args: ['--user-data-dir=' + profile,'--skelldive-bench-trace'], timeout: 60000
  })
  const pythonCost=()=>electron.evaluate(({app})=>app.skellCost?.()??null)
  const exit = new Promise(resolve => electron.process().once('exit', resolve))
  const metrics = () => electron.evaluate(({ app }) => app.getAppMetrics().map(p => ({
    pid: p.pid, type: p.type, createdAtMs: p.creationTime, cpu: p.cpu, memory: p.memory
  })))
  let sampling = true
  const samples = []
  let stage = 'bar'
  const sampler = (async () => {
    while (sampling) {
      try { samples.push({ ms: performance.now() - started, stage, processes: await metrics() }) }
      catch { break }
      await delay(100)
    }
  })()
  try {
    const bar = await electron.firstWindow()
    bar.on('pageerror', error => errors.push(error.message))
    await bar.locator('#prompt').waitFor()
    const barWindow = await electron.browserWindow(bar)
    while (!await barWindow.evaluate(window => window.isVisible())) await delay(10)
    await bar.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    results.launchToUsableBarMs = performance.now() - started
    async function openWorkspace() {
      const sameWindow = electron.windows().find(page => page !== bar && !page.isClosed())
      const ready = sameWindow ? Promise.resolve(sameWindow) : electron.waitForEvent('window')
      await bar.locator('#workspace').click()
      const workspace = await ready
      workspace.on('pageerror', error => errors.push(error.message))
      await workspace.getByRole('button', { name: 'Workflow', exact: true }).waitFor()
      await workspace.waitForFunction(() => typeof choose === 'function' &&
        document.querySelector('nav button[aria-current="page"]'))
      const window = await electron.browserWindow(workspace)
      while (!await window.evaluate(win => win.isVisible())) await delay(10)
      return workspace
    }
    if (workspaceFirst) {
      stage = 'workspace-cold'
      results.barToColdWorkspaceMs = await measure(async () => {
        const workspace = await openWorkspace()
        const task = workspace.locator('#flow-task')
        await task.fill('Check a project guide')
        assert.equal(await task.inputValue(), 'Check a project guide')
      })
      results.launchToColdWorkspaceMs = performance.now() - started
      assert.deepEqual(errors, [])
      return { ...results, samples }
    }
    await bar.locator('#prompt').fill('Skell Master crackling')
    results.firstGuideBarMs = await measure(async () => {
      await bar.locator('#prompt').press('Enter')
      await bar.locator('#reply strong').first().waitFor()
    })

    results.pythonAfterGuide=await pythonCost()
    stage = 'workspace'
    let workspace
    results.firstWorkspaceMs = await measure(async () => { workspace = await openWorkspace() })
    const closed = workspace.waitForEvent('close')
    await (await electron.browserWindow(workspace)).evaluate(win => win.close())
    await closed
    results.workspaceReopenMs = await measure(async () => { workspace = await openWorkspace() })
    results.toolSwitchMs = await workspace.evaluate(async () => {
      const buttons = [...document.querySelectorAll('nav button')]
      const sequence = [4, 2, 1, 5, 3, 0]
      const samples = []
      for (let round = 0; round < 5; round++) {
        for (const index of sequence) {
          const start = performance.now()
          buttons[index].click()
          if (buttons[index].getAttribute('aria-current') !== 'page') throw Error('Tool did not activate')
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          samples.push(performance.now() - start)
        }
      }
      return samples
    })
    await workspace.getByRole('button', { name: 'Knowledge', exact: true }).click()
    stage = 'project-guide'
    results.projectGuideMs = []
    for (let i = 0; i < 12; i++) {
      await workspace.locator('#q').fill('skbenchmark' + (process.env.SKELLDIVE_BENCH_LARGE_GUIDES ? 'projec' : 'project') + String(4510 + i))
      results.projectGuideMs.push(await measure(async () => {
        await workspace.locator('#go').click()
        await workspace.locator('#result article h3').first().waitFor()
        const title = await workspace.locator('#result article h3').first().textContent()
        if (process.env.SKELLDIVE_BENCH_LARGE_GUIDES) assert.equal(title, 'skbenchmarkproject' + (4510 + i))
      }))
    }
    await workspace.getByRole('button', { name: 'Studio', exact: true }).click()
    stage = 'wav'
    results.wavMs = {}
    for (const [size, pair] of Object.entries(files)) {
      await workspace.locator('#studio-a').setInputFiles(pair[0])
      await workspace.locator('#studio-b').setInputFiles(pair[1])
      results.wavMs[size] = await measure(async () => {
        await workspace.locator('#studio-compare').click()
        await workspace.getByText(/Gain-matched residual RMS/).waitFor()
      })
    }
    stage = 'idle'
    const timedSample = async sample => {
      const before = performance.now()
      const value = await sample()
      return { value, at: (before + performance.now()) / 2 }
    }
    const pythonStart = await timedSample(pythonCost)
    const idleStart = await timedSample(metrics)
    await delay(idleMs)
    const idleEnd = await timedSample(metrics)
    const pythonEnd = await timedSample(pythonCost)
    results.pythonIdleStart = pythonStart.value
    results.pythonIdleEnd = pythonEnd.value
    results.idle = { durationMs: idleEnd.at - idleStart.at, pythonDurationMs: pythonEnd.at - pythonStart.at,
      start: idleStart.value, end: idleEnd.value }
    stage = 'exit'
    results.quitMs = await measure(async () => {
      await bar.locator('#quit').click()
      await exit
    })
    const costFile=path.join(profile,'skell-cost.json')
    if(fs.existsSync(costFile))results.lifecycle=JSON.parse(fs.readFileSync(costFile,'utf8'))
    assert.deepEqual(errors, [])
    return { ...results, samples }
  } finally {
    sampling = false
    await electron.close().catch(() => {})
    await sampler
  }
}

async function main() {
  const root = fs.mkdtempSync(path.join(path.dirname(path.resolve(output)), 'fixtures-'))
  try {
    const files = {}
    for (const [name, mib] of workspaceFirst ? [] : [['small', 1], ['large', 96]]) {
      files[name] = [1, .5].map((gain, index) => {
        const filename = path.join(root, name + index + '.wav')
        wave(filename, mib, gain)
        return filename
      })
    }
    const result = {
      revision, platform: process.platform, release: os.release(), arch: os.arch(),
      cpu: os.cpus()[0]?.model, ramBytes: os.totalmem(), node: process.version,
      driver: require('playwright-core/package.json').version,
      scenario: workspaceFirst ? 'workspace-first' : 'guide-first',
      projectFixture: !workspaceFirst && Boolean(process.env.SKELLDIVE_BENCH_LARGE_GUIDES), runs: []
    }
    for (let index = 0; index < count; index++) {
      const sample = await run(root, files, index + 1)
      result.runs.push(sample)
      fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n')
      if (workspaceFirst) console.log('Trial %s: launch to usable Workspace %d ms, bar to Workspace %d ms',
        index + 1, sample.launchToColdWorkspaceMs.toFixed(1), sample.barToColdWorkspaceMs.toFixed(1))
      else console.log('Trial %s: bar %d ms, Workspace %d ms, reopen %d ms, large WAV %d ms',
        index + 1, sample.launchToUsableBarMs.toFixed(1), sample.firstWorkspaceMs.toFixed(1),
        sample.workspaceReopenMs.toFixed(1), sample.wavMs.large.toFixed(1))
    }
  } finally { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
