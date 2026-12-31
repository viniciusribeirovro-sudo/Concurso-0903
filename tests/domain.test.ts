import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { computeResult, defaultScoringForBoard } from '../src/domain/scoring';
import { allocate, selectQuestions, type SelectionInput } from '../src/domain/selection';
import { computeStreak, computeStats, recommendSubjects, type Attempt } from '../src/domain/stats';
import { formatDuration } from '../src/domain/timer';
import { parseBundle } from '../src/domain/content';
import { importContent } from '../src/domain/importer';
import { emptyState, mergeStates, parseState } from '../src/domain/userState';
import type { Session, SessionConfig } from '../src/domain/types';
import { bundle, config, many, q, seeded } from './fixtures';

const session = (ids: string[], choices: Record<string, 'C' | 'E' | null>, extra: Partial<Session> = {}): Session => ({
  id: 's1', config: config(), questionIds: ids, currentIndex: 0, startedAt: '2026-12-30T10:00:00Z',
  finishedAt: null, elapsedSeconds: 10,
  answers: Object.fromEntries(Object.entries(choices).map(([id, choice]) => [
    id, { questionId: id, choice, correct: choice === null ? null : choice === 'C', seconds: 5, answeredAt: '2026-12-30T10:00:00Z' },
  ])),
  ...extra,
});

test('pontuação: Cebraspe desconta, anulada pontua para todos, líquido pode ser negativo', () => {
  const qs = [q('a'), q('b'), q('c'), q('d', 'port', { status: 'anulada', answer: null }), q('e')];
  const r = computeResult(session(['a', 'b', 'c', 'd', 'e'], { a: 'C', b: 'E', d: 'C', e: 'E' }), new Map(qs.map((x) => [x.id, x])));
  assert.deepEqual(r, { correct: 1, wrong: 2, blank: 1, annulled: 1, total: 5, netScore: 0, percent: 25, seconds: 10 });
});

test('pontuação padrão por banca', () => {
  assert.equal(defaultScoringForBoard('CESPE/Cebraspe').wrong, -1);
  assert.equal(defaultScoringForBoard('FGV').wrong, 0);
  assert.equal(defaultScoringForBoard('Cebraspe', 'multipla_escolha').wrong, 0);
});

test('resultado usa o gabarito atual e tolera questão removida', () => {
  const s = session(['a', 'sumiu'], { a: 'C', sumiu: 'C' });
  const r = computeResult(s, new Map([['a', q('a', 'port', { answer: 'E', status: 'retificada' })]]));
  assert.equal(r.wrong, 1);
  assert.equal(r.correct, 1);
});

const input = (cfg: SessionConfig, extra: Partial<SelectionInput> = {}): SelectionInput => {
  const b = bundle();
  return {
    config: cfg, contest: b.contests[0], questions: b.questions, recommendedSubjectIds: [], weakTopicKeys: new Set(),
    seenIds: new Set(), wrongIds: [], reviewIds: [], favoriteIds: [], rng: seeded(7), ...extra,
  };
};
const bySubject = (ids: string[]) => ({
  port: ids.filter((i) => i.startsWith('port')).length,
  adm: ids.filter((i) => i.startsWith('adm')).length,
  prev: ids.filter((i) => i.startsWith('prev')).length,
});

test('seleção: rápida proporcional com 10; recomendada pesa mais', () => {
  const ids = selectQuestions(input(config()));
  assert.equal(new Set(ids).size, 10);
  assert.deepEqual(bySubject(ids), { port: 3, adm: 2, prev: 5 });
  const boosted = bySubject(selectQuestions(input(config(), { recommendedSubjectIds: ['adm'] })));
  assert.ok(boosted.adm > 2);
});

test('seleção: completa segue o edital e não preenche falta com outra matéria', () => {
  assert.deepEqual(bySubject(selectQuestions(input(config({ mode: 'completa' }), { recommendedSubjectIds: ['adm'] }))), { port: 12, adm: 8, prev: 20 });
  const short = selectQuestions(input(config({ mode: 'completa' }), { questions: [...many('port', 3), ...many('prev', 80)] }));
  assert.deepEqual(bySubject(short), { port: 3, adm: 0, prev: 20 });
});

test('seleção: matéria, anuladas/pendentes fora, inéditas primeiro', () => {
  const questions = [q('port0'), q('port1'), q('port2', 'port', { status: 'anulada', answer: null }), q('port3', 'port', { status: 'pendente' })];
  const ids = selectQuestions(input(config({ mode: 'materia', subjectIds: ['port'], count: 1 }), { questions, seenIds: new Set(['port0']) }));
  assert.deepEqual(ids, ['port1']);
  assert.equal(selectQuestions(input(config({ mode: 'materia', subjectIds: ['port'] }), { questions })).length, 2);
});

test('seleção: revisão por origem e por lista explícita', () => {
  const lists = { wrongIds: ['port1'], reviewIds: ['adm1'], favoriteIds: ['prev1'] };
  const run = (extra: Partial<SessionConfig>) => selectQuestions(input(config({ mode: 'revisao', ...extra }), lists)).sort();
  assert.deepEqual(run({}), ['adm1', 'port1']);
  assert.deepEqual(run({ source: 'favoritas' }), ['prev1']);
  assert.deepEqual(run({ questionIds: ['prev2', 'inexistente', 'prev2'] }), ['prev2']);
});

