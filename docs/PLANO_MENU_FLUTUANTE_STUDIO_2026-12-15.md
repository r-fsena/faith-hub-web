# Plano de implementação — navegação flutuante do Studio

**Data:** 15/12/2026 · **Fuso:** America/Sao_Paulo
**Objetivo:** implementar a experiência aprovada no localhost e preparar sua publicação e ativação em produção ainda hoje, condicionadas aos critérios desta entrega.
**Estado deste documento:** plano aprovado para implementação. Componentes definitivos e operação de configuração implementados e validados localmente em 15/12; publicação e ativação permanecem etapas distintas. Ver [registro da implementação](IMPLEMENTACAO_MENU_FLUTUANTE_STUDIO_2026-12-15.md).

## 1. Resultado esperado

No computador, o primeiro nível permanece compacto, com ícones. Mouse ou foco pelo teclado mostram o nome da área imediatamente, sem exigir expansão da barra. Um clique abre um painel flutuante identificado pelo nome da área e com seus submenus disponíveis. A seleção navega e fecha o painel; a área ativa e o caminho de navegação continuam visíveis. O conteúdo recupera o espaço da segunda coluna fixa.

No celular, o menu principal mantém os nomes visíveis. A seleção de uma área abre seu painel dentro da largura disponível; a seleção de um destino fecha o painel e a gaveta principal. O toque não depende de dicas exibidas apenas pelo mouse.

Menus, nomes, permissões e destinos partem do catálogo existente. A mudança reorganiza a apresentação da navegação. Não concede novos módulos, acessos ou funcionalidades de negócio.

## 2. Base técnica conferida

| Evidência local | Consequência para a implementação |
| --- | --- |
| `src/components/StudioFlyoutNavigation.tsx` e sua folha de estilo | Implementação definitiva baseada na referência visual aprovada; substituiu o componente experimental. |
| `scripts/preview-studio-navigation.mjs` | Executa a interface com autenticação e dados sintéticos; entrega a configuração sintética do modo no localhost e bloqueia gravações. |
| `src/App.tsx`, `SidebarNav` | O clique atual navega para a raiz da área. A integração definitiva deverá diferenciar abrir área e selecionar destino. |
| `src/components/StudioTwoLevelNavigation.tsx` | Implementa a segunda coluna atual e a preferência de expansão. Deve continuar disponível como alternativa. |
| `src/services/studioNavigation.ts` e `src/config/intelligenceNavigation.ts` | Fonte de áreas, destinos, permissões e visões. Evitar uma segunda lista de navegação. |
| `src/context/FeatureFlagContext.tsx` | Já fornece `useFeatureFlags()`, `isFeatureEnabled()` e `getFeatureConfig()`. |
| `faith-hub-backend/src/services/featureFlagService.ts` | Já resolve `config_payload` por ambiente, organização e unidade e preserva a flag de navegação nos contratos comerciais. |
| Registro `FH-NAV-20261214-001` | Última publicação registrada da navegação: Studio job 164, concluído; referência histórica a reconferir antes da nova publicação. |

A prévia original usava captura global de cliques e identificação pelo texto acessível. Na implementação definitiva, esses atalhos foram substituídos por contexto React, referências e callbacks explícitos. O servidor local agora exercita os mesmos componentes do build normal.

## 3. Decisão de escopo e controle de ativação

**Usar a flag existente `studio.two_level_navigation`, cadastrada em `tenant_feature_flags`, com uma configuração de apresentação.** A melhoria continua vinculada à flag e consumida por `useFeatureFlags()`, conforme `AGENTS.md`. Não é necessário criar uma segunda flag para o mesmo sistema de navegação.

Contrato proposto para `config_payload`:

```json
{
  "navigation_mode": "flyout"
}
```

| Estado resolvido | Interface esperada |
| --- | --- |
| Flag desligada | Caminho alternativo já existente para navegação sem dois níveis. |
| Flag ligada; configuração ausente, inválida ou `navigation_mode: "sidebar"` | Navegação atual de dois níveis com segunda coluna. |
| Flag ligada; `navigation_mode: "flyout"` | Experiência flutuante aprovada. |
| Carregamento ou falha na resolução das flags | Manter o comportamento de segurança atual; nunca ativar o modo flutuante por padrão. |

Isso permite publicar o código mantendo a experiência atual, validar um piloto e depois ativar o modo flutuante. Para reverter a apresentação, restaurar a configuração anterior; não desligar a flag principal como primeira medida, pois isso retornaria a uma navegação diferente da atual de dois níveis.

**Impacto previsto:** publicação do Studio e alteração controlada apenas da configuração dessa flag. Não há migração de schema, nova rota ou necessidade prevista de publicar Lambdas, PWA ou site. A operação de configuração exige registro de escopo, autorização e reversão. Se a implementação revelar necessidade de mudar o backend em execução, revisar o plano e o impacto antes da publicação.

