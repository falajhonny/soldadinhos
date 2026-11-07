# Soldadinhos: Guerra no Quintal

Jogo de artilharia por turnos com soldadinhos de plástico verdes contra cáqui, em pixel art de
Game Boy Advance, com menus no estilo Pokémon FireRed. Uma criança gigante monta o campo, observa
ao fundo e reage às jogadas.

Reescrita de produção do MVP (um HTML de ~2.000 linhas), seguindo a especificação de handoff:
TypeScript + Phaser 4 + Vite, sem backend, mobile primeiro, pronta para virar app com Capacitor.

## Estado: Marco 1 (M1) completo

O M1 da especificação pede núcleo determinístico, 4 funções básicas, mapa Quintal, CPU Sargento e
controles GBA. Está entregue, e mais do que isso: as 8 funções de soldado, os 2 veículos, os 4
mapas, doutrinas, vigia, marcação, combo, moral, efetividade, fogo, clima, modos e morte súbita já
funcionam. O que falta para a paridade total está em [DECISIONS.md](DECISIONS.md).

| Item | Valor |
| --- | --- |
| Testes de núcleo (Vitest) | 220 passando, incluindo partidas completas em todos os mapas e modos |
| Cobertura do núcleo (`src/core`) | 98,7% instruções, 96,1% desvios, 100% funções, 99,4% linhas |
| Navegador (Playwright) | 7 passando: partida de 10 turnos, abertura, colete, Porta-aviões e música |
| Typecheck e lint | limpos |
| Bundle | 115 kB do jogo + 1,39 MB de Phaser (372 kB gzip) |

## Rodar

```bash
npm install
npm run dev        # http://localhost:5173
```

Outros comandos:

```bash
npm run build      # typecheck + build de produção em dist/
npm run preview    # serve o build
npm test           # testes do núcleo (Vitest)
npm run coverage   # testes do núcleo com cobertura (relatório em coverage/)
npm run test:e2e   # testes de navegador (Playwright)
npm run lint       # ESLint com regras que usam tipos
npm run format     # Prettier
node scripts/make-icons.mjs   # regera os ícones do PWA
node scripts/shot.mjs         # capturas de tela do jogo rodando
```

Para empacotar como app Android, depois de `npm run build`:

```bash
npx cap add android
npm run cap:sync
```

## Dois layouts

O jogo detecta onde está rodando e se adapta. Os gráficos são os mesmos nos dois; o que muda é o
enquadramento e o controle.

| | Celular | Desktop |
| --- | --- | --- |
| Tela do jogo | dentro da moldura do Game Boy Advance | janela inteira |
| Resolução interna | 240 x 224 (retrato) | 384 x 216 (16:9) |
| Controles | botões de GBA na tela | teclado, com legenda no canto |

384 x 216 escala por número inteiro em 1080p (5x), então o pixel fica quadrado em vez de borrado.
A altura veio da referência de arte: lá a cena tem ~220 pixels lógicos e o soldado ocupa ~10% dela. O botão no canto superior direito troca de modo na mão, e a escolha
fica salva.

## Controles

| Botão | Na batalha | Teclado |
| --- | --- | --- |
| ◀ ▶ | andar, mover alvo ou dirigir o veículo | setas, A e D |
| ▲ ▼ | mirar; o engenheiro troca o projeto | setas, W e S |
| A | atirar (segurar carrega a força) | X ou espaço |
| B | pular | Z ou Enter |
| L | mochila: escolher o soldado do reforço (paraquedista) | Q ou L |
| R | especial da função (vigia, marcar, consertar, sair do tanque/submarino) | E |
| SELECT | próximo soldado | Shift ou Tab |
| START | pausa | Esc ou P |

Arrastar o dedo ou o mouse no mapa move a câmera; um clique marca o alvo do rádio. As teclas 1 a 8
escolhem o soldado direto.

## Arquitetura

A regra central da especificação: **a simulação é determinística e separada da renderização**.

```
src/
├─ core/      simulação pura em TypeScript, sem Phaser e sem DOM
│  ├─ rng.ts        RNG com semente (mulberry32), estado serializável
│  ├─ terrain.ts    bitmap de materiais 512x224, carve, crumble, waterY
│  ├─ levels.ts     monta um mapa a partir do descritor declarativo
│  ├─ physics.ts    unidades, projéteis, colisão por amostragem
│  ├─ combat.ts     dano, explosões, doutrinas, efetividade, combo
│  ├─ turns.ts      máquina de turnos, eventos aleatórios, morte súbita
│  ├─ ai.ts         planejador da CPU, fatiado por quadro
│  ├─ world.ts      passo fixo de 60 Hz sobre o estado
│  └─ types.ts      o estado inteiro, serializável
├─ data/      todos os números da especificação, tipados
├─ render/    cenas Phaser, sprites procedurais, partículas, cenário
├─ ui/        menus FireRed, HUD, controles GBA
├─ audio/     efeitos sintetizados, trilhas gravadas (public/music) e sequenciador
├─ i18n/      pt-BR.json
└─ save/      localStorage com versão de schema
```

O núcleo recebe um `FrameInput` por quadro e devolve o mundo mutado mais uma fila de eventos
(`world.events`). Render e áudio só consomem essa fila: nenhum deles decide nada do jogo. Isso é o
que prepara replay e partida online por turnos — basta transportar o estado e a semente.

Três consequências práticas:

- **Nenhum número mágico espalhado.** Dano, raio, gravidade, vento e custos vivem em `src/data/*.ts`.
  Os testes conferem os valores contra as tabelas da especificação.
- **Terreno destrutível por região suja.** O núcleo marca o retângulo alterado em `world.dirty`; o
  render repinta só ele com `putData` e sobe só ele para a GPU.
- **Pixel art sem arquivo de imagem.** Cada soldado é desenhado pixel a pixel num canvas 40x40, com
  as paletas da especificação. O favicon e os ícones do PWA também são gerados por código
  (`node scripts/make-icons.mjs`).

## O que testar primeiro

Abra o jogo, escolha **Batalha rápida vs CPU** e monte um esquadrão com Granadeiro e Bazuqueiro. Na
tela de esquadrão a doutrina aparece ao vivo: com os dois, você ganha **Artilharia** (+20% de
explosão). Na batalha, mire no bunker de aço cáqui: a granada rompe, o foguete não. É a ideia central
do jogo — nenhuma arma resolve tudo sozinha.

## Fontes

- Especificação completa de handoff (documento Claude Docs).
- MVP de referência: `soldadinhos.html`, o artifact publicado.
- [Phaser 4](https://phaser.io) 4.2.1, [Vite](https://vite.dev) 7, [Vitest](https://vitest.dev) 4,
  [Playwright](https://playwright.dev) 1.64, [Capacitor](https://capacitorjs.com) 8.

## Deploy (GitHub + Netlify)

1. Suba o projeto para um repositório no GitHub (o `.gitignore` já deixa de fora `node_modules`, `dist`, capturas e material de trabalho).
2. No Netlify: **Add new site → Import from Git**, escolha o repositório. O `netlify.toml` já define `npm run build` e a pasta `dist`.
3. Cada `git push` publica uma versão nova.

## Online

ONLINE → CRIAR SALA gera um código de 4 letras; o amigo entra em ONLINE → ENTRAR NA SALA.
A conexão é direta entre os aparelhos (WebRTC via PeerJS; o servidor público do PeerJS só apresenta um ao outro).
Os dois simulam a mesma partida em lockstep; se divergirem, o anfitrião manda uma cópia do estado.
Redes muito restritas (algumas operadoras móveis) podem precisar de um servidor TURN.
