# Implementação do menu flutuante — 15/12/2026

O Studio agora possui um modo de navegação flutuante baseado na prévia aprovada. O código é selecionado pela configuração da flag existente `studio.two_level_navigation`; o modo atual permanece como padrão quando `navigation_mode` está ausente, inválido ou definido como `sidebar`.

## Comportamento entregue

- Barra compacta no desktop, dicas por mouse e foco, abertura por clique/teclado sem navegação intermediária e seleção de um destino com fechamento automático.
- Início acessado diretamente; catálogo de destinos e permissões compartilhado entre as duas apresentações, incluindo Kids e as visões de Inteligência.
- Escape e botão de fechamento devolvem o foco à origem. Seleção por teclado encaminha o foco ao conteúdo; clique fora não bloqueia a ação no restante da tela.
- Painel não modal no desktop. No celular, painel modal com fundo inativo, contenção do foco e bloqueio/restauração da rolagem; selecionar fecha também a gaveta principal.
- Contexto da navegação reiniciado ao mudar rota/visão, organização, unidade, perfil, permissões ou modo; o conteúdo principal não é remontado para abrir ou fechar o painel.
- Preferência de expansão anterior preservada para recuperação do modo com coluna.

## Validação

Verificações locais executadas na preparação da candidata:

- Tipagem do backend e builds do Studio/PWA.
- Testes de catálogo/resolução de modo e perfis; guard de publicação e política de dependências.
- Chrome: navegação definitiva, sete perfis, Kids como único módulo, Inteligência, histórico/recarga, troca de unidade, encerramento de sessão, configuração inválida, flag desligada e recuperação da preferência anterior.
- Chrome: desktop 1440/1280 e pontos responsivos 1024/390/360, fechamento, dicas dispensáveis e acessíveis ao ponteiro, foco e modalidade.
- Regressão do menu atual com coluna e seletor mobile.
- Lint dos componentes/contexto/serviço novos e do componente compartilhado aprovado. `App.tsx` mantém os mesmos 28 erros e 4 avisos preexistentes, sem mensagens introduzidas; a comparação normaliza mensagem/regra/severidade e ignora deslocamento de linhas.
- Bundle normal sem sessão fictícia, fixtures e banner da prévia local.

O backend contém uma operação independente de configuração, sem alteração de Lambdas, schema ou endpoints. Seus testes usam conexão simulada e cobrem escopo, negativas, concorrência, evidência, auditoria e recuperação. Ver [procedimento operacional](../../faith-hub-backend/docs/OPERACAO_MENU_FLUTUANTE_STUDIO.md).

## Conferir localmente

Na pasta `faith-hub-web`, com Node 22:

```bash
npm run preview:navigation:flyout
npm run test:navigation
npm run test:navigation:flyout
```

Prévia: http://127.0.0.1:5196/?tab=membros. Dados sintéticos, gravações bloqueadas. O servidor local usa os componentes definitivos e configura somente a resposta fictícia de flags; não substitui componentes do aplicativo.

## Estado da liberação

Implementação local e revisão concluídas. PR/CI, manifesto aprovado, publicação e ativação devem ser comprovados pelos registros da release; este documento não os presume concluídos. Na preparação de 15/12, a consulta ao Amplify identificou o último job do Studio como 164 (`SUCCEED`), sem novo job em andamento, e controles de publicação automática desligados. Esses estados devem ser reconferidos no preflight.

Somente o Studio precisa de publicação. Ativar `navigation_mode: flyout` é uma operação posterior e específica por escopo, com backup e auditoria. Restaurar a configuração ou aplicar `sidebar` permite recuperar a apresentação atual sem novo deploy; considerar a herança de configurações ao reconciliar o piloto. Demais flags, módulos e dados de negócio devem permanecer preservados.

O [plano de implementação](PLANO_MENU_FLUTUANTE_STUDIO_2026-12-15.md) registra sequência, critérios de aceite e autorização final prevista pelo fluxo do projeto.
