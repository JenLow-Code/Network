import React from 'react';
import {Image} from 'react-native';
import {pickDreamImage} from '@/lib/pickDreamImage';
import {InspirationPhoto} from './InspirationPhoto';
import {InspirationSourceEditor} from './InspirationSourceEditor';

export function SemencePhotoEditor({uri,editable,onChange,onBusyChange,onError,nameField}:{
 uri:string;editable:boolean;onChange:(uri:string)=>void;onBusyChange:(busy:boolean)=>void;
 onError:(message:string)=>void;nameField:React.ReactNode;
}){
 return <InspirationSourceEditor selected={!!uri} editable={editable}
  uploadLabel="Importer une photo" replaceLabel="Remplacer la photo"
  urlLabel="URL de l’image" onError={onError} onBusyChange={onBusyChange}
  onUpload={(accept,fail,busy)=>pickDreamImage(value=>accept(()=>onChange(value)),fail,busy)}
  onUrl={value=>new Promise<()=>void>((resolve,reject)=>Image.getSize(value,(w,h)=>{
   if(w>0&&h>0){resolve(()=>onChange(value));}else reject(Error('Impossible de charger cette image.'));
  },()=>reject(Error('Impossible de charger cette image.'))))}
  preview={uri?<InspirationPhoto uri={uri} label="Aperçu de la photo" maxHeight={340}/>:null}
  nameField={nameField}/>;
}
