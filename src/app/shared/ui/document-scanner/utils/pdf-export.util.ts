import { downloadBlob } from '../../../../core/utils/download-blob.util';

/** One PDF page per canvas, each page sized to that canvas's own pixel dimensions (no A4
 * letterboxing/distortion decisions needed for this prototype). */
export async function buildMultiPagePdf(canvases: HTMLCanvasElement[]): Promise<Blob> {
  if (canvases.length === 0) throw new Error('Aucune page à exporter.');
  // jsPDF (≈ 125 kB compressed) is loaded when a PDF is actually built, not with every screen.
  const { default: jsPDF } = await import('jspdf');
  const first = canvases[0];
  const pdf = new jsPDF({ unit: 'px', format: [first.width, first.height] });

  canvases.forEach((canvas, i) => {
    if (i > 0) pdf.addPage([canvas.width, canvas.height]);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(dataUrl, 'JPEG', 0, 0, canvas.width, canvas.height);
  });

  return pdf.output('blob');
}

export async function downloadSessionPdf(canvases: HTMLCanvasElement[], filename = 'scan.pdf'): Promise<void> {
  downloadBlob(await buildMultiPagePdf(canvases), filename);
}

export function downloadPageAsImage(canvas: HTMLCanvasElement, filename: string): void {
  canvas.toBlob((blob) => {
    if (blob) downloadBlob(blob, filename);
  }, 'image/jpeg', 0.92);
}
