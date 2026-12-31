// Contrato compartilhado. Não altere sem necessidade; se precisar, só ADICIONE campos.
export type QuestionFormat = 'certo_errado' | 'multipla_escolha';
export type AnswerKey = 'C' | 'E' | 'A' | 'B' | 'D';
/** C/E = Certo/Errado em certo_errado; A-E em multipla_escolha (C e E reaproveitados). null = em branco */
export type Choice = AnswerKey | null;
export type Difficulty = 'facil' | 'media' | 'dificil';
export type Block = 'basicos' | 'especificos';
export type QuestionStatus = 'valida' | 'anulada' | 'retificada' | 'pendente';

export interface ScoringRule { correct: number; wrong: number; blank: number; }

export interface Contest {
  id: string; name: string; agency: string; role: string;
  education: 'medio' | 'superior'; board: string; year: number;
  subjectIds: string[]; scoring: ScoringRule;
  /** estrutura do edital */
  totalQuestions: number; durationMinutes: number;
  distribution: { subjectId: string; block: Block; count: number }[];
  featured?: boolean;
}
export interface Subject { id: string; name: string; }
export interface Question {
  id: string; contestId: string; subjectId: string; topic: string;
  year: number; board: string; number: number | null; block: Block;
  difficulty: Difficulty | null; format: QuestionFormat;
  statement: string; supportText?: string;
  options: { key: AnswerKey; text: string }[]; // vazio em certo_errado
  answer: AnswerKey | null; // null = pendente ou anulada
  explanation: string; sourceUrl: string; status: QuestionStatus;
}
export interface ContentBundle { version: number; subjects: Subject[]; contests: Contest[]; questions: Question[]; }

export type StudyMode = 'rapida' | 'completa' | 'materia' | 'personalizado' | 'revisao';
export interface SessionConfig {
  mode: StudyMode; contestId: string; subjectIds?: string[]; count?: number;
  durationSeconds: number | null; // null = sem limite
  questionIds?: string[]; // se presente, a sessão usa exatamente estas questões (modo revisao)
  feedback: 'imediato' | 'final'; scoring: ScoringRule;
  /** só no modo 'revisao'. Padrão 'todas' = lista de revisão + erradas */
  source?: 'todas' | 'revisao' | 'erradas' | 'favoritas';
}
export interface Answer { questionId: string; choice: Choice; correct: boolean | null; seconds: number; answeredAt: string; subjectId?: string; topic?: string; }
export interface Session {
  id: string; config: SessionConfig; questionIds: string[]; answers: Record<string, Answer>;
  currentIndex: number; startedAt: string; finishedAt: string | null; elapsedSeconds: number;
  /** tempo acumulado por questão, inclusive antes de responder */
  questionSeconds?: Record<string, number>;
}
export interface SessionResult {
  correct: number; wrong: number; blank: number; annulled: number; total: number;
  netScore: number; percent: number; seconds: number;
}
export interface Profile { name: string; email: string; contestId: string | null; desiredRole: string; dailyGoal: number; }
export interface SubjectStat { subjectId: string; answered: number; correct: number; percent: number; }
export interface Stats {
  answered: number; correct: number; wrong: number; percent: number; avgSeconds: number;
  streak: number; todayCount: number;
  bySubject: SubjectStat[];
  weekly: { label: string; answered: number; percent: number }[];  // últimos 7 dias
  monthly: { label: string; answered: number; percent: number }[]; // últimos 6 meses
  weakTopics: { subjectId: string; topic: string; percent: number; answered: number }[];
  recommendedSubjectIds: string[];
}
