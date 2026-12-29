export async function toPhoto(uri: string): Promise<string | null> {
  try {
    const b = await (await fetch(uri)).blob(), i = await createImageBitmap(b), k = Math.min(1, 800 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * k; c.height = i.height * k;
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.82);
  } catch { return null; }
}
