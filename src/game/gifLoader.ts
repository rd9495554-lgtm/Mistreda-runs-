export interface DecodedGifFrame {
  canvas: HTMLCanvasElement;
  delayMs: number;
}

export interface DecodedGif {
  width: number;
  height: number;
  frames: DecodedGifFrame[];
}

function decodeLzw(
  minCodeSize: number,
  bytes: Uint8Array,
  pixelCount: number
): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const output = new Uint8Array(pixelCount);

  const prefix = new Int32Array(4096);
  const suffix = new Uint8Array(4096);
  const firstChar = new Uint8Array(4096);
  const stack = new Uint8Array(4096);

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let codeMask = (1 << codeSize) - 1;

  for (let i = 0; i < clearCode; i++) {
    prefix[i] = -1;
    suffix[i] = i;
    firstChar[i] = i;
  }

  let bitBuf = 0;
  let bitCount = 0;
  let bytePos = 0;
  let outPos = 0;
  let prevCode = -1;

  const readCode = (): number => {
    while (bitCount < codeSize) {
      if (bytePos >= bytes.length) return eoiCode;
      bitBuf |= bytes[bytePos++] << bitCount;
      bitCount += 8;
    }
    const code = bitBuf & codeMask;
    bitBuf >>>= codeSize;
    bitCount -= codeSize;
    return code;
  };

  while (outPos < pixelCount) {
    const code = readCode();
    if (code === eoiCode) break;

    if (code === clearCode) {
      codeSize = minCodeSize + 1;
      codeMask = (1 << codeSize) - 1;
      nextCode = eoiCode + 1;
      prevCode = -1;
      continue;
    }

    let cur = code;
    let stackTop = 0;

    if (cur >= nextCode) {
      // Special KwKwK case
      if (prevCode === -1) break;
      stack[stackTop++] = firstChar[prevCode];
      cur = prevCode;
    }

    while (cur >= clearCode) {
      stack[stackTop++] = suffix[cur];
      cur = prefix[cur];
      if (stackTop >= 4096) break;
    }
    const fc = suffix[cur];
    stack[stackTop++] = fc;

    if (prevCode !== -1 && nextCode < 4096) {
      prefix[nextCode] = prevCode;
      suffix[nextCode] = fc;
      firstChar[nextCode] = firstChar[prevCode];
      nextCode++;
      if (nextCode === 1 << codeSize && codeSize < 12) {
        codeSize++;
        codeMask = (1 << codeSize) - 1;
      }
    }

    prevCode = code;
    while (stackTop > 0 && outPos < pixelCount) {
      output[outPos++] = stack[--stackTop];
    }
  }

  return output;
}

