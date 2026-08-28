# Storage — instruções de cópia dos arquivos

Volume atual: **1 arquivo, 53.409 bytes**, no bucket privado `avatars`. A cópia é rápida, mas precisa preservar o caminho.

## Regra de ouro

`public.profiles.avatar_url` guarda o **caminho** do objeto (ex.: `<user_id>/avatar-1750000000000.jpg`), não uma URL.
Copie mantendo o mesmo caminho e o mesmo `user_id` (UUID preservado na migração de Auth). Assim nenhuma referência do banco quebra e não é necessário nenhum `UPDATE` em `profiles`.

## 1. Listar o que existe (somente leitura, no projeto de origem)

```sql
select name, (metadata->>'size')::bigint as bytes, metadata->>'mimetype' as mime, created_at
from storage.objects
where bucket_id = 'avatars'
order by name;
```

## 2. Baixar do projeto antigo

Bucket privado → use a `service_role` key **apenas localmente**, nunca em código versionado.

```bash
export OLD_URL="https://ORIGEM.supabase.co"
export OLD_KEY="<service_role_key_da_origem>"
export OBJ="<user_id>/avatar-<timestamp>.jpg"

mkdir -p ./avatars-backup/$(dirname "$OBJ")
curl -sS -o "./avatars-backup/$OBJ" \
  -H "Authorization: Bearer $OLD_KEY" \
  "$OLD_URL/storage/v1/object/avatars/$OBJ"
```

No Lovable Cloud a `service_role` key não é acessível. Nesse caso, baixe o avatar pela própria aplicação (logue, abra o perfil e salve a imagem exibida) ou simplesmente **reenvie a foto** depois da migração — é 1 arquivo.

## 3. Enviar para o projeto novo

Crie o bucket antes (ver `storage-config.md`).

```bash
export NEW_URL="https://NOVOREF.supabase.co"
export NEW_KEY="<service_role_key_do_novo>"

curl -sS -X POST \
  -H "Authorization: Bearer $NEW_KEY" \
  -H "Content-Type: image/jpeg" \
  --data-binary "@./avatars-backup/$OBJ" \
  "$NEW_URL/storage/v1/object/avatars/$OBJ"
```

Alternativa com a CLI oficial: `supabase storage cp --recursive ss:///avatars ./avatars-backup` na origem e `supabase storage cp --recursive ./avatars-backup ss:///avatars` no destino (requer `supabase link` em cada projeto).

## 4. Validar

```sql
select count(*), sum((metadata->>'size')::bigint) from storage.objects where bucket_id='avatars';
-- esperado: 1 | 53409
```

Depois, na aplicação: abrir o perfil (avatar deve aparecer), trocar a foto e remover a foto. Os três caminhos usam as policies de INSERT/UPDATE/DELETE.

## Observações

- Não exporte nem versione as `service_role` keys usadas acima.
- Se optar por reenviar a foto em vez de copiar, o caminho antigo em `profiles.avatar_url` fica órfão; o upload pela aplicação sobrescreve o campo automaticamente.
- Nenhum outro bucket precisa ser criado.
