// The selected file stays in this tab. No audio is played, uploaded or modified.
function waveLayout(size, readAt) {
  const invalid = () => { throw new Error('Unsupported WAV') }
  if (size < 12) invalid()
  const riff = readAt(0, 12)
  if (riff.getUint32(0, true) !== 0x46464952 || riff.getUint32(8, true) !== 0x45564157) invalid()
  const end = riff.getUint32(4, true) + 8
  if (end < 12 || end > size) invalid()
  let fmt, fmtSize = 0, data = -1, length = 0
  for (let p = 12; p < end;) {
    if (end - p < 8) invalid()
    const chunk = readAt(p, 8)
    const id = chunk.getUint32(0, true), chunkSize = chunk.getUint32(4, true), start = p + 8
    if (start + chunkSize + (chunkSize & 1) > end) invalid()
    if (id === 0x20746d66) {
      if (fmt || chunkSize < 16) invalid()
      fmt = readAt(start, Math.min(chunkSize, 40)); fmtSize = chunkSize
    }
    if (id === 0x61746164) {
      if (data >= 0 || chunkSize === 0) invalid()
      data = start; length = chunkSize
    }
    p = start + chunkSize + (chunkSize & 1)
  }
  if (!fmt || data < 0) invalid()
  const u16 = p => fmt.getUint16(p, true), u32 = p => fmt.getUint32(p, true)
  let format = u16(0)
  const channels = u16(2), rate = u32(4), bits = u16(14)
  if (format === 0xfffe) {
    if (fmtSize < 40 || u16(16) < 22 || u16(16) + 18 > fmtSize ||
        u16(18) !== bits || u16(26) !== 0 || u32(28) !== 0x00100000 ||
        u32(32) !== 0xaa000080 || u32(36) !== 0x719b3800) invalid()
    format = u16(24)
  }
  const float = format === 3
  if (![1, 2].includes(channels) || !rate || !(float ? bits === 32 : format === 1 && [16, 24, 32].includes(bits))) invalid()
  const sampleBytes = bits / 8, stride = channels * sampleBytes, frames = length / stride
  if (!Number.isInteger(frames) || u16(12) !== stride || u32(8) !== rate * stride) invalid()
  return {channels, rate, bits, float, frames, sampleBytes, stride, data, length, scale:2 ** (bits - 1)}
}
function waveSampleReader(view, {float, bits, scale}) {
  return float ? p => view.getFloat32(p, true)
    : bits === 16 ? p => view.getInt16(p, true) / scale
    : bits === 24 ? p => (view.getUint16(p, true) + 65536 * view.getInt8(p + 2)) / scale
    : p => view.getInt32(p, true) / scale
}
function bufferSource(bytes) {
  return { size:bytes.byteLength, read:(start,length)=>new DataView(bytes,start,length) }
}
function readWave(bytes) {
  const wave = waveLayout(bytes.byteLength,bufferSource(bytes).read)
  return {...wave,read:waveSampleReader(new DataView(bytes),wave)}
}
function analyzeWave(bytes) {
  const {channels, rate, bits, float, frames, sampleBytes, stride, data, length, scale, read} = readWave(bytes)
  const invalid = () => { throw new Error('Unsupported WAV') }
  let leftPeak = 0, rightPeak = 0, ll = 0, rr = 0, lr = 0, sumL = 0, sumR = 0, fullScale = 0
  const threshold = float ? 1 : 1 - 1 / scale
  for (let p = data; p < data + length; p += stride) {
    const l = read(p), r = channels === 2 ? read(p + sampleBytes) : l
    if (float && (!Number.isFinite(l) || !Number.isFinite(r))) invalid()
    const la = Math.abs(l), ra = Math.abs(r)
    if (la >= threshold) fullScale++
    if (channels === 2 && ra >= threshold) fullScale++
    if (la > leftPeak) leftPeak = la
    if (ra > rightPeak) rightPeak = ra
    ll += l * l; rr += r * r; lr += l * r; sumL += l; sumR += r
  }
  const rms = Math.sqrt((ll + rr) / (2 * frames)), peak = Math.max(leftPeak, rightPeak)
  return {channels, rate, bits, float, frames, peak, rms, fullScale,
    crest: rms ? 20 * Math.log10(peak / rms) : null,
    dc: channels === 2 ? [sumL / frames, sumR / frames] : [sumL / frames],
    channelPeaks: channels === 2 ? [leftPeak, rightPeak] : [leftPeak],
    balance: channels === 2 && ll && rr ? 10 * Math.log10(ll / rr) : null,
    correlation: channels === 2 && ll && rr ? Math.max(-1, Math.min(1, lr / Math.sqrt(ll * rr))) : null}
}
function waveReport(bytes) {
  const w = analyzeWave(bytes), db = a => a ? (20 * Math.log10(a)).toFixed(2) + ' dBFS' : '−∞ dBFS'
  return [
    w.rate + ' Hz   /   ' + w.channels + ' ch   /   ' + w.bits + '-bit ' + (w.float ? 'float' : 'PCM') + '   /   ' + (w.frames / w.rate).toFixed(2) + ' s',
    'Sample peak   ' + db(w.peak),
    'Per-channel peaks   ' + w.channelPeaks.map(db).join(' / '),
    'RMS   ' + db(w.rms),
    'Crest factor   ' + (w.crest === null ? '—' : w.crest.toFixed(2) + ' dB'),
    'DC offset   ' + w.dc.map(x => (100 * x).toFixed(3) + '%').join(' / '),
    'Full-scale samples   ' + w.fullScale,
    'L/R RMS balance   ' + (w.balance === null ? '—' : w.balance.toFixed(2) + ' dB'),
    'L/R correlation   ' + (w.correlation === null ? '—' : w.correlation.toFixed(4)),
    'Sample-domain measurements only. Not true peak or LUFS.'
  ].join('\n')
}

