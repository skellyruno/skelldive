// The selected file stays in this tab. No audio is played, uploaded or modified.
function readWave(bytes) {
  const view = new DataView(bytes)
  const invalid = () => { throw new Error('Unsupported WAV') }
  const u32 = p => view.getUint32(p, true), u16 = p => view.getUint16(p, true)
  if (view.byteLength < 12 || u32(0) !== 0x46464952 || u32(8) !== 0x45564157) invalid()
  const end = u32(4) + 8
  if (end < 12 || end > view.byteLength) invalid()
  let fmt = -1, fmtSize = 0, data = -1, length = 0
  for (let p = 12; p < end;) {
    if (end - p < 8) invalid()
    const id = u32(p), size = u32(p + 4), start = p + 8
    if (start + size + (size & 1) > end) invalid()
    if (id === 0x20746d66) {
      if (fmt >= 0 || size < 16) invalid()
      fmt = start; fmtSize = size
    }
    if (id === 0x61746164) {
      if (data >= 0 || size === 0) invalid()
      data = start; length = size
    }
    p = start + size + (size & 1)
  }
  if (fmt < 0 || data < 0) invalid()
  let format = u16(fmt)
  const channels = u16(fmt + 2), rate = u32(fmt + 4), bits = u16(fmt + 14)
  let validBits = bits
  if (format === 0xfffe) {
    if (fmtSize < 40 || u16(fmt + 16) < 22 || u16(fmt + 16) + 18 > fmtSize ||
        u16(fmt + 26) !== 0 || u32(fmt + 28) !== 0x00100000 ||
        u32(fmt + 32) !== 0xaa000080 || u32(fmt + 36) !== 0x719b3800) invalid()
    validBits = u16(fmt + 18)
    format = u16(fmt + 24)
  }
  const float = format === 3
  if (![1, 2].includes(channels) || !rate || !(float ? bits === 32 : format === 1 && [16, 24, 32].includes(bits))) invalid()
  if (!validBits || validBits > bits || (float && validBits !== bits)) invalid()
  const sampleBytes = bits / 8, stride = channels * sampleBytes, frames = length / stride
  if (!Number.isInteger(frames) || u16(fmt + 12) !== stride || u32(fmt + 8) !== rate * stride) invalid()
  const scale = 2 ** (bits - 1)
  const integer = bits === 16 ? p => view.getInt16(p, true)
    : bits === 24 ? p => u16(p) + 65536 * view.getInt8(p + 2)
    : p => view.getInt32(p, true)
  // WAVEFORMATEXTENSIBLE PCM stores valid bits at the high end of the container.
  const padding = 2 ** (bits - validBits) - 1
  const read = float ? p => view.getFloat32(p, true)
    : !padding ? p => integer(p) / scale
    : p => {
        const sample = integer(p)
        if (sample & padding) throw Error('WAV contains nonzero sample padding.')
        return sample / scale
      }
  return {channels, rate, bits, validBits, float, frames, sampleBytes, stride, data, length, read}
}
function analyzeWave(bytes) {
  const {channels, rate, bits, validBits, float, frames, sampleBytes, stride, data, length, read} = readWave(bytes)
  const invalid = () => { throw new Error('Unsupported WAV') }
  const threshold = float ? 1 : 1 - 2 ** (1 - validBits)
  const end = data + length
  let fullScale = 0
  if (channels === 1) {
    let peak = 0, energy = 0, sum = 0
    for (let p = data; p < end; p += stride) {
      const sample = read(p)
      if (float && !Number.isFinite(sample)) invalid()
      const magnitude = Math.abs(sample)
      if (magnitude >= threshold) fullScale++
      if (magnitude > peak) peak = magnitude
      energy += sample * sample
      sum += sample
    }
    const rms = Math.sqrt(energy / frames)
    return {channels, rate, bits, validBits, float, frames, peak, rms, fullScale,
      crest: rms ? 20 * Math.log10(peak / rms) : null, dc: [sum / frames],
      channelPeaks: [peak], balance: null, correlation: null}
  }
  let leftPeak = 0, rightPeak = 0, ll = 0, rr = 0, lr = 0, sumL = 0, sumR = 0
  for (let p = data; p < end; p += stride) {
    const l = read(p), r = read(p + sampleBytes)
    if (float && (!Number.isFinite(l) || !Number.isFinite(r))) invalid()
    const la = Math.abs(l), ra = Math.abs(r)
    if (la >= threshold) fullScale++
    if (ra >= threshold) fullScale++
    if (la > leftPeak) leftPeak = la
    if (ra > rightPeak) rightPeak = ra
    ll += l * l; rr += r * r; lr += l * r; sumL += l; sumR += r
  }
  const rms = Math.sqrt((ll + rr) / (2 * frames)), peak = Math.max(leftPeak, rightPeak)
  return {channels, rate, bits, validBits, float, frames, peak, rms, fullScale,
    crest: rms ? 20 * Math.log10(peak / rms) : null,
    dc: [sumL / frames, sumR / frames],
    channelPeaks: [leftPeak, rightPeak],
    balance: ll && rr ? 10 * Math.log10(ll / rr) : null,
    correlation: ll && rr ? Math.max(-1, Math.min(1, lr / Math.sqrt(ll * rr))) : null}
}
function waveReport(bytes) {
  const w = analyzeWave(bytes), db = a => a ? (20 * Math.log10(a)).toFixed(2) + ' dBFS' : '−∞ dBFS'
  const precision = w.validBits + '-bit ' + (w.float ? 'float' : 'PCM') +
    (w.validBits === w.bits ? '' : ' in ' + w.bits + '-bit storage')
  return [
    w.rate + ' Hz   /   ' + w.channels + ' ch   /   ' + precision + '   /   ' + (w.frames / w.rate).toFixed(2) + ' s',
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

function compareWaves(aBytes, bBytes) {
  const a=readWave(aBytes), b=readWave(bBytes)
  if(a.rate!==b.rate || a.channels!==b.channels)
    throw new Error('Export A and B at the same sample rate and channel count.')
  const frames=Math.min(a.frames,b.frames)
  const values=frames*a.channels
  let aa=0, bb=0, ab=0, diff=0, peakA=0, peakB=0
  const ar=a.read, br=b.read
  const validate=a.float||b.float
  // Zero means no non-silent candidate observed; -1 means the candidate was ruled out.
  // A positive power of two scales every supported sample exactly in binary64.
  let exactScale=0
  for(let i=0,pa=a.data,pb=b.data;i<values;i++,pa+=a.sampleBytes,pb+=b.sampleBytes){
    const av=ar(pa),bv=br(pb)
    if(validate&&(!Number.isFinite(av)||!Number.isFinite(bv)))throw new Error('WAV contains non-finite samples.')
    aa+=av*av;bb+=bv*bv;ab+=av*bv;diff+=(av-bv)**2
    peakA=Math.max(peakA,Math.abs(av));peakB=Math.max(peakB,Math.abs(bv))
    if(exactScale>0){
      if(av!==exactScale*bv)exactScale=-1
    }else if(exactScale===0&&(av!==0||bv!==0)){
      const ratio=av/bv
      exactScale=Number.isFinite(ratio)&&ratio>0&&ratio===2**Math.round(Math.log2(ratio))?ratio:-1
    }
  }
  const gain=aa&&bb?Math.sqrt(aa/bb):null
  let matchedDiff=null
  if(gain===1)matchedDiff=diff
  else if(gain!==null&&gain===exactScale)matchedDiff=0
  else if(gain!==null){
    matchedDiff=0
    for(let i=0,pa=a.data,pb=b.data;i<values;i++,pa+=a.sampleBytes,pb+=b.sampleBytes){
      // Direct subtraction avoids the cancellation in aa + gain²*bb - 2*gain*ab.
      const delta=ar(pa)-gain*br(pb)
      matchedDiff+=delta*delta
    }
  }
  let tail=null
  if(a.frames!==b.frames){
    const longer=a.frames>b.frames?a:b
    const extraFrames=longer.frames-frames
    const extraValues=extraFrames*longer.channels
    let tailPeak=0,tailEnergy=0
    for(let i=0,p=longer.data+values*longer.sampleBytes;i<extraValues;i++,p+=longer.sampleBytes){
      const sample=longer.read(p)
      if(longer.float&&!Number.isFinite(sample))throw Error('WAV contains non-finite samples.')
      tailPeak=Math.max(tailPeak,Math.abs(sample))
      tailEnergy+=sample*sample
    }
    tail={side:longer===a?'A':'B',frames:extraFrames,seconds:extraFrames/a.rate,
      peak:tailPeak,rms:Math.sqrt(tailEnergy/extraValues)}
  }
  return {rate:a.rate,channels:a.channels,frames,framesA:a.frames,framesB:b.frames,peakA,peakB,tail,
    rmsA:Math.sqrt(aa/values),rmsB:Math.sqrt(bb/values),differenceRms:Math.sqrt(diff/values),
    matchedDifferenceRms:matchedDiff===null?null:Math.sqrt(matchedDiff/values),
    gainToB:gain,similarity:aa&&bb?Math.max(-1,Math.min(1,ab/Math.sqrt(aa*bb))):null}
}
function wavePairReport(a,b){
  const w=compareWaves(a,b)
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
    ...(w.tail?['Different lengths: compared the shared prefix only.',
      w.tail.side+' unmatched tail  '+w.tail.frames.toLocaleString('en-US')+' frames · '+w.tail.seconds.toFixed(3)+' s',
      'Unmatched tail sample peak / RMS  '+db(w.tail.peak)+' / '+db(w.tail.rms)]:[]),
    'Export the same take from the same start point. No delay alignment, LUFS, or true-peak measurement.'
  ].join('\n')
}
if (typeof module !== 'undefined') module.exports = {analyzeWave, waveReport, compareWaves, wavePairReport}
