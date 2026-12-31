# APROVA+

App Android para estudar para concursos (Expo SDK 58). Funciona offline; o Supabase é opcional (login e nuvem).

Este guia usa **só o navegador do celular**. Nunca envie senhas, tokens ou chaves a ninguém nem os coloque em arquivos do projeto.

## 1. Conferir o código no GitHub

O código já está no seu repositório **aprova-mais**. Abra-o em github.com e confira, na página inicial, `package.json`, as pastas `app`, `src` e `content`, e o arquivo `.github/workflows/build-apk.yml`. Se estiver tudo lá, vá para o passo 2.

Se a pasta `.github` não apareceu (o envio pelo celular às vezes a ignora): **Add file → Create new file**, digite o nome `.github/workflows/build-apk.yml`, cole o conteúdo do arquivo e toque em **Commit changes**.

<details>
<summary>Alternativa: enviar o projeto por zip</summary>

O envio comum pelo navegador do celular **não mantém pastas**. Use o Codespaces:

1. No repositório, **Add file → Upload files**, envie o `aprova-mais.zip` e toque em **Commit changes**.
2. **Code → Codespaces → Create codespace** (ative "Versão para computador" no navegador e vire o celular).
3. No terminal que aparece embaixo, cole:
   ```
   unzip -o aprova-mais.zip && rm aprova-mais.zip
   if [ -d aprova-mais ]; then cp -a aprova-mais/. . && rm -rf aprova-mais; fi
   git add -A && git commit -m "Projeto APROVA+" && git push
   ```
4. Apague o codespace em github.com/codespaces para não gastar a cota gratuita.

</details>

## 2. Gerar o APK

1. Aba **Actions** (se pedir, habilite os workflows).
2. **Gerar APK → Run workflow → Run workflow**. Ele também roda sozinho a cada alteração na branch principal.
3. Aguarde o ✓ verde (cerca de 15 a 30 minutos). Se der ✗, abra a execução, toque na etapa vermelha e copie a mensagem de erro.

Não é preciso conta na Expo. Repositório privado tem uma cota mensal de minutos gratuitos.

## 3. Baixar e instalar

1. Na página inicial do repositório, abra **Releases** e toque no arquivo `.apk` mais recente (se o repositório for privado, esteja logado).
2. Abra o arquivo baixado. Quando o Android pedir, permita **instalar apps desconhecidos** para o navegador e toque em **Instalar**.
3. Para atualizar, instale o APK novo por cima.

O APK também fica em **Actions → execução → Artifacts** (vem dentro de um .zip).

## 4. Chave de assinatura (recomendado antes de usar de verdade)

O Android só atualiza um app se o APK novo for assinado com a **mesma chave**. Sem secrets, o APK usa a chave de teste (debug): instala, mas essa chave é pública e o workflow mostra um aviso. Configure a sua **antes** de acumular progresso no app: trocar de chave exige desinstalar, o que apaga o progresso salvo só no aparelho.

**Forma automática (a senha é sorteada e ninguém a vê):**

1. GitHub → foto do perfil → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**. Validade curta (7 dias), **Only select repositories** (este), permissão de repositório **Secrets: Read and write**. Copie o token.
2. No repositório: **Settings → Secrets and variables → Actions → New repository secret**, nome `GH_SECRETS_TOKEN`, cole o token.
3. Recomendado, para ter cópia de segurança: crie o secret `BACKUP_PASSWORD` com uma senha longa que você guarde num gerenciador de senhas.
4. **Actions → Gerar chave de assinatura (uma vez) → Run workflow**.
5. Se criou a senha de backup, baixe o artifact `backup-chave-criptografado` (disponível por 3 dias) e guarde-o. Ele está criptografado (GPG/AES-256).
6. Apague o secret `GH_SECRETS_TOKEN` e revogue o token.
7. Rode **Gerar APK** de novo.

**Forma manual:** se você já tem uma keystore, crie os secrets `ANDROID_KEYSTORE_BASE64` (arquivo em base64), `ANDROID_KEYSTORE_PASSWORD` (a mesma para keystore e chave) e `ANDROID_KEY_ALIAS`.

Secrets não podem ser lidos de volta. Sem o backup, não há como recuperar a chave. **Nunca** coloque a keystore no repositório.

## 5. Supabase (opcional)

1. Em supabase.com crie uma conta e um projeto. A senha do banco é sua: guarde-a, o app não a usa.
2. **SQL Editor → New query**: no GitHub abra `supabase/schema.sql`, toque em **Copy raw file**, cole e toque em **Run**. Depois faça o mesmo com `supabase/seed.sql` (nessa ordem).
3. Em **Project Settings**, copie a **Project URL** e a chave **anon** (ou **publishable**).
4. No GitHub, crie os secrets `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` com esses valores.
5. Rode **Gerar APK** novamente.

A chave anon vai dentro do APK e é pública por natureza; a proteção vem das regras (RLS) do banco. **Nunca** use a chave `service_role`/`secret`.

## Alternativa: EAS Build

Requer conta gratuita na Expo e um terminal (Codespaces): `npm install && npx eas-cli@latest build -p android --profile apk`. A chave usada pelo EAS é outra; não alterne entre os dois métodos no mesmo aparelho.

## Desenvolvimento

`npm test`, `npm run typecheck`, `npm start`.
