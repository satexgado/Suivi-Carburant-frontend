const UNITS = ['o', 'Ko', 'Mo', 'Go'];

/** e.g. formatBytes(547) === '547 o', formatBytes(2_202_009) === '2,1 Mo'. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} ${UNITS[0]}`;
  }

  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < UNITS.length - 1) {
    value /= 1024;
    unitIndex++;
  }

  const formatted = (unitIndex === 1 ? Math.round(value) : Math.round(value * 10) / 10).toString().replace('.', ',');
  return `${formatted} ${UNITS[unitIndex]}`;
}