export async function loadAnimatedGifFrames(url: string): Promise<DecodedGif> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch GIF: ${res.status}`);
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  const sig = String.fromCharCode(buf[0], buf[1], buf[2]);
  if (sig !== 'GIF') {
    throw new Error('Not a valid GIF file');
  }

  const width = buf[6] | (buf[7] << 8);
  const height = buf[8] | (buf[9] << 8);
  const packed = buf[10];
  const hasGct = (packed & 0x80) !== 0;
  const gctSize = 1 << ((packed & 7) + 1);

  let p = 13;
  let gct: Uint8Array | null = null;
  if (hasGct) {
    gct = buf.subarray(p, p + gctSize * 3);
    p += gctSize * 3;
  }

  const compCanvas = document.createElement('canvas');
  compCanvas.width = width;
  compCanvas.height = height;
  const compCtx = compCanvas.getContext('2d')!;

  const frames: DecodedGifFrame[] = [];

  let disposal = 0;
  let hasTrans = false;
  let transIdx = 0;
  let delayCs = 10;

  while (p < buf.length) {
    const blockId = buf[p++];
    if (blockId === 0x3b) break;

    if (blockId === 0x21) {
      const label = buf[p++];
      if (label === 0xf9) {
        const bSize = buf[p++];
        const gcePacked = buf[p];
        disposal = (gcePacked >> 2) & 7;
        hasTrans = (gcePacked & 1) !== 0;
        delayCs = buf[p + 1] | (buf[p + 2] << 8);
        transIdx = buf[p + 3];
        p += bSize + 1;
      } else {
        while (p < buf.length) {
          const subLen = buf[p++];
          if (subLen === 0) break;
          p += subLen;
        }
      }
      continue;
    }

    if (blockId === 0x2c) {
      const left = buf[p] | (buf[p + 1] << 8);
      const top = buf[p + 2] | (buf[p + 3] << 8);
      const iw = buf[p + 4] | (buf[p + 5] << 8);
      const ih = buf[p + 6] | (buf[p + 7] << 8);
      const ip = buf[p + 8];
      p += 9;

      const hasLct = (ip & 0x80) !== 0;
      const interlaced = (ip & 0x40) !== 0;
      const lctCount = 1 << ((ip & 7) + 1);
      let palette = gct;
      if (hasLct) {
        palette = buf.subarray(p, p + lctCount * 3);
        p += lctCount * 3;
      }

      const minCodeSize = buf[p++];
      const subChunks: Uint8Array[] = [];
      let totalBytes = 0;
      while (p < buf.length) {
        const subLen = buf[p++];
        if (subLen === 0) break;
        subChunks.push(buf.subarray(p, p + subLen));
        totalBytes += subLen;
        p += subLen;
      }

      const lzwStream = new Uint8Array(totalBytes);
      let offset = 0;
      for (const c of subChunks) {
        lzwStream.set(c, offset);
        offset += c.length;
      }

      const indices = decodeLzw(minCodeSize, lzwStream, iw * ih);
      const prevSnapshot =
        disposal === 3 ? compCtx.getImageData(0, 0, width, height) : null;

      const patchCanvas = document.createElement('canvas');
      patchCanvas.width = iw;
      patchCanvas.height = ih;
      const patchCtx = patchCanvas.getContext('2d')!;
      const imgData = patchCtx.createImageData(iw, ih);
      const out = imgData.data;

      const interlacePassStarts = [0, 4, 2, 1];
      const interlacePassSteps = [8, 8, 4, 2];

      if (palette) {
        let srcRow = 0;
        if (!interlaced) {
          for (let i = 0; i < iw * ih; i++) {
            const cIdx = indices[i];
            const dst = i * 4;
            if (hasTrans && cIdx === transIdx) {
              out[dst + 3] = 0;
            } else {
              const pOff = cIdx * 3;
              out[dst] = palette[pOff];
              out[dst + 1] = palette[pOff + 1];
              out[dst + 2] = palette[pOff + 2];
              out[dst + 3] = 255;
            }
          }
        } else {
          for (let pass = 0; pass < 4; pass++) {
            for (
              let y = interlacePassStarts[pass];
              y < ih;
              y += interlacePassSteps[pass]
            ) {
              for (let x = 0; x < iw; x++) {
                const cIdx = indices[srcRow * iw + x];
                const dst = (y * iw + x) * 4;
                if (hasTrans && cIdx === transIdx) {
                  out[dst + 3] = 0;
                } else {
                  const pOff = cIdx * 3;
                  out[dst] = palette[pOff];
                  out[dst + 1] = palette[pOff + 1];
                  out[dst + 2] = palette[pOff + 2];
                  out[dst + 3] = 255;
                }
              }
              srcRow++;
            }
          }
        }
      }

      patchCtx.putImageData(imgData, 0, 0);
      compCtx.drawImage(patchCanvas, left, top);

      // Snapshot completed frame
      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = width;
      frameCanvas.height = height;
      const frameCtx = frameCanvas.getContext('2d')!;
      frameCtx.drawImage(compCanvas, 0, 0);

      frames.push({
        canvas: frameCanvas,
        delayMs: Math.max(40, (delayCs || 10) * 10),
      });

      if (disposal === 2) {
        compCtx.clearRect(left, top, iw, ih);
      } else if (disposal === 3 && prevSnapshot) {
        compCtx.putImageData(prevSnapshot, 0, 0);
      }

      disposal = 0;
      hasTrans = false;
      transIdx = 0;
      delayCs = 10;
    }
  }

  return { width, height, frames };
}
