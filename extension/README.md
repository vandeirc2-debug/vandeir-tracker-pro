# Extensão Chrome — Vandeir Tracker Pro

Extensão MVP para registrar apostas a partir de um print, usando os endpoints seguros do Vandeir Tracker Pro.

URL de produção configurada: `https://vandeir-bot-buddy.lovable.app`

## 1. Instalar dependências

Na raiz do projeto:

```bash
npm install
```

## 2. Gerar a extensão

```bash
npm run build:extension
```

A saída fica em `extension/dist` e contém, na raiz:

- `manifest.json`
- `popup.html`
- `popup.js`
- `popup.css`
- `icons/` (16, 32, 48 e 128 px)

## 3. Instalar localmente no Chrome

1. Abra `chrome://extensions`.
2. Ative o **Modo do desenvolvedor** (canto superior direito).
3. Clique em **Carregar sem compactação**.
4. Selecione a pasta `extension/dist`.
5. Fixe o ícone do **Vandeir Tracker** na barra do Chrome.
6. Abra o Vandeir Tracker e faça login.
7. Vá em **Cadastros → Extensão Chrome**.
8. Clique para **gerar o código** de pareamento (código temporário, expira).
9. Cole o código no popup da extensão e conecte.

Funciona em qualquer navegador Chromium: Chrome, Edge, Brave, Arc, Opera.

## 4. Atualizar a extensão após alterações

1. Execute `npm run build:extension`.
2. Abra `chrome://extensions`.
3. Clique no botão de **recarregar** do cartão da extensão.

Se você mudou o `manifest.json`, recarregar é obrigatório.

## 5. Testar manualmente sem perder dados reais

- Use prints de teste com valores baixos e reconhecíveis (ex.: stake 1, time fictício).
- Ao final do teste, apague a aposta criada em **Histórico de Apostas**.
- Para testar duplicidade, envie o mesmo print duas vezes: a segunda tentativa retorna aviso de possível duplicata e só grava se você escolher **Registrar mesmo assim**.
- Para encerrar o acesso da extensão, use **Desconectar** no popup (revoga a sessão no servidor) ou revogue a sessão em **Cadastros → Extensão Chrome**.

## 6. Gerar um ZIP para a Chrome Web Store (futuro)

O `manifest.json` precisa ficar na **raiz do ZIP** (não dentro de uma subpasta):

```bash
npm run build:extension
cd extension/dist
zip -r ../../vandeir-tracker-extension.zip .
```

Nenhuma publicação foi feita na Chrome Web Store.

## Limitações atuais (MVP)

- Sem captura de área da tela.
- Sem atalho de teclado.
- Sem envio automático de aposta.
- Confirmação manual obrigatória antes de gravar.

## Segurança

- O token de sessão fica **somente** em `chrome.storage.local` (nunca em `localStorage`).
- Imagem, rascunho e estado de revisão ficam em `chrome.storage.session` (memória da sessão).
- Todas as chamadas usam `Authorization: Bearer <token>`.
- Ao receber `401`, a sessão local é limpa automaticamente e o popup volta para a tela de conexão.
- Permissões mínimas: `storage`, `clipboardRead` e host permission apenas para `https://vandeir-bot-buddy.lovable.app/*`.
- Nenhuma chave de serviço, token do Telegram ou `user_id` fixo é embutido no bundle.

## Limites de imagem

- Máximo 4 MB.
- Formatos aceitos: PNG, JPEG/JPG e WebP.
