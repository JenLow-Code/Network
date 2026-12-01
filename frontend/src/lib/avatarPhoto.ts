/** Compact JPEG thumbnails for Network's 94px profile picture. */
export const AVATAR_MAX_BYTES=24*1024;
const prefix='data:image/jpeg;base64,';
const maxEncodedLength=prefix.length+4*Math.ceil(AVATAR_MAX_BYTES/3);
export function openAvatarPicker(input:HTMLInputElement){
 input.value='';
 input.click();
}
export function takeAvatarFile(input:HTMLInputElement):File|null{
 const file=input.files?.[0]??null;
 input.value='';
 return file;
}
export async function prepareAvatarPhoto(file:File):Promise<string>{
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
  for(const size of [160,128,96]){
   canvas.width=size;canvas.height=size;
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas_unavailable');
   ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,size,size);
   ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,size,size);
   for(const quality of [.72,.56,.4]){
    const result=canvas.toDataURL('image/jpeg',quality);
    if(result.startsWith(prefix)&&result.length<=maxEncodedLength)return result;
   }
  }
  throw Error('avatar_too_large');
 }finally{URL.revokeObjectURL(url);}
}
