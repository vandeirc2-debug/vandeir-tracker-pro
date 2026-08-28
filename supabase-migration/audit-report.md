# Relatório de auditoria — Supabase atual

Gerado em 2026-08-28 (UTC) a partir do **banco Supabase ativo** (catálogo `pg_*`, `storage.*`, `auth.*`, `cron.job`).
PostgreSQL 17.6.

Legenda de origem: **[C]** confirmado no banco ativo · **[I]** inferido do código/migrações versionadas.

---

## 1. Tabelas e quantidade de registros **[C]**

| Tabela (`public`) | Linhas | RLS |
|---|---:|---|
| bankrolls | 0 | ✅ |
| bet_ingestions | 13 | ✅ |
| bets | 859 | ✅ |
| bookmaker_aliases | 28 | ✅ |
| bookmakers | 45 | ✅ |
| extension_bet_drafts | 44 | ✅ |
| extension_pairing_codes | 12 | ✅ |
| extension_sessions | 11 | ✅ |
| financial_transactions | 0 | ✅ |
| merge_audit | 3 | ✅ |
| profiles | 1 | ✅ |
| sports | 14 | ✅ |
| telegram_drafts | 90 | ✅ |
| telegram_jobs | 93 | ✅ |
| telegram_links | 1 | ✅ |
| telegram_prefs | 1 | ✅ |
| telegram_sessions | 0 | ✅ |
| telegram_updates | 252 | ✅ |
| tipsters | 18 | ✅ |

**Total: 19 tabelas, 1.598 linhas.** Todas com RLS habilitado.

- Views: **nenhuma** [C]
- Materialized views: **nenhuma** [C]
- Sequences: **nenhuma** (todas as PKs são `uuid`, exceto `telegram_sessions.chat_id`/`telegram_updates.update_id`, que são `bigint` fornecidos pelo Telegram) [C]
- ENUMs: `bet_status` (pendente, green, meio_green, red, meio_red, anulada, cashout) e `financial_transaction_kind` (deposito, saque, ajuste) [C]
- FKs: 30, todas para `auth.users(id)` ou tabelas de `public` [C]
- Constraints CHECK: 1 (`bookmaker_aliases_kind_check`) [C]
- Índices: 46 (PK/UNIQUE + 15 índices auxiliares) [C]
- Tabela extra fora do inventário: `public.http_request_queue` pertence à extensão `pg_net` e **não** deve ser migrada manualmente [C]

## 2. Grants **[C]**

No projeto atual, `anon`, `authenticated` e `service_role` têm todos os privilégios de tabela em `public` (padrão do Lovable Cloud); a segurança real vem do RLS. Nos arquivos gerados os grants foram **reduzidos ao mínimo necessário** (`authenticated` com CRUD, `service_role` com ALL, sem `anon`), porque nenhuma policy concede acesso a `anon`. Isso é um endurecimento intencional, não uma divergência acidental.

## 3. Functions **[C]**

| Função | Retorno | Security | search_path |
|---|---|---|---|
| `check_bookmaker_alias_owner()` | trigger | INVOKER | public |
| `claim_extension_pairing_code(_code_hash text)` | uuid | **DEFINER** | public |
| `compute_bet_profit()` | trigger | INVOKER | public |
| `merge_lookup_entity(_entity text, _source uuid, _target uuid)` | integer | **DEFINER** | public |
| `normalize_name(_name text)` | text | INVOKER (IMMUTABLE) | public |
| `set_updated_at()` | trigger | INVOKER | public |

Nenhuma procedure (`CREATE PROCEDURE`). Código completo em `database/functions.sql`.

## 4. Triggers **[C]**

| Tabela | Trigger | Evento |
|---|---|---|
| bets | `bets_profit` | BEFORE INSERT OR UPDATE → `compute_bet_profit()` |
| bets | `bets_updated_at` | BEFORE UPDATE → `set_updated_at()` |
| bookmaker_aliases | `bookmaker_aliases_owner_check` | BEFORE INSERT OR UPDATE → `check_bookmaker_alias_owner()` |
| profiles | `profiles_updated_at` | BEFORE UPDATE → `set_updated_at()` |
| telegram_drafts | `telegram_drafts_updated_at` | BEFORE UPDATE → `set_updated_at()` |
| telegram_jobs | `telegram_jobs_updated_at` | BEFORE UPDATE → `set_updated_at()` |
| telegram_prefs | `telegram_prefs_updated_at` | BEFORE UPDATE → `set_updated_at()` |
| telegram_sessions | `telegram_sessions_updated_at` | BEFORE UPDATE → `set_updated_at()` |

