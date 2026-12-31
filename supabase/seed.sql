-- APROVA+ : concurso INSS 2022, Técnico do Seguro Social (Cebraspe). Rode depois do schema.sql. Idempotente.
-- NÃO há questões aqui.
--
-- Do Edital nº 1 - INSS/2022: 120 itens certo/errado (50 básicos + 70 específicos), 3h30,
-- +1 certo / -1 errado / 0 em branco, nível médio, prova em 27/11/2022.
-- https://cdn.cebraspe.org.br/concursos/inss_22/arquivos/ED_1_INSS_22_ABERTURA.PDF
--
-- ATENÇÃO: não encontrei no edital contagem por disciplina. A divisão dos 50 básicos é INFERIDA pelo
-- assunto de cada item do caderno (ver content/FONTES.md): 1-14 Português, 15-20 Ética,
-- 21-26 Constitucional, 27-40 Administrativo, 41-45 Informática, 46-50 Raciocínio Lógico.
-- Os itens 27-30 podem ser classificados como Constitucional. Ids e valores iguais aos de content/bundle.json.
begin;

select public.import_contest($json$
{
  "id": "inss-2022-tecnico",
  "name": "INSS 2022 — Técnico do Seguro Social",
  "agency": "INSS",
  "role": "Técnico do Seguro Social",
  "education": "medio",
  "board": "Cebraspe",
  "year": 2022,
  "totalQuestions": 120,
  "durationMinutes": 210,
  "scoring": {"correct": 1, "wrong": -1, "blank": 0},
  "featured": true,
  "subjects": [
    {"id": "portugues", "name": "Língua Portuguesa"},
    {"id": "etica", "name": "Ética no Serviço Público"},
    {"id": "constitucional", "name": "Noções de Direito Constitucional"},
    {"id": "administrativo", "name": "Noções de Direito Administrativo"},
    {"id": "informatica", "name": "Noções de Informática"},
    {"id": "raciocinio-logico", "name": "Raciocínio Lógico-Matemático"},
    {"id": "previdenciario", "name": "Seguridade Social (Conhecimentos Específicos)"}
  ],
  "distribution": [
    {"subjectId": "portugues", "block": "basicos", "count": 14},
    {"subjectId": "etica", "block": "basicos", "count": 6},
    {"subjectId": "constitucional", "block": "basicos", "count": 6},
    {"subjectId": "administrativo", "block": "basicos", "count": 14},
    {"subjectId": "informatica", "block": "basicos", "count": 5},
    {"subjectId": "raciocinio-logico", "block": "basicos", "count": 5},
    {"subjectId": "previdenciario", "block": "especificos", "count": 70}
  ]
}
$json$::jsonb);

insert into public.exams (id, contest_id, name, applied_on, source_url) values
  ('inss-2022-tecnico-objetiva', 'inss-2022-tecnico', 'Prova objetiva (P1 e P2)', '2022-11-27',
   'https://www.cebraspe.org.br/concursos/inss_22')
on conflict (id) do update set name = excluded.name, applied_on = excluded.applied_on, source_url = excluded.source_url;

commit;
