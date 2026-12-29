// Turns any picture (shop link, screenshot, camera roll) into one small JPEG kept on the phone.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';
export async function toPhoto(uri: string): Promise<string | null> {
  try {
    let src = uri;
    if (/^https?:/i.test(uri)) { const f = new File(Paths.cache, `in-${Date.now()}`); await File.downloadFileAsync(uri, f, { idempotent: true, headers: { Accept: 'image/avif,image/webp,image/jpeg,image/png,*/*' } }); src = f.uri; }
    else if (/^\//.test(uri)) src = 'file://' + uri;
    const c = ImageManipulator.manipulate(src); let img = await c.renderAsync();
    if (Math.max(img.width, img.height) > 800) { const d = ImageManipulator.manipulate(src); d.resize(img.width >= img.height ? { width: 800 } : { height: 800 }); img = await d.renderAsync(); }
    const r = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true }); return r.base64 ? 'data:image/jpeg;base64,' + r.base64 : null;
  } catch { return null; }
}
