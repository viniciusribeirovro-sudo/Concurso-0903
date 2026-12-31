import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { AppText, Button, Chip, Field, Header, ListRow, PressableScale, Screen } from '../../src/components';
import { useApp } from '../../src/data/store';
import { useTheme } from '../../src/theme';

const THEMES = [
  { id: 'system', label: 'Automático' },
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Escuro' },
] as const;

export default function Perfil() {
  const { colors, space, radius } = useTheme();
  const { content, profile, updateProfile, auth, themePref, setThemePref, refreshContent } = useApp();
  const router = useRouter();
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [role, setRole] = useState(profile.desiredRole);
  const [busy, setBusy] = useState<'save' | 'refresh' | 'signout' | null>(null);

  useEffect(() => { setName(profile.name); }, [profile.name]);
  useEffect(() => { setEmail(profile.email); }, [profile.email]);
  useEffect(() => { setRole(profile.desiredRole); }, [profile.desiredRole]);

  const run = async (kind: 'save' | 'refresh' | 'signout', task: () => Promise<void>, ok?: string) => {
    setBusy(kind);
    try {
      await task();
      if (ok) Alert.alert(ok);
    } catch (e) {
      Alert.alert('Algo deu errado', e instanceof Error ? e.message : 'Tente novamente.');
    } finally {
      setBusy(null);
    }
  };
  const save = (patch: Parameters<typeof updateProfile>[0]) => run('save', () => updateProfile(patch));
  const setGoal = (v: number) => save({ dailyGoal: Math.min(200, Math.max(5, v)) });

  const sync = !auth.configured
    ? { icon: 'smartphone' as const, title: 'Modo offline', text: 'Seu progresso fica salvo neste aparelho.' }
    : auth.userEmail
      ? { icon: 'cloud' as const, title: 'Sincronização ativa', text: `Conectado como ${auth.userEmail}` }
      : { icon: 'cloud-off' as const, title: 'Não sincronizado', text: 'Entre na sua conta para guardar o progresso na nuvem.' };

  const step = (icon: 'minus' | 'plus', label: string, onPress: () => void) => (
    <PressableScale
      accessibilityLabel={label}
      onPress={onPress}
      style={{ width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}
    >
      <Feather name={icon} size={22} color={colors.primary} />
    </PressableScale>
  );

  return (
    <Screen>
      <Header title="Perfil" subtitle={profile.name || 'Personalize seus estudos.'} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surfaceAlt }}>
        <Feather name={sync.icon} size={24} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <AppText style={{ fontWeight: '700' }}>{sync.title}</AppText>
          <AppText variant="caption" muted>{sync.text}</AppText>
        </View>
      </View>
      {auth.configured && !auth.userEmail ? (
        <Button title="Entrar ou criar conta" icon="log-in" onPress={() => router.push('/(auth)/entrar')} />
      ) : null}

      <AppText variant="heading" style={{ marginTop: space.md }}>Seus dados</AppText>
      <Field label="Nome" value={name} onChangeText={setName} autoComplete="name" onBlur={() => save({ name: name.trim() })} />
      <Field
        label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
        autoComplete="email" autoCorrect={false} onBlur={() => save({ email: email.trim() })}
      />
      <Field label="Cargo desejado" value={role} onChangeText={setRole} onBlur={() => save({ desiredRole: role.trim() })} />
      <Button
        variant="secondary" title="Salvar dados" icon="check" loading={busy === 'save'}
        onPress={() => run('save', () => updateProfile({ name: name.trim(), email: email.trim(), desiredRole: role.trim() }), 'Dados salvos')}
      />

      <AppText variant="heading" style={{ marginTop: space.md }}>Concurso de interesse</AppText>
      {content.contests.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {content.contests.map((c) => (
            <Chip
              key={c.id} label={c.name} selected={c.id === profile.contestId}
              onPress={() => save({ contestId: c.id === profile.contestId ? null : c.id })}
            />
          ))}
        </View>
      ) : (
        <AppText muted>Nenhum concurso cadastrado ainda.</AppText>
      )}

      <AppText variant="heading" style={{ marginTop: space.md }}>Meta diária</AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {step('minus', 'Diminuir meta diária', () => setGoal(profile.dailyGoal - 5))}
        <View accessible accessibilityLiveRegion="polite" style={{ alignItems: 'center' }}>
          <AppText variant="display">{profile.dailyGoal}</AppText>
          <AppText variant="caption" muted>questões por dia</AppText>
        </View>
        {step('plus', 'Aumentar meta diária', () => setGoal(profile.dailyGoal + 5))}
      </View>

      <AppText variant="heading" style={{ marginTop: space.md }}>Tema</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {THEMES.map((t) => (
          <Chip key={t.id} label={t.label} selected={themePref === t.id} onPress={() => setThemePref(t.id)} />
        ))}
      </View>

      <View style={{ marginTop: space.md }}>
        <ListRow icon="bar-chart-2" title="Desempenho" onPress={() => router.push('/desempenho')} />
        <ListRow icon="repeat" title="Revisões" onPress={() => router.push('/revisoes')} />
        <ListRow icon="upload" title="Importar questões" subtitle={`${content.questions.length} no banco`} onPress={() => router.push('/importar')} />
      </View>
      <Button
        variant="ghost" title="Atualizar conteúdo" icon="refresh-cw" loading={busy === 'refresh'}
        onPress={() => run('refresh', refreshContent, 'Conteúdo atualizado')}
      />
      {auth.userEmail ? (
        <Button
          variant="danger" title="Sair da conta" icon="log-out" loading={busy === 'signout'}
          onPress={() =>
            Alert.alert('Sair da conta?', 'Você poderá entrar novamente quando quiser.', [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Sair', style: 'destructive', onPress: () => { void run('signout', auth.signOut); } },
            ])
          }
        />
      ) : null}
    </Screen>
  );
}
