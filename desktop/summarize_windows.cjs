const fs = require('node:fs')
const zlib = require('node:zlib')
const paths = process.argv.slice(2)
if (!paths.length) throw Error('Usage: node desktop/summarize_windows.cjs results.json[.gz] ...')
const sum = values => values.reduce((a, b) => a + b, 0)
const percentile = (values, p) => [...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1]
const format = values => ['median', 'p95'].map((_, i) => percentile(values, i ? .95 : .5).toFixed(1)).join(' / ')
const useCPU = sources => sum(sources.map(p => p.cpu.cumulativeCPUUsage || 0))
const memory = sources => sum(sources.map(p => p.memory.workingSetSize || 0)) / 1024
const elapsedCPU = run => 100000 * (useCPU(run.idle.end) - useCPU(run.idle.start)) / run.idle.durationMs

for (const path of paths) {
  const raw = fs.readFileSync(path)
  const {revision,runs} = JSON.parse(path.endsWith('.gz') ? zlib.gunzipSync(raw) : raw)
  const metrics = [
    ['Launch → usable bar (ms)', r=>r.launchToUsableBarMs],
    ['First guide after the bar is usable (ms)', r=>r.firstGuideBarMs],
    ['Launch + first guide, sum of timed intervals (ms)', r=>r.launchToUsableBarMs+r.firstGuideBarMs],
    ['First Workspace open after guide (ms)', r=>r.firstWorkspaceMs],
    ['Workspace reopen (ms)', r=>r.workspaceReopenMs],
    ['Large-library, distinct typo query (ms)', r=>r.projectGuideMs],
    ['Renderer tool switch including 2 animation frames (ms)', r=>r.toolSwitchMs],
    ['WAV A/B, pairs of 1 MiB (ms)', r=>r.wavMs.small],
    ['WAV A/B, pairs of 96 MiB (ms)', r=>r.wavMs.large],
    ['Electron exit wall time (ms)', r=>r.quitMs],
    ['Peak sampled Electron working set, whole scenario (MiB)', r=>Math.max(...r.samples.map(s=>memory(s.processes)))],
    ['Peak sampled Electron working set, WAV stage (MiB)', r=>Math.max(...r.samples.filter(s=>s.stage==='wav').map(s=>memory(s.processes)))],
    ['Electron idle CPU (% of one core)', elapsedCPU]
  ]
  console.log('\n'+revision+' ('+runs.length+' runs), median / p95')
  for (const [label, calc] of metrics) console.log(label+' | '+format(runs.flatMap(calc)))
}
