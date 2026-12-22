export type SaveOutcome = 'shared' | 'downloaded' | 'cancelled';

/**
 * Hands a file to the user. On iPhone this opens the system share sheet (存储到「文件」,
 * AirDrop, WhatsApp to yourself...). Where sharing files is not supported, it downloads.
 *
 * Call it straight from a tap handler, with the file already built: iOS only allows
 * the share sheet during the user's gesture, so there must be no await before it.
 */
export async function saveFile(file: File): Promise<SaveOutcome> {
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      throw error;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
  return 'downloaded';
}
