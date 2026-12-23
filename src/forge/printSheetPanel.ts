/**
 * The Print Sheet dialog: pick what to print (a deck code or Your Set), the
 * paper and the layout, have the scene draw each face once, preview the pages, and hand them
 * to the browser's own print window. What goes where is printSheet.ts; the
 * faces are drawn by scene.ts (capturePrintFaces).
 *
 * The pages are built twice from the same faces: small in the dialog's
 * preview, and at true size in #print-root, which is all a print shows
 * (style.css, @media print). Nothing is uploaded and nothing is stored: the
 * faces are object URLs that are let go when the sheet is replaced.
 *
 * Browser-side (the DOM); no Phaser.
 */
import type { CardDef } from '../engine/types';
import { appearanceVariant, toCardDef } from './logic';
import {
  LAYOUTS,
  LAYOUT_IDS,
  MAX_SET_COPIES,
  PAPERS,
  PAPER_IDS,
  PRINT_CARD_MM,
  defaultPaper,
  linesFromDeckCode,
  linesFromSet,
  paginate,
  sheetGeometry,
  type LayoutId,
  type PaperId,
  type PrintLine,
  type PrintLinesResult,
} from './printSheet';
import type { CardImage, PrintFace } from './scene';
import { stateFromEntry, type ForgeSet } from './setModel';

export const PRINT_SHEET_COPY = {
  notReady: 'The Forge is still loading. Try again in a moment.',
  failed: 'Couldn\'t draw the sheet. Try again.',
} as const;

export interface PrintSheetOptions {
  /** The game cards a deck code may name. */
  gameCards: readonly CardDef[];
  forgeSet(): ForgeSet;
  /** Draw the faces (the scene's capturePrintFaces); null while the card scene is not up. */
  drawFaces(faces: readonly PrintFace[], onFace: (done: number) => void): Promise<CardImage[]> | null;
}

export interface PrintSheet {
  pages: number;
  faces: number;
  paper: PaperId;
  layout: LayoutId;
}

export interface PrintSheetPanel {
  /** Build the sheet for `lines` without opening the dialog (the ?qa=1 probe). */
  make(lines: PrintLinesResult, paper: PaperId, layout: LayoutId): Promise<PrintSheet | null>;
  clear(): void;
}

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Forge control is missing: #${id}`);
  return found as T;
}

const cardCount = (n: number): string => `${n} ${n === 1 ? 'card' : 'cards'}`;
const pageCount = (n: number): string => `${n} ${n === 1 ? 'page' : 'pages'}`;

/** Where a cut line ends are marked: short ticks in the paper's border, in line with every card edge. */
function cutMarks(page: HTMLElement, layout: LayoutId): void {
  for (let column = 0; column <= LAYOUTS[layout].columns; column += 1) {
    for (const edge of ['top', 'bottom'] as const) {
      const mark = document.createElement('span');
      mark.className = `print-mark print-mark-${edge}`;
      mark.style.setProperty('--at', String(column * PRINT_CARD_MM.w));
      page.append(mark);
    }
  }
  for (let row = 0; row <= LAYOUTS[layout].rows; row += 1) {
    for (const edge of ['left', 'right'] as const) {
      const mark = document.createElement('span');
      mark.className = `print-mark print-mark-${edge}`;
      mark.style.setProperty('--at', String(row * PRINT_CARD_MM.h));
      page.append(mark);
    }
  }
}

function buildPages(host: HTMLElement, pages: readonly string[][], urls: ReadonlyMap<string, string>, paper: PaperId, layout: LayoutId): void {
  const geometry = sheetGeometry(paper, layout);
  host.replaceChildren(...pages.map((keys, index) => {
    const page = document.createElement('div');
    page.className = 'print-page';
    page.dataset.page = String(index + 1);
    page.style.setProperty('--paper-w', String(geometry.pageW));
    page.style.setProperty('--paper-h', String(geometry.pageH));
    page.style.setProperty('--margin-x', String(geometry.marginX));
    page.style.setProperty('--margin-y', String(geometry.marginY));
    const grid = document.createElement('div');
    grid.className = 'print-grid';
    for (const key of keys) {
      const face = document.createElement('img');
      face.className = 'print-face';
      face.alt = '';
      face.decoding = 'sync';
      face.src = urls.get(key) ?? '';
      grid.append(face);
    }
    page.append(grid);
    cutMarks(page, layout);
    return page;
  }));
}

