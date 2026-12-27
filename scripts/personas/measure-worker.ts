import { MessageChannel, Worker, parentPort, receiveMessageOnPort, type MessagePort } from 'node:worker_threads';
import { buildAI } from '../../src/ai/personality';
import { CARD_DB } from '../../src/data/catalog';
import { playOut } from '../balance-matrix';
import { playTracedGame, type GameTrace } from './replay';

export interface MeasureGameJob {
  resultIndex: number;
  matchupIndex: number;
  gameIndex: number;
  gameSeed: number;
  rowIsP0: boolean;
  rowDeck: readonly string[];
  colDeck: readonly string[];
  /** Ten-land reserves, same row/column order as the decks. */
  rowReserve: readonly string[];
  colReserve: readonly string[];
  /**
   * The brain on both seats. Absent means Hard, the sweep's measurement; the
   * Medium screen (`--screen medium`) sets 'medium'.
   */
  difficulty?: 'hard' | 'medium';
  /** Record the game (`runTracedGames` only). */
  traced?: true;
  /** Traced games only: a game known to be the same before decision `from` (see replay.ts). */
  prefix?: { actions: string; from: number };
}

interface WorkerBatchMessage {
  type: 'batch';
  jobs: readonly MeasureGameJob[];
  resultBuffer: SharedArrayBuffer;
  controlBuffer: SharedArrayBuffer;
}

interface TraceMessage {
  resultIndex: number;
  trace: GameTrace;
}

/**
 * The shared control words. NEXT is the queue: every worker holds the whole
 * job list and claims one game at a time, so no core waits while another works
 * through the long matchups. (Splitting the list into equal contiguous blocks
 * left a quarter of a 4-core runner idle on attrition and half of it on
 * stompy, because one matchup's games can cost ten times another's.)
 */
const DONE = 0;
const FAILED = 1;
const NEXT = 2;
const CONTROL_WORDS = 3;

const DRAW_RESULT = 2;

function resultCode(winner: 0 | 1 | 'draw'): number {
  return winner === 'draw' ? DRAW_RESULT : winner;
}

/**
 * Play one measurement game and return its result code (0 or 1 for the seat
 * that won, 2 for a draw). The worker threads run exactly this, and so does a
 * one-worker measurement in the main thread, so worker count never enters a
 * result.
 */
export function playMeasureGame(job: MeasureGameJob): number {
  const difficulty = job.difficulty ?? 'hard';
  const row = buildAI(difficulty, CARD_DB, job.gameSeed * 7 + 1);
  const col = buildAI(difficulty, CARD_DB, job.gameSeed * 13 + 5);
  // Warchest, explicitly. playOut falls back to the CLASSIC constructor when
  // format and landReserves are both omitted, which is how this harness
  // measured a retired format until 2026-08-25 - so both are always passed.
  const winner = playOut(
    job.gameSeed,
    job.rowIsP0 ? row : col,
    job.rowIsP0 ? col : row,
    job.rowIsP0
      ? [[...job.rowDeck], [...job.colDeck]]
      : [[...job.colDeck], [...job.rowDeck]],
    'warchest',
    job.rowIsP0
      ? [[...job.rowReserve], [...job.colReserve]]
      : [[...job.colReserve], [...job.rowReserve]],
  );
  return resultCode(winner);
}

function runBatch(message: WorkerBatchMessage, traces: MessagePort | undefined): void {
  const results = new Int32Array(message.resultBuffer);
  const control = new Int32Array(message.controlBuffer);
  for (;;) {
    const claimed = Atomics.add(control, NEXT, 1);
    if (claimed >= message.jobs.length) return;
    const job = message.jobs[claimed];
    try {
      if (job.traced) {
        const trace = playTracedGame(job, job.prefix);
        // Posted before the game counts as done, so the main thread finds
        // every trace waiting once the last game has finished.
        traces?.postMessage({ resultIndex: job.resultIndex, trace } satisfies TraceMessage);
        results[job.resultIndex] = trace.code;
      } else {
        results[job.resultIndex] = playMeasureGame(job);
      }
    } catch (error) {
      // The only place the cause and the game are both known.
      console.error(`Game with seed ${job.gameSeed} failed:`, error);
      // The main thread cannot receive an ordinary message while it is
      // synchronously waiting on the shared counter. Preserve the failure in
      // shared state so it can fail the measurement instead of hanging.
      Atomics.store(control, FAILED, 1);
      results[job.resultIndex] = -1;
    }
    Atomics.add(control, DONE, 1);
    Atomics.notify(control, DONE);
  }
}

