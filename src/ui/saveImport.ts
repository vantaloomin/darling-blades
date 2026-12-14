import { decode, type SaveCodePreview } from '../meta/SaveCode';
import { readSaveCode } from '../meta/SaveImage';
import type { SaveData } from '../meta/SaveManager';

/** One import dialog. Only the last successfully previewed input can reach confirmation. */
export function createSaveImport(
  input: { getValue(): string; setValue(code: string): void },
  pick: () => Promise<{ bytes: Uint8Array } | null>,
  render: (preview: SaveCodePreview | null, error?: string) => void,
) {
  let candidate: SaveData | null = null;
  let revision = 0;

  const invalidate = (): void => {
    revision++;
    candidate = null;
  };
  const edit = (): void => {
    invalidate();
    render(null);
  };
  const preview = (): void => {
    invalidate();
    const result = decode(input.getValue());
    if (!result.ok) return render(null, result.error.message);
    candidate = result.save;
    render(result.preview);
  };
  const choose = async (): Promise<void> => {
    // A cancelled or unreadable file can both yield null. Leave the text
    // available for another Preview, but retire the old replacement now.
    edit();
    const request = revision;
    const picked = await pick().catch(() => null);
    if (!picked || revision !== request) return;
    const read = readSaveCode(picked.bytes);
    if (!read.ok || !read.code) {
      input.setValue('');
      return render(null, read.message ?? 'That file is not a save card.');
    }
    input.setValue(read.code);
    preview();
  };

  return { edit, preview, choose, close: invalidate, get candidate() { return candidate; } };
}
