'use strict';

function privateAddress(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (host === '::1' || host === '::' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) return true;
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return false;
  const [a, b] = match.slice(1, 3).map(Number);
  return a === 0 || a === 10 || a === 127 ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || a >= 224;
}

function readUInt24LE(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function imageDimensions(bytes, mime, text) {
  if (mime === 'image/svg+xml' || /^<svg[\s>]/i.test(text.trim().slice(0, 300))) {
    const svg = text.slice(0, 50000);
    const viewBox = /viewBox\s*=\s*["']\s*[-\d.]+[ ,]+[-\d.]+[ ,]+([\d.]+)[ ,]+([\d.]+)/i.exec(svg);
    const width = /\bwidth\s*=\s*["']([\d.]+)/i.exec(svg);
    const height = /\bheight\s*=\s*["']([\d.]+)/i.exec(svg);
    if (viewBox) return { width: Number(viewBox[1]), height: Number(viewBox[2]) };
    if (width && height) return { width: Number(width[1]), height: Number(height[1]) };
    return null;
  }

  if (bytes.length >= 24 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }

  if (bytes.length >= 10 && bytes.toString('ascii', 0, 3) === 'GIF') {
    return { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  }

  if (bytes.length >= 30 && bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 12) === 'WEBP') {
    const kind = bytes.toString('ascii', 12, 16);
    if (kind === 'VP8X') {
      return {
        width: readUInt24LE(bytes, 24) + 1,
        height: readUInt24LE(bytes, 27) + 1
      };
    }
    if (kind === 'VP8L' && bytes.length >= 25) {
      const bits = bytes.readUInt32LE(21);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1
      };
    }
    if (kind === 'VP8 ' && bytes.length >= 30) {
      return {
        width: bytes.readUInt16LE(26) & 0x3fff,
        height: bytes.readUInt16LE(28) & 0x3fff
      };
    }
  }

  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = bytes[offset + 1];
      const segmentLength = bytes.readUInt16BE(offset + 2);
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return {
          height: bytes.readUInt16BE(offset + 5),
          width: bytes.readUInt16BE(offset + 7)
        };
      }
      if (segmentLength < 2) break;
      offset += 2 + segmentLength;
    }
  }
  return null;
}

async function validateNewsImage(value) {
  let url;
  try {
    url = new URL(String(value || '').trim());
  } catch {
    return { valid: false, error: 'Image URL is invalid.' };
  }

  if (url.protocol !== 'https:' || privateAddress(url.hostname)) {
    return { valid: false, error: 'Use a public HTTPS image URL.' };
  }

  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: {
        Range: 'bytes=0-2097151',
        'User-Agent': 'TopStoryDesk-ImageValidator/1.0'
      },
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      if (response.body) await response.body.cancel().catch(() => {});
      return { valid: false, error: 'Image URL returned HTTP ' + response.status + '.' };
    }

    const mime = String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']);
    if (!allowedTypes.has(mime)) {
      if (response.body) await response.body.cancel().catch(() => {});
      return { valid: false, error: 'Image must be JPEG, PNG, WebP, GIF or SVG.' };
    }

    const declaredSize = Number(response.headers.get('content-length') || 0);
    if (declaredSize > 6 * 1024 * 1024) {
      if (response.body) await response.body.cancel().catch(() => {});
      return { valid: false, error: 'Image file must be 6 MB or smaller.' };
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 32 || buffer.length > 6 * 1024 * 1024) {
      return { valid: false, error: 'Image must be between 32 bytes and 6 MB.' };
    }

    const text = mime === 'image/svg+xml' ? buffer.toString('utf8') : '';
    const dimensions = imageDimensions(buffer, mime, text);
    if (!dimensions || !Number.isFinite(dimensions.width) || !Number.isFinite(dimensions.height) ||
        dimensions.width < 500 || dimensions.height < 250) {
      return { valid: false, error: 'Image dimensions must be at least 500 × 250 pixels.' };
    }

    const ratio = dimensions.width / dimensions.height;
    if (ratio < 0.8 || ratio > 2.4) {
      return { valid: false, error: 'Image aspect ratio must be between 0.8:1 and 2.4:1.' };
    }

    return {
      valid: true,
      url: response.url || url.toString(),
      contentType: mime,
      width: dimensions.width,
      height: dimensions.height,
      ratio: Number(ratio.toFixed(3)),
      bytes: buffer.length
    };
  } catch (error) {
    return {
      valid: false,
      error: String(error?.name === 'TimeoutError' ? 'Image validation timed out.' : 'Image URL could not be verified.')
    };
  }
}

module.exports = { validateNewsImage };