## 4. Implementação definitiva

### 4.1. Estado e integração

1. Criar branch de entrega a partir da `main` atual, preservando a prévia e os trabalhos locais não relacionados. Comparar a candidata com a versão efetivamente publicada antes da liberação.
2. Resolver o modo de navegação em uma função tipada e testável: comportamento atual como padrão, `flyout` somente quando explicitamente configurado e a flag estiver ligada.
3. Integrar `SidebarNav`, painel flutuante e layout por propriedades/callbacks. Usar a chave técnica da área, referências dos botões e um único estado de área aberta. Não localizar áreas pelos rótulos nem interceptar a navegação por um listener global de clique.
4. Compartilhar a montagem dos itens entre o painel atual e o flutuante, incluindo Kids, visões de Inteligência e verificações de acesso. Evitar alterações no catálogo de permissões e nos rótulos existentes.
5. Renderizar apenas a navegação correspondente ao modo ativo. No modo flutuante, manter a barra compacta e remover o controle de expansão que deixa de ter efeito. Preservar a preferência anterior para quando o usuário voltar ao modo com coluna.
6. Fechar o painel ao selecionar um destino, navegar por outra entrada, usar o histórico, trocar igreja/unidade, sair da conta ou perder acesso à área. Não reutilizar estado de uma organização em outra.
7. Garantir que atalhos, favoritos, busca global, breadcrumb e links diretos continuem navegando pelo mesmo fluxo já existente.

### 4.2. Comportamentos para fluidez

| Ação | Resposta esperada |
| --- | --- |
| Mouse ou foco em ícone no desktop | Nome da área visível imediatamente, sem alterar rota ou abrir painel. |
| Clique, Enter ou Espaço no ícone | Abre os submenus dessa área. Não navega primeiro para uma tela intermediária. |
| Clique no mesmo ícone com painel aberto | Fecha o painel. |
| Clique em outra área | Troca diretamente o conteúdo do painel, sem empilhar camadas. |
| Área sem submenus, como Início | Navega diretamente; evita um painel contendo apenas uma opção. Esse é um refinamento em relação à prévia. |
| Seleção de submenu | Navega uma única vez, fecha o painel e mantém URL, breadcrumb e área ativa coerentes. No celular, fecha também a gaveta principal. |
| Escape ou botão fechar | Fecha e devolve o foco ao botão que abriu o painel. |
| Clique fora | Fecha sem impedir o clique legítimo no restante da interface. |
| Voltar/avançar, atualização ou link direto | Restaura destino e visão de Inteligência corretos, sem reabrir painel antigo. |

Abrir uma área não deve remontar o conteúdo atual nem apagar um formulário ainda em edição. Selecionar outro destino deve respeitar os controles de saída já existentes nas telas; não acrescentar avisos de confirmação a toda navegação.

### 4.3. Acessibilidade e posicionamento

- Botões com nome acessível, estado expandido e associação ao painel. Indicação visual distinta para área atual e área apenas aberta para consulta.
- Dicas de texto tanto para mouse quanto para foco, sem duplicação com o tooltip nativo do navegador.
- Desktop com painel não modal e navegação por Tab previsível; fechamento ao sair do conjunto de controles, sem prender o usuário. Evitar `role="menu"` se a interação implementada for de navegação comum com Tab.
- No celular, tratar o painel sobreposto como modal: conter o foco, impedir interação e rolagem do fundo e restaurar o foco ao fechar. O fechamento do painel deve permitir retornar ao menu principal.
- Depois de navegar por teclado, encaminhar o foco ao título ou à região principal do destino. O retorno ao botão de origem aplica-se ao fechamento sem navegação.
- Calcular posição a partir do botão e da largura real da barra. Reposicionar em resize, zoom e rolagem; limitar o painel à janela e permitir rolagem interna em listas extensas.
- Conferir telas de 1440, 1280 e 1024 px, celulares de 390 e 360 px, zoom de 200%, estados vazios e preferência por movimento reduzido. Nenhuma animação deve atrasar o acesso aos itens.

## 5. Critérios de aceite e validação

