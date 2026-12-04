/** Shared bounded JPEG preparation for profile thumbnails and aspiration covers. */
export const AVATAR_MAX_BYTES=24*1024;
const prefix='data:image/jpeg;base64,';
const maxEncodedLength=prefix.length+4*Math.ceil(AVATAR_MAX_BYTES/3);
// Matches the publication API's maximum encoded image length, not source-file size.
export const DREAM_COVER_MAX_LENGTH=140000;
export function openAvatarPicker(input:HTMLInputElement){
 input.value='';
 input.click();
}
export function takeAvatarFile(input:HTMLInputElement):File|null{
 const file=input.files?.[0]??null;
 input.value='';
 return file;
}
export function prepareAvatarPhoto(file:File):Promise<string>{
 return preparePhoto(file,{sizes:[160,128,96],crop:true,maxLength:maxEncodedLength,tooLarge:'avatar_too_large'});
}
export function prepareDreamCover(file:File):Promise<string>{
 return preparePhoto(file,{sizes:[1024,800,640,480,320],crop:false,maxLength:DREAM_COVER_MAX_LENGTH,tooLarge:'cover_too_large'});
}
async function preparePhoto(file:File,options:{sizes:number[];crop:boolean;maxLength:number;tooLarge:string}):Promise<string>{
 if((file.type&&!file.type.startsWith('image/'))||file.size===0)throw Error('invalid_image');
 if(file.size>25*1024*1024)throw Error('source_too_large');
 const url=URL.createObjectURL(file);
 try{
  const image=document.createElement('img');
  await new Promise<void>((resolve,reject)=>{
   const finish=(failure?:Error)=>{clearTimeout(timer);image.onload=null;image.onerror=null;failure?reject(failure):resolve();};
   const timer=setTimeout(()=>finish(Error('image_decode_timeout')),12000);
   image.onload=()=>finish();
   image.onerror=()=>finish(Error('invalid_image'));
   image.src=url;
  });
  const side=Math.min(image.naturalWidth,image.naturalHeight);
  if(!side)throw Error('invalid_image');
  const canvas=document.createElement('canvas');
  for(const size of options.sizes){
   const scale=Math.min(1,size/Math.max(image.naturalWidth,image.naturalHeight));
   canvas.width=options.crop?size:Math.max(1,Math.round(image.naturalWidth*scale));
   canvas.height=options.crop?size:Math.max(1,Math.round(image.naturalHeight*scale));
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas_unavailable');
   ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,canvas.width,canvas.height);
   if(options.crop)ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,size,size);
   else ctx.drawImage(image,0,0,canvas.width,canvas.height);
   for(const quality of [.72,.56,.4]){
    const result=canvas.toDataURL('image/jpeg',quality);
    if(result.startsWith(prefix)&&result.length<=options.maxLength)return result;
   }
  }
  throw Error(options.tooLarge);
 }finally{URL.revokeObjectURL(url);}
}
