# APROVA+ — banco e importação (pelo celular)

No navegador do celular, abra supabase.com, entre no projeto e toque em **SQL Editor → New query**.
Ative "versão para computador" no navegador se a tela ficar apertada.

## 1. Instalar (uma vez)
1. Cole todo o `schema.sql` e toque em **Run**.
2. Nova consulta: cole todo o `seed.sql` e **Run**.

Os dois podem ser rodados de novo sem apagar dados. Atenção: rodar o `seed.sql` de novo
restaura os dados e a distribuição do INSS 2022 para os valores do arquivo.

## 2. Tornar-se administrador (opcional)
Pelo SQL Editor você já pode importar. Para importar pela API com o seu login, crie a conta no app e rode:
```sql
insert into public.admins (user_id)
select id from auth.users where email = 'SEU_EMAIL' on conflict do nothing;
```

## 3. Cadastrar um concurso
```sql
select public.import_contest($json$
{
  "id": "orgao-ano-cargo",
  "name": "Nome curto",
  "agency": "Órgão",
  "role": "Cargo",
  "education": "medio",
  "board": "Cebraspe",
  "year": 2030,
  "totalQuestions": 120,
  "durationMinutes": 210,
  "scoring": {"correct": 1, "wrong": -1, "blank": 0},
  "subjects": [{"id": "portugues", "name": "Língua Portuguesa"}],
  "distribution": [{"subjectId": "portugues", "block": "basicos", "count": 120}]
}
$json$::jsonb);
```
(Os valores acima são só um modelo; use os do edital.) Para esconder um concurso: `"published": false`.

## 4. Importar questões
Cole no lugar do modelo um array JSON (os textos entre `<>` são para você preencher):
```sql
select public.import_questions($json$
[
  {
    "id": "inss-2022-tecnico-001",
    "contestId": "inss-2022-tecnico",
    "subjectId": "portugues",
    "topic": "<assunto>",
    "number": 1,
    "format": "certo_errado",
    "supportText": "<texto de apoio, se houver>",
    "statement": "<enunciado oficial>",
    "answer": "<C ou E, conforme o gabarito definitivo>",
    "explanation": "<comentário>",
    "sourceUrl": "<link https da prova/gabarito oficial>",
    "status": "valida"
  }
]
$json$::jsonb);
```
O resultado mostra `{"added": n, "updated": n, "errors": [...]}`. Itens com erro são pulados; os outros entram.

| Campo | Regra |
|---|---|
| `id`, `contestId`, `subjectId`, `statement`, `sourceUrl` | obrigatórios |
| `answer` | `C`/`E` ou `A`–`E`; dispensado se `anulada` |
| `format` | `certo_errado` (padrão) ou `multipla_escolha` |
| `options` | só múltipla escolha: `[{"key":"A","text":"..."},{"key":"B","text":"..."}]` |
| `status` | `valida` (padrão), `retificada`, `anulada`, `pendente` (não aparece no app) |
| `difficulty` | `facil`, `media`, `dificil` ou omitir |
| `block`, `year`, `board` | se omitidos, vêm do concurso |
| `published` | padrão `true`; `false` = rascunho |

- Repetir o mesmo `id` **atualiza** a questão: envie o objeto completo (campos omitidos são limpos; `explanation` e `published` são preservados).
- Para texto que contenha `$json$`, troque o marcador por outro, como `$q1$`.
- Só importe questões reais, conferidas na fonte oficial, e que você tenha direito de reproduzir (veja `content/FONTES.md`).
- Disciplinas do INSS 2022: `portugues`, `etica`, `constitucional`, `administrativo`, `informatica`, `raciocinio-logico`, `previdenciario`.

## 5. Anular ou retificar
```sql
-- retificação (troca o gabarito e guarda o histórico)
select public.set_answer_key('ID_DA_QUESTAO', 'E', 'retificacao', 'motivo', 'https://link-oficial');
-- anulação
select public.set_answer_key('ID_DA_QUESTAO', null, 'anulacao', 'motivo', 'https://link-oficial');
```
Histórico: `select * from public.answer_keys where question_id = 'ID_DA_QUESTAO' order by id;`

## 6. Como o app atualiza
O app chama a função `get_content_bundle`, então não precisa de novo APK. Para conferir:
```sql
select jsonb_array_length(public.get_content_bundle()->'questions');
```
Nunca coloque a chave `service_role` no app: use apenas a `anon`.

## 7. Arquivo de questões pendentes (opcional, exige Node)
`node scripts/import-questions.mjs content/inss-2022-pendentes.json > importar.sql` gera o SQL para colar.
O arquivo ainda está **sem enunciados**, então hoje nada é gerado. Preencha `statement` (e `supportText`);
só mude `answerConferidoNoPdf` para `true` depois de conferir o gabarito no PDF oficial.
