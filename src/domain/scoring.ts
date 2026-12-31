/**
 * Pontuação.
 *
 * A regra é sempre a de `SessionConfig.scoring` (normalmente `contest.scoring`):
 *   netScore = acertos*correct + erros*wrong + brancos*blank
 * `wrong` é o valor com sinal (Cebraspe: -1). O líquido pode ficar negativo.
 * O padrão +1/-1/0 vale SOMENTE para a banca Cebraspe (antigo Cespe) em Certo/Errado;
 * as demais, por padrão, não descontam erro (+1/0/0).
 *
 * ANULADAS: a pontuação do item é atribuída a todos (edital INSS 2022, item 8.14.7.1):
 * soma `correct` na nota líquida, mesmo em branco. Pendente (sem gabarito) é neutra.
 * Nenhuma das duas conta como acerto/erro/branco nem entra no percentual de
 * aproveitamento. A contagem das duas aparece em `SessionResult.annulled`.
 * Se o gabarito for retificado depois, o resultado usa o gabarito atual.
 */
import type { Answer, Choice, Question, ScoringRule, Session, SessionResult } from './types';

export const CEBRASPE_SCORING: ScoringRule = { correct: 1, wrong: -1, blank: 0 };
export const SIMPLE_SCORING: ScoringRule = { correct: 1, wrong: 0, blank: 0 };

export function defaultScoringForBoard(board: string, format?: Question['format']): ScoringRule {
  const cebraspe = /cebraspe|cespe/i.test(board);
  return { ...(cebraspe && format !== 'multipla_escolha' ? CEBRASPE_SCORING : SIMPLE_SCORING) };
}

export function isScorable(q: Question): boolean {
  return q.status !== 'anulada' && q.status !== 'pendente' && q.answer !== null;
}

export function isValidChoice(q: Question, choice: Choice): boolean {
  if (choice === null) return true;
  if (q.format === 'certo_errado') return choice === 'C' || choice === 'E';
  return q.options.some((o) => o.key === choice);
}

/** null = em branco ou não pontuável */
export function judge(q: Question, choice: Choice): boolean | null {
  if (choice === null || !isScorable(q)) return null;
  return choice === q.answer;
}

/**
 * Situação de uma resposta frente ao conteúdo atual. Se a questão sumiu do conteúdo,
 * vale o que foi gravado na hora (sem resposta gravada = branco).
 */
export function answerOutcome(q: Question | undefined, a: Answer | undefined): 'correct' | 'wrong' | 'blank' | 'annulled' {
  if (q && !isScorable(q)) return 'annulled';
  if (!a || a.choice === null) return 'blank';
  const ok = q ? a.choice === q.answer : a.correct;
  if (ok === null) return 'annulled';
  return ok ? 'correct' : 'wrong';
}

export function computeResult(session: Session, byId: ReadonlyMap<string, Question>): SessionResult {
  const count = { correct: 0, wrong: 0, blank: 0, annulled: 0 };
  for (const id of session.questionIds) count[answerOutcome(byId.get(id), session.answers[id])]++;
  const rule = session.config.scoring;
  const awarded = session.questionIds.filter((id) => byId.get(id)?.status === 'anulada').length;
  const net = (count.correct + awarded) * rule.correct + count.wrong * rule.wrong + count.blank * rule.blank;
  const scored = session.questionIds.length - count.annulled;
  return {
    ...count,
    total: session.questionIds.length,
    netScore: Math.round(net * 100) / 100,
    percent: scored > 0 ? Math.round((count.correct / scored) * 100) : 0,
    seconds: session.elapsedSeconds,
  };
}