test('alocação respeita disponibilidade e redistribui', () => {
  const out = allocate(10, new Map([['a', 9], ['b', 1]]), new Map([['a', 2], ['b', 20]]));
  assert.deepEqual([...out], [['a', 2], ['b', 8]]);
  assert.deepEqual([...allocate(5, new Map(), new Map())], []);
});

const attempt = (daysAgo: number, correct = true, subjectId = 'port'): Attempt => ({
  questionId: `x${daysAgo}`, subjectId, topic: 'T', correct, seconds: 10, at: new Date(2026, 11, 30 - daysAgo, 12),
});

test('sequência, semana, mês, assuntos fracos', () => {
  const now = new Date(2026, 11, 30, 18);
  assert.equal(computeStreak([attempt(1), attempt(2)], now), 2);
  assert.equal(computeStreak([attempt(2)], now), 0);
  const s = computeStats([attempt(40), attempt(2, false), attempt(1, false), attempt(0)], bundle().contests[0], now);
  assert.equal(s.streak, 3);
  assert.equal(s.todayCount, 1);
  assert.equal(s.percent, 50);
  assert.equal(s.avgSeconds, 10);
  assert.equal(s.weekly.length, 7);
  assert.equal(s.weekly[6]!.answered, 1);
  assert.equal(s.monthly.length, 6);
  assert.equal(s.monthly[4]!.label, 'Nov');
  assert.equal(s.monthly[5]!.answered, 3);
  assert.equal(s.weakTopics[0]!.percent, 50);
  assert.equal(computeStats([], undefined, now).percent, 0);
});

test('recomendação considera acerto e peso no edital', () => {
  const contest = bundle().contests[0];
  assert.equal(recommendSubjects([], contest)[0], 'prev');
  assert.equal(recommendSubjects([{ subjectId: 'prev', answered: 50, correct: 50, percent: 100 }], contest)[0], 'port');
});

test('tempo formatado', () => {
  assert.equal(formatDuration(309), '05:09');
  assert.equal(formatDuration(3723), '1:02:03');
  assert.equal(formatDuration(NaN), '00:00');
});

test('conteúdo vazio, lixo e o bundle real', () => {
  assert.equal(parseBundle(null).questions.length, 0);
  assert.equal(parseBundle({ questions: 'x' }).contests.length, 0);
  const real = parseBundle(JSON.parse(readFileSync(join(__dirname, '../content/bundle.json'), 'utf8')));
  assert.equal(real.contests.length, 1);
  assert.equal(real.subjects.length, 7);
  assert.equal(real.contests[0]!.scoring.wrong, -1);
});

test('importação valida enunciado, fonte, gabarito, concurso e duplicatas', () => {
  const current = bundle([q('a')]);
  const n = (id: string, extra = {}) => ({ ...q(id), ...extra });
  const r = importContent('\uFEFF' + JSON.stringify({ questions: [
    n('ok'), n('sem', { statement: '  ' }), n('fonte', { sourceUrl: '' }), n('gab', { answer: 'A' }),
    n('conc', { contestId: 'zz' }), n('a'), n('rep', { statement: 'Enunciado ok' }), null,
  ] }), current);
  assert.equal(r.added, 1);
  assert.equal(r.errors.length, 7);
  for (const bad of ['{', '[]', '{"questions":[]}']) assert.equal(importContent(bad, current).added, 0);
  const full = bundle([q('n1', 'novo', { contestId: 'c2' })]);
  full.subjects = [{ id: 'novo', name: 'Nova' }];
  full.contests = [{ ...full.contests[0]!, id: 'c2', subjectIds: ['novo'] }];
  const b = importContent(JSON.stringify(full), current);
  assert.deepEqual([b.added, b.imported.contests.length, b.imported.subjects.length], [1, 1, 1]);
});

test('estado corrompido vira estado vazio e merge preserva os dois aparelhos', () => {
  assert.deepEqual(parseState('lixo'), emptyState());
  assert.equal(parseState({ sessions: [null, { id: 1 }], favorites: 5 }).sessions.length, 0);
  const a = emptyState();
  const b = emptyState();
  a.active = { session: session(['a'], { a: 'C' }, { id: 'A' }), at: '2026-12-30T10:00:00Z' };
  b.active = { session: session(['b'], {}, { id: 'B' }), at: '2026-12-30T11:00:00Z' };
  a.favorites = { x: { on: true, at: '1' }, y: { on: true, at: '1' } };
  b.favorites = { x: { on: false, at: '2' } };
  const m = mergeStates(a, b);
  assert.equal(m.active.session?.id, 'B');
  assert.deepEqual(m.sessions.map((s) => s.id), ['A']);
  assert.equal(m.favorites.x!.on, false);
  assert.equal(m.favorites.y!.on, true);
  // finalizada em um aparelho não volta como ativa no outro
  const c = emptyState();
  c.sessions = [session(['b'], { b: 'C' }, { id: 'B', finishedAt: '2026-12-30T12:00:00Z' })];
  assert.equal(mergeStates(m, c).active.session, null);
});
