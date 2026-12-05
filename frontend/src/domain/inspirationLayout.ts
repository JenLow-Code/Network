import type { DreamBlock } from './dreamWorkspace';

export type TileSize='1x1'|'2x1'|'1x2'|'2x2';
export type InspirationLayoutGroup =
 | {type:'columns';left:DreamBlock[];right:DreamBlock[]}
 | {type:'wide';block:DreamBlock};

export const tileSizeOf=(block:DreamBlock):TileSize=>block.tileSize??'1x1';
export const isWideTile=(block:DreamBlock):boolean=>tileSizeOf(block).startsWith('2');
export const isTallTile=(block:DreamBlock):boolean=>tileSizeOf(block).endsWith('x2');

/** Contain the actual aspect ratio within the available card or viewer height. */
export function inspirationPhotoHeight(width:number,dimensions:{width:number;height:number}|null,maxHeight=420,minHeight=0):number{
 const natural=width>0&&dimensions&&dimensions.width>0&&dimensions.height>0?
   width*dimensions.height/dimensions.width:150;
 return Math.max(minHeight,Math.min(maxHeight,Math.max(1,natural)));
}

export const INSPIRATION_GAP=11;
export const INSPIRATION_FOOTER_HEIGHT=31;
/** All tile dimensions include the editing footer and the common inter-cell gap. */
export function inspirationTileHeight(width:number,size:TileSize):number{
 const columns=size.startsWith('2')?2:1,rows=size.endsWith('x2')?2:1;
 const unit=Math.max(1,(width-(columns-1)*INSPIRATION_GAP)/columns);
 return unit*rows+(rows-1)*INSPIRATION_GAP;
}

function balancedColumns(blocks:DreamBlock[]):{
 left:DreamBlock[];right:DreamBlock[];
}{
 // Every tile occupies exactly one or two rows, independently of its content.
 // Manual drag preferences are respected instead of being undone by balancing.
 const heights=blocks.map(b=>isTallTile(b)?2:1);
 const unfixed:number[]=[];
 let fixedLeft=0;
 const isLeft=new Array<boolean>(blocks.length).fill(false);
 for(let i=0;i<blocks.length;i++){
   if(blocks[i].masonryLane==='left'){
     isLeft[i]=true;fixedLeft+=heights[i];
   }else if(blocks[i].masonryLane!=='right')unfixed.push(i);
 }
 // Balance whole row units for unpinned cards.
 const stages:Array<Map<number,{previous:number;left:boolean}>>=[];
 let reachable=new Map<number,{previous:number;left:boolean}>([[0,{previous:0,left:false}]]);
 for(const i of unfixed){
   const next=new Map<number,{previous:number;left:boolean}>();
   for(const sum of reachable.keys()){
     // For equally balanced solutions, keep the earliest unpinned card on the left.
     if(!next.has(sum+heights[i]))next.set(sum+heights[i],
       {previous:sum,left:true});
     if(!next.has(sum))next.set(sum,{previous:sum,left:false});
   }
   stages.push(next);reachable=next;
 }
 const total=heights.reduce((a,b)=>a+b,0);
 let best=reachable.keys().next().value??0;
 for(const sum of reachable.keys()){
   if(Math.abs(total-2*(fixedLeft+sum))<
      Math.abs(total-2*(fixedLeft+best)))best=sum;
 }
 for(let j=unfixed.length-1;j>=0;j--){
   const decision=stages[j].get(best);
   if(!decision)break;
   isLeft[unfixed[j]]=decision.left;
   best=decision.previous;
 }
 // Keep the canonical order inside each lane (so drag/drop is predictable).
 return {
   left:blocks.filter((_,i)=>isLeft[i]),
   right:blocks.filter((_,i)=>!isLeft[i]),
 };
}

/** Two-column modular board, preserving full-width cards and manual lanes. */
export function layoutInspirations(blocks:DreamBlock[]):InspirationLayoutGroup[]{
 const result:InspirationLayoutGroup[]=[];
 let segment:DreamBlock[]=[];
 const flush=()=>{
   if(segment.length){
     result.push({type:'columns',...balancedColumns(segment)});
     segment=[];
   }
 };
 for(const block of blocks){
   if(isWideTile(block)){flush();result.push({type:'wide',block});}
   else segment.push(block);
 }
 flush();
 return result;
}

/** Reorder the underlying DreamBlock array, preserving every card's id/content. */
export function reorderInspiration(blocks:DreamBlock[],sourceId:string,
 targetId:string,after=false):DreamBlock[]{
 if(!sourceId||!targetId||sourceId===targetId)return blocks;
 const from=blocks.findIndex(b=>b.id===sourceId);
 if(from<0||!blocks.some(b=>b.id===targetId))return blocks;
 const next=blocks.slice();
 const [item]=next.splice(from,1);
 const target=next.findIndex(b=>b.id===targetId);
 next.splice(target+(after?1:0),0,item);
 if(blocks.every((b,i)=>b.id===next[i]?.id))return blocks;
 return next;
}
