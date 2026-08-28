# Auth — migração

Levantado do projeto ativo: **1 usuário**, **1 identidade** com provider `email`. Nenhuma senha, hash, token ou segredo foi exportado para esta pasta.

## Situação atual (confirmada)

| Item | Valor |
|---|---|
| Usuários em `auth.users` | 1 |
| Providers em uso | `email` (1 identidade). Nenhuma identidade `google` registrada ainda |
| Triggers em `auth.users` | **nenhum** |
| Criação de perfil | feita pela **aplicação** (`useProfile` em `src/lib/queries.ts`), que insere em `public.profiles` no primeiro acesso e semeia esportes/casas padrão |
| Confirmação de e-mail | configuração de painel; recriar manualmente |

## Por que o UUID é crítico

Todas as tabelas de dados referenciam `auth.users(id)` com `ON DELETE CASCADE`:

`profiles.id`, `bankrolls.user_id`, `bets.user_id`, `bookmakers.user_id`, `bookmaker_aliases.user_id`, `sports.user_id`, `tipsters.user_id`, `financial_transactions.user_id`, `bet_ingestions.user_id`, `merge_audit.user_id`, `telegram_links.user_id`, `telegram_prefs.user_id`, `telegram_jobs.user_id`, `telegram_drafts.user_id`, `telegram_sessions.user_id`, `extension_pairing_codes.user_id`, `extension_sessions.user_id`, `extension_bet_drafts.user_id`.

Se o UUID mudar, `data.sql` falha (ou os 1.462 registros importados ficam órfãos). **Migre o Auth antes de carregar os dados.**

## Opção A — preservar UUID e senha (dump de `auth`)

Requer a senha do banco de origem. É o procedimento oficial do Supabase para migração entre projetos.

```bash
pg_dump --data-only --no-owner \
  --schema=auth \
  --table='auth.users' --table='auth.identities' \
  "postgresql://postgres:SENHA_ORIGEM@db.ORIGEM.supabase.co:5432/postgres" \
  > auth-users.sql

psql "postgresql://postgres:SENHA_NOVO@db.NOVOREF.supabase.co:5432/postgres" -f auth-users.sql
```

Isso preserva `id`, `email`, `encrypted_password`, `raw_user_meta_data` e as identidades — o usuário continua entrando com a mesma senha.
Trate `auth-users.sql` como material sensível: não versione, não comite, apague após a restauração.

⚠️ No **Lovable Cloud a senha do banco não é disponibilizada**, então esta opção só existe se você tiver acesso direto ao Postgres de origem.

## Opção B — recriar preservando UUID, com nova senha (sem dump)

Com a `service_role` key do **novo** projeto, é possível criar o usuário com o mesmo `id` pela Admin API:

```bash
curl -X POST "https://NOVOREF.supabase.co/auth/v1/admin/users" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
  -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{
        "id": "<UUID_EXATO_DO_USUARIO_ATUAL>",
        "email": "<email_do_usuario>",
        "password": "<senha_provisoria_forte>",
        "email_confirm": true,
        "user_metadata": { "full_name": "<nome>" }
      }'
```

Em seguida o usuário troca a senha (ou usa "esqueci minha senha"). O UUID é o mesmo, portanto todos os dados continuam ligados.

O UUID atual pode ser lido no projeto de origem com `select id, email from auth.users;` — ele **não** foi gravado nesta pasta de propósito.

## Google OAuth — o que muda obrigatoriamente

Hoje o projeto **não usa** `supabase.auth.signInWithOAuth` para Google. Ele usa o broker do Lovable:

- `src/integrations/lovable/index.ts` → `createLovableAuth()` de `@lovable.dev/cloud-auth-js`, que obtém os tokens e chama `supabase.auth.setSession(result.tokens)`.
- `src/routes/auth.tsx` chama `lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin })`.

Fora do Lovable Cloud esse broker deixa de existir. Passos para substituir:

1. No Google Cloud Console, crie credenciais OAuth 2.0 (Web) próprias. Authorized redirect URI: `https://NOVOREF.supabase.co/auth/v1/callback`.
2. No painel Supabase → Authentication → Providers → Google: habilite e informe Client ID + Client Secret.
3. Em Authentication → URL Configuration: defina Site URL e Redirect URLs com o domínio da aplicação.
4. No código, troque a chamada do broker por:

```ts
await supabase.auth.signInWithOAuth({
  provider: "google",
  options: { redirectTo: `${window.location.origin}/auth/callback` },
});
```

5. Remova a dependência `@lovable.dev/cloud-auth-js` e o arquivo `src/integrations/lovable/index.ts` quando ele não tiver mais uso.
6. E-mail/senha continua funcionando sem alteração (`signInWithPassword` / `signUp` no mesmo arquivo de login).

## Configurações de painel a recriar manualmente

- Confirmação de e-mail (ligada/desligada) e templates de e-mail.
- Site URL e lista de Redirect URLs.
- Provider Google (acima). Nenhum outro provider está em uso.
- Não há cadastro anônimo habilitado; mantenha assim.

## Checklist de validação

1. `select count(*) from auth.users;` → 1
2. UUID idêntico ao da origem.
3. Login por e-mail/senha funciona.
4. Login por Google funciona e **não** cria um segundo usuário (mesmo e-mail → identidade adicional no mesmo `id`).
5. Após login, `profiles` já existe e não é recriado (a aplicação só insere quando não encontra).
6. Dashboard mostra as 859 apostas.