export function initPrintSheet({ gameCards, forgeSet, drawFaces }: PrintSheetOptions): PrintSheetPanel {
  const dialog = element<HTMLDialogElement>('print-dialog');
  const openButton = element<HTMLButtonElement>('print-sheet-open');
  const sourceInputs = [...document.querySelectorAll<HTMLInputElement>('input[name="print-source"]')];
  const setCount = element<HTMLSpanElement>('print-set-count');
  const codeField = element<HTMLLabelElement>('print-code-field');
  const code = element<HTMLTextAreaElement>('print-code');
  const copiesField = element<HTMLLabelElement>('print-copies-field');
  const copies = element<HTMLInputElement>('print-copies');
  const paperSelect = element<HTMLSelectElement>('print-paper');
  const layoutInputs = [...document.querySelectorAll<HTMLInputElement>('input[name="print-layout"]')];
  const makeButton = element<HTMLButtonElement>('print-make');
  const printButton = element<HTMLButtonElement>('print-go');
  const message = element<HTMLParagraphElement>('print-message');
  const preview = element<HTMLDivElement>('print-preview');
  const root = element<HTMLDivElement>('print-root');
  const pageRule = document.createElement('style');
  document.head.append(pageRule);

  const gameCardById = new Map(gameCards.map((card) => [card.id, card]));
  const gameCardIds = [...gameCardById.keys()];
  let faceUrls: string[] = [];
  /** The drawn faces of the sheet on show: its lines, and each line's face. Laid out again when the paper or layout changes. */
  let drawnSheet: { lines: PrintLine[]; urls: Map<string, string> } | null = null;
  let sheet: PrintSheet | null = null;
  let busy = false;

  paperSelect.replaceChildren(...PAPER_IDS.map((id) => new Option(PAPERS[id].label, id)));
  paperSelect.value = defaultPaper(navigator.language);
  copies.max = String(MAX_SET_COPIES);

  const source = (): 'deck' | 'set' => (sourceInputs.find((input) => input.checked)?.value === 'set' ? 'set' : 'deck');
  const paper = (): PaperId => (paperSelect.value === 'letter' ? 'letter' : 'a4');
  const layout = (): LayoutId => LAYOUT_IDS.find((id) => layoutInputs.some((input) => input.checked && input.value === id)) ?? '3x3';

  function say(text: string, problem = false): void {
    message.textContent = text;
    message.classList.toggle('problem', problem);
  }

  function clear(): void {
    preview.replaceChildren();
    root.replaceChildren();
    for (const url of faceUrls) URL.revokeObjectURL(url);
    faceUrls = [];
    drawnSheet = null;
    sheet = null;
    printButton.disabled = true;
  }

  function renderSource(): void {
    const fromSet = source() === 'set';
    codeField.hidden = fromSet;
    copiesField.hidden = !fromSet;
    setCount.textContent = cardCount(forgeSet().cards.length);
  }

  /** The card and look a line prints, or null when its set card has gone since the lines were made. */
  function faceFor(line: PrintLine): PrintFace | null {
    if (line.face.kind === 'game') {
      const card = gameCardById.get(line.face.cardId);
      return card ? { card, frame: 'white', fullArt: false } : null;
    }
    const { entryId } = line.face;
    const entry = forgeSet().cards.find((candidate) => candidate.card.id === entryId);
    if (!entry) return null;
    const state = stateFromEntry(entry);
    return {
      // As the editor draws it: under the art donor's id, which is what the art resolves by.
      card: toCardDef(state) as CardDef,
      frame: appearanceVariant(state)?.frame ?? 'white',
      fullArt: state.appearance.fullArt,
      ...(entry.art.custom ? { custom: entry.art.custom } : {}),
    };
  }

  /** Put the drawn faces on pages of this paper and layout, in the preview and for print. */
  function layOut(onPaper: PaperId, inLayout: LayoutId): PrintSheet | null {
    if (!drawnSheet) return null;
    const pages = paginate(drawnSheet.lines, inLayout);
    buildPages(preview, pages, drawnSheet.urls, onPaper, inLayout);
    buildPages(root, pages, drawnSheet.urls, onPaper, inLayout);
    const { pageW, pageH } = sheetGeometry(onPaper, inLayout);
    pageRule.textContent = `@page { size: ${pageW}mm ${pageH}mm; margin: 0; }`;
    sheet = { pages: pages.length, faces: pages.reduce((sum, page) => sum + page.length, 0), paper: onPaper, layout: inLayout };
    printButton.disabled = false;
    say(`${cardCount(sheet.faces)} on ${pageCount(sheet.pages)} of ${PAPERS[onPaper].label}${LAYOUTS[inLayout].landscape ? ', sideways' : ''}.`);
    return sheet;
  }

  async function make(lines: PrintLinesResult, onPaper: PaperId, inLayout: LayoutId): Promise<PrintSheet | null> {
    if (busy) return null;
    if (!lines.ok) {
      say(lines.message, true);
      return null;
    }
    const drawn = lines.lines.flatMap((line) => {
      const face = faceFor(line);
      return face ? [{ line, face }] : [];
    });
    busy = true;
    makeButton.disabled = true;
    clear();
    try {
      const total = drawn.length;
      say(`Drawing card 1 of ${total}…`);
      const pending = drawFaces(drawn.map((item) => item.face), (done) => {
        if (done < total) say(`Drawing card ${done + 1} of ${total}…`);
      });
      if (!pending) {
        say(PRINT_SHEET_COPY.notReady, true);
        return null;
      }
      const images = await pending;
      faceUrls = images.map((image) => URL.createObjectURL(image.blob));
      drawnSheet = {
        lines: drawn.map((item) => item.line),
        urls: new Map(drawn.map((item, index) => [item.line.key, faceUrls[index]])),
      };
      return layOut(onPaper, inLayout);
    } catch {
      clear();
      say(PRINT_SHEET_COPY.failed, true);
      return null;
    } finally {
      busy = false;
      makeButton.disabled = false;
    }
  }

  openButton.addEventListener('click', () => {
    renderSource();
    if (!dialog.open) dialog.showModal();
  });
  element<HTMLButtonElement>('print-close').addEventListener('click', () => dialog.close());
  for (const input of sourceInputs) input.addEventListener('change', renderSource);
  // The faces are already drawn, so a change of paper or layout only lays them out again.
  paperSelect.addEventListener('change', () => { layOut(paper(), layout()); });
  for (const input of layoutInputs) input.addEventListener('change', () => { layOut(paper(), layout()); });
  makeButton.addEventListener('click', () => {
    const lines = source() === 'set'
      ? linesFromSet(forgeSet(), Number(copies.value))
      : linesFromDeckCode(code.value, gameCardIds);
    void make(lines, paper(), layout());
  });
  printButton.addEventListener('click', () => {
    if (sheet) window.print();
  });

  return { make, clear };
}
