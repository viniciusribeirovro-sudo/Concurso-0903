import { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, Chip, FadeIn, Field, Header, Screen } from '../../src/components';
import { useApp } from '../../src/data/store';
import { useTheme } from '../../src/theme';

type Mode = 'entrar' | 'cadastrar' | 'recuperar';

export default function EntrarScreen() {
  const { auth } = useApp();
  const { colors, space } = useTheme();
  const [mode, setMode] = useState<Mode>('entrar');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const change = (m: Mode) => { setMode(m); setError(''); setNotice(''); };
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const submit = async () => {
    if (busy) return;
    setError(''); setNotice('');
    const mail = email.trim().toLowerCase();
    if (mode === 'cadastrar' && name.trim().length < 2) return setError('Informe seu nome.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return setError('Informe um e-mail válido.');
    if (mode !== 'recuperar' && password.length < 6) return setError('A senha precisa ter ao menos 6 caracteres.');
    Keyboard.dismiss();
    setBusy(true);
    try {
      if (mode === 'entrar') {
        await auth.signIn(mail, password);
        leave();
      } else if (mode === 'cadastrar') {
        await auth.signUp(name.trim(), mail, password);
        setMode('entrar');
        setPassword('');
        setNotice('Conta criada. Se pedirmos confirmação, verifique seu e-mail antes de entrar.');
      } else {
        await auth.resetPassword(mail);
        setNotice('Se houver uma conta com esse e-mail, enviamos as instruções de recuperação.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo deu errado. Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title={mode === 'entrar' ? 'Entrar' : mode === 'cadastrar' ? 'Criar conta' : 'Recuperar senha'} back />
      <FadeIn>
        <View style={{ gap: space.md, paddingTop: space.md }}>
          <AppText variant="display">APROVA+</AppText>
          <AppText muted>Guarde seu progresso na nuvem e continue em qualquer aparelho.</AppText>

          {auth.userEmail ? (
            <>
              <AppText>Você está conectado como {auth.userEmail}.</AppText>
              <Button title="Continuar" onPress={leave} />
              <Button title="Sair da conta" variant="ghost" onPress={() => { auth.signOut().catch(() => setError('Não foi possível sair.')); }} />
            </>
          ) : !auth.configured ? (
            <AppText color={colors.warning}>Contas não estão disponíveis nesta versão. Você pode usar o app normalmente; o progresso fica neste aparelho.</AppText>
          ) : (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                <Chip label="Entrar" selected={mode === 'entrar'} onPress={() => change('entrar')} />
                <Chip label="Criar conta" selected={mode === 'cadastrar'} onPress={() => change('cadastrar')} />
              </View>
              {mode === 'cadastrar' ? <Field label="Nome" value={name} onChangeText={setName} autoComplete="name" textContentType="name" autoCapitalize="words" /> : null}
              <Field label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
              {mode !== 'recuperar' ? (
                <Field label="Senha" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
                  autoComplete={mode === 'cadastrar' ? 'new-password' : 'current-password'} returnKeyType="go" onSubmitEditing={submit} />
              ) : null}
              {error ? <AppText color={colors.danger}>{error}</AppText> : null}
              {notice ? <AppText color={colors.success}>{notice}</AppText> : null}
              <Button title={mode === 'entrar' ? 'Entrar' : mode === 'cadastrar' ? 'Criar conta' : 'Enviar instruções'} loading={busy} onPress={submit} />
              <Button title={mode === 'recuperar' ? 'Voltar ao login' : 'Esqueci minha senha'} variant="ghost" onPress={() => change(mode === 'recuperar' ? 'entrar' : 'recuperar')} />
            </>
          )}
          {!auth.userEmail ? <Button title="Usar sem conta" variant="secondary" onPress={() => router.replace('/')} /> : null}
        </View>
      </FadeIn>
    </Screen>
  );
}
