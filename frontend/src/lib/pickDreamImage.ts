import { Platform } from 'react-native';
import {prepareDreamCover,openAvatarPicker,takeAvatarFile} from './avatarPhoto';

/** Prepare a cover within the existing API's encoded image limit before selection is confirmed. */
export function pickDreamImage(
  onSelected: (uri: string) => void,
  onError?: (message: string) => void,
  onPreparing?: (busy:boolean)=>void,
) {
  if (Platform.OS !== 'web') {
    onError?.('Le choix de fichiers sera disponible sur mobile avec le sélecteur natif. Tu peux utiliser une image intégrée pour le moment.');
    return;
  }
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp';
  input.onchange = async () => {
    const file=takeAvatarFile(input);
    if(!file)return;
    onPreparing?.(true);
    try{
      const cover=await prepareDreamCover(file);
      onSelected(cover);
    }catch(error){
      const code=error instanceof Error?error.message:'invalid_image';
      onError?.(code==='source_too_large'?'Image trop volumineuse (25 Mo maximum).':code==='cover_too_large'?'Cette image ne peut pas être compressée suffisamment. Choisis une autre image.':'Impossible de préparer cette image. Choisis une image JPG, PNG ou WebP.');
    }finally{onPreparing?.(false);}
  };
  openAvatarPicker(input);
}
