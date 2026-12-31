import type { Session } from './types';

/** Segundos restantes, ou null se a sessão não tem limite. */
export function remainingSeconds(s: Session): number | null {
  const d = s.config.durationSeconds;
  return d === null ? null : Math.max(0, d - s.elapsedSeconds);
}
export function isTimeUp(s: Session): boolean {
  return remainingSeconds(s) === 0;
}
/** "05:09" ou "1:02:03" */
export function formatDuration(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const h = Math.floor(t / 3600);
  const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
  const ss = String(t % 60).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
