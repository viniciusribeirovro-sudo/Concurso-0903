import { useCallback } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useApp } from '../data/store';
import type { Contest, SessionConfig } from '../domain/types';

/** Inicia um estudo, confirmando antes de descartar o que estiver em andamento. */
export function useStartStudy() {
  const { activeSession, startSession } = useApp();
  const router = useRouter();
  return useCallback(
    (config: SessionConfig) => {
      const start = () => {
        try {
          startSession(config);
          router.push('/sessao');
        } catch (e) {
          Alert.alert('Não foi possível iniciar', e instanceof Error ? e.message : 'Tente novamente.');
        }
      };
      if (!activeSession) return start();
      Alert.alert('Estudo em andamento', 'Deseja continuar de onde parou ou começar um novo?', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Começar novo', style: 'destructive', onPress: start },
        { text: 'Continuar', onPress: () => router.push('/sessao') },
      ]);
    },
    [activeSession, startSession, router],
  );
}

/** Concurso preferido do perfil; senão, o primeiro que tenha questões. */
export function useMainContest(): Contest | undefined {
  const { content, profile } = useApp();
  const has = (c: Contest) => content.questions.some((q) => q.contestId === c.id);
  const preferred = content.contests.find((c) => c.id === profile.contestId);
  if (preferred && has(preferred)) return preferred;
  return content.contests.find(has) ?? preferred ?? content.contests[0];
}