**Nenhum trigger em `auth.users`** [C] — o perfil é criado pela aplicação (`useProfile` em `src/lib/queries.ts`), não por trigger de banco. Isso é relevante: não existe `handle_new_user()` para recriar.

## 5. Policies RLS **[C]**

19 policies em `public`, todas restritas ao role `authenticated` e todas baseadas em `auth.uid()`:

- `ALL` (USING + WITH CHECK `auth.uid() = user_id`): bankrolls, bets, bookmaker_aliases, bookmakers, financial_transactions, sports, telegram_links, telegram_prefs, tipsters
- `ALL` com `auth.uid() = id`: profiles
- `SELECT` somente: bet_ingestions, extension_bet_drafts, extension_pairing_codes, extension_sessions, telegram_drafts, telegram_jobs, merge_audit
- `INSERT` somente: merge_audit
- `UPDATE` somente: extension_sessions (revogação)
- **Sem nenhuma policy** (RLS ligado, acesso só via `service_role`): `telegram_sessions`, `telegram_updates`

Nenhuma policy concede acesso a `anon`. Escritas em tabelas de Telegram/extensão acontecem por rotas de servidor usando `service_role`.

## 6. Buckets e arquivos **[C]**

| Bucket | Público | Limite | MIME permitidos | Arquivos | Tamanho |
|---|---|---|---|---|---|
| `avatars` | **não** (privado) | 5.000.000 B (~5 MB) | (sem restrição) | 1 | 53.409 B |

4 policies em `storage.objects` (SELECT/INSERT/UPDATE/DELETE), todas exigindo `bucket_id = 'avatars'` e `(storage.foldername(name))[1] = auth.uid()::text`. Detalhes e SQL em `storage/storage-config.md`.

## 7. Extensões **[C]**

`plpgsql` (pg_catalog), `pg_stat_statements` 1.11, `uuid-ossp` 1.1, `pgcrypto` 1.3 (schema `extensions`), `supabase_vault` 0.3.1, `pg_cron` 1.6.4, `pg_net` 0.20.4 (schema `public`).

## 8. Cron jobs **[C]**

| Job | Schedule | Ativo | Ação |
|---|---|---|---|
| `telegram-reminders` | `5 * * * *` (hora em hora) | sim | `net.http_post` para `…lovable.app/api/public/telegram/reminders` com header `apikey` e body `{"source":"cron"}` |

O comando atual embute a URL do projeto Lovable e a publishable key. Na migração, ambos precisam ser trocados (script com placeholders em `README-MIGRATION.md`, etapa 7). Fila `pg_net`: 0 requisições pendentes.

## 9. Edge Functions

**Nenhuma Edge Function Supabase existe** [C: nenhum deploy; I: não há diretório `supabase/functions/`]. A pasta `edge-functions/` desta migração contém apenas um `README.md` registrando isso.

Toda a lógica de servidor roda na própria aplicação (TanStack Start), como **dependência da aplicação**, não do Supabase:

| Rota | Papel |
|---|---|
| `POST /api/public/telegram/webhook` | webhook do bot Telegram (público) |
| `POST /api/public/telegram/reminders` | alvo do cron de lembretes (público, autenticado por segredo) |
| `POST /api/telegram/reconnect` | reconfigura o `setWebhook` do bot |
| `POST /api/telegram/retry` | reprocessa uma print com falha |
| `POST /api/bets/scan` | leitura de print no site |
| `POST /api/extension/pairing-code`, `/api/extension/pair`, `/api/extension/revoke` | pareamento da extensão Chrome |
| `POST /api/extension/bets/scan`, `/api/extension/bets/confirm` | scan e confirmação via extensão |
| `GET /api/extension/lookups` | cadastros/aliases para a extensão |

## 10. Realtime, Vault, Webhooks **[C]**

- Publicação `supabase_realtime` existe, mas **sem nenhuma tabela** — Realtime não é usado.
- Vault: **0 segredos**.
- Database Webhooks: nenhum (não há triggers `supabase_functions.http_request`).
- RPC exposta via Data API: `merge_lookup_entity` e `claim_extension_pairing_code`.

## 11. Auth **[C]**

- 1 usuário; 1 identidade com provider `email`.
- Nenhuma identidade `google` registrada até agora, apesar de o login Google estar habilitado na interface (via broker Lovable).
- Sem triggers em `auth`. Metadata (`full_name`) é lida pela aplicação ao criar o perfil.
- Nenhuma senha, hash ou token foi exportado.

## 12. Dependências externas

