# Migração do Supabase — Vandeir Tracker Pro

Guia operacional para mover o backend deste projeto (hoje hospedado no Lovable Cloud) para **um projeto Supabase externo próprio**.

> Nada nesta pasta altera o banco atual. São apenas artefatos de exportação e documentação.
> Só execute a etapa 11 (desconectar o antigo) depois que a etapa 10 estiver 100% validada.

Leia também `audit-report.md` (inventário real + riscos) antes de começar.

---

## 1. Criar o novo projeto Supabase

1. Em supabase.com, crie um projeto novo. Escolha a região `South America (São Paulo)` — a aplicação inteira opera em `America/Sao_Paulo`.
2. Guarde a senha do banco (`postgres`) em local seguro; ela é necessária para `psql`/`pg_dump`.
3. Anote: Project URL, `anon`/publishable key e `service_role` key (**nunca** comite essas chaves).

## 2. Configurar extensões

No SQL Editor do projeto novo:

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto      WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp"   WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron;   -- necessário para os lembretes do Telegram
CREATE EXTENSION IF NOT EXISTS pg_net;    -- necessário para o cron chamar a rota HTTP
```

`supabase_vault` já vem habilitado nos projetos Supabase. Nenhum segredo está armazenado no Vault hoje (0 registros).

## 3. Restaurar schema e dados

Ordem obrigatória:

```bash
export PGURI="postgresql://postgres:SENHA@db.NOVOREF.supabase.co:5432/postgres"

psql "$PGURI" -f database/schema.sql     # tipos, tabelas, PK/UNIQUE/CHECK, GRANTs, RLS ON, FKs
psql "$PGURI" -f database/functions.sql  # 6 funções
psql "$PGURI" -f database/triggers.sql   # 8 triggers
psql "$PGURI" -f database/indexes.sql    # índices adicionais
psql "$PGURI" -f database/policies.sql   # policies RLS
psql "$PGURI" -f database/grants-original.sql  # BACKUP FIEL dos grants (anon/authenticated/service_role)
# opcional, altera o comportamento original (remove anon):
# psql "$PGURI" -f database/grants-hardened.sql
# Auth primeiro (etapa 5) — os dados têm FK para auth.users
psql "$PGURI" -f database/data.sql       # dados, com UUIDs preservados
```

`data.sql` usa `SET session_replication_role = replica`, então FKs e triggers ficam suspensos durante a carga e `profit`/`updated_at` são preservados exatamente como estão hoje.

### Alternativa recomendada para volumes maiores: `pg_dump`

Os arquivos desta pasta foram gerados a partir do catálogo do banco ativo e cobrem 100% do schema `public`. Se você quiser um dump binário oficial (inclusive `auth` e `storage`), rode **da sua máquina**, com a senha do banco de origem:

```bash
# Schema apenas
pg_dump --schema-only --no-owner --no-privileges \
  --schema=public \
  "postgresql://postgres:SENHA_ORIGEM@db.ORIGEM.supabase.co:5432/postgres" \
  > origem-schema.sql

# Dados apenas (public), sem tocar em nada
pg_dump --data-only --no-owner --disable-triggers \
  --schema=public \
  "postgresql://postgres:SENHA_ORIGEM@db.ORIGEM.supabase.co:5432/postgres" \
  > origem-data.sql

# Auth + Storage (metadados de usuários e objetos)
pg_dump --data-only --no-owner \
  --schema=auth --schema=storage \
  "postgresql://postgres:SENHA_ORIGEM@db.ORIGEM.supabase.co:5432/postgres" \
  > origem-auth-storage.sql
