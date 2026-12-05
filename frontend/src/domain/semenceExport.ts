import {Platform} from 'react-native';
import {QUOTE_POEM_LABEL,type DreamBlock,type DreamEntry} from '@/domain/dreamWorkspace';

const escapeHtml=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;')
  .replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
export const isSemenceShareImage=(b:DreamBlock)=>['image','gallery'].includes(b.kind);
export const semenceShareImage=(b:DreamBlock)=>{
 const value=(b.media?.[0]||b.content).trim();
 return /^(https:\/\/|http:\/\/|data:image\/(?:png|jpeg|webp|gif);base64,)/i.test(value)?value:'';
};
export const semenceShareLabel=(b:DreamBlock)=>b.kind==='quote'||b.kind==='poem'?b.title?.trim()||QUOTE_POEM_LABEL:
  b.kind==='bible-verse'?b.title||'Verset biblique':
  b.title?.trim()||({link:'Lien',document:'Document','publication-ref':'Publication'} as Record<string,string>)[b.kind]||'Inspiration';
const description=(b:DreamBlock)=>{
 if(b.content.startsWith('aspiration-media:'))return b.title||'Média joint';
 if(isSemenceShareImage(b))return b.title||'';
 if(b.kind==='document'&&b.content.startsWith('data:'))return 'Document joint';
 return b.content;
};
const htmlFor=(dream:DreamEntry,blocks:DreamBlock[])=>{
 const parts=blocks.map(b=>{
   const heading='<h2>'+escapeHtml(semenceShareLabel(b))+'</h2>';
   const src=semenceShareImage(b);
   if(isSemenceShareImage(b)&&src)return '<section>'+(b.title?heading:'')+
     '<img src="'+escapeHtml(src)+'" alt="'+escapeHtml(b.title||'Inspiration')+'"></section>';
   if(b.kind==='note'&&b.noteBlocks?.length){
   const note=b.noteBlocks.map(part=>{
     const body=escapeHtml(part.text||'').replace(/\n/g,'<br>');
     const style=(part.bold?'font-weight:bold;':'')+(part.italic?'font-style:italic;':'');
     if(part.type==='heading')return '<h3>'+body+'</h3>';
     if(part.type==='checklist')return '<p>'+ (part.checked?'☑ ':'☐ ')+
       '<span style="'+style+'">'+body+'</span></p>';
     if(part.type==='toggle')return '<details open><summary>'+
       escapeHtml(part.title||'Section')+'</summary><p>'+body+'</p></details>';
     if(part.type==='bullet')return '<p>• <span style="'+style+'">'+body+'</span></p>';
     if(part.type==='numbered')return '<p>— <span style="'+style+'">'+body+'</span></p>';
     return '<p style="'+style+'">'+body+'</p>';
   }).join('');
   return '<section>'+heading+note+'</section>';
 }
 const contents=description(b);
   return '<section>'+heading+'<p'+(b.kind==='quote'?' class="quote"':'')+'>'+
     escapeHtml(contents).replace(/\n/g,'<br>')+'</p></section>';
 }).join('');
 return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>'+
   escapeHtml(dream.title)+'</title><style>'+
   '@page{size:A4;margin:22mm}body{font:15px/1.65 Georgia,serif;color:#2b2724;max-width:760px;margin:0 auto;padding:28px}'+
   'header{border-bottom:2px solid #B88962;padding-bottom:14px;margin-bottom:25px}h1{font-size:29px;font-weight:400;line-height:1.2}'+
   'h2{font-size:15px;font-family:Arial,sans-serif}p{white-space:normal}.muted{color:#777;font:12px Arial,sans-serif}'+
   'section{margin:24px 0;page-break-inside:avoid}img{max-width:100%;max-height:460px;object-fit:contain}'+
   '.quote{font-size:19px;font-style:italic}'+
   '</style></head><body><header><span class="muted">JENLOW · SEMENCE</span><h1>'+
   escapeHtml(dream.title)+'</h1><p>'+escapeHtml(dream.summary||'')+'</p></header>'+parts+'</body></html>';
};

export function exportSemenceHtml(dream:DreamEntry,picked:DreamBlock[],setNotice:(message:string)=>void){
   if(!picked.length)return;
   if(Platform.OS!=='web'||typeof document==='undefined'){
     setNotice('L’export HTML est disponible depuis le site web JenLow.');
     return;
   }
   const content=htmlFor(dream,picked);
   const blob=new Blob([content],{type:'text/html;charset=utf-8'});
   const url=URL.createObjectURL(blob);
   const a=document.createElement('a');
   a.href=url;a.download=(dream.title||'Semence').replace(/[^a-z0-9à-ÿ _-]/gi,'').slice(0,70)+'.html';
   document.body.appendChild(a);a.click();a.remove();
   setNotice('Page HTML exportée avec les inspirations sélectionnées.');
}
export function exportSemenceWord(dream:DreamEntry,picked:DreamBlock[],setNotice:(message:string)=>void){
   if(!picked.length)return;
   if(Platform.OS!=='web'||typeof document==='undefined'){
     setNotice('L’export Word est pour le moment disponible sur le site web.');
     return;
   }
   const html=htmlFor(dream,picked);
   const blob=new Blob(['\ufeff',html],{type:'application/msword;charset=utf-8'});
   const url=URL.createObjectURL(blob);
   const a=document.createElement('a');
   a.href=url;
   a.download=(dream.title||'Semence').replace(/[^a-z0-9à-ÿ _-]/gi,'').slice(0,70)+'.doc';
   document.body.appendChild(a);a.click();a.remove();
   // Retain the Blob URL until after the click has been dispatched.
   setNotice('Document Word (.doc) généré. Son contenu correspond aux inspirations sélectionnées.');
}
export function printSemencePdf(dream:DreamEntry,picked:DreamBlock[],setNotice:(message:string)=>void){
   if(!picked.length)return;
   if(Platform.OS!=='web'||typeof window==='undefined'){
     setNotice('Pour enregistrer un PDF, ouvre cette semence dans ton navigateur web.');
     return;
   }
   const child=window.open('','_blank');
   if(!child){setNotice('Autorise les nouvelles fenêtres pour enregistrer en PDF.');return;}
   child.document.open();
   child.document.write(htmlFor(dream,picked));
   child.document.close();
   child.focus();
   setNotice('Dans la nouvelle fenêtre : Imprimer → Enregistrer au format PDF.');
}

