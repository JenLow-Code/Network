import { Platform } from 'react-native';
import { prepareDreamImage } from './prepareDreamImage';

/** Shared selection for aspiration covers and inspiration images. */
export function pickDreamImage(
  onSelected: (uri: string) => void,
  onError?: (message: string) => void,
  onProcessing?: (processing: boolean) => void,
) {
  if (Platform.OS !== 'web') {
    onError?.('Le choix de fichiers nécessite le sélecteur natif Android/iOS.');
    return;
  }
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    onProcessing?.(true);
    try {
      onSelected(await prepareDreamImage(file));
    } catch {
      onError?.('Impossible de préparer cette image. Essaie une autre image.');
    } finally {
      onProcessing?.(false);
    }
  };
  input.click();
}