```

Restaure com `psql "$PGURI" -f arquivo.sql`. `pg_dump` é somente leitura — não modifica a origem.
No Lovable Cloud a senha do banco não é exposta ao usuário; se não a tiver, use os arquivos SQL desta pasta.

## 4. Restaurar functions, triggers e RLS

Já coberto pela etapa 3. Depois valide:

```sql
select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'; -- >= 6
select count(*) from pg_trigger where not tgisinternal;                                             -- >= 8
select count(*) from pg_policies where schemaname='public';                                         -- 19
select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and relkind='r' and not relrowsecurity;                                   -- vazio
```

## 5. Migrar Auth

Ver `auth/auth-migration.md`. Resumo: 1 usuário, provider `email`, UUID preservado obrigatoriamente. É **obrigatório** que o UUID seja preservado, porque todas as tabelas referenciam `auth.users(id)`. Faça o Auth **antes** de `data.sql`.

## 6. Migrar Storage

Ver `storage/storage-config.md` e `storage/migration-instructions.md`. Bucket `avatars`, privado, limite 5 MB, 1 arquivo. O caminho do arquivo precisa ser idêntico, pois `profiles.avatar_url` guarda o path.

## 7. Recriar cron/webhooks

```sql
select cron.schedule(
  'telegram-reminders',
  '5 * * * *',
  $$
  select net.http_post(
    url := 'https://NOVA-URL-DA-APLICACAO/api/public/telegram/reminders',
    headers := '{"Content-Type": "application/json", "apikey": "NOVA_PUBLISHABLE_KEY"}'::jsonb,
    body := '{"source":"cron"}'::jsonb
  );
  $$
);
```

Depois reconfigure o webhook do bot Telegram para a nova URL da aplicação (a própria aplicação tem a rota `POST /api/telegram/reconnect`, que faz `setWebhook`). Nenhum Database Webhook do Supabase está em uso.

## 8. Configurar variáveis

Copie `config/environment-variables.example` para `.env` e preencha com os valores do **novo** projeto. Nunca comite o `.env`.

## 9. Atualizar a aplicação

1. Substitua `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
2. Substitua o Google OAuth do broker Lovable (`@lovable.dev/cloud-auth-js`) por `supabase.auth.signInWithOAuth({ provider: 'google' })` — detalhes e arquivos afetados em `auth/auth-migration.md`.
3. Regenere os tipos: `supabase gen types typescript --project-id NOVOREF > src/integrations/supabase/types.ts`.
4. Republique a aplicação e atualize a URL usada pelo cron e pelo webhook do Telegram.
5. Se a extensão Chrome mudar de domínio de API, atualize `extension/src/config.ts`, suba a versão em `extension/public/manifest.json` e gere de novo o ZIP.

## 10. Testar integridade

- Contagem por tabela igual ao `audit-report.md` (use as consultas de validação da seção 1 daquele relatório).
- Totais esperados: **1.485** registros ativos na origem, **23** deliberadamente excluídos
  (`extension_pairing_codes` 12 + `extension_sessions` 11), **1.462** registros exportados —
  o `data.sql` tem exatamente 1.462 comandos `INSERT INTO` (1 por registro).
- `extension_pairing_codes` e `extension_sessions` devem ficar **vazias** no destino: contêm
  credenciais temporárias e não são migradas. Todos os dispositivos com a extensão Chrome
  precisarão refazer o pareamento depois da migração.
- Grants: `grants-original.sql` reproduz o banco atual (inclui `anon`); `grants-hardened.sql` é
  opcional e muda o comportamento. Confira com:
  `select relname, pg_get_userbyid(g.grantee) role, g.privilege_type from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join lateral aclexplode(c.relacl) g where n.nspname='public' and c.relkind='r' order by 1,2;`
- Login por e-mail/senha e por Google.
- Dashboard, Histórico de Apostas, Pendentes de hoje, Análise, Relatórios, Financeiro.
- Registro manual de aposta, scan de print (site) e fluxo completo da extensão (pareamento → scan → confirmação).
- Bot Telegram: vínculo, envio de print, `/hoje`, `/resumo`, lembretes do cron.
- Avatar: exibir, trocar e remover.
- `select * from pg_policies where schemaname='public'` conferindo com `database/policies.sql`.

## 11. Somente então: desconectar o Supabase antigo

Só depois que a etapa 10 passar inteira, em produção, por pelo menos alguns dias de uso real. Mantenha os dumps arquivados antes de qualquer desligamento.
