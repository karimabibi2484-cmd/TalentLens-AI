import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';

export const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt']);
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per resume

export interface ExtractedDocument {
  text: string;
  fileType: 'pdf' | 'docx' | 'txt';
  pageCount: number;
}

export function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
}

export async function extractTextFromBuffer(
  buffer: Buffer,
  fileName: string
): Promise<ExtractedDocument> {
  if (!buffer || buffer.length === 0) {
    throw new Error('Empty file: zero bytes uploaded.');
  }
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new Error(`File exceeds maximum allowed size of ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB.`);
  }

  const ext = getExtension(fileName);
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported format "${ext || 'unknown'}". Allowed formats: PDF, DOCX, TXT.`);
  }

  if (ext === '.txt') {
    const text = buffer.toString('utf8').trim();
    if (!text) throw new Error('Text file contains no readable content.');
    return { text, fileType: 'txt', pageCount: 1 };
  }

  if (ext === '.docx') {
    // ZIP magic bytes check (PK\x03\x04) to reject spoofed non-DOCX files
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new Error('Corrupted or invalid DOCX archive signature.');
    }
    try {
      const result = await mammoth.extractRawText({ buffer });
      const text = (result.value || '').trim();
      if (!text) {
        throw new Error('DOCX file contains no extractable text.');
      }
      return { text, fileType: 'docx', pageCount: 1 };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse DOCX.';
      throw new Error(`DOCX parsing failed: ${msg}`);
    }
  }

  // PDF extraction via unpdf (pure JS, zero native dependencies)
  const header = buffer.subarray(0, 5).toString('ascii');
  if (!header.startsWith('%PDF-')) {
    throw new Error('Corrupted or invalid PDF header signature.');
  }
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { totalPages, text } = await extractText(pdf, { mergePages: true });
    const cleaned = (typeof text === 'string' ? text : String(text ?? '')).trim();
    if (!cleaned) {
      throw new Error('No text extracted from PDF (file may be scanned image-only; OCR required).');
    }
    return {
      text: cleaned,
      fileType: 'pdf',
      pageCount: Math.max(1, totalPages || 1),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to parse PDF.';
    throw new Error(`PDF parsing failed: ${msg}`);
  }
}
