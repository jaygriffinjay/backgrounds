// A saved picture carries the look that made it, inside the PNG itself (a text chunk the image viewers ignore), so
// a file you download can be dropped back into the library and opened again, anywhere.

import { type Look, lookSchema } from "./look";

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const KEYWORD = "backgrounds-look";
/** the PNG signature (8 bytes) and the first chunk, which is always the 13-byte header (4 length, 4 name, 13 data, 4 check) */
const HEADER_END = 8 + 25;
/** how much of the start of a file is read to find the look: it sits right after the header */
const SEARCH_BYTES = 1 << 18;

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (TABLE[(c ^ b) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const toBase64 = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
};

const fromBase64 = (encoded: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));

/** A PNG text chunk: length, name, `keyword NUL text`, and the check over name and data. */
function textChunk(keyword: string, text: string): Uint8Array {
  const data = new TextEncoder().encode(`${keyword}\0${text}`);
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set([0x74, 0x45, 0x58, 0x74], 4); // "tEXt"
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

/** The same PNG with the look written into it. The image itself is untouched, and the file isn't read into memory. */
export function embedLook(png: Blob, look: Look): Blob {
  const chunk = textChunk(KEYWORD, toBase64(JSON.stringify(look)));
  return new Blob([png.slice(0, HEADER_END), chunk as BlobPart, png.slice(HEADER_END)], {
    type: "image/png",
  });
}

/** The look written into a PNG by `embedLook`, or undefined if it has none (or isn't a PNG). */
export async function readLook(png: Blob): Promise<Look | undefined> {
  const head = new Uint8Array(await png.slice(0, SEARCH_BYTES).arrayBuffer());
  if (!SIGNATURE.every((b, i) => head[i] === b)) return undefined;
  const view = new DataView(head.buffer);
  let at = 8;
  while (at + 12 <= head.length) {
    const length = view.getUint32(at);
    const name = String.fromCharCode(...head.subarray(at + 4, at + 8));
    if (name === "IDAT" || name === "IEND") return undefined;
    if (name === "tEXt" && at + 8 + length <= head.length) {
      const text = new TextDecoder().decode(head.subarray(at + 8, at + 8 + length));
      const prefix = `${KEYWORD}\0`;
      if (text.startsWith(prefix)) {
        try {
          return lookSchema.parse(JSON.parse(fromBase64(text.slice(prefix.length))));
        } catch {
          return undefined;
        }
      }
    }
    at += 12 + length;
  }
  return undefined;
}
