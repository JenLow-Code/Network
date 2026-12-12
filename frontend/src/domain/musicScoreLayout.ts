/** Screen-space score geometry. Extra space at a bar boundary is visual only:
 * MIDI positions and note durations are never changed by engraving. */
export const SCORE_ACCIDENTAL_OFFSET=19;
const BARLINE_OFFSET=34;
const BAR_GAP=40;

export function musicScoreLayout(origin:number,beatWidth:number,meterBeats:number){
  const meter=meterBeats>0?meterBeats:0;
  const barWidth=meter*beatWidth+BAR_GAP;
  const xAtBeat=(beat:number)=>{
    const value=Math.max(0,beat);
    return origin+value*beatWidth+(meter?Math.floor((value+1e-8)/meter)*BAR_GAP:0);
  };
  const beatAtX=(x:number)=>{
    const offset=Math.max(0,x-origin);
    if(!meter)return offset/beatWidth;
    const bar=Math.floor(offset/barWidth);
    const within=offset-bar*barWidth;
    // The inter-measure gap is not musical time.
    return bar*meter+Math.min(meter,within/beatWidth);
  };
  return {
    xAtBeat,beatAtX,
    barlineX:(beat:number)=>xAtBeat(beat)-BARLINE_OFFSET,
    width:(endBeat:number,viewport:number)=>Math.max(viewport,xAtBeat(endBeat)+30),
  };
}

/** Keep the target visible with breathing room on the right, but never move
 * a viewport that already shows the target comfortably. */
export function musicScoreFollowOffset(target:number,scrollX:number,viewport:number,contentWidth:number){
  if(viewport<=0||contentWidth<=viewport)return 0;
  const leftMargin=Math.min(36,viewport*.12);
  const rightMargin=Math.min(64,viewport*.22);
  const current=Math.max(0,Math.min(scrollX,contentWidth-viewport));
  if(target>=current+leftMargin&&target<=current+viewport-rightMargin)return current;
  const next=target<current+leftMargin?target-leftMargin:target-viewport+rightMargin;
  return Math.max(0,Math.min(contentWidth-viewport,next));
}
