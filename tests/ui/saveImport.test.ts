import { describe, expect, it, vi } from 'vitest';
import { encode } from '../../src/meta/SaveCode';
import { embedSaveCode } from '../../src/meta/SaveImage';
import { freshSave } from '../../src/meta/SaveManager';
import { createSaveImport } from '../../src/ui/saveImport';

const code = (gold: number) => encode({ ...freshSave(1_700_000_000_000), gold });
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const card = (text: string) => ({ bytes: embedSaveCode(png, text) });

function dialog() {
  let value = code(101);
  const input = { getValue: () => value, setValue: (text: string) => { value = text; } };
  const render = vi.fn();
  type Choice = { bytes: Uint8Array } | null;
  const choices: ((file: Choice) => void)[] = [];
  const session = createSaveImport(input, () => new Promise<Choice>(resolve => choices.push(resolve)), render);
  session.preview();
  expect(session.candidate?.gold).toBe(101);
  return { input, render, choices, session };
}

describe('Profile save replacement', () => {
  it.each([['ordinary image', { bytes: png }], ['corrupt code', card('DBS1-broken')]] as const)(
    'retires the prior preview while choosing and after an invalid card (%s)', async (_, file) => {
      const { session, choices, render } = dialog();
      const pending = session.choose();
      expect(session.candidate).toBeNull();
      expect(render).toHaveBeenLastCalledWith(null);
      choices[0](file);
      await pending;
      expect(render).toHaveBeenLastCalledWith(null, expect.any(String));
      expect(session.candidate).toBeNull();
      session.preview();
      expect(session.candidate).toBeNull();
    },
  );

  it('keeps pasted text on cancel and requires a new preview to replace', async () => {
    const { session, choices } = dialog();
    const pending = session.choose();
    choices[0](null);
    await pending;
    expect(session.candidate).toBeNull();
    session.preview();
    expect(session.candidate?.gold).toBe(101);
  });

  it('previews and accepts only the latest choice when files finish out of order', async () => {
    const { session, choices, render } = dialog();
    const first = session.choose();
    const second = session.choose();
    choices[1](card(code(202)));
    await second;
    choices[0](card(code(303)));
    await first;
    expect(render).toHaveBeenLastCalledWith(expect.objectContaining({ gold: 202 }));
    expect(session.candidate?.gold).toBe(202);
  });

  it.each(['edit', 'close'] as const)('ignores a late card after %s', async action => {
    const { session, input, choices, render } = dialog();
    const pending = session.choose();
    input.setValue('unfinished');
    session[action]();
    render.mockClear();
    choices[0](card(code(202)));
    await pending;
    expect(render).not.toHaveBeenCalled();
    expect(input.getValue()).toBe('unfinished');
    expect(session.candidate).toBeNull();
  });
});
