const MAX_FALLBACK_BYTES = 16 * 1024 * 1024;

// Content-Length can be missing or describe a compressed response. Count actual bytes too.
async function readAudio(response: Response): Promise<ArrayBuffer | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  try {
    if (!response.ok || Number(response.headers.get("content-length")) > MAX_FALLBACK_BYTES) {
      return null;
    }

    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_FALLBACK_BYTES) return null;
      chunks.push(value);
    }
    if (!size) return null;
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes.buffer;
  } finally {
    await reader.cancel();
  }
}

export async function decodeDuration(
  context: AudioContext,
  src: string,
  signal: AbortSignal,
): Promise<number | null> {
  const response = await fetch(src, { signal });
  const data = await readAudio(response);
  if (!data || signal.aborted) return null;
  const { duration } = await context.decodeAudioData(data);
  return !signal.aborted && Number.isFinite(duration) && duration > 0 ? duration : null;
}
