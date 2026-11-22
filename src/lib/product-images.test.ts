import { describe, expect, it } from 'vitest';
import { mediaIdOf, mediaUrl, sniffImage } from '@/lib/product-images';

const bytes = (...v: number[]) => Uint8Array.from(v);

/** A minimal PNG header: signature + IHDR with the given size. */
function png(width: number, height: number) {
  const out = new Uint8Array(33);
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  out.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);
  new DataView(out.buffer).setUint32(16, width);
  new DataView(out.buffer).setUint32(20, height);
  return out;
}

/** A JPEG: SOI, an APP0 segment to skip, then a baseline frame header. */
function jpeg(width: number, height: number) {
  return bytes(
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, // APP0, length 4 (self + 2 bytes)
    0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x03,
    0, 0, 0, 0, 0, 0, 0, 0,
  );
}

function webp(kind: 'VP8 ' | 'VP8L' | 'VP8X', width: number, height: number) {
  const out = new Uint8Array(40);
  out.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50], 0);
  out.set([...kind].map((c) => c.charCodeAt(0)), 12);
  if (kind === 'VP8 ') {
    out.set([0x9d, 0x01, 0x2a], 23);
    out[26] = width & 255; out[27] = width >> 8;
    out[28] = height & 255; out[29] = height >> 8;
  } else if (kind === 'VP8L') {
    out[20] = 0x2f;
    const bits = ((width - 1) | ((height - 1) << 14)) >>> 0;
    out[21] = bits & 255; out[22] = (bits >> 8) & 255; out[23] = (bits >> 16) & 255; out[24] = (bits >>> 24) & 255;
  } else {
    const w = width - 1, h = height - 1;
    out[24] = w & 255; out[25] = (w >> 8) & 255; out[26] = (w >> 16) & 255;
    out[27] = h & 255; out[28] = (h >> 8) & 255; out[29] = (h >> 16) & 255;
  }
  return out;
}

describe('sniffImage', () => {
  it('recognises a PNG and reads its size', () => {
    expect(sniffImage(png(1200, 1600))).toEqual({ mimeType: 'image/png', width: 1200, height: 1600 });
  });

  it('recognises a JPEG, skipping segments before the frame header', () => {
    expect(sniffImage(jpeg(900, 1200))).toEqual({ mimeType: 'image/jpeg', width: 900, height: 1200 });
  });

  it.each(['VP8 ', 'VP8L', 'VP8X'] as const)('recognises WebP %s', (kind) => {
    expect(sniffImage(webp(kind, 800, 1000))).toEqual({ mimeType: 'image/webp', width: 800, height: 1000 });
  });

  it('rejects by content, not by name: SVG, HTML, text and GIF', () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    expect(sniffImage(enc('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(sniffImage(enc('<!doctype html><script>alert(1)</script>'))).toBeNull();
    expect(sniffImage(enc('GIF89a' + 'x'.repeat(40)))).toBeNull();
    expect(sniffImage(enc('hello world, definitely not an image'))).toBeNull();
  });

  it('rejects an executable pretending to be an image', () => {
    expect(sniffImage(bytes(0x4d, 0x5a, 0x90, 0x00, 0x03, 0, 0, 0, 0x04, 0, 0, 0))).toBeNull();
  });

  it('rejects empty and truncated input', () => {
    expect(sniffImage(new Uint8Array(0))).toBeNull();
    expect(sniffImage(bytes(0xff, 0xd8, 0xff))).toBeNull();
    expect(sniffImage(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBeNull();
  });

  it('rejects zero-sized and absurdly large images', () => {
    expect(sniffImage(png(0, 100))).toBeNull();
    expect(sniffImage(png(100, 0))).toBeNull();
    expect(sniffImage(png(20_000, 100))).toBeNull();
  });

  it('does not loop forever on a JPEG with no frame header', () => {
    const junk = new Uint8Array(200).fill(0xff);
    junk[0] = 0xff; junk[1] = 0xd8; junk[2] = 0xff;
    expect(sniffImage(junk)).toBeNull();
  });
});

describe('media URLs', () => {
  it('round-trips an id', () => {
    const id = 'cmabc123def456ghi789jkl0';
    expect(mediaIdOf(mediaUrl(id))).toBe(id);
  });

  it('treats legacy paths and look-alikes as not media', () => {
    expect(mediaIdOf('/images/placeholder-cloth.jpg')).toBeNull();
    expect(mediaIdOf('/media/product/../../etc/passwd')).toBeNull();
    expect(mediaIdOf('/media/product/short')).toBeNull();
    expect(mediaIdOf('https://evil.test/media/product/cmabc123def456ghi789jkl0')).toBeNull();
  });
});
