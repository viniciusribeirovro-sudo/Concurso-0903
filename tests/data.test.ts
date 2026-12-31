import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authMessage } from '../src/data/authErrors';
import { chunked, memoryKV } from '../src/data/kv';
import { supabaseRemote } from '../src/data/remote';
import { app, bundle, config, fakeCloud, many, q } from './fixtures';

test('fluxo: responder, travar gabarito imediato, finalizar e retomar', async () => {
  const { c, store } = await app();
  const s = c.startSession(config({ count: 3 }));
  c.tick(7);
  c.answer('A'); // inválida em certo/errado
  assert.equal(c.getSnapshot().stats.answered, 0);
  c.answer('E');
  c.answer('C'); // travada
  c.tick(30); // lendo o comentário
  c.goTo(1);
  c.answer(null);
  c.answer('C'); // em branco também revela
  c.goTo(99);
  assert.equal(c.getSnapshot().activeSession!.currentIndex, 2);
  await c.flush();

  const again = (await app({}, store)).c;
  const resumed = again.getSnapshot().activeSession!;
  assert.equal(resumed.id, s.id);
  assert.equal(resumed.answers[s.questionIds[0]!]!.choice, 'E');
  assert.equal(resumed.answers[s.questionIds[0]!]!.seconds, 7);
  assert.equal(resumed.elapsedSeconds, 37);
  const done = again.finishSession();
  assert.equal(again.finishSession().id, done.id); // toque duplo
  const r = again.resultOf(done);
  assert.deepEqual([r.wrong, r.blank, r.netScore], [1, 2, -1]);
  assert.deepEqual(again.getSnapshot().wrongIds, [s.questionIds[0]]);
  assert.equal(again.getSnapshot().history.length, 1);
});

test('tempo limite: não passa do limite nem aceita resposta depois', async () => {
  const { c } = await app();
  c.startSession(config({ durationSeconds: 10, feedback: 'final' }));
  c.tick(60);
  c.tick(-5);
  c.answer('C');
  assert.equal(c.getSnapshot().activeSession!.elapsedSeconds, 10);
  assert.deepEqual(c.getSnapshot().activeSession!.answers, {});
});

test('gabarito final não vaza nas estatísticas; trocar de sessão preserva respostas', async () => {
  const { c } = await app();
  c.startSession(config({ feedback: 'final' }));
  c.answer('E');
  c.answer('C');
  assert.equal(c.getSnapshot().stats.answered, 0);
  c.startSession(config());
  assert.equal(c.getSnapshot().history.length, 1);
  assert.equal(c.getSnapshot().stats.correct, 1);
});

test('sem conteúdo: erros em português, nada quebra', async () => {
  const { c } = await app({ bundled: {} });
  assert.throws(() => c.startSession(config()), /Concurso não encontrado/);
  assert.throws(() => c.finishSession(), /Não há sessão/);
  c.answer('C');
  c.tick(1);
  assert.equal(c.getSnapshot().stats.answered, 0);
  const empty = (await app({ bundled: bundle([]) })).c;
  assert.throws(() => empty.startSession(config()), /não há questões/);
  await empty.refreshContent();
});

test('armazenamento corrompido é preservado em cópia', async () => {
  const store = new Map([['aprova:v1:data:guest', '{quebrado'], ['aprova:v1:content', 'xx'], ['aprova:v1:theme', '{']]);
  const { c } = await app({}, store);
  assert.equal(c.getSnapshot().history.length, 0);
  assert.equal(store.get('aprova:v1:data:guest:corrupt'), '{quebrado');
});

test('valores grandes são divididos em pedaços e os antigos apagados', async () => {
  const map = new Map<string, string>();
  const kv = chunked(memoryKV(map), 4);
  await kv.setItem('k', 'abcdefghij');
  assert.equal(await kv.getItem('k'), 'abcdefghij');
  await kv.setItem('k', '1234567890123');
  assert.equal(await kv.getItem('k'), '1234567890123');
  assert.equal([...map.keys()].length, 5);
  await kv.removeItem('k');
  assert.equal(map.size, 0);
});

test('importação persiste e perfil sem mudança não conta como edição', async () => {
  const { c, store } = await app();
  await c.updateProfile({ name: '' });
  await c.flush();
  assert.equal(JSON.parse(store.get('aprova:v1:data:guest')!).profileAt, '');
  const r = await c.importQuestions(JSON.stringify({ questions: [q('imp1', 'adm')] }));
  assert.equal(r.added, 1);
  await c.flush();
  const again = (await app({}, store)).c;
  assert.ok(again.getSnapshot().content.questions.some((x) => x.id === 'imp1'));
});

test('login leva o progresso de visitante; logout e outro usuário não veem nada', async () => {
  const cloud = fakeCloud();
  const { c, store } = await app({ remote: cloud.device() });
  c.toggleFavorite('port1');
  await c.auth.signIn('ana@x.test', 'segredo1');
  assert.deepEqual(c.getSnapshot().favorites, ['port1']);
  assert.equal(c.getSnapshot().profile.email, 'ana@x.test');
  c.startSession(config());
  c.answer('C');
  c.finishSession();
  await c.auth.signOut();
  assert.equal(c.getSnapshot().userEmail, null);
  assert.deepEqual([c.getSnapshot().history.length, c.getSnapshot().favorites.length], [0, 0]);
  assert.ok(![...store.keys()].some((k) => k.includes('ana@x.test')));
  await c.auth.signIn('bia@x.test', 'segredo1');
  assert.deepEqual([c.getSnapshot().history.length, c.getSnapshot().favorites.length], [0, 0]);
  await c.auth.signOut();
  await c.auth.signIn('ana@x.test', 'segredo1');
  assert.equal(c.getSnapshot().history.length, 1);
});

