import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Platform, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme/AppTheme';
import type { DreamBlock } from '@/domain/dreamWorkspace';
import { textFromDocx } from '@/lib/docxPreview';
import {fetchSemenceMedia,isStoredSemenceMedia,downloadSemenceFile} from '@/domain/semenceMedia';

type Format='pdf'|'text'|'image'|'word'|'other';
function detect(block:DreamBlock):Format{
 const src=block.content.trim();
 const name=(block.caption||block.title||'').toLowerCase();
 if(/^data:application\/pdf/i.test(src)||/\.pdf($|[?#])/i.test(name)||/\.pdf($|[?#])/i.test(src))return 'pdf';
 if(/^data:text\/plain/i.test(src)||/\.(txt|md|csv)($|[?#])/i.test(name)||/\.(txt|md|csv)($|[?#])/i.test(src))return 'text';
 if(/^data:image\//i.test(src)||/\.(png|jpg|jpeg|webp)($|[?#])/i.test(name))return 'image';
 if(/\.(doc|docx|odt|rtf)($|[?#])/i.test(name))return 'word';
 return 'other';
}
export const documentKind=detect;
export const documentLabel=(block:DreamBlock)=>(
 block.title?.trim()||block.caption?.trim()||'Document joint'
);
export function SemenceDocumentPreview({block,shareId,compact=false,localFile}: {block:DreamBlock;shareId?:string;compact?:boolean;localFile?:File}){
 const theme=useAppTheme();
 const [previewUrl,setPreviewUrl]=useState('');
 const [textPreview,setTextPreview]=useState('');
 const [failed,setFailed]=useState(false);
 const [resolvedFormat,setResolvedFormat]=useState<Format|null>(null);
 const [loading,setLoading]=useState(false);
 const format=resolvedFormat||detect(localFile?{...block,caption:localFile.name}:block);
 const content=block.content;
 const stored=isStoredSemenceMedia(content);
 useEffect(()=>{
  let live=true,objectUrl='';
  const controller=new AbortController();
  setTextPreview('');setPreviewUrl('');setFailed(false);setResolvedFormat(null);setLoading(false);
  if(Platform.OS!=='web')return;
  const fromMime=(mime:string):Format=>mime==='application/pdf'?'pdf':mime==='application/vnd.openxmlformats-officedocument.wordprocessingml.document'?'word':mime.startsWith('text/')?'text':mime.startsWith('image/')?'image':'other';
  const limit=3_000_000;
  const build=async()=>{
   let blob:Blob|undefined=localFile;
   const known=detect(localFile?{...block,caption:localFile.name}:block);
   if(!blob&&stored){
    // Compact cards request bounded bytes, not an unrestricted download per card.
    const response=await fetchSemenceMedia(content,shareId,{signal:controller.signal,...(compact?{range:'bytes=0-'+(limit-1)}:{})});
    if(!live)return;
    const mime=(response.headers.get('content-type')||'').split(';')[0];
    const actual=fromMime(mime);setResolvedFormat(actual==='other'?known:actual);
    const total=Number(response.headers.get('content-range')?.split('/').pop()||response.headers.get('content-length')||0);
    if((actual==='other'&&known==='other')||(compact&&total>limit&&actual!=='text')){
     void response.body?.cancel();return;
    }
    blob=await response.blob();
   }else if(!blob&&content.startsWith('data:')){
    blob=await (await fetch(content,{signal:controller.signal})).blob();
   }else if(!blob&&!compact&&known==='pdf'&&/^https:\/\//i.test(content)){
    setPreviewUrl(content);return;
   }
   if(!blob||!live)return;
   const actual=fromMime(blob.type),kind=actual==='other'?known:actual;
   setResolvedFormat(kind);
   if(kind==='text'){const value=await blob.slice(0,24000).text();if(live)setTextPreview(value);}
   else if(kind==='word'&&blob.size<=limit&&(blob.type==='application/vnd.openxmlformats-officedocument.wordprocessingml.document'||/\.docx$/i.test(localFile?.name||block.caption||block.title||''))){
    const value=await textFromDocx(await blob.arrayBuffer());if(live)setTextPreview(value);
   }else if((kind==='pdf'||kind==='image')&&(!compact||blob.size<=limit)){
    if(live){objectUrl=URL.createObjectURL(blob);setPreviewUrl(objectUrl);}
   }
  };
  if(localFile||stored||content.startsWith('data:')||(!compact&&detect(block)==='pdf')){
   setLoading(true);void build().catch(()=>{if(live)setFailed(true);}).finally(()=>{if(live)setLoading(false);});
  }
  return()=>{live=false;controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[block.id,block.caption,block.title,content,stored,shareId,compact,localFile]);

 if(compact)return <View style={{gap:8,padding:12}} pointerEvents="none">
  <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
   <Ionicons name="document-text-outline" size={18} color="#A5713D"/>
   <Text numberOfLines={2} style={{flex:1,fontSize:13,fontWeight:'600',color:theme.foreground}}>{localFile?.name||documentLabel(block)}</Text>
  </View>
  {format==='pdf'&&previewUrl&&Platform.OS==='web'?<View style={{height:140,borderRadius:8,overflow:'hidden'}}>
   {React.createElement('iframe' as any,{src:previewUrl+'#page=1&toolbar=0&navpanes=0',title:'Aperçu du document',tabIndex:-1,style:{width:'100%',height:'100%',border:0,pointerEvents:'none',background:'#fff'}})}
  </View>:format==='image'&&previewUrl?<Image source={{uri:previewUrl}} resizeMode="contain" style={{width:'100%',height:140}}/>:textPreview?<Text numberOfLines={6} style={{fontSize:12,lineHeight:18,color:theme.foreground}}>{textPreview}</Text>:loading?<ActivityIndicator size="small" color={theme.muted}/>:null}
 </View>;
 const open=()=>{
   if(stored){void downloadSemenceFile(content,block.caption||documentLabel(block),shareId).catch(()=>setFailed(true));return;}
   if(Platform.OS==='web'&&typeof document!=='undefined'){
     if(content.startsWith('data:')){
       const a=document.createElement('a');a.href=content;
       a.download=block.title||'document';
       document.body.appendChild(a);a.click();a.remove();
       return;
     }
   }
   if(/^https?:\/\//.test(content)){
     void Linking.openURL(content).catch(()=>setFailed(true));
     return;
   }
   setFailed(true);
 };
 return <View style={{gap:12}}>
   <View style={{flexDirection:'row',alignItems:'center',gap:12,
     padding:13,borderWidth:1,borderColor:theme.border,borderRadius:12}}>
     <Ionicons name={format==='pdf'?'document-text-outline':
       format==='word'?'document-outline':'reader-outline'}
       size={28} color="#A5713D"/>
     <View style={{flex:1,gap:3}}>
       <Text numberOfLines={3} style={{fontWeight:'700',fontSize:14,
         color:theme.foreground}}>{documentLabel(block)}</Text>
       <Text style={{fontSize:11,color:theme.muted}}>
         {format==='pdf'?'PDF':format==='word'?'Word / document':
           format==='text'?'Texte':'Fichier joint'}
       </Text>
     </View>
   </View>
   {format==='pdf'&&Platform.OS==='web'&&previewUrl?
     <View style={{height:370,borderRadius:11,overflow:'hidden',
       borderWidth:1,borderColor:theme.border}}>
       {React.createElement('iframe' as any,{
         src:previewUrl,title:'Aperçu de '+documentLabel(block),
         style:{width:'100%',height:'100%',border:0,background:'#FFFFFF'},
       })}
     </View>:null}
   {format==='image'&&(previewUrl||/^(https?:|data:image\/)/i.test(content))?
     <Image source={{uri:previewUrl||content}} resizeMode="contain"
       style={{height:270,width:'100%'}}/>:null}
   {(format==='text'||format==='word')&&!!textPreview?<View style={{gap:7}}>
     <Text selectable style={{fontSize:13,lineHeight:21,color:theme.foreground,
       borderWidth:1,borderColor:theme.border,borderRadius:11,
       padding:13}}>{textPreview.slice(0,2800)}</Text>
     {textPreview.length>2800?<Text style={{fontSize:11,color:theme.muted}}>
       Aperçu partiel · ouvre le document pour lire la suite.
     </Text>:null}
   </View>:null}
   {format==='word'&&!!textPreview?<Text style={{fontSize:11,
     color:theme.muted}}>Aperçu du texte · mise en forme Word non reproduite</Text>:null}
   {((format==='word'&&!textPreview)||format==='other'||Platform.OS!=='web')?
     <Text style={{color:theme.muted,fontSize:12,lineHeight:18}}>
       {format==='word'?'Les documents Word s’ouvrent dans une application compatible.':
        'L’aperçu intégré de ce format n’est pas disponible ici.'}
     </Text>:null}
   {failed?<Text accessibilityRole="alert" style={{fontSize:12,color:'#B04E5A'}}>
     Aperçu indisponible. Tu peux essayer d’ouvrir le fichier.
   </Text>:null}
   <Pressable accessibilityRole="button" onPress={open}
     style={{borderWidth:1,borderColor:'#A5713D',padding:12,borderRadius:10,
       flexDirection:'row',justifyContent:'center',alignItems:'center',gap:8}}>
     <Ionicons name="open-outline" size={17} color="#A5713D"/>
     <Text style={{fontSize:13,fontWeight:'700',color:'#A5713D'}}>
       {stored||content.startsWith('data:')?'Télécharger le document':'Ouvrir le document'}
     </Text>
   </Pressable>
 </View>;
}
