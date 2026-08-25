# Vandeir Tracker Pro

Migre este projeto para este workspace Pro como uma cópia independente e não altere, publique, desconecte ou modifique o projeto de origem em hipótese alguma. O novo projeto manterá o mesmo nome Vandeir Tracker

Referências apenas para validação:
- Projeto original: https://lovable.dev/projects/5d4ab848-a4dd-4c7e-98a5-7e3936cbf57e
- Site atual: https://vandeir-keeper.lovable.app

Objetivo:
Criar neste workspace uma cópia completa e funcional do Vandeir Tracker, preservando todas as telas, funcionalidades, rotas, componentes, estilos, regras de negócio, autenticação, integrações, migrations e comportamento do bot.

Banco de dados:
- Crie um NOVO banco de dados no Lovable Cloud para este projeto.
- Não conecte, não altere e não apague o banco de dados do projeto antigo.
- Recrie integralmente o schema do banco a partir das migrations existentes: tabelas, relacionamentos, índices, triggers, funções, políticas RLS e permissões.
- O novo banco deve iniciar vazio; não preciso migrar usuários, apostas ou registros antigos.
- Garanta que login, cadastro e todos os fluxos funcionem usando exclusivamente o novo banco.

Telegram:
- Já criei o novo bot: @Nougat32_3_bot.
- Não reutilize o bot, token, conexão ou webhook antigo.
- Configure este bot apenas pelo conector seguro/secrets deste novo workspace. Nunca peça ou grave token no código, no frontend ou no chat.
- Atualize a interface para mostrar @Nougat32_3_bot no lugar do bot anterior.
- Preserve todos os recursos atuais: vínculo por código, processamento de prints de apostas, leitura por IA, fila, comandos, edição, listagem e botões de Green, Red, Meio Green, Meio Red, Void/Anulada e Cashout.
- Remova qualquer URL fixa antiga de Vercel ou domínio anterior usada pelo Telegram.
- Após publicar este projeto, configure o recebimento de mensagens usando a URL e o método suportados neste novo ambiente. Evite mensagens duplicadas.

Segurança e configuração:
- Recrie todas as configurações necessárias exclusivamente no novo workspace.
- Mantenha segredos e credenciais somente em Secrets/Connectors.
- Configure corretamente as chaves necessárias para Supabase, IA e Telegram no novo ambiente.
- Não exponha tokens, service-role keys ou qualquer segredo no código.

Validação antes de concluir:
1. Teste cadastro, login e logout no novo banco.
2. Teste dashboard, apostas, bancas, casas de apostas, tipsters, cadastros, financeiro, relatórios, análises e tutoriais.
3. Teste criação, edição e atualização de status de apostas.
4. Teste o vínculo com @Nougat32_3_bot.
5. Teste envio de imagem pelo bot, leitura da aposta, gravação no banco e botões de status.
6. Publique apenas a cópia nova e confirme que o projeto antigo continua sem mudanças.

Ao finalizar, entregue:
- URL publicada do novo projeto;
- confirmação de que o banco novo foi criado;
- lista dos secrets/conectores que ainda preciso preencher;
- instruções curtas para eu conectar o token do @Nougat32_3_bot e fazer o teste final.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/3043ee6e-3179-4090-9098-89dbcd55624f).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