test('sair offline guarda a cópia e sincroniza no próximo login', async () => {
  const cloud = fakeCloud();
  const { c } = await app({ remote: cloud.device() });
  await c.auth.signIn('ana@x.test', 'segredo1');
  cloud.state.offline = true;
  c.toggleReview('adm1');
  await c.auth.signOut();
  assert.deepEqual(c.getSnapshot().reviewList, []);
  cloud.state.offline = false;
  await c.auth.signIn('ana@x.test', 'segredo1');
  assert.deepEqual(c.getSnapshot().reviewList, ['adm1']);
  assert.match(JSON.stringify(cloud.rows.get('id-ana@x.test')!.data), /adm1/);
});

test('dois aparelhos não perdem progresso; visitante não sobrescreve o perfil da conta', async () => {
  const cloud = fakeCloud();
  const a = (await app({ remote: cloud.device() })).c;
  const b = (await app({ remote: cloud.device() })).c;
  await a.auth.signIn('ana@x.test', 'segredo1');
  await a.updateProfile({ name: 'Ana', dailyGoal: 40 });
  await a.sync();
  await b.updateProfile({ dailyGoal: 5 }); // como visitante, mais recente
  await b.auth.signIn('ana@x.test', 'segredo1');
  assert.equal(b.getSnapshot().profile.dailyGoal, 40);
  for (const [dev, id] of [[a, 'port1'], [b, 'port2']] as const) dev.toggleFavorite(id);
  a.startSession(config());
  a.answer('C');
  a.finishSession();
  await a.sync();
  await b.sync();
  await a.sync();
  assert.deepEqual(a.getSnapshot().favorites.sort(), ['port1', 'port2']);
  assert.equal(b.getSnapshot().history.length, 1);
});

test('cadastro com confirmação de e-mail resolve sem logar', async () => {
  const { c } = await app({ remote: fakeCloud().device() });
  await c.auth.signUp('Ana', 'confirmar@x.test', 'segredo1');
  assert.equal(c.getSnapshot().userEmail, null);
  const offline = (await app()).c;
  await assert.rejects(offline.auth.signIn('a@b.co', 'x'), /apenas neste aparelho/);
});

test('conteúdo remoto é usado, guardado em cache; vazio ou falha não apaga', async () => {
  const cloud = fakeCloud();
  const store = new Map<string, string>();
  const { c } = await app({ remote: cloud.device() }, store);
  cloud.state.content = { ...bundle(many('port', 2)), version: 50 };
  await c.refreshContent();
  assert.equal(c.getSnapshot().content.questions.length, 2);
  cloud.state.content = bundle([]);
  await c.refreshContent();
  cloud.state.offline = true;
  await assert.rejects(c.refreshContent(), /conexão/);
  const again = (await app({ remote: cloud.device() }, store)).c;
  assert.equal(again.getSnapshot().content.questions.length, 2);
});

test('retificação atualiza o histórico exibido', async () => {
  const cloud = fakeCloud();
  const { c } = await app({ remote: cloud.device(), bundled: bundle([q('a')]) });
  c.startSession(config());
  c.answer('C');
  c.finishSession();
  cloud.state.content = { ...bundle([q('a', 'port', { answer: 'E', status: 'retificada' })]), version: 2 };
  await c.refreshContent();
  const s = c.getSnapshot().history[0]!;
  assert.equal(s.answers.a!.correct, false);
  assert.equal(c.resultOf(s).wrong, 1);
});

test('adaptador Supabase: mensagens pt-BR e conflito de escrita', async () => {
  assert.equal(authMessage({ message: 'Invalid login credentials' }), 'E-mail ou senha incorretos.');
  assert.match(authMessage(new TypeError('Network request failed')), /Sem conexão/);
  const eq = { eq: () => eq, select: async () => ({ data: [], error: null }) };
  const remote = supabaseRemote({
    auth: {
      signInWithPassword: async () => ({ data: {}, error: { code: 'email_not_confirmed' } }),
      signUp: async () => ({ data: { user: { id: '1', identities: [] }, session: null }, error: null }),
    },
    from: () => ({ insert: async () => ({ error: { code: '23505' } }), update: () => eq }),
  });
  await assert.rejects(remote.signIn('a', 'b'), /Confirme seu e-mail/);
  await assert.rejects(remote.signUp('n', 'a', 'b'), /já está cadastrado/);
  assert.equal(await remote.push('u', {}, null), false);
  assert.equal(await remote.push('u', {}, 'antigo'), false);
});

test('remoto sem questões ainda atualiza os concursos', async () => {
  const cloud = fakeCloud();
  const { c } = await app({ remote: cloud.device(), bundled: bundle([]) });
  const next = { ...bundle([]), version: 9 };
  next.contests = [{ ...next.contests[0]!, name: 'INSS novo' }];
  cloud.state.content = next;
  await c.refreshContent();
  assert.equal(c.getSnapshot().content.contests[0]!.name, 'INSS novo');
});
