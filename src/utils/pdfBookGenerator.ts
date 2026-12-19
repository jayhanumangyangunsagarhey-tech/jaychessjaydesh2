import type { FreeChessBook } from '../data/freeChessBooks';

function sanitizePdfText(text: string): string {
  return text
    .replace(/[—–]/g, '--')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/·/g, '|')
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

interface PdfLine {
  text: string;
  font: 'F1' | 'F2' | 'F3';
  size: number;
  spaceAfter: number;
  indent?: number;
}

/**
 * Generates a valid multi-page PDF 1.4 document formatted in classic book style
 * and triggers an immediate client-side .pdf download.
 */
export function downloadBookAsPdf(book: FreeChessBook): void {
  const pageWidth = 612; // US Letter 8.5in
  const pageHeight = 792; // 11in
  const marginLeft = 64;
  const marginTop = 720;
  const marginBottom = 64;

  const pagesContent: string[] = [];

  // Build Title Page (Page 1)
  const titleLines: string[] = [
    'BT',
    '/F2 11 Tf',
    `0.35 0.35 0.35 rg`,
    `${marginLeft} 680 Td (LOVE CHESS  |  FREE MASTERCLASS STUDY LIBRARY) Tj`,
    '0 -48 Td',
    '/F2 26 Tf',
    '0.10 0.12 0.16 rg',
    `(${sanitizePdfText(book.title)}) Tj`,
    '0 -28 Td',
    '/F3 15 Tf',
    '0.28 0.32 0.38 rg',
    `(by ${sanitizePdfText(book.author)}  |  ${sanitizePdfText(book.year)}) Tj`,
    '0 -26 Td',
    '/F1 11 Tf',
    '0.40 0.44 0.50 rg',
    `(${sanitizePdfText(book.editionNote)}) Tj`,
    'ET',
    '0.80 0.80 0.80 RG 1 w',
    `${marginLeft} 562 m ${pageWidth - marginLeft} 562 l S`,
  ];

  // Add book summary & Table of Contents on Title Page
  let tocY = 532;
  const descLines = wrapText(book.description, 72);
  titleLines.push('BT', '/F1 12 Tf', '0.15 0.18 0.22 rg');
  for (const dl of descLines) {
    titleLines.push(`1 0 0 1 ${marginLeft} ${tocY} Tm (${sanitizePdfText(dl)}) Tj`);
    tocY -= 18;
  }

  tocY -= 22;
  titleLines.push(
    '/F2 13 Tf',
    '0.10 0.12 0.16 rg',
    `1 0 0 1 ${marginLeft} ${tocY} Tm (TABLE OF CONTENTS) Tj`
  );
  tocY -= 22;

  titleLines.push('/F1 11 Tf', '0.20 0.24 0.28 rg');
  for (const ch of book.chapters) {
    const entry = `Chapter ${ch.number}: ${ch.title}`;
    titleLines.push(`1 0 0 1 ${marginLeft + 8} ${tocY} Tm (${sanitizePdfText(entry)}) Tj`);
    tocY -= 18;
  }

  titleLines.push(
    '/F3 10 Tf',
    '0.45 0.48 0.52 rg',
    `1 0 0 1 ${marginLeft} 52 Tm (Prepared by Coach Mark  |  LOVE CHESS Study Studio) Tj`,
    'ET'
  );
  pagesContent.push(titleLines.join('\n'));

  // Build Chapter Pages
  const flowLines: PdfLine[] = [];
  for (const ch of book.chapters) {
    flowLines.push({
      text: `CHAPTER ${ch.number}`,
      font: 'F2',
      size: 10,
      spaceAfter: 14,
    });
    for (const tl of wrapText(ch.title, 48)) {
      flowLines.push({
        text: tl,
        font: 'F2',
        size: 18,
        spaceAfter: 22,
      });
    }
    for (const sl of wrapText(ch.subtitle, 66)) {
      flowLines.push({
        text: sl,
        font: 'F3',
        size: 12,
        spaceAfter: 20,
      });
    }

    for (const para of ch.paragraphs) {
      const wrapped = wrapText(para, 76);
      wrapped.forEach((line, idx) => {
        flowLines.push({
          text: line,
          font: 'F1',
          size: 11.5,
          spaceAfter: idx === wrapped.length - 1 ? 20 : 15,
        });
      });
    }

    flowLines.push({
      text: `Diagram Reference: ${ch.diagramCaption}`,
      font: 'F3',
      size: 10.5,
      spaceAfter: 14,
      indent: 12,
    });
    flowLines.push({
      text: `FEN: ${ch.fen}`,
      font: 'F1',
      size: 9.5,
      spaceAfter: 18,
      indent: 12,
    });

    for (const cl of wrapText(ch.coachTakeaway, 72)) {
      flowLines.push({
        text: cl,
        font: 'F2',
        size: 10.5,
        spaceAfter: 15,
        indent: 12,
      });
    }

    flowLines.push({
      text: '------------------------------------------------------------------',
      font: 'F1',
      size: 10,
      spaceAfter: 28,
    });
  }

  let currentPageCmds: string[] = [];
  let y = marginTop;
  let pageNum = 2;

  const flushPage = () => {
    currentPageCmds.push(
      'BT',
      '/F1 9.5 Tf',
      '0.45 0.48 0.52 rg',
      `1 0 0 1 ${marginLeft} 36 Tm (${sanitizePdfText(book.title)}  --  Page ${pageNum}) Tj`,
      'ET'
    );
    pagesContent.push(currentPageCmds.join('\n'));
    currentPageCmds = [];
    y = marginTop;
    pageNum += 1;
  };

  for (const item of flowLines) {
    if (y < marginBottom) {
      flushPage();
    }
    const x = marginLeft + (item.indent ?? 0);
    currentPageCmds.push(
      'BT',
      `/${item.font} ${item.size} Tf`,
      '0.12 0.14 0.18 rg',
      `1 0 0 1 ${x} ${y} Tm (${sanitizePdfText(item.text)}) Tj`,
      'ET'
    );
    y -= item.spaceAfter;
  }
  if (currentPageCmds.length > 0) {
    flushPage();
  }

  // Assemble PDF Objects
  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: F1 Times-Roman, 4: F2 Times-Bold, 5: F3 Times-Italic
  const pageObjIds: number[] = [];
  let nextId = 6;

  const pageEntries: Array<{ pageId: number; contentId: number; stream: string }> = [];
  for (const stream of pagesContent) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageObjIds.push(pageId);
    pageEntries.push({ pageId, contentId, stream });
  }

  objects[1] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>\nendobj\n`;
  objects[3] = `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>\nendobj\n`;
  objects[4] = `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>\nendobj\n`;
  objects[5] = `5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic >>\nendobj\n`;

  for (const entry of pageEntries) {
    objects[entry.pageId] =
      `${entry.pageId} 0 obj\n` +
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> ` +
      `/Contents ${entry.contentId} 0 R >>\nendobj\n`;
    objects[entry.contentId] =
      `${entry.contentId} 0 obj\n<< /Length ${entry.stream.length} >>\nstream\n${entry.stream}\nendstream\nendobj\n`;
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 1; i < nextId; i++) {
    offsets[i] = pdf.length;
    pdf += objects[i];
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${nextId}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < nextId; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${nextId} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const blob = new Blob([pdf], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = book.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  link.href = url;
  link.download = `${slug}-love-chess-study.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
