import { crc32, deflateRawSync } from 'node:zlib';

export type ZipEntry = { path: string; content: string };

const LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50;
const CENTRAL_DIRECTORY_HEADER_SIGNATURE = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50;
const LOCAL_FILE_HEADER_SIZE = 30;
const CENTRAL_DIRECTORY_HEADER_SIZE = 46;
const END_OF_CENTRAL_DIRECTORY_SIZE = 22;
const ZIP_SPECIFICATION_VERSION = 20;
const UTF8_FILE_NAMES_FLAG = 0x0800;
const DEFLATE_METHOD = 8;
const DOS_TIME_MIDNIGHT = 0;
const DOS_DATE_1980_01_01 = (1 << 5) | 1;

type PackedEntry = {
  name: Buffer;
  compressed: Buffer;
  uncompressedSize: number;
  checksum: number;
  localHeaderOffset: number;
};

function localFileHeader(entry: PackedEntry): Buffer {
  const header = Buffer.alloc(LOCAL_FILE_HEADER_SIZE);
  header.writeUInt32LE(LOCAL_FILE_HEADER_SIGNATURE, 0);
  header.writeUInt16LE(ZIP_SPECIFICATION_VERSION, 4);
  header.writeUInt16LE(UTF8_FILE_NAMES_FLAG, 6);
  header.writeUInt16LE(DEFLATE_METHOD, 8);
  header.writeUInt16LE(DOS_TIME_MIDNIGHT, 10);
  header.writeUInt16LE(DOS_DATE_1980_01_01, 12);
  header.writeUInt32LE(entry.checksum, 14);
  header.writeUInt32LE(entry.compressed.length, 18);
  header.writeUInt32LE(entry.uncompressedSize, 22);
  header.writeUInt16LE(entry.name.length, 26);
  return header;
}

function centralDirectoryHeader(entry: PackedEntry): Buffer {
  const header = Buffer.alloc(CENTRAL_DIRECTORY_HEADER_SIZE);
  header.writeUInt32LE(CENTRAL_DIRECTORY_HEADER_SIGNATURE, 0);
  header.writeUInt16LE(ZIP_SPECIFICATION_VERSION, 4);
  header.writeUInt16LE(ZIP_SPECIFICATION_VERSION, 6);
  header.writeUInt16LE(UTF8_FILE_NAMES_FLAG, 8);
  header.writeUInt16LE(DEFLATE_METHOD, 10);
  header.writeUInt16LE(DOS_TIME_MIDNIGHT, 12);
  header.writeUInt16LE(DOS_DATE_1980_01_01, 14);
  header.writeUInt32LE(entry.checksum, 16);
  header.writeUInt32LE(entry.compressed.length, 20);
  header.writeUInt32LE(entry.uncompressedSize, 24);
  header.writeUInt16LE(entry.name.length, 28);
  header.writeUInt32LE(entry.localHeaderOffset, 42);
  return header;
}

function endOfCentralDirectory(entryCount: number, centralDirectorySize: number, centralDirectoryOffset: number): Buffer {
  const record = Buffer.alloc(END_OF_CENTRAL_DIRECTORY_SIZE);
  record.writeUInt32LE(END_OF_CENTRAL_DIRECTORY_SIGNATURE, 0);
  record.writeUInt16LE(entryCount, 8);
  record.writeUInt16LE(entryCount, 10);
  record.writeUInt32LE(centralDirectorySize, 12);
  record.writeUInt32LE(centralDirectoryOffset, 16);
  return record;
}

export function createZipArchive(entries: ZipEntry[]): Buffer {
  const packedEntries: PackedEntry[] = [];
  const localSections: Buffer[] = [];
  let nextLocalHeaderOffset = 0;

  for (const { path, content } of entries) {
    const uncompressed = Buffer.from(content, 'utf8');
    const packed: PackedEntry = {
      name: Buffer.from(path, 'utf8'),
      compressed: deflateRawSync(uncompressed),
      uncompressedSize: uncompressed.length,
      checksum: crc32(uncompressed),
      localHeaderOffset: nextLocalHeaderOffset,
    };
    packedEntries.push(packed);
    localSections.push(localFileHeader(packed), packed.name, packed.compressed);
    nextLocalHeaderOffset += LOCAL_FILE_HEADER_SIZE + packed.name.length + packed.compressed.length;
  }

  const centralDirectory = Buffer.concat(packedEntries.flatMap((packed) => [centralDirectoryHeader(packed), packed.name]));
  const trailer = endOfCentralDirectory(packedEntries.length, centralDirectory.length, nextLocalHeaderOffset);
  return Buffer.concat([...localSections, centralDirectory, trailer]);
}