| Dependência | Uso | Ação na migração |
|---|---|---|
| Telegram Bot API (`@Nougat32_3_bot`) | webhook, prints, relatórios, lembretes | novo `TELEGRAM_BOT_TOKEN` no ambiente + `setWebhook` para a nova URL |
| Lovable AI Gateway (`LOVABLE_API_KEY`) | leitura de prints de aposta (odds, turbo, stake) | **substituir por provedor próprio** — ver riscos |
| `@lovable.dev/cloud-auth-js` | broker do Google OAuth | trocar por `signInWithOAuth` nativo do Supabase |
| Extensão Chrome | scan/confirmação de apostas | atualizar URL de API, versão e ZIP |
| Lovable Cloud hosting | rotas de servidor `/api/*` | a nova hospedagem precisa servir as mesmas rotas |

## 13. Itens que **não** são exportáveis automaticamente

1. Senhas/hashes de `auth.users` — só migram por dump direto de `auth` com acesso à senha do banco de origem, ou por reset de senha.
2. Chaves e segredos (`SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY`, `TELEGRAM_BOT_TOKEN`, `LOVABLE_CRON_SECRET`) — no Lovable Cloud o service role key e a senha do banco não são acessíveis; precisam ser recriados no novo projeto.
3. Arquivos binários do Storage (1 avatar) — cópia por API/CLI, ver `storage/migration-instructions.md`.
4. Configurações do painel Auth (confirmação de e-mail, templates, URLs de redirect, provider Google) — recriar manualmente.
5. `extension_pairing_codes` (12) e `extension_sessions` (11) — **deliberadamente não exportados** em `data.sql`, pois contêm hashes de credenciais de curta duração; a extensão é pareada de novo em segundos.

## 14. Itens que exigem recriação manual

- Extensões `pg_cron` e `pg_net` + o job `telegram-reminders` com a nova URL/key.
- Bucket `avatars` (privado, 5 MB) e suas 4 policies.
- Provider Google no painel Auth + credenciais OAuth próprias no Google Cloud (Client ID/Secret) e URLs de redirect.
- Variáveis de ambiente da aplicação.
- `setWebhook` do bot Telegram.
- Tipos gerados (`src/integrations/supabase/types.ts`).

## 15. Riscos e recursos Lovable que podem parar de funcionar

| Risco | Impacto | Mitigação |
|---|---|---|
| Google OAuth via broker Lovable deixa de existir | login com Google quebra | criar credenciais OAuth próprias, habilitar o provider Google no Supabase e trocar o código de login |
| `LOVABLE_API_KEY` / AI Gateway indisponível fora do Lovable | **leitura de prints para no site e na extensão** (recurso central) | contratar provedor de visão próprio (ex.: OpenAI/Gemini) e ajustar `src/lib/bet-image-parser.server.ts` |
| Rotas `/api/*` dependem da hospedagem | webhook do Telegram, cron e extensão param | manter a aplicação publicada em domínio estável antes de mudar cron/webhook |
| UUID do usuário mudar na migração de Auth | **todos os 1.598 registros ficam órfãos** | migrar Auth preservando UUID, antes de `data.sql` |
| Path do avatar mudar no Storage | avatar quebra (`profiles.avatar_url` guarda o path) | copiar preservando `user_id/arquivo.jpg` |
| Cron com URL/key antigas | lembretes silenciosamente falham | recriar o job e verificar `cron.job_run_details` |
| `service_role` key rotacionada/ausente | rotas de servidor (Telegram/extensão) falham com erro de permissão | configurar a nova key antes de publicar |
| Grants endurecidos (sem `anon`) | leituras anônimas, se algum dia existirem, falham | hoje nenhuma policy usa `anon`; nada a fazer |

---

## Confirmado vs. inferido

**Confirmado no Supabase ativo:** tabelas, colunas, tipos, defaults, NOT NULL, PK/FK/UNIQUE/CHECK, índices, ENUMs, ausência de views/matviews/sequences, contagem de linhas, RLS por tabela, 19 policies com roles/USING/WITH CHECK, 6 funções (código, security, search_path), 8 triggers, grants reais, extensões e versões, job de cron com comando completo, bucket `avatars` (privacidade, limite, 1 objeto, 53.409 B), 4 policies de `storage.objects`, 1 usuário e provider `email`, ausência de triggers em `auth`, publicação Realtime vazia, Vault vazio, fila `pg_net` vazia, ausência de Database Webhooks.

**Inferido do código/migrações versionadas:** ausência de Edge Functions (não há `supabase/functions/`; o deploy também não reporta nenhuma), lista de rotas `/api/*` e seus papéis, quais variáveis de ambiente o código lê, uso de e-mail/senha + Google no `src/routes/auth.tsx`, criação de perfil na aplicação, e o fato de a leitura de prints depender do AI Gateway do Lovable.

**Não inspecionado por decisão de segurança:** conteúdo de senhas/hashes, tokens, valores de secrets e conteúdo binário dos arquivos do Storage.
