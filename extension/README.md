# Extensão Chrome — Vandeir Tracker (MVP)

Extensão independente que consome apenas os endpoints públicos da extensão do Vandeir Tracker Pro.

## Build

```bash
npm run build:extension
```

Gera `extension/dist` com `manifest.json`, `popup.html`, JS/CSS compilados e ícones na raiz.

## Instalar (modo desenvolvedor)

1. Rode o build acima.
2. Abra `chrome://extensions`.
3. Ative **Modo do desenvolvedor**.
4. Clique em **Carregar sem compactação** e selecione a pasta `extension/dist`.

## Conectar

1. No Vandeir Tracker, abra **Cadastros** e gere um código temporário da extensão.
2. Abra o popup da extensão e informe o código.
3. O token fica somente em `chrome.storage.local`. "Desconectar" chama `/api/extension/revoke`.

## Fluxo

print (arrastar, escolher ou Ctrl+V) → `POST /api/extension/bets/scan` → revisão editável →
`POST /api/extension/bets/confirm` → aposta com `source: "extension"` e `status: "pendente"`.

Duplicidades retornam motivos; "Registrar mesmo assim" reenvia `confirm` com `force: true`.

## Configuração

A URL da API fica somente em `src/config.ts`. O bundle não contém `localhost`, segredos,
chaves administrativas nem `user_id`.
