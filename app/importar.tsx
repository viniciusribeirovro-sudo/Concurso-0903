import { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, Field, Header, PressableScale, Screen } from '../src/components';
import { useApp } from '../src/data/store';
import { useTheme } from '../src/theme';

const EXAMPLE = `{
  "questions": [
    {
      "contestId": "inss-2022-tecnico",
      "subjectId": "portugues",
      "topic": "Interpretação de texto",
      "statement": "Texto do enunciado (exemplo).",
      "answer": "C",
      "explanation": "Comentário do gabarito.",
      "sourceUrl": "https://endereco-da-fonte.exemplo/prova.pdf"
    }
  ]
}`;

export default function ImportarScreen() {
  const { importQuestions, content } = useApp();
  const { colors, space, radius } = useTheme();
  const [json, setJson] = useState('');
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  const [result, setResult] = useState<{ added: number; errors: string[] } | null>(null);

  const submit = async () => {
    Keyboard.dismiss();
    setBusy(true);
    setResult(null);
    try {
      const r = await importQuestions(json);
      setResult(r);
      if (r.added && !r.errors.length) setJson('');
    } catch (e) {
      setResult({ added: 0, errors: [e instanceof Error ? e.message : 'Não foi possível importar.'] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title="Importar questões" subtitle={`${content.questions.length} no banco`} back />
      <View style={{ borderLeftWidth: 4, borderLeftColor: colors.warning, paddingLeft: space.md, gap: space.xs }}>
        <AppText variant="heading">Importe só o que você pode usar</AppText>
        <AppText muted>
          Use provas e gabaritos oficiais, material próprio ou conteúdo com autorização do autor. Não copie questões comentadas de
          cursos ou sites pagos.
        </AppText>
      </View>
      <AppText muted>
        Cole um JSON com a lista "questions". Cada questão precisa de concurso, matéria, enunciado, endereço da fonte e gabarito
        (ou status "anulada" / "pendente"). Questões repetidas são ignoradas.
      </AppText>
      <PressableScale accessibilityLabel="Mostrar ou ocultar exemplo" onPress={() => setHelp((v) => !v)} style={{ paddingVertical: space.sm }}>
        <AppText color={colors.primary}>{help ? 'Ocultar exemplo' : 'Ver exemplo do formato'}</AppText>
      </PressableScale>
      {help ? (
        <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
          <AppText selectable variant="caption" style={{ fontFamily: 'monospace' }}>{EXAMPLE}</AppText>
          <AppText variant="caption" muted>Para múltipla escolha, inclua "options": [{'{"key":"A","text":"..."}'}, ...] e use a letra em "answer".</AppText>
        </View>
      ) : null}
      <Field label="JSON das questões" value={json} onChangeText={setJson} multiline autoCapitalize="none" autoCorrect={false}
        spellCheck={false} style={{ maxHeight: 280, fontFamily: 'monospace', fontSize: 13 }} placeholder="Cole aqui" />
      <Button title="Importar" icon="upload" loading={busy} disabled={!json.trim()} onPress={submit} />
      {result ? (
        <View accessibilityLiveRegion="polite" style={{ gap: space.sm }}>
          <AppText variant="heading" color={result.added ? colors.success : colors.danger}>
            {result.added === 0 ? 'Nenhuma questão importada' : result.added === 1 ? '1 questão importada' : `${result.added} questões importadas`}
          </AppText>
          {result.errors.map((e, i) => <AppText key={i} variant="caption" color={colors.danger}>{e}</AppText>)}
          {result.added ? <Button title="Ir estudar" variant="secondary" onPress={() => router.replace('/questoes')} /> : null}
        </View>
      ) : null}
    </Screen>
  );
}
