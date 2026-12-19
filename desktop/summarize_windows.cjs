const fs = require('node:fs')
const zlib = require('node:zlib')
const paths = process.argv.slice(2)
if (!paths.length) throw Error('Usage: node desktop/summarize_windows.cjs results.json[.gz] ...')
const sum = values => values.reduce((a, b) => a + b, 0)
const percentile = (values, p) => [...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1]
const format = values => ['median', 'p95'].map((_, i) => percentile(values, i ? .95 : .5).toFixed(1)).join(' / ')
const memory = sources => sum(sources.map(p => p.memory.workingSetSize || 0)) / 1024
function cpuDelta(start, end) {
  const key = proc => [proc.pid, proc.type, proc.createdAtMs ?? null].join(':')
  const first = new Map(start.map(proc => [key(proc), proc.cpu.cumulativeCPUUsage]))
  const deltas = end.flatMap(proc => {
    const a = first.get(key(proc)), b = proc.cpu.cumulativeCPUUsage
    return Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b >= a ? [b - a] : []
  })
  return { seconds: sum(deltas), matched: deltas.length }
}
function stageCPU(run, stage) {
  const frames = run.samples.filter(sample => sample.stage === stage)
  return 1000 * cpuDelta(frames[0]?.processes || [], frames.at(-1)?.processes || []).seconds
}

for (const path of paths) {
  const raw = fs.readFileSync(path)
  const {revision,runs,scenario = 'guide-first'} = JSON.parse(path.endsWith('.gz') ? zlib.gunzipSync(raw) : raw)
  if (!Array.isArray(runs) || !runs.length) throw Error('No benchmark trials in '+path)
  if (!['guide-first','workspace-first'].includes(scenario)) throw Error('Unknown benchmark scenario: '+scenario)
  const metrics = scenario === 'workspace-first' ? [
    ['Launch → usable bar (ms)', r=>r.launchToUsableBarMs],
    ['Usable bar → usable cold Workspace (ms)', r=>r.barToColdWorkspaceMs],
    ['Launch → usable cold Workspace (ms)', r=>r.launchToColdWorkspaceMs]
  ] : [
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
    ['Sampled Electron CPU, project-guide stage (core-ms)', r=>stageCPU(r,'project-guide')],
    ['Sampled Electron CPU, WAV stage (core-ms)', r=>stageCPU(r,'wav')]
  ]
  if (scenario === 'guide-first') {
    const idle = runs.map(r => ({ ...cpuDelta(r.idle.start, r.idle.end), ...r.idle }))
    if (idle.some(({ matched, start, end }) => matched !== start.length || matched !== end.length))
      console.error('Idle CPU includes only processes matched across both samples; process churn or missing counters excluded.')
    if (idle.every(({ matched, durationMs }) => matched && Number.isFinite(durationMs) && durationMs > 0))
      metrics.push(['Electron idle CPU (% of one core)', (_, index)=>100000*idle[index].seconds/idle[index].durationMs])
    else console.error('Electron idle CPU omitted: one or more trials lack comparable samples.')
  }
  const hasTrace=r=>[r.lifecycle?.spawnMs,r.lifecycle?.readyMs,r.lifecycle?.stopMs,
    r.lifecycle?.workspace?.[0]?.constructMs,r.lifecycle?.workspace?.[0]?.loadMs,
    r.lifecycle?.workspace?.[1]?.loadMs,r.pythonAfterGuide?.index?.wallMs,
    r.pythonAfterGuide?.index?.cpuMs,r.pythonIdleEnd?.workingBytes,r.pythonIdleEnd?.peakBytes,
    r.pythonIdleEnd?.cpuMs,r.pythonIdleStart?.cpuMs].every(x=>Number.isFinite(x)&&x>=0)
    && (r.idle?.pythonDurationMs ?? r.idle?.durationMs)>0 && r.pythonIdleEnd.cpuMs>=r.pythonIdleStart.cpuMs
  if(scenario==='guide-first'&&runs.every(hasTrace)){
    metrics.push(
      ['Python process spawned (ms)', r=>r.lifecycle.spawnMs],
      ['Python ready including spawn (ms)', r=>r.lifecycle.readyMs],
      ['First guide index wall (ms)', r=>r.pythonAfterGuide.index.wallMs],
      ['First guide index CPU (core-ms)', r=>r.pythonAfterGuide.index.cpuMs],
      ['First Workspace construction (ms)',r=>r.lifecycle.workspace[0].constructMs],
      ['First Workspace renderer load (ms)',r=>r.lifecycle.workspace[0].loadMs],
      ['Reopen renderer load (ms)',r=>r.lifecycle.workspace[1].loadMs],
      ['Python teardown (ms)',r=>r.lifecycle.stopMs],
      ['Python peak working set (MiB)',r=>r.pythonIdleEnd.peakBytes/1048576],
      ['Python idle working set (MiB)',r=>r.pythonIdleEnd.workingBytes/1048576],
      ['Python idle CPU (% of one core)',r=>100*(r.pythonIdleEnd.cpuMs-r.pythonIdleStart.cpuMs)/(r.idle.pythonDurationMs ?? r.idle.durationMs)])
  } else if(scenario==='guide-first'&&runs.some(r=>r.lifecycle||r.pythonIdleEnd||r.pythonAfterGuide)) {
    console.error('Python lifecycle metrics omitted: one or more trials are incomplete.')
  }
  const runLabel = scenario === 'workspace-first' ? ' workspace-first runs' : ' runs'
  console.log('\n'+revision+' ('+runs.length+runLabel+'), median / p95')
  for (const [label, calc] of metrics) {
    const values = runs.flatMap(calc)
    if (!values.length || values.some(value=>!Number.isFinite(value))) throw Error('Missing or invalid values for '+label)
    console.log(label+' | '+format(values))
  }
}
