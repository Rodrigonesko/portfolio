# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Dois públicos com o mesmo peso:

- **Recrutadores e gestores** que avaliam Rodrigo para uma vaga e precisam entender experiência, stack e como falar com ele.
- **Clientes de projetos** (empresas ou pessoas) que podem contratar um sistema, uma integração ou ajuda com infraestrutura.

## Product Purpose

Portfólio pessoal de Rodrigo Onesko Dias, desenvolvedor full stack (JavaScript e TypeScript) e administrador de TI na LPL Seguros. Serve para conseguir tanto vagas quanto trabalhos por fora. O sucesso é o visitante entender o que Rodrigo faz e entrar em contato.

## Positioning

Código mais operação: Rodrigo desenvolve o software e também administra a infraestrutura onde ele roda. É isso que o visitante deve lembrar. O interesse está no ponto em que uma integração precisa funcionar todo dia, para pessoas reais.

## Operating Context

- Site de página única em português (pt-BR).
- **Perfil Profissional** (padrão): sobre, contribuições no GitHub, experiência, formação, projetos, stack e contato.
- **Perfil Pessoal**: sobre, interesses, "agora", criações e contato. Pode ser aberto direto pelo link `?perfil=pessoal`.
- Um único tema, **Oceano**, com versão clara e escura e uma cena animada no fundo. Os temas Dossel e Matcha foram retirados.

## Capabilities and Constraints

- Hoje o site é HTML, CSS e JavaScript puros, sem build (`index.html`, `oceano.js`, `oceano-especies.js` e a pasta `ui/`). Manter assim não foi declarado obrigatório.
- Dependências externas: Google Fonts e a API `github-contributions-api.jogruber.de` para o mapa de contribuições (com mensagem alternativa quando falha).
- Modo claro ou escuro, perfil e pausa da animação ficam salvos em `localStorage`.
- Comentários `EDITAR` em `index.html` marcam o conteúdo que ainda precisa ser preenchido.
- `oceano-lateral.js` não é carregado por `index.html`.
- Em aberto: domínio, hospedagem e idiomas além do português.

## Brand Commitments

Precisam ser preservados em qualquer trabalho de design:

- A **cena ASCII** do Oceano em canvas, com interação pelo cursor.
- Os **dois perfis**, Profissional e Pessoal, inclusive o link `?perfil=pessoal`.
- Os modos **claro e escuro** em cada tema.

## Evidence on Hand

Real:

- Nome, cargo atual (Administrador de TI na LPL Seguros, desde 2024).
- Perfil no GitHub: https://github.com/Rodrigonesko (alimenta o mapa de contribuições).
- Este próprio portfólio, como projeto com código e a cena do Oceano funcionando.

Ainda provisório no site. Não tratar como fato nem completar com dados inventados:

- E-mail (`seu-email@exemplo.com`), LinkedIn e Instagram (`SEU-USUARIO`).
- Cidade e estado.
- Foto (aparece o monograma "RO").
- Experiência anterior (empresa e datas `20XX`).
- Formação e certificações.
- Conteúdo de Interesses e de Agora.
- Links dos projetos (`#`) e os projetos pessoais sem nome.
- Os três projetos profissionais descritos no site são marcados no código como exemplos a substituir.

Não há depoimentos, clientes citados, métricas nem estudos de caso.

## Product Principles

1. Quem avalia para uma vaga e quem procura um prestador precisam, com a mesma facilidade, entender o que Rodrigo faz e como falar com ele.
2. Código e operação aparecem juntos: é o que diferencia o perfil.
3. Nada é inventado: sem dado real, o conteúdo continua visivelmente pendente ou sai da página.
4. A cena do Oceano, os dois perfis e os modos claro e escuro fazem parte do produto e sobrevivem a mudanças de design.

## Accessibility & Inclusion

Nenhum padrão formal foi definido. O site já oferece e deve manter: link para pular ao conteúdo, foco visível, navegação do menu de temas pelo teclado, respeito a "reduzir movimento" e botão para pausar a animação.
