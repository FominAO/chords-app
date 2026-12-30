export function safeFileStem(value: string): string {
  const withoutControls = [...value]
    .map((character) => (character.charCodeAt(0) < 32 ? ' ' : character))
    .join('');
  const cleaned = withoutControls
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');
  return cleaned.slice(0, 80) || 'song';
}

export function songExportFileName(title: string): string {
  return `chords-song-${safeFileStem(title)}.json`;
}

export function libraryExportFileName(date = new Date()): string {
  return `chords-library-${date.toISOString().slice(0, 10)}.json`;
}

export function downloadJsonFile(filename: string, value: unknown): void {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  const blob = new Blob([text], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
