/** Triggers a browser download for a blob returned by an HTTP response — the first
 * backend-file-download pattern in this app (the only prior one was the Analytics
 * module's client-side canvas→PNG export). Centralized here since both the Import/Export
 * template download and the data exports need it. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
