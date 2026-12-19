// Draft 2 OpenSkydive/SpeechBoundary.swift: portable RMS state machine.
// This module reports regions only; no microphone, transcription or execution.
class SpeechBoundary {
  constructor(){this.noise=.001;this.above=0;this.voiced=false;this.onset=null;this.lastVoice=null;this.quiet=0}
  observe(rms,seconds,end){
    if(![rms,seconds,end].every(Number.isFinite)||rms<0||seconds<=0||end<seconds-1e-8)
      throw Error('Invalid audio measurement.')
    const threshold=this.voiced?Math.max(.0025,this.noise*2):Math.max(.006,this.noise*4)
    if(rms>=threshold){
      this.above+=seconds;this.quiet=0;this.lastVoice=end
      if(!this.voiced&&this.above>=.039){
        this.voiced=true;this.onset=Math.max(0,end-this.above)
        return {edge:'began',time:this.onset}
      }
    }else{
      if(!this.voiced)this.noise+=(Math.min(rms,.008)-this.noise)*.04
      this.above=0;this.quiet+=seconds
      if(this.voiced&&this.quiet>=.119){this.voiced=false;return {edge:'ended',time:this.lastVoice}}
    }
    return null
  }
}
// Only validated integer PCM takes the two-channel fast path; it cannot decode NaN.
function stereoPcmWindowRms(read, sampleBytes, stride, from, n){
  let leftEnergy=0,rightEnergy=0
  for(let p=from,to=from+n*stride;p<to;p+=stride){
    const left=read(p),right=read(p+sampleBytes)
    leftEnergy+=left*left;rightEnergy+=right*right
  }
  return Math.sqrt(Math.max(leftEnergy,rightEnergy)/n)
}
function speechRegions(wave){
  const {rate,frames,data,stride,read,channels,sampleBytes}=wave
  const stereo=channels===2, fastStereo=stereo&&wave.float===false
  const maxWindow=Math.max(1,Math.floor(rate/100)), state=new SpeechBoundary(), regions=[]
  let count=0,spanSeconds=0,peakRms=0
  function save(start,end){
    count++;spanSeconds+=end-start
    if(regions.length<200)regions.push({start,end})
  }
  for(let start=0;start<frames;start+=maxWindow){
    const n=Math.min(maxWindow,frames-start);let leftEnergy=0,rightEnergy=0
    let rms
    if(fastStereo)rms=stereoPcmWindowRms(read,sampleBytes,stride,data+start*stride,n)
    else{
      for(let i=0,p=data+start*stride;i<n;i++,p+=stride){
        const value=read(p)
        if(!Number.isFinite(value))throw Error('WAV contains non-finite samples.')
        leftEnergy+=value*value
        if(stereo){
          const right=read(p+sampleBytes)
          if(!Number.isFinite(right))throw Error('WAV contains non-finite samples.')
          rightEnergy+=right*right
        }
      }
      rms=Math.sqrt(Math.max(leftEnergy,rightEnergy)/n)
    }
    if(rms>peakRms)peakRms=rms
    const edge=state.observe(rms,n/rate,(start+n)/rate)
    if(edge?.edge==='ended')save(state.onset,edge.time)
  }
  if(state.voiced)save(state.onset,state.lastVoice)
  return {regions,clipped:count>regions.length,count,spanSeconds,peakRms}
}
// Numeric cells only: the source path, audio and any transcript are not included.
function speechRegionCsv(regions,rate){
 const rows=['region,start_frame,end_frame_exclusive,sample_rate_hz,start_seconds,end_seconds']
 for(const [i,{start,end}] of regions.entries()){
  const from=Math.round(start*rate),to=Math.round(end*rate)
  rows.push([i+1,from,to,rate,(from/rate).toFixed(9),(to/rate).toFixed(9)].join(','))
 }
 return rows.join('\r\n')+'\r\n'
}
function speechRegionAnalysis(bytes){
 const wave=readWave(bytes), result=speechRegions(wave)
 const f=t=>t.toFixed(3)+' s'
 const duration=wave.frames/wave.rate, percentage=Math.min(100,100*result.spanSeconds/duration)
 const maxRms=result.peakRms?(20*Math.log10(result.peakRms)).toFixed(2):'−∞'
 const report=[
  'Speech-boundary preview · '+wave.rate+' Hz · '+(wave.channels===2?'stereo, louder channel per window':'mono'),
  ...(result.regions.length?result.regions.map((q,i)=>(i+1)+'. '+f(q.start)+' to '+f(q.end)):['No sustained active region detected.']),
  'Detected spans: '+result.count+' · '+f(result.spanSeconds)+' of '+f(duration)+' ('+percentage.toFixed(1)+'%, including short gaps)',
  'Highest window RMS: '+maxRms+' dBFS (not sample peak or loudness)',
  ...(result.clipped?['Showing the first 200 regions; the summary covers all detected spans.']:[]),
  'Energy-based estimates only. This does not recognize speech or open the microphone.'
 ].join('\n')
 return {report,regionsCsv:result.regions.length?speechRegionCsv(result.regions,wave.rate):null,regionsCapped:result.clipped}
}
if(typeof module!=='undefined')module.exports={SpeechBoundary,speechRegions,speechRegionCsv}
