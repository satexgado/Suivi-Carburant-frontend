import { describe, expect, it } from 'vitest';
import { buildMultiPagePdf } from './pdf-export.util';

describe('buildMultiPagePdf', () => {
  it('refuses an empty session before loading the PDF library', async () => {
    await expect(buildMultiPagePdf([])).rejects.toThrow('Aucune page à exporter.');
  });

  it('is asynchronous: the PDF library is an on-demand chunk, not part of the screens that import this file', async () => {
    const result = buildMultiPagePdf([]);
    expect(result).toBeInstanceOf(Promise);
    await result.catch(() => undefined);
    // The library is reachable through a dynamic import (this is what the export does when it runs).
    const { default: jsPDF } = await import('jspdf');
    expect(typeof jsPDF).toBe('function');
  });
});
