/**
 * Seleção de questões.
 * - rapida: 10 (ou `count`), proporcional à distribuição do concurso.
 * - completa: exatamente a distribuição do edital (disciplina + bloco), na ordem do edital.
 *   Se faltar questão de uma disciplina, a prova fica menor; não se completa com outra.
 * - materia: só as disciplinas pedidas (padrão 20).
 * - personalizado: disciplinas e quantidade escolhidas (padrão 10).
 * - revisao: lista de revisão + erradas (ou `source`).
 * Recomendadas pesam mais (x1,5) em rapida/personalizado; completa não é distorcida.
 * Dentro da disciplina: inéditas, depois erradas, depois as já acertadas.
 */
import type { Contest, Question, SessionConfig } from './types';
import { isScorable } from './scoring';
import { shuffle, type Rng } from './util';

export const RAPIDA_COUNT = 10;
export const RECOMMENDED_BOOST = 1.5;

export interface SelectionInput {
  config: SessionConfig;
  contest: Contest | undefined;
  questions: readonly Question[];
  recommendedSubjectIds: readonly string[];
  weakTopicKeys: ReadonlySet<string>;
  seenIds: ReadonlySet<string>;
  wrongIds: readonly string[];
  reviewIds: readonly string[];
  favoriteIds: readonly string[];
  rng: Rng;
}

export const topicKey = (subjectId: string, topic: string): string => `${subjectId}\u0000${topic}`;

/** Maiores restos, respeitando a disponibilidade e redistribuindo a sobra. */
export function allocate(total: number, weights: Map<string, number>, available: Map<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  for (const k of weights.keys()) out.set(k, 0);
  let left = Math.min(total, [...weights.keys()].reduce((n, k) => n + (available.get(k) ?? 0), 0));
  while (left > 0) {
    const open = [...weights.keys()].filter((k) => (out.get(k) ?? 0) < (available.get(k) ?? 0));
    if (open.length === 0) break;
    const positive = open.some((k) => (weights.get(k) ?? 0) > 0);
    const w = (k: string) => (positive ? Math.max(0, weights.get(k) ?? 0) : 1);
    const sum = open.reduce((n, k) => n + w(k), 0);
    const round = left;
    const shares = open.map((k) => ({ k, exact: (round * w(k)) / sum }));
    for (const s of shares) {
      const room = (available.get(s.k) ?? 0) - (out.get(s.k) ?? 0);
      const take = Math.min(room, Math.floor(s.exact), left);
      out.set(s.k, (out.get(s.k) ?? 0) + take);
      left -= take;
    }
    shares.sort((a, b) => (b.exact % 1) - (a.exact % 1) || b.exact - a.exact);
    for (const s of shares) {
      if (left === 0) break;
      if (w(s.k) > 0 && (out.get(s.k) ?? 0) < (available.get(s.k) ?? 0)) {
        out.set(s.k, (out.get(s.k) ?? 0) + 1);
        left--;
      }
    }
  }
  return out;
}

function prioritize(list: readonly Question[], input: SelectionInput, wrong: ReadonlySet<string>): Question[] {
  const rank = (q: Question) => {
    const tier = !input.seenIds.has(q.id) ? 0 : wrong.has(q.id) ? 1 : 2;
    return tier * 2 + (input.weakTopicKeys.has(topicKey(q.subjectId, q.topic)) ? 0 : 1);
  };
  return shuffle(list, input.rng).sort((a, b) => rank(a) - rank(b));
}

export function selectQuestions(input: SelectionInput): string[] {
  const { config, contest, rng } = input;
  const seen = new Set<string>();
  const explicit = config.mode === 'revisao' && config.questionIds ? config.questionIds : null;
  let pool = input.questions.filter((q) => {
    if (!isScorable(q) || seen.has(q.id)) return false;
    seen.add(q.id);
    // lista explícita de revisão pode misturar concursos
    return explicit || !config.contestId || q.contestId === config.contestId;
  });
  if (config.subjectIds && config.subjectIds.length > 0) {
    const wanted = new Set(config.subjectIds);
    pool = pool.filter((q) => wanted.has(q.subjectId));
  }
  const wrong = new Set(input.wrongIds);
  const requested =
    typeof config.count === 'number' && Number.isFinite(config.count) && config.count >= 1
      ? Math.floor(config.count)
      : undefined;

  if (config.mode === 'revisao') {
    if (explicit) {
      const found = new Map(pool.map((q) => [q.id, q]));
      const ids = [...new Set(explicit)].filter((id) => found.has(id));
      return ids.slice(0, requested ?? ids.length);
    }
    const source = config.source ?? 'todas';
    const ids = new Set(
      source === 'erradas' ? input.wrongIds
        : source === 'revisao' ? input.reviewIds
        : source === 'favoritas' ? input.favoriteIds
        : [...input.reviewIds, ...input.wrongIds],
    );
    const picked = shuffle(pool.filter((q) => ids.has(q.id)), rng);
    return picked.slice(0, requested ?? picked.length).map((q) => q.id);
  }

  const bySubject = new Map<string, Question[]>();
  for (const q of pool) {
    const list = bySubject.get(q.subjectId);
    if (list) list.push(q);
    else bySubject.set(q.subjectId, [q]);
  }

  if (config.mode === 'completa' && contest && contest.distribution.length > 0) {
    const used = new Set<string>();
    const picked: Question[] = [];
    const entries = contest.distribution.filter(
      (d) => !config.subjectIds?.length || config.subjectIds.includes(d.subjectId),
    );
    const chosen = entries.map(() => [] as Question[]);
    // 1ª passada respeita o bloco; 2ª completa com a mesma disciplina de outro bloco.
    for (const sameBlock of [true, false]) {
      entries.forEach((d, i) => {
        const list = chosen[i] as Question[];
        const candidates = (bySubject.get(d.subjectId) ?? []).filter(
          (q) => !used.has(q.id) && (!sameBlock || q.block === d.block),
        );
        for (const q of prioritize(candidates, input, wrong).slice(0, Math.max(0, d.count - list.length))) {
          used.add(q.id);
          list.push(q);
        }
      });
    }
    for (const list of chosen) picked.push(...list);
    return picked.map((q) => q.id);
  }

  const total =
    requested ??
    (config.mode === 'rapida' ? RAPIDA_COUNT
      : config.mode === 'materia' ? 20
      : config.mode === 'completa' ? contest?.totalQuestions || pool.length
      : RAPIDA_COUNT);

  const boost = config.mode === 'rapida' || config.mode === 'personalizado';
  const recommended = new Set(input.recommendedSubjectIds);
  const weights = new Map<string, number>();
  const order = [...new Set([...(contest?.distribution.map((d) => d.subjectId) ?? []), ...bySubject.keys()])];
  for (const id of order) {
    if (!bySubject.has(id)) continue;
    const fromEdital = contest?.distribution.filter((d) => d.subjectId === id).reduce((n, d) => n + d.count, 0) ?? 0;
    const base = contest && contest.distribution.length > 0 ? fromEdital : 1;
    // disciplina escolhida pelo usuário mas fora do edital ainda recebe peso mínimo
    const w = base > 0 ? base : config.subjectIds?.includes(id) ? 1 : 0;
    weights.set(id, w * (boost && recommended.has(id) ? RECOMMENDED_BOOST : 1));
  }
  const available = new Map([...bySubject].map(([k, v]) => [k, v.length]));
  const share = allocate(total, weights, available);
  const picked: Question[] = [];
  for (const [id, n] of share) picked.push(...prioritize(bySubject.get(id) ?? [], input, wrong).slice(0, n));
  return picked.map((q) => q.id);
}
