# Experimento local: menu flutuante

Na pasta `faith-hub-web`, com Node 22:

```bash
npm run preview:navigation:flyout
```

Abra http://127.0.0.1:5196/?tab=membros. A sessão, a organização e os dados são fictícios. O servidor aceita apenas leituras nas rotas de demonstração; alterações retornam HTTP 405.

- Passe o mouse ou use o teclado para identificar os ícones.
- Clique em uma área para abrir seus submenus sobre o conteúdo.
- Selecione uma seção para navegar e fechar o painel.
- Use Escape, o botão fechar ou clique fora para dispensar o painel.
- No celular, abra primeiro o menu principal.

A variante reutiliza o catálogo, as permissões e as flags existentes do Studio. O servidor usa os componentes definitivos de `App.tsx` e entrega a configuração `navigation_mode: "flyout"` apenas pelos dados sintéticos. O build normal escolhe o modo pela configuração real da flag existente; a ausência da configuração mantém o menu atual. Não altera flags, dados ou configuração de produção.

Validação das interações em Chrome local:

```bash
node tests/studio-flyout.browser.cjs
```

O teste usa a porta 5197, bloqueia requisições externas e salva capturas em `/private/tmp/faith-studio-flyout`.