function bufferedHeaders(source) {
  let from=-1, cache
  return (start,length)=>{
    if(!cache || start<from || start+length>from+cache.byteLength){
      from=start
      cache=source.read(start,Math.min(65536,source.size-start))
    }
    return new DataView(cache.buffer,cache.byteOffset+start-from,length)
  }
}
function compareWaveSources(aSource,bSource) {
  const a=waveLayout(aSource.size,bufferedHeaders(aSource))
  const b=waveLayout(bSource.size,bufferedHeaders(bSource))
  if(a.rate!==b.rate || a.channels!==b.channels)
    throw new Error('Export A and B at the same sample rate and channel count.')
  const frames=Math.min(a.frames,b.frames), values=frames*a.channels
  const blockSamples=524288, validate=a.float||b.float
  let aa=0, bb=0, ab=0, diff=0, peakA=0, peakB=0, ratio=null
  function visitBlocks(visit){
    for(let start=0;start<values;start+=blockSamples){
      const count=Math.min(blockSamples,values-start)
      const ar=waveSampleReader(aSource.read(a.data+start*a.sampleBytes,count*a.sampleBytes),a)
      const br=waveSampleReader(bSource.read(b.data+start*b.sampleBytes,count*b.sampleBytes),b)
      visit(ar,br,count)
    }
  }
  visitBlocks((ar,br,count)=>{
    if(ratio===null){
      const candidate=ar(0)/br(0)
      ratio=Number.isFinite(candidate)&&candidate>0&&candidate===2**Math.round(Math.log2(candidate))?candidate:0
    }
    for(let i=0,pa=0,pb=0;i<count;i++,pa+=a.sampleBytes,pb+=b.sampleBytes){
      const av=ar(pa),bv=br(pb)
      if(validate&&(!Number.isFinite(av)||!Number.isFinite(bv)))throw new Error('WAV contains non-finite samples.')
      aa+=av*av;bb+=bv*bv;ab+=av*bv;diff+=(av-bv)**2
      peakA=Math.max(peakA,Math.abs(av));peakB=Math.max(peakB,Math.abs(bv))
      if(ratio && av!==ratio*bv)ratio=0
    }
  })
  const gain=aa&&bb?Math.sqrt(aa/bb):null
  let matchedDiff=null
  if(gain===1)matchedDiff=diff
  else if(gain!==null&&gain===ratio)matchedDiff=0
  else if(gain!==null){
    matchedDiff=0
    visitBlocks((ar,br,count)=>{
      for(let i=0,pa=0,pb=0;i<count;i++,pa+=a.sampleBytes,pb+=b.sampleBytes){
        // Direct subtraction preserves small residuals between similar files.
        const delta=ar(pa)-gain*br(pb)
        matchedDiff+=delta*delta
      }
    })
  }
  return {rate:a.rate,channels:a.channels,frames,framesA:a.frames,framesB:b.frames,peakA,peakB,
    rmsA:Math.sqrt(aa/values),rmsB:Math.sqrt(bb/values),differenceRms:Math.sqrt(diff/values),
    matchedDifferenceRms:matchedDiff===null?null:Math.sqrt(matchedDiff/values),
    gainToB:gain,similarity:aa&&bb?Math.max(-1,Math.min(1,ab/Math.sqrt(aa*bb))):null}
}
function compareWaves(a,b){return compareWaveSources(bufferSource(a),bufferSource(b))}
function wavePairReport(a,b){return formatWavePair(compareWaves(a,b))}
function formatWavePair(w){
  const db=v=>v===null?'—':v?(20*Math.log10(v)).toFixed(2)+' dBFS':'−∞ dBFS'
  const signed=v=>(v>0?'+':'')+v.toFixed(2)+' dB'
  const delta=w.rmsA&&w.rmsB?signed(20*Math.log10(w.rmsB/w.rmsA)):'—'
  return [
    w.rate+' Hz · '+w.channels+' ch · '+w.frames.toLocaleString('en-US')+' shared frames',
    'A sample peak / RMS  '+db(w.peakA)+' / '+db(w.rmsA),
    'B sample peak / RMS  '+db(w.peakB)+' / '+db(w.rmsB),
    'B relative to A (RMS)  '+delta,
    'Raw residual RMS  '+db(w.differenceRms),
    'RMS gain to match B to A  '+(w.gainToB===null?'—':signed(20*Math.log10(w.gainToB))),
    'Gain-matched residual RMS  '+db(w.matchedDifferenceRms),
    'Signed waveform similarity  '+(w.similarity===null?'—':w.similarity.toFixed(4)),
    ...(w.framesA!==w.framesB?['Different lengths: compared the shared prefix only.']:[]),
    'Export the same take from the same start point. No delay alignment, LUFS, or true-peak measurement.'
  ].join('\n')
}
if (typeof module !== 'undefined') module.exports = {analyzeWave, waveReport, compareWaves, wavePairReport, compareWaveSources}
