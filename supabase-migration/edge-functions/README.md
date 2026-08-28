# Edge Functions

## Resultado da auditoria: **nenhuma Edge Function Supabase existe neste projeto.**

- Não há deploys de Edge Function no projeto Supabase ativo.
- Não existe o diretório `supabase/functions/` no repositório (apenas `supabase/config.toml` e `supabase/migrations/`, com 17 migrações).
- Portanto **não há nada a exportar ou recriar** nesta categoria.

## O que existe no lugar: rotas de servidor da aplicação

A lógica de servidor roda na própria aplicação (TanStack Start), como **dependência da aplicação**, não do Supabase. Ao migrar, essas rotas continuam no código da aplicação; só mudam as variáveis de ambiente e a URL pública.

| Rota | Público? | Papel | Depende de |
|---|---|---|---|
| `POST /api/public/telegram/webhook` | sim | recebe updates do bot Telegram (prints, comandos, edição guiada) | `TELEGRAM_BOT_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY` |
| `POST /api/public/telegram/reminders` | sim (autenticada por segredo) | alvo do cron `telegram-reminders`; lembretes de pendentes, alertas de risco e resumo diário | `LOVABLE_CRON_SECRET`, `TELEGRAM_BOT_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY` |
| `POST /api/telegram/reconnect` | não (Bearer do usuário) | executa `setWebhook` do bot para a URL atual | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_URL`/`APP_URL` |
| `POST /api/telegram/retry` | não (Bearer do usuário) | reprocessa uma print que falhou | `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY` |
| `POST /api/bets/scan` | não (Bearer do usuário) | leitura de print no site (odds, turbo, stake, casa) | `LOVABLE_API_KEY` |
| `POST /api/extension/pairing-code` | não (Bearer do usuário) | gera código de pareamento da extensão |  |
| `POST /api/extension/pair` | sim (troca código por token) | consome o código via `claim_extension_pairing_code` e emite token de sessão | `SUPABASE_SERVICE_ROLE_KEY` |
| `POST /api/extension/revoke` | token da extensão / usuário | revoga sessão da extensão |  |
| `POST /api/extension/bets/scan` | token da extensão | leitura de print pela extensão + detecção de casa | `LOVABLE_API_KEY` |
| `POST /api/extension/bets/confirm` | token da extensão | grava a aposta revisada (antiduplicidade) | `SUPABASE_SERVICE_ROLE_KEY` |
| `GET /api/extension/lookups` | token da extensão | cadastros, aliases e banca efetiva para a extensão |  |

## Se você quiser converter algo para Edge Function no futuro

Não é necessário para a migração. Os dois únicos candidatos naturais seriam `/api/public/telegram/webhook` e `/api/public/telegram/reminders`, que são chamados por serviços externos. Convertê-los exigiria reescrever os módulos `src/lib/telegram*.server.ts` e `src/lib/bet-*.server.ts` para Deno — trabalho considerável e sem ganho, desde que a aplicação continue publicada em um domínio estável.
