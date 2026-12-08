import { crc32, inflateRawSync } from 'node:zlib';

const CENTRAL_DIRECTORY_HEADER_SIGNATURE = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY_SIZE = 22;
const DEFLATE_METHOD = 8;

export function readZipEntries(archive: Uint8Array): Map<string, string> {
  const buffer = Buffer.from(archive);
  const endOfCentralDirectory = buffer.length - END_OF_CENTRAL_DIRECTORY_SIZE;
  const entryCount = buffer.readUInt16LE(endOfCentralDirectory + 10);
  let cursor = buffer.readUInt32LE(endOfCentralDirectory + 16);
  const entries = new Map<string, string>();

  for (let index = 0; index < entryCount; index += 1) {
    if (buffer.readUInt32LE(cursor) !== CENTRAL_DIRECTORY_HEADER_SIGNATURE) {
      throw new Error(`Entry ${index} has no central directory header`);
    }
    if (buffer.readUInt16LE(cursor + 10) !== DEFLATE_METHOD) {
      throw new Error(`Entry ${index} is not deflated`);
    }
    const expectedChecksum = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.toString('utf8', cursor + 46, cursor + 46 + nameLength);

    const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const content = inflateRawSync(buffer.subarray(dataStart, dataStart + compressedSize));
    if (crc32(content) !== expectedChecksum) {
      throw new Error(`Entry ${name} fails its checksum`);
    }

    entries.set(name, content.toString('utf8'));
    cursor += 46 + nameLength;
  }

  return entries;
}

export function zipEntryOf(entries: Map<string, string>, path: string): string {
  const content = entries.get(path);
  if (content === undefined) {
    throw new Error(`Missing ${path}`);
  }
  return content;
}
