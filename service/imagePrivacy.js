// Remove location-bearing metadata without decoding or changing image pixels.
// This is applied server-side as client camera metadata cannot be trusted.
function stripMetadata(buffer, mime) {
  if (mime === 'image/jpeg') {
    const parts = [buffer.subarray(0, 2)];
    let offset = 2;
    while (offset < buffer.length) {
      if (buffer[offset] !== 0xff) throw new Error('JPEG inválido.');
      const start = offset;
      while (buffer[offset] === 0xff) offset++;
      const marker = buffer[offset++];
      if (marker === 0xda || marker === 0xd9) {
        parts.push(buffer.subarray(start));
        return Buffer.concat(parts);
      }
      if (marker === 0x01 || marker >= 0xd0 && marker <= 0xd7) {
        parts.push(buffer.subarray(start, offset));
        continue;
      }
      if (offset + 2 > buffer.length) throw new Error('JPEG incompleto.');
      const length = buffer.readUInt16BE(offset);
      if (length < 2 || offset + length > buffer.length) throw new Error('JPEG incompleto.');
      if (![0xe1, 0xed, 0xfe].includes(marker)) parts.push(buffer.subarray(start, offset + length));
      offset += length;
    }
    throw new Error('JPEG incompleto.');
  }
  if (mime === 'image/png') {
    const parts = [buffer.subarray(0, 8)];
    let offset = 8,
      hasImage = false;
    const allowed = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'sRGB', 'gAMA', 'cHRM']);
    while (offset + 12 <= buffer.length) {
      const length = buffer.readUInt32BE(offset);
      if (length > buffer.length - offset - 12) throw new Error('PNG incompleto.');
      const type = buffer.toString('ascii', offset + 4, offset + 8);
      if (allowed.has(type)) parts.push(buffer.subarray(offset, offset + length + 12));
      if (type === 'IDAT') hasImage = true;
      offset += length + 12;
      if (type === 'IEND') {
        if (!hasImage) throw new Error('PNG sin imagen.');
        return Buffer.concat(parts);
      }
    }
    throw new Error('PNG incompleto.');
  }
  if (mime === 'image/webp') {
    const parts = [Buffer.from(buffer.subarray(0, 12))];
    let offset = 12,
      hasImage = false;
    while (offset + 8 <= buffer.length) {
      const type = buffer.toString('ascii', offset, offset + 4),
        size = buffer.readUInt32LE(offset + 4),
        end = offset + 8 + size + size % 2;
      if (end > buffer.length) throw new Error('WEBP incompleto.');
      if (type === 'VP8 ' || type === 'VP8L' || type === 'ANMF') hasImage = true;
      if (!['EXIF', 'XMP '].includes(type)) {
        const chunk = Buffer.from(buffer.subarray(offset, end));
        if (type === 'VP8X' && size >= 10) chunk[8] &= ~0x0c;
        parts.push(chunk);
      }
      offset = end;
    }
    if (!hasImage || offset !== buffer.length) throw new Error('WEBP inválido.');
    const result = Buffer.concat(parts);
    result.writeUInt32LE(result.length - 8, 4);
    return result;
  }
  throw new Error('Formato de imagen no permitido.');
}
module.exports = {
  stripMetadata
};
