function crc32(buf: Uint8Array): number {
  let crc = -1;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ -1) >>> 0;
}

export class ZipBuilder {
  private files: { name: string; data: Uint8Array; offset: number; crc: number }[] = [];

  addFile(name: string, data: Uint8Array): void {
    this.files.push({ name, data, offset: 0, crc: crc32(data) });
  }

  async build(): Promise<Blob> {
    const zipData: Uint8Array[] = [];
    let currentOffset = 0;

    for (const file of this.files) {
      file.offset = currentOffset;

      const localFileHeader = this.createLocalFileHeader(file.name, file.data.length, file.crc);
      zipData.push(localFileHeader);
      currentOffset += localFileHeader.length;

      zipData.push(file.data);
      currentOffset += file.data.length;
    }

    const centralDirectoryOffset = currentOffset;

    // Central directory
    const centralDirectory = this.createCentralDirectory();
    zipData.push(centralDirectory);
    currentOffset += centralDirectory.length;

    // End of central directory record
    const endOfCentralDirectory = this.createEndOfCentralDirectory(centralDirectory.length, centralDirectoryOffset);
    zipData.push(endOfCentralDirectory);

    // Combine all parts into a single Uint8Array
    const totalLength = zipData.reduce((sum, part) => sum + part.length, 0);
    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const part of zipData) {
      result.set(part, offset);
      offset += part.length;
    }

    return new Blob([result], { type: 'application/zip' });
  }

  private createLocalFileHeader(filename: string, fileSize: number, crc: number): Uint8Array {
    const filenameBytes = new TextEncoder().encode(filename);
    const header = new Uint8Array(30 + filenameBytes.length);

    // Local file header signature
    header.set([0x50, 0x4b, 0x03, 0x04]);
    // Version needed to extract
    header.set([0x14, 0x00], 4);
    // General purpose bit flag
    header.set([0x00, 0x00], 6);
    // Compression method (store)
    header.set([0x00, 0x00], 8);
    // Last mod file time and date
    header.set([0x00, 0x00, 0x00, 0x00], 10);
    // CRC-32
    header.set(this.numberToBytes(crc, 4), 14);
    // Compressed size
    header.set(this.numberToBytes(fileSize, 4), 18);
    // Uncompressed size
    header.set(this.numberToBytes(fileSize, 4), 22);
    // File name length
    header.set(this.numberToBytes(filenameBytes.length, 2), 26);
    // Extra field length
    header.set([0x00, 0x00], 28);
    // File name
    header.set(filenameBytes, 30);

    return header;
  }

  private createCentralDirectory(): Uint8Array {
    const centralDirectory: Uint8Array[] = [];

    for (const file of this.files) {
      const filenameBytes = new TextEncoder().encode(file.name);
      const entry = new Uint8Array(46 + filenameBytes.length);

      // Central directory file header signature
      entry.set([0x50, 0x4b, 0x01, 0x02]);

      // Version made by
      entry.set([0x14, 0x00], 4);

      // Version needed to extract
      entry.set([0x14, 0x00], 6);

      // General purpose bit flag
      entry.set([0x08, 0x00], 8);

      // Compression method (store)
      entry.set([0x00, 0x00], 10);

      // Last mod file time and date
      entry.set([0x00, 0x00, 0x00, 0x00], 12);

      // CRC-32
      entry.set(this.numberToBytes(file.crc, 4), 16);

      // Compressed size
      entry.set(this.numberToBytes(file.data.length, 4), 20);

      // Uncompressed size
      entry.set(this.numberToBytes(file.data.length, 4), 24);

      // File name length
      entry.set(this.numberToBytes(filenameBytes.length, 2), 28);

      // Extra field length
      entry.set([0x00, 0x00], 30);

      // File comment length
      entry.set([0x00, 0x00], 32);

      // Disk number start
      entry.set([0x00, 0x00], 34);

      // Internal file attributes
      entry.set([0x00, 0x00], 36);

      // External file attributes
      entry.set([0x00, 0x00, 0x00, 0x00], 38);

      // Relative offset of local header
      entry.set(this.numberToBytes(file.offset, 4), 42);

      // File name
      entry.set(filenameBytes, 46);

      centralDirectory.push(entry);
    }

    const totalLength = centralDirectory.reduce((sum, entry) => sum + entry.length, 0);
    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const entry of centralDirectory) {
      result.set(entry, offset);
      offset += entry.length;
    }

    return result;
  }

  private createEndOfCentralDirectory(centralDirectorySize: number, centralDirectoryOffset: number): Uint8Array {
    const eocd = new Uint8Array(22);

    // End of central directory signature
    eocd.set([0x50, 0x4b, 0x05, 0x06]);

    // Number of this disk
    eocd.set([0x00, 0x00], 4);

    // Disk where central directory starts
    eocd.set([0x00, 0x00], 6);

    // Number of central directory records on this disk
    eocd.set(this.numberToBytes(this.files.length, 2), 8);

    // Total number of central directory records
    eocd.set(this.numberToBytes(this.files.length, 2), 10);

    // Size of central directory (bytes)
    eocd.set(this.numberToBytes(centralDirectorySize, 4), 12);

    // Offset of start of central directory, relative to start of archive
    eocd.set(this.numberToBytes(centralDirectoryOffset, 4), 16);

    // ZIP file comment length
    eocd.set([0x00, 0x00], 20);

    return eocd;
  }

  private numberToBytes(num: number, length: number): Uint8Array {
    const bytes = new Uint8Array(length);
    for (let i = 0; i < length; i++) {
      bytes[i] = (num >> (8 * i)) & 0xff;
    }
    return bytes;
  }
}

export type ZipEntry = { name: string; data: Uint8Array }

function readU16(buf: Uint8Array, off: number): number { return buf[off] | (buf[off + 1] << 8) }
function readU32(buf: Uint8Array, off: number): number { return (buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16) | ((buf[off + 3] << 24) >>> 0)) >>> 0 }

export async function readZip(blob: Blob): Promise<ZipEntry[]> {
  const buf = new Uint8Array(await blob.arrayBuffer())
  // find end of central directory
  let eocd = -1
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf[i] === 0x50 && buf[i + 1] === 0x4b && buf[i + 2] === 0x05 && buf[i + 3] === 0x06) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('Invalid ZIP: EOCD not found')
  const total = readU16(buf, eocd + 10)
  let offset = readU32(buf, eocd + 16)
  const out: ZipEntry[] = []
  const decoder = new TextDecoder()
  for (let i = 0; i < total; i++) {
    if (readU32(buf, offset) !== 0x02014b50) throw new Error('Invalid ZIP: central directory entry')
    const compression = readU16(buf, offset + 10)
    const compressedSize = readU32(buf, offset + 20)
    const nameLen = readU16(buf, offset + 28)
    const extraLen = readU16(buf, offset + 30)
    const commentLen = readU16(buf, offset + 32)
    const localOffset = readU32(buf, offset + 42)
    const name = decoder.decode(buf.slice(offset + 46, offset + 46 + nameLen))
    if (compression !== 0) throw new Error(`Unsupported ZIP compression for ${name}`)
    if (readU32(buf, localOffset) !== 0x04034b50) throw new Error('Invalid ZIP: local header')
    const lhNameLen = readU16(buf, localOffset + 26)
    const lhExtraLen = readU16(buf, localOffset + 28)
    const dataStart = localOffset + 30 + lhNameLen + lhExtraLen
    out.push({ name, data: buf.slice(dataStart, dataStart + compressedSize) })
    offset += 46 + nameLen + extraLen + commentLen
  }
  return out
}

