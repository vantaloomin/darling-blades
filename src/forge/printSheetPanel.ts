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
  type SheetGeometry,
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
  /** Millimetres between cards; 0 when they are butted. */
  gap: number;
}

/** How the faces go on paper: what the dialog's Paper, Layout and Space Between Cards say. */
export interface PageChoice {
  paper: PaperId;
  layout: LayoutId;
  spaced: boolean;
}

export interface PrintSheetPanel {
  /** Build the sheet for `lines` without opening the dialog (the ?qa=1 probe). */
  make(lines: PrintLinesResult, page: () => PageChoice): Promise<PrintSheet | null>;
  clear(): void;
}

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Forge control is missing: #${id}`);
  return found as T;
}

const cardCount = (n: number): string => `${n} ${n === 1 ? 'card' : 'cards'}`;
const pageCount = (n: number): string => `${n} ${n === 1 ? 'page' : 'pages'}`;

/**
 * Where the cuts go: short ticks in the paper's border, in line with every
 * card edge. Butted cards share an edge and a tick; spaced cards get one each side of the gap.
 */
function cutMarks(page: HTMLElement, layout: LayoutId, gap: number): void {
  const edges = (count: number, size: number): number[] => {
    const at = new Set<number>();
    for (let index = 0; index < count; index += 1) {
      at.add(index * (size + gap));
      at.add(index * (size + gap) + size);
    }
    return [...at];
  };
  const add = (edge: 'top' | 'bottom' | 'left' | 'right', at: number): void => {
    const mark = document.createElement('span');
    mark.className = `print-mark print-mark-${edge}`;
    mark.style.setProperty('--at', String(at));
    page.append(mark);
  };
  for (const at of edges(LAYOUTS[layout].columns, PRINT_CARD_MM.w)) {
    add('top', at);
    add('bottom', at);
  }
  for (const at of edges(LAYOUTS[layout].rows, PRINT_CARD_MM.h)) {
    add('left', at);
    add('right', at);
  }
}

function buildPages(host: HTMLElement, pages: readonly string[][], urls: ReadonlyMap<string, string>, geometry: SheetGeometry, layout: LayoutId): void {
  host.replaceChildren(...pages.map((keys, index) => {
    const page = document.createElement('div');
    page.className = 'print-page';
    page.dataset.page = String(index + 1);
    page.style.setProperty('--paper-w', String(geometry.pageW));
    page.style.setProperty('--paper-h', String(geometry.pageH));
    page.style.setProperty('--margin-x', String(geometry.marginX));
    page.style.setProperty('--margin-y', String(geometry.marginY));
    page.style.setProperty('--gap', String(geometry.gap));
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
    cutMarks(page, layout, geometry.gap);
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
  const spacedInput = element<HTMLInputElement>('print-spaced');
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

  const pageChoice = (): PageChoice => ({ paper: paper(), layout: layout(), spaced: spacedInput.checked });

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
  function layOut({ paper: onPaper, layout: inLayout, spaced }: PageChoice): PrintSheet | null {
    if (!drawnSheet) return null;
    const pages = paginate(drawnSheet.lines, inLayout);
    const geometry = sheetGeometry(onPaper, inLayout, spaced);
    buildPages(preview, pages, drawnSheet.urls, geometry, inLayout);
    buildPages(root, pages, drawnSheet.urls, geometry, inLayout);
    pageRule.textContent = `@page { size: ${geometry.pageW}mm ${geometry.pageH}mm; margin: 0; }`;
    sheet = { pages: pages.length, faces: pages.reduce((sum, page) => sum + page.length, 0), paper: onPaper, layout: inLayout, gap: geometry.gap };
    printButton.disabled = false;
    const where = `${PAPERS[onPaper].label}${LAYOUTS[inLayout].landscape ? ', sideways' : ''}`;
    // The paper decides how much room there is, so the message says what the cards got.
    const apart = geometry.gap > 0 ? `, ${geometry.gap} mm apart` : '';
    say(`${cardCount(sheet.faces)} on ${pageCount(sheet.pages)} of ${where}${apart}.`);
    return sheet;
  }

  async function make(lines: PrintLinesResult, page: () => PageChoice): Promise<PrintSheet | null> {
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
      // Read now, not when the drawing began: the controls stay live while the faces are drawn.
      return layOut(page());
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
  // The faces are already drawn, so a change of paper, layout or spacing only lays them out again.
  const relay = (): void => { layOut(pageChoice()); };
  for (const control of [paperSelect, spacedInput, ...layoutInputs]) control.addEventListener('change', relay);
  makeButton.addEventListener('click', () => {
    const lines = source() === 'set'
      ? linesFromSet(forgeSet(), Number(copies.value))
      : linesFromDeckCode(code.value, gameCardIds);
    void make(lines, pageChoice);
  });
  printButton.addEventListener('click', () => {
    if (sheet) window.print();
  });

  return { make, clear };
}