| Frente | Evidência exigida |
| --- | --- |
| Apresentação | Capturas da versão definitiva: desktop fechado/aberto, área com muitos itens e celular. Sem segunda coluna no modo flutuante, sem cortes do painel. |
| Acesso | Todos os destinos continuam associados a uma área; filtros por perfil, módulo e unidade iguais aos atuais. Testar Kids como único módulo e perfis financeiros com acesso restrito. |
| Perfis | Conferir SUPERADMIN, PASTOR, ADMIN, TREASURER, LEADER, VOLUNTEER e MEMBER conforme elegibilidade real para o Studio. Perfil sem acesso continua sem acesso. |
| Interação | Mouse, teclado e toque; alternância entre áreas, fechamento, foco, histórico, atualização, links diretos e seleção de visão de Inteligência. Sem erros de JavaScript. |
| Contexto | Troca de igreja/unidade e logout não preservam painel ou destino indevidos. |
| Configuração | Testar os modos atual/flutuante, flag desligada, configuração ausente/inválida e overrides por tenant, unidade e ambiente. Ativar o modo não pode habilitar módulos. |
| Alternativa de recuperação | Desativar somente o modo flutuante restaura a coluna atual; voltar a ativar não depende de limpar o navegador. |
| Isolamento da prévia | Bundle normal sem autenticação fictícia, fixtures, banners ou bypass do servidor experimental. |
| Qualidade | Tipagem e builds obrigatórios aprovados, CI no SHA candidato, lint dos arquivos alterados sem erros introduzidos. Registrar separadamente eventual dívida preexistente, sem suprimir regras para aprovar a mudança. |

Executar obrigatoriamente após a implementação final:

```bash
cd faith-hub-backend && npx tsc --noEmit
cd ../faith-hub-web && npm run build
cd ../faith-hub-pwa && npm run build
```

Executar os testes de navegação existentes e adaptar `tests/studio-flyout.browser.cjs` para testar os componentes definitivos, sem depender da substituição experimental. Cobrir os comportamentos acima com dados sintéticos e requisições de negócio bloqueadas fora do servidor local.

Acrescentar testes isolados para a resolução da configuração e para a operação de ativação/reversão. Se forem alterados scripts do backend ou controles de release, executar também `npm test` no backend. Nenhum desses testes deve gravar nas APIs legadas `dev`/`prod`, que atendem infraestrutura real.

## 6. Ativação, publicação e reversão

### 6.1. Preparar antes da aprovação final

1. Finalizar implementação, diff, PR e checks dos SHAs efetivos. Atualizar referências de repositórios irmãos no CI apenas se a entrega exigir.
2. Criar checkout de liberação limpo, separado do desenvolvimento, com Node 22 e dependências dos lockfiles. Manter os guards de dependências e publicação.
3. Reconferir baseline atual: Studio implantado, `main`, ausência de jobs concorrentes e autobuild/criação automática de branches/previews desligados. O registro de 14/12 é referência, não substitui essa leitura atual.
4. Preparar operação específica de configuração com modo de planejamento, escopo explícito, backup privado, proteção contra mudanças concorrentes e auditoria. Registrar os valores completos anteriores de cada linha afetada, inclusive ausência da linha e conteúdo de `config_payload`.
5. Fazer merge apenas do campo `navigation_mode`, preservando demais propriedades da configuração, booleanos, overrides e flags de negócio. Não reutilizar o script booleano `set-studio-navigation-rollout.cjs` sem adaptação: ele altera `is_enabled`, e a reversão proposta aqui é de configuração.
6. Testar a operação e sua reversão em conexão simulada ou banco local descartável. Não usar RDS ou stages legados como homologação isolada.
7. Preparar manifesto com SHAs completos dos quatro repositórios, CI, alvo `studio`, baseline, impacto e reversão. Os SHAs ainda serão determinados pela implementação; não antecipar valores ou preencher referências fictícias.
8. Apresentar um único pacote final para decisão de publicação: versão revisável, evidências, piloto identificado por `organization_id`/unidade, expansão pretendida e reversão. Conforme `AGENTS.md` e o fluxo formal, a aprovação deve abranger o deploy do Studio e as alterações de configuração, inclusive recuperação. A autorização histórica de outra release não deve ser reaproveitada como autorização desta.

### 6.2. Ordem de liberação proposta

1. **Publicar o Studio com a configuração atual preservada.** Executar preflight e o publicador formal `scripts/release-amplify.cjs`, com manifesto aprovado. Aguardar o job terminar em `SUCCEED`; comprovar SHA pelo guard e arquivos servidos.
2. **Ativar o piloto identificado em produção**, alterando apenas `navigation_mode` no escopo autorizado. Fazer leitura autenticada da configuração e avaliação visual da navegação, sem cadastrar, editar ou excluir dados reais para testar.
3. **Conferir critérios do piloto:** abertura, seleção, nomes, foco, mobile, links diretos e ausência de erros. Se houver bloqueio de uso, conter a expansão e aplicar a recuperação aprovada.
4. **Expandir para o escopo global de `production`**, após aprovação funcional do piloto e dentro do escopo autorizado. Preservar overrides de tenant/campus, especialmente negativas e preferências explícitas por `sidebar`. Não habilitar em `all`, `development` ou `staging` por conveniência.
5. **Remover somente overrides temporários criados para o piloto**, quando necessário, restaurando o estado anterior com conferência de concorrência. Não apagar overrides preexistentes.
6. **Verificar leitura final e navegação** para tenants representativos, unidades, planos e negativas explícitas. Comparar os demais flags antes/depois, incluindo ofertas de pequenos grupos, cujo estado deve permanecer inalterado.
7. **Observar a entrega por 20–30 minutos**, usando logs e sinais existentes e a revisão do produto. Esse período é uma janela operacional proposta, não uma garantia estatística. Registrar falhas, caso ocorram, e concluir somente com resultado funcional aceito.

