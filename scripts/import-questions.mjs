#!/usr/bin/env node
// Converte um JSON de questões em SQL para colar no SQL Editor do Supabase.
// Uso: node scripts/import-questions.mjs content/inss-2022-pendentes.json > importar.sql
// Aceita um array, {"questions":[...]} ou {"items":[...]}. Não acessa a rede nem usa chaves.
// Itens sem enunciado são pulados. Itens com "answerConferidoNoPdf": false ficam "pendente" (ocultos no app).
// Com o campo true e o enunciado preenchido, viram "valida" (ou "anulada", se "anulada": true).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function prepare(data) {
  const list = Array.isArray(data) ? data : data?.questions ?? data?.items;
  if (!Array.isArray(list)) throw new Error('JSON sem lista de questões (array, "questions" ou "items")');
  const ready = [];
  const skipped = [];
  const seen = new Set();
  for (const [i, raw] of list.entries()) {
    const { anulada, answerConferidoNoPdf: checked, answerSourceUrl, ...q } = raw ?? {};
    q.contestId ??= data.contestId;
    const name = q.id ?? `item ${i + 1}`;
    const missing = ['id', 'contestId', 'subjectId', 'statement', 'sourceUrl'].filter((k) => !String(q[k] ?? '').trim());
    if (missing.length) { skipped.push(`${name}: falta ${missing.join(', ')}`); continue; }
    if (seen.has(q.id)) { skipped.push(`${name}: id repetido`); continue; }
    seen.add(q.id);
    if (checked === false) q.status = 'pendente';
    else if (checked === true && (q.status ?? 'pendente') === 'pendente') q.status = anulada ? 'anulada' : 'valida';
    if (anulada) q.answer = null;
    if (answerSourceUrl) q.keyNote ??= `Gabarito: ${answerSourceUrl}`;
    ready.push(q);
  }
  return { ready, skipped };
}

export function toSql(questions) {
  const json = JSON.stringify(questions, null, 1);
  let tag = '$json$';
  for (let n = 1; json.includes(tag.slice(0, -1)); n++) tag = `$json${n}$`;
  return `select public.import_questions(${tag}\n${json}\n${tag}::jsonb);\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  if (!file) {
    console.error('Uso: node scripts/import-questions.mjs arquivo.json > importar.sql');
    process.exit(2);
  }
  const { ready, skipped } = prepare(JSON.parse(readFileSync(file, 'utf8')));
  console.error(`${ready.length} pronta(s), ${skipped.length} pulada(s), ${ready.filter((q) => q.status === 'pendente').length} pendente(s).`);
  for (const s of skipped.slice(0, 10)) console.error('  ' + s);
  if (skipped.length > 10) console.error(`  ... e mais ${skipped.length - 10}`);
  if (!ready.length) process.exit(1);
  process.stdout.write(toSql(ready));
}
