/** The current Network aspiration API accepts at most 140,000 characters
 * per inline image. Keep the JPEG under 96 KiB before base64 encoding.
 * Images retain their aspect ratio; the visual component owns any cropping.
 */
export const ASPIRATION_IMAGE_MAX_BYTES = 96 * 1024;
const prefix = 'data:image/jpeg;base64,';
const maxEncodedLength = prefix.length + 4 * Math.ceil(ASPIRATION_IMAGE_MAX_BYTES / 3);

export async function prepareDreamImage(file: File): Promise<string> {
  if (!file.size || (file.type && !file.type.startsWith('image/'))) {
    throw Error('invalid_image');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = document.createElement('img');
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(Error('invalid_image'));
      image.src = url;
    });
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    if (!longest) throw Error('invalid_image');
    const canvas = document.createElement('canvas');
    for (const limit of [1280, 960, 720, 480, 320, 160]) {
      const ratio = Math.min(1, limit / longest);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      const context = canvas.getContext('2d');
      if (!context) throw Error('canvas_unavailable');
      context.fillStyle = '#FFFFFF';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [.84, .68, .52, .36]) {
        const result = canvas.toDataURL('image/jpeg', quality);
        if (result.startsWith(prefix) && result.length <= maxEncodedLength) return result;
      }
    }
    throw Error('image_too_large');
  } finally {
    URL.revokeObjectURL(url);
  }
}
