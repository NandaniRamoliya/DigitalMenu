/**
 * Turns a short video of someone walking/rotating around a dish into evenly spaced frames
 * for the 360° spin viewer. Runs entirely in the browser.
 */
export async function videoToFrames(file, count = 36, maxEdge = 1000, onProgress = () => {}) {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = url;
  try {
    await new Promise((res, rej) => { video.onloadedmetadata = res; video.onerror = () => rej(new Error('This video format is not supported by the browser')); });
    if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error('Could not read video length');
    const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    const frames = [];
    for (let i = 0; i < count; i++) {
      const t = Math.min(video.duration - 0.05, (video.duration * i) / count);
      await new Promise((res) => { video.onseeked = res; video.currentTime = t; });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
      frames.push(new File([blob], `frame-${String(i).padStart(3, '0')}.jpg`, { type: 'image/jpeg' }));
      onProgress((i + 1) / count);
    }
    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}
