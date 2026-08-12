export function fileIcon(mimeType: string): string {
  if (mimeType.startsWith('image/')) {
    return 'fas fa-file-image';
  }
  if (mimeType === 'application/pdf') {
    return 'fas fa-file-pdf';
  }
  return 'fas fa-file';
}