if (parentPort) {
  let traces: MessagePort | undefined;
  parentPort.on('message', (message: WorkerBatchMessage | { type: 'traces'; port: MessagePort }) => {
    if (message.type === 'traces') traces = message.port;
    else if (message.type === 'batch') runBatch(message, traces);
  });
}

interface WorkerSlot {
  worker: Worker;
  /** The main thread's end of the worker's trace channel, read synchronously. */
  traces: MessagePort;
  activeControl?: SharedArrayBuffer;
}

const workerSlots: WorkerSlot[] = [];

function ensureWorkers(count: number): WorkerSlot[] {
  while (workerSlots.length < count) {
    const workerOptions = {
      type: 'module' as const,
    } as ConstructorParameters<typeof Worker>[1];
    const channel = new MessageChannel();
    const slot: WorkerSlot = {
      worker: new Worker(new URL('./measure-worker-bootstrap.mjs', import.meta.url), workerOptions),
      traces: channel.port1,
    };
    slot.worker.postMessage({ type: 'traces', port: channel.port2 }, [channel.port2]);
    slot.traces.unref();
    slot.worker.unref();
    slot.worker.on('error', () => {
      if (slot.activeControl) {
        const control = new Int32Array(slot.activeControl);
        Atomics.store(control, FAILED, 1);
        Atomics.notify(control, DONE);
      }
    });
    workerSlots.push(slot);
  }
  return workerSlots.slice(0, count);
}

/** Play every job across the workers and return the result codes, by `resultIndex`. */
export function runParallelGames(jobs: readonly MeasureGameJob[], workerCount: number): number[] {
  if (jobs.length === 0) return [];
  return runOnWorkers(jobs, ensureWorkers(Math.min(workerCount, jobs.length)));
}

/** `runParallelGames` with every game recorded; `workerCount` 1 plays them on this thread. */
export function runTracedGames(jobs: readonly MeasureGameJob[], workerCount: number): GameTrace[] {
  if (workerCount === 1) return jobs.map((job) => playTracedGame(job, job.prefix));
  if (jobs.length === 0) return [];
  const slots = ensureWorkers(Math.min(workerCount, jobs.length));
  runOnWorkers(jobs.map((job) => ({ ...job, traced: true })), slots);
  const traces = new Array<GameTrace>(jobs.length);
  for (const slot of slots) {
    for (let next = receiveMessageOnPort(slot.traces); next; next = receiveMessageOnPort(slot.traces)) {
      const { resultIndex, trace } = next.message as TraceMessage;
      traces[resultIndex] = trace;
    }
  }
  if (jobs.some((job) => traces[job.resultIndex] === undefined)) {
    throw new Error('A persona measurement worker finished a game without its trace');
  }
  return traces;
}

function runOnWorkers(jobs: readonly MeasureGameJob[], slots: readonly WorkerSlot[]): number[] {
  const resultBuffer = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT * jobs.length);
  const controlBuffer = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT * CONTROL_WORDS);
  const control = new Int32Array(controlBuffer);
  const results = new Int32Array(resultBuffer);

  for (const slot of slots) {
    slot.activeControl = controlBuffer;
    slot.worker.postMessage({ type: 'batch', jobs, resultBuffer, controlBuffer } satisfies WorkerBatchMessage);
  }

  while (Atomics.load(control, DONE) < jobs.length) {
    if (Atomics.load(control, FAILED) !== 0) {
      throw new Error('A persona measurement worker failed while simulating a game');
    }
    const completed = Atomics.load(control, DONE);
    Atomics.wait(control, DONE, completed, 1_000);
  }
  for (const slot of slots) slot.activeControl = undefined;
  if (Atomics.load(control, FAILED) !== 0 || [...results].some((result) => result < 0)) {
    throw new Error('A persona measurement worker failed while simulating a game');
  }
  return [...results];
}
