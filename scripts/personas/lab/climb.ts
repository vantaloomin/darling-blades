// climb.ts: experiment runner. node/tsx climb.ts <spec.json> <out.json>
// spec: {persona, field:[...], pool:'2.0', seed, start:{greedySeed}|{deck}, brain, seeds, iterations, race:boolean}
import * as C0 from '../craft'; const C: any = C0;
import * as L0 from '../lever'; const L: any = L0;
import { personaTemplate } from '../templates';
import { cardRoles } from '../score';
import { CARD_DB } from '../../../src/data/catalog';
export const poolFor = (id: string): any[] => C.cardsForPool('dev').filter((c: any) => id !== '2.0' || c.set !== 'pearls-and-plunder');
/** Give a hand-built list roles: exact quotas when possible, by augmenting-path matching. */
export function assignRoles(deck: string[], template: any): { cardId: string; role: string }[] {
  const slots: string[] = Object.entries(template.quotas).filter(([r]) => r !== 'lands').flatMap(([r, n]) => Array(n as number).fill(r));
  const owner = slots.map(() => -1); const at = deck.map(() => -1);
  const tryPut = (i: number, vis: Set<number>): boolean => { const roles = cardRoles(CARD_DB[deck[i]]);
    for (let s = 0; s < slots.length; s++) { if (vis.has(s) || !roles.includes(slots[s])) continue; vis.add(s); if (owner[s] < 0 || tryPut(owner[s], vis)) { owner[s] = i; at[i] = s; return true; } } return false; };
  for (let i = 0; i < deck.length; i++) tryPut(i, new Set());
  return deck.map((cardId, i) => ({ cardId, role: at[i] >= 0 ? slots[at[i]] : cardRoles(CARD_DB[cardId])[0] ?? 'threats' }));
}
export function climb(spec: any, log = console.log) {
  const t0 = Date.now(); const template = personaTemplate(spec.persona); const pool = poolFor(spec.pool);
  let initial: any;
  if (spec.start.deck) { const g = C.buildGreedyDeck(template, pool, 13003); const deck = [...spec.start.deck];
    initial = { ...g, deck, landReserve: spec.start.reserve ?? g.landReserve, selectedColors: spec.start.colors ?? g.selectedColors, assigned: assignRoles(deck, template), quotaShortfalls: [] }; }
  else initial = C.buildGreedyDeck(template, pool, spec.start.greedySeed);
  const mo = { field: 'personas', seeds: spec.seeds, seed: spec.seed, personaId: template.id, landReserve: initial.landReserve, fieldComposition: spec.field, workers: 4 };
  const lever: any = { ...(spec.race === false ? {} : { race: L.racePlan({ batch: Math.max(10, Math.round(spec.seeds / 5)), alpha: 0.01 }, spec.seeds) }), seeds: spec.seeds,
    games: (deck: string[], req: any) => C.measureGamesAgainstField(deck, mo, spec.field, { ...req, difficulty: spec.brain }), record: (o: any) => C.recordFromOutcomes(mo, spec.field, o) };
  const opt: any = { initial, pool, template, iterations: spec.iterations, seed: spec.climbSeed ?? spec.seed, lever };
  const st = C.createHillClimbState(opt); log(`start ${(st.initialMeasurement.score * 100).toFixed(1)} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  const step = spec.brain === 'hard' ? 2 : 10;
  for (let i = step; i < spec.iterations + step; i += step) { C.advanceHillClimb(st, opt, Math.min(i, spec.iterations)); log(`it ${Math.min(i, spec.iterations)} score ${(st.retainedMeasurement.score * 100).toFixed(1)} accepted ${st.acceptedSwaps.length} (${((Date.now() - t0) / 1000).toFixed(0)}s)`); }
  return { deck: st.retained.deck, reserve: st.retained.landReserve, score: st.retainedMeasurement.score, accepted: st.acceptedSwaps.length, seconds: (Date.now() - t0) / 1000, stats: C.getMeasureCacheStats() };
}
/** Hard, fresh seeds, several decks on the same games. */
export function judge(decks: Record<string, { deck: string[]; reserve: string[] }>, persona: string, field: any[], seeds: number, seed: number, log = console.log) {
  const out: any = {};
  for (const [name, d] of Object.entries(decks)) { const t0 = Date.now(); const mo = { field: 'personas', seeds, seed, personaId: persona, landReserve: d.reserve, fieldComposition: field, workers: 4 };
    const o = C.measureGamesAgainstField(d.deck, mo, field, { difficulty: 'hard', from: 0, to: seeds }); const r = C.recordFromOutcomes(mo, field, o);
    const part = (f: (x: any) => boolean) => { const m = r.matchups.filter(f); return m.length ? m.reduce((s: number, x: any) => s + x.rowWins, 0) / m.reduce((s: number, x: any) => s + x.rowWins + x.colWins, 0) : null; };
    out[name] = { score: r.score, prefabs: part((x) => !x.referenceId.startsWith('persona-')), tuned: part((x) => x.referenceId.startsWith('persona-')), seconds: (Date.now() - t0) / 1000 };
    log(`JUDGE ${persona} ${name} ${(r.score * 100).toFixed(1)} prefabs ${(out[name].prefabs * 100).toFixed(1)} tuned ${((out[name].tuned ?? 0) * 100).toFixed(1)} (${out[name].seconds.toFixed(0)}s)`); }
  return out;
}
