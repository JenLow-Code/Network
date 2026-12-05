/** Shared actual peak extraction for music and imported audio previews. */
export type PeakData={duration:number;peaks:number[]};
export async function extractAudioPeaks(blob:Blob,count=4096):Promise<PeakData>{
  const ctx=new AudioContext();
  try{
    const buffer=await ctx.decodeAudioData(await blob.arrayBuffer());
    // Extract real per-window peaks from every channel. A quiet voice should
    // not disappear because the source was recorded at a low input gain.
    const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>
      buffer.getChannelData(i));
    const sampleCount=buffer.length;
    const peaks=Array.from({length:count},(_,i)=>{
      const start=Math.floor(i*sampleCount/count);
      const end=Math.min(sampleCount,Math.max(start+1,
        Math.floor((i+1)*sampleCount/count)));
      const stride=Math.max(1,Math.floor((end-start)/120));
      let level=0;
      for(let j=start;j<end;j+=stride)
        for(const channel of channels)
          level=Math.max(level,Math.abs(channel[j]||0));
      return level;
    });
    return {duration:buffer.duration,peaks};
  }finally{await ctx.close();}
}
