/**
 * Product photographs: what is accepted, and how an upload is recognised.
 *
 * Pure and dependency-free so it can be unit-tested and imported anywhere.
 * The browser's idea of a file's type is a label the sender chose; the bytes
 * are the only thing trusted here.
 */

export const PRODUCT_IMAGE_LIMITS = {
  /**
   * 4 MB each. Vercel rejects a request body over 4.5 MB before any code runs,
   * so a larger limit would only fail somewhere less readable than here. A
   * photograph for the web fits comfortably; a camera original does not.
   */
  maxBytes: 4 * 1024 * 1024,
  /** Per piece, including any legacy image paths already on it. */
  maxPerProduct: 8,
  /** Longest side, in pixels. A sanity bound, not a quality rule. */
  maxDimension: 12_000,
  accept: ['image/jpeg', 'image/png', 'image/webp'],
  acceptAttribute: 'image/jpeg,image/png,image/webp',
  maxAltLength: 200,
} as const;

export type SniffedImage = {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  width: number;
  height: number;
};

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u32be = (b: Uint8Array, i: number) =>
  ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const ascii = (b: Uint8Array, i: number, n: number) =>
  String.fromCharCode(...Array.from(b.subarray(i, i + n)));

function pngSize(b: Uint8Array): { width: number; height: number } | null {
  // 8-byte signature, then the IHDR chunk: length, "IHDR", width, height.
  if (b.length < 24 || ascii(b, 12, 4) !== 'IHDR') return null;
  return { width: u32be(b, 16), height: u32be(b, 20) };
}

function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    let marker = b[i + 1];
    // Fill bytes: any number of 0xFF may precede a marker.
    while (marker === 0xff && i + 2 < b.length) {
      i += 1;
      marker = b[i + 1];
    }
    // Start-of-frame markers carry the size; 0xC4, 0xC8 and 0xCC are not frames.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: u16be(b, i + 5), width: u16be(b, i + 7) };
    }
    // Standalone markers have no length field.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    i += 2 + u16be(b, i + 2);
  }
  return null;
}

function webpSize(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 30) return null;
  const kind = ascii(b, 12, 4);
  if (kind === 'VP8 ') {
    // Lossy: a 3-byte frame tag, the start code 9D 01 2A, then 14-bit sizes.
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return {
      width: (b[26] | (b[27] << 8)) & 0x3fff,
      height: (b[28] | (b[29] << 8)) & 0x3fff,
    };
  }
  if (kind === 'VP8L') {
    if (b[20] !== 0x2f) return null;
    const bits = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0;
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (kind === 'VP8X') {
    return {
      width: (b[24] | (b[25] << 8) | (b[26] << 16)) + 1,
      height: (b[27] | (b[28] << 8) | (b[29] << 16)) + 1,
    };
  }
  return null;
}

/**
 * Recognise a JPEG, PNG or WebP from its own bytes and read its size.
 * Returns `null` for anything else — including a file that merely *claims* to be
 * one, an SVG, or an image whose header cannot be read.
 */
export function sniffImage(bytes: Uint8Array): SniffedImage | null {
  let mimeType: SniffedImage['mimeType'];
  let size: { width: number; height: number } | null;

  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    mimeType = 'image/jpeg';
    size = jpegSize(bytes);
  } else if (
    bytes.length > 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => bytes[i] === v)
  ) {
    mimeType = 'image/png';
    size = pngSize(bytes);
  } else if (bytes.length > 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    mimeType = 'image/webp';
    size = webpSize(bytes);
  } else {
    return null;
  }

  if (!size || size.width < 1 || size.height < 1) return null;
  if (size.width > PRODUCT_IMAGE_LIMITS.maxDimension || size.height > PRODUCT_IMAGE_LIMITS.maxDimension) {
    return null;
  }
  return { mimeType, ...size };
}

/** The public URL of a stored photograph. */
export const mediaUrl = (id: string) => `/media/product/${id}`;

/** The id inside a `/media/product/<id>` URL, or `null` for a legacy path. */
export function mediaIdOf(url: string): string | null {
  const match = /^\/media\/product\/([a-z0-9]{20,32})$/.exec(url);
  return match ? match[1] : null;
}