A configuração será refletida quando as flags forem recarregadas; não prometer atualização instantânea de abas já abertas sem verificar o mecanismo atual. Orientar atualização da página na conferência do piloto e testar a recuperação também após essa recarga.

### 6.3. Recuperação

**Primeira medida:** restaurar a configuração anterior nos exatos escopos alterados, preservando o booleano da flag principal. Em caso de ativação global, usar `navigation_mode: "sidebar"` como contenção explicitamente aprovada se necessário; depois reconciliar o backup. Rever também o override temporário do piloto para não deixar uma organização no modo problemático.

O procedimento deve comparar a linha atual com a que esta release gravou antes de restaurá-la. Divergência concorrente exige avaliação; não sobrescrever uma decisão posterior do administrador. Toda recuperação deve ser auditada e verificada por leitura e interface.

**Se o problema afetar a aplicação mesmo no modo atual:** preparar commit de reversão e nova liberação do Studio pelo mesmo fluxo de manifesto, CI e guards. Não fazer force push, reabrir autobuild ou restaurar banco para desfazer uma mudança de navegação. Nenhum dado de negócio deve ser revertido nesta entrega.

## 7. Sequência de trabalho para hoje

Estimativa de planejamento: **4–6 horas de trabalho técnico**, mais a duração variável de CI, build/publicação e revisão final do produto. Não representa agendamento nem garantia de horário. A primeira atualização após iniciar a implementação deve confirmar a estimativa com base no diff e nos checks atuais.

| Ordem | Etapa | Duração estimada | Saída para avançar |
| --- | --- | --- | --- |
| 1 | Baseline, branch e contrato do modo | 20–30 min | Escopo e comportamento fechados. |
| 2 | Integração React, layout, foco e responsividade | 90–150 min | Candidata funcional na prévia local. |
| 3 | Testes, operação de configuração e recuperação | 60–90 min | Critérios de aceite e gates aprovados. |
| 4 | Revisão, PR/CI, checkout e manifesto | 30–45 min, além da espera do CI | Pacote concreto para aprovação final. |
| 5 | Publicação, piloto e expansão | 20–40 min, além da espera do Amplify | Versão servida e configuração verificada. |
| 6 | Observação e encerramento | 20–30 min | Evidência e aceite final. |

Para manter o fluxo fluido: executar decisões rotineiras dentro deste escopo sem novas rodadas de confirmação; dar atualizações por marco; concentrar a decisão de produção no pacote final. Qualquer erro nos gates deve ser corrigido ou ter seu impacto explicitamente resolvido antes de liberar. Se o tempo restante do dia não comportar publicação e verificação completas, informar o impeditivo concreto e preservar a versão atual.

## 8. Entregáveis e definição de concluído

- Componentes definitivos e estilos do menu flutuante, integrados ao catálogo e à navegação existentes.
- Modo atual preservado, configuração tipada, testes de interação e de recuperação.
- Operação revisada de configuração com planejamento, backup e auditoria.
- PR, SHAs, CI, manifesto aprovado, job do Studio concluído e versão servida conferida.
- Registro privado das configurações anteriores/depois, escopos, operador, horários e resultado dos testes de leitura/interface.
- Relatório final para o produto com versão publicada, alcance efetivo, limitações encontradas e caminho de recuperação.

**Concluído** significa implementação publicada, configuração aplicada no escopo autorizado, critérios funcionais aceitos e evidências registradas. Preview aprovada, merge, HTTP 200 e job iniciado isoladamente não encerram a entrega.

## Referências

- [Diretrizes do repositório](../../AGENTS.md).
- [Padrões de segurança](../../SECURITY_STANDARDS.md).
- [Fluxo formal de implementação e publicação](../../faith-hub-backend/docs/FLUXO_IMPLEMENTACAO_E_PUBLICACAO.md).
- [Registro do incidente e confirmação posterior do proprietário](../../faith-hub-backend/docs/DEPENDENCIAS_E_RESPOSTA_INCIDENTE_2026-11-12.md). A confirmação registrada de conclusão é de 17/11; este plano não representa nova auditoria da máquina ou rotação de credenciais.
- [Como executar a prévia local](../src/previews/README.md).
