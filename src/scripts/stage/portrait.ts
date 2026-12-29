// Turns the portrait into particles: more of them where there is more light.

export interface PortraitSample {
  /** u, v per particle. */
  uv: Float32Array;
  rgb: Float32Array;
}

/** Null if the browser hides the pixels (anti-fingerprinting), so the plain photo stays. */
export function samplePortrait(img: HTMLImageElement, count: number, random: () => number): PortraitSample | null {
  const w = 520;
  const h = Math.round((w * img.naturalHeight) / img.naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  // The top left corner of the photo is transparent
  if (data[3] > 40) return null;

  const cdf = new Float32Array(w * h);
  let total = 0;
  for (let i = 0; i < w * h; i++) {
    const a = data[i * 4 + 3] / 255;
    const lum = Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) / 255;
    total += a > 0.4 && lum > 0.02 ? lum ** 0.72 + 0.02 : 0;
    cdf[i] = total;
  }
  if (total < 100) return null;

  const uv = new Float32Array(count * 2);
  const rgb = new Float32Array(count * 3);
  for (let n = 0; n < count; n++) {
    const target = random() * total;
    let lo = 0;
    let hi = w * h - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    uv.set([((lo % w) + random()) / w, (Math.floor(lo / w) + random()) / h], n * 2);
    const px = [data[lo * 4], data[lo * 4 + 1], data[lo * 4 + 2]].map((c) => c / 255);
    const max = Math.max(...px, 0.01);
    // Same hue as the photo, with the shadows lifted enough to read on black
    rgb.set(px.map((c) => (c / max) * max ** 0.5), n * 3);
  }
  return { uv, rgb };
}
