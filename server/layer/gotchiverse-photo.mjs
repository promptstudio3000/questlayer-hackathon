// Accept a small baseline or progressive JPEG. Dimensions are read from its frame header.
import { assert } from "../domain.mjs";
export function fieldJpeg(value) {
  const prefix = "data:image/jpeg;base64,";
  assert(
    typeof value === "string" &&
      value.startsWith(prefix) &&
      value.length <= 65536,
    "Choose a small field photo.",
  );
  const encoded = value.slice(prefix.length),
    b = Buffer.from(encoded, "base64");
  const valid = () =>
    assert(false, "The field photo must be a valid small JPEG.");
  if (
    encoded !== b.toString("base64") ||
    b.length < 20 ||
    b[0] !== 255 ||
    b[1] !== 216 ||
    b[b.length - 2] !== 255 ||
    b[b.length - 1] !== 217
  )
    valid();
  let at = 2,
    frame = false;
  while (at + 4 <= b.length - 2) {
    if (b[at++] !== 255) valid();
    while (b[at] === 255) at++;
    const marker = b[at++];
    if (at + 2 > b.length) valid();
    const length = b.readUInt16BE(at);
    if (length < 2 || at + length > b.length - 2) valid();
    if (marker === 192 || marker === 194) {
      if (length < 11 || b[at + 2] !== 8) valid();
      const h = b.readUInt16BE(at + 3),
        w = b.readUInt16BE(at + 5);
      if (!w || !h || w > 480 || h > 480) valid();
      frame = true;
    }
    if (marker === 218) {
      if (frame && at + length < b.length - 2) return b;
      valid();
    }
    at += length;
  }
  valid();
}
