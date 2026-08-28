# Storage — configuração confirmada

Levantado diretamente de `storage.buckets`, `storage.objects` e `pg_policies` no projeto ativo.

## Bucket

| Campo | Valor |
|---|---|
| `id` / `name` | `avatars` |
| `public` | `false` (**privado** — acesso só por URL assinada) |
| `file_size_limit` | `5000000` bytes (~5 MB) |
| `allowed_mime_types` | `NULL` (sem restrição) |
| Objetos | 1 |
| Tamanho total | 53.409 bytes |

Único bucket do projeto. Não há buckets públicos.

## Convenção de caminho (importante)

Os arquivos são gravados como `"<user_id>/avatar-<timestamp>.<ext>"` e o **caminho** (não a URL) é salvo em `public.profiles.avatar_url`. A aplicação gera uma URL assinada de 4 horas via `createSignedUrl`. Portanto o caminho precisa ser reproduzido **exatamente** no novo projeto, senão o avatar quebra.

## Recriação do bucket

Via CLI/API (preferível a SQL, pois `storage.buckets` costuma ser bloqueado):

```bash
curl -X POST "https://NOVOREF.supabase.co/storage/v1/bucket" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{"id":"avatars","name":"avatars","public":false,"file_size_limit":5000000}'
```

Ou pelo painel: Storage → New bucket → nome `avatars`, **Public desmarcado**, file size limit `5 MB`.

## Policies de `storage.objects` (recriação)

As quatro policies abaixo reproduzem exatamente as do projeto atual: cada usuário só acessa a própria pasta.

```sql
CREATE POLICY "avatar read own" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "avatar insert own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "avatar update own" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "avatar delete own" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
```

RLS já está habilitado em `storage.objects` por padrão no Supabase.
