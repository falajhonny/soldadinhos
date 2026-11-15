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
| Testes de núcleo (Vitest) | 375 passando, incluindo partidas completas em todos os mapas e modos |
| Cobertura do núcleo (`src/core`) | 98,9% instruções, 96,2% desvios, 100% funções, 99,5% linhas |
| Navegador (Playwright) | 8 passando: partida de 10 turnos, abertura, colete, Porta-aviões, música, álbum e campanha |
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
node scripts/make-icons.mjs   # regera favicon e ícones do PWA (art/icon/soldado-rosto.jpg)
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
| B | pular; com a mochila a jato, segurar sobe | Z ou Enter |
| L | mochila: reforço (paraquedista), mochila a jato ou pá | Q ou L |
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
│  ├─ boss.ts       os 5 chefes da campanha (gato, aspirador, robô, carrinho, irmão)
│  ├─ bossBody.ts   caixa de acerto do chefe, usada por física e combate
│  ├─ album.ts      regras do álbum: figurinhas, raridades e pacotes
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
  as paletas da especificação. O favicon e os ícones do PWA saem do rosto do soldado de bazuca
  (`art/icon/soldado-rosto.jpg`, `node scripts/make-icons.mjs`).

## Campanha, mesa de jantar e álbum

**Operação Casa** tem 5 atos, um chefe por ato. Cada vitória libera o ato seguinte. O chefe joga
depois da escolta cáqui, e a vitória é derrotá-lo (a escolta não conta).

| Ato | Chefe | Mapa | Como vencer |
| --- | --- | --- | --- |
| 1 | Gato | Quintal | Atravessa o mapa derrubando quem estiver no caminho. Quem está na lata ou no tanque escapa. |
| 2 | Aspirador de pó | Quarto | Puxa soldados, caixas e migalhas para o bocal. Algo sólido colado no soldado o protege. |
| 3 | Robô de pilha | Cozinha | A blindagem só cede à granada. Aberta, a bazuca faz 2,2x de dano. Fecha de novo depois de 2 vezes. |
| 4 | Carrinho de controle remoto | Areia | Não para quieto, nem na sua vez. Na dele, arranca, salta rampas e atropela. Mire adiantado. |
| 5 | Irmão mais velho | Mesa de jantar | A mão (a mesma da arrumação) pega o soldado mais forte e joga longe. |

A **Mesa de Jantar** (`mesa`) também entra na batalha rápida. Tem pratos de porcelana, copos de
vidro e saleiros de aço em cima do tampo. Quem passa da borda cai no chão da cozinha e está fora:
soldado, tanque, caixa. O colete volta de paraquedas. A CPU não anda para fora da mesa.

O **álbum de figurinhas** fica no menu inicial. Cada função tem 4 acabamentos: normal (70%),
dourado (12%), transparente (12%) e derretido (6%). Cada chefe derrotado dá também a figurinha dele.
O pacote do fim da partida tem 3 figurinhas na vitória contra a CPU ou na campanha, 1 na derrota e
2 em dois jogadores. As figurinhas novas aparecem na tela de resultado.

## Itens do avião

Além de remédio, munição, ouro, rádio e peças, a caixa do avião pode trazer dois itens. Os dois são
usados pela mochila (L).

| Item | O que faz |
| --- | --- |
| 🎒 Mochila a jato | Voa por até 7 s. Segurar B sobe; soltar paira; ◀▶ voa para os lados. Dá para mirar e atirar do alto. O vento empurra o soldado parado ou voando. Não passa da metade do mapa (linha vermelha) e não sobe além do teto. Voando por cima de um tanque livre, entra nele. Sem combustível, ou com R, desce de paraquedas sem dano. |
| ⛏ Pá | Cada caixa dá 3 cavadas. O soldado cava à frente e abre um buraco do tamanho da cratera da granada. Só cava no chão e não fura aço. |

Os números ficam em `src/data/items.ts`; as regras, em `stepFlight` e `stepDig` (`src/core/world.ts`).

## Trincheira: morteiro, metralhadora, ouriço e mais

O engenheiro tem dez projetos (▲ ▼ troca): sacos de areia, lança-míssil, submarino e os de trincheira abaixo.

| Projeto | Custo | O que faz |
| --- | --- | --- |
| Morteiro | 1 🔧, um vivo por time | Fica fixo no chão e não anda nem pula. Mira só para o alto (40° a 88°). Segure A: a granada sobe alto e cai quase reta, por cima de sacos de areia e paredes. Explosão média. |
| Metralhadora | 1 🔧, uma viva por time | Fica fixa no tripé e mira de −25° a 45°. A: rajada de 6 tiros. No turno do inimigo ela vigia sozinha a mira que ficou e atira em quem se mexer. |
| Ouriço de aço | grátis | Crava um X de aço na frente do engenheiro. Tanque e soldado não passam; explosão que rompe aço abre caminho. |
| Escada | grátis | Encostada na parede da frente (até 40 px). Andando contra a parede, o soldado sobe. Explosão perto derruba. |
| Ponte de tábua | grátis | Na beira do buraco: tábua de madeira de até 48 px. Pega fogo e quebra como madeira. |
| Moto | 1 🔧, uma viva por time | Veículo rápido: anda quase 3 vezes mais longe com o combustível. A: rajada de 3 tiros. |
| Canhão | 1 🔧, um vivo por time | Fixo, mira de −10° a 35°. Segure A: bala rápida e reta. |

Nos mapas também há obstáculos que quebram: cones no quintal (caem com qualquer tiro) e castelos de areia na caixa de
areia (aguentam mais e bloqueiam tiro). Poses novas: o fuzileiro de vigia com a mira baixa fica deitado, e o médico
se abaixa com a maleta perto de colega ferido e depois de atirar o kit.

A guarnição do morteiro e da metralhadora fica meio exposta: bala tira 60% do dano (nos outros veículos, 25%).
Destruídos, explodem e o destroço fica pegando fogo e soltando fumaça. A CPU também monta e usa os três.
O desenho de cada um vem das folhas (`x-mortar`, `x-mg`, `x-hedgehog`, `x-moto`, `x-cannon`, `i-ladder`, `plank`,
`cone`, `castle`, `x-prone`, `x-medic`); a ponte também pega o desenho da tábua; o aço do ouriço tem o contorno do
desenho, então o que a explosão arranca some do desenho também. Regras em `build` e `buildHedgehog`
(`src/core/world.ts`); testes em `tests/core/trench.test.ts`.

## Arte desenhada à mão (sprites)

Soldados, braços com cada arma, tanque, caminhão lança-míssil, submarino, avião, paraquedas, caixas,
projéteis, explosões, fumaça, detritos, fogo, água, interface, antiaéreo, lata, bandeira, objetos do
quintal e as texturas do chão vêm de 15 folhas desenhadas à mão, guardadas em `art/sheets/`. O script `npm run sprites`
transforma as folhas no atlas `public/sprites/atlas.png` e na tabela `src/render/spriteAtlas.ts`.
Ele acha a grade de cada folha, apaga o fundo (magenta, lilás e cinza quadriculado), tira os rótulos,
recorta, reduz e marca os pontos de encaixe (ombro do braço, capacete e base do soldado). Escala e
nomes de cada folha ficam em `art/sheets.json`.

- O palco é desenhado em 2x, então cada pixel do atlas é um pixel da tela.
- O soldado parado ou andando usa o desenho inteiro. Na mira, usa o corpo sem o braço da frente e um
  braço com a arma, que gira no ombro com o ângulo.
- O atlas vem verde. O time cáqui e os veículos sem dono são pintados na hora, pela luz do plástico.
- Fim de partida: quem venceu bate continência, quem perdeu levanta a bandeira branca.
- Depois do tiro cada função tem a sua pose (ajoelhado, deitado, fone no rádio, braço vazio do
  granadeiro); o rádio mira o sinalizador no alvo, o engenheiro gira a chave, quem cava usa a pá, quem
  recua corre e quem está ferido ajoelha.
- Explosões: pequena (morte de soldado), média (granada, foguete) e cogumelo (míssil, bomba), com
  anel de choque, clarão, detritos pelo material do chão (terra, cacos, lascas), poeira, cratera ou
  queimado no chão e coluna de fumaça. Na água, respingo e bolhas.
- O chão das telas clássicas é pintado com as texturas (terra, terra funda, grama, areia, piso da
  cozinha, carpete, aço, madeira, azulejo, blocos, lama e queimado), com bordas desenhadas. As telas
  novas mantêm a paleta delas; nelas só o queimado e a lama usam o desenho.
- Submarino lança míssil (quadro próprio), afunda quando destruído e mostra o periscópio enterrado;
  tanque recua o cano com clarão, solta fumaça do escapamento, fumega quebrado e aparece enterrado.
- Morteiro com dois soldados (clarão e fumaça no tubo), metralhadora no tripé (clarão a cada tiro) e
  ouriço de aço; veículo destruído fica pegando fogo.
- Avião abre a porta antes de soltar a carga, tem sombra no chão; o bombardeiro sai pegando fogo ao
  passar pelo antiaéreo. Paraquedista de fuzil, caixa de paraquedas e paraquedas murcho no chão.
- O teste `tests/render/sprites.test.ts` falha se algum quadro do atlas não for usado pelo desenho.
- Enquanto o atlas não carrega (e nos testes), vale o desenho antigo, feito por código.

### Criança, mãos e interface (`src/render/kidArt.ts`)

| Folha | Onde entra |
| --- | --- |
| `crianca-rosto.jpg` | Rosto atrás da cerca. As órbitas e as sobrancelhas da folha são apagadas no recorte; olhos e boca vêm da folha de expressões. Fica menor e puxado para o azul do céu, como na referência `art/ref/quintal-referencia.jpg`. |
| `crianca-expressoes.jpg` | 8 pares de olhos e 8 bocas, montados por humor: parado (olha para onde vai o tiro, pisca, às vezes mostra a língua), feliz, gargalhada no fim, espanto, tenso, triste e assobiando na marcha da arrumação. |
| `maos.jpg` | Pegando o soldadinho (o soldadinho verde da folha é apagado: a mão segura a unidade de verdade), aberta, esguicho da enchente e joinha. A manga da folha é curta, então cada mão ganha uma manga listrada feita por código: sai do punho na direção do braço, dobra o cotovelo e sobe reta até fora da tela. Vindo da esquerda, a mão espelha. |
| `interface2.jpg` | Barra de força e moldura do minimapa (no atlas). Caixa de diálogo, cartões, caixa escura, barra de vida, medidor e seta do vento, seta vermelha e relógio viram PNGs em `public/ui/` e entram como `border-image` no CSS. |
| `retratos.jpg` | Retrato normal e "em ação" das 8 funções: cartões da partida, escolha do esquadrão e XP da campanha. |
| `icones-itens.jpg` | Arma de cada cartão e os itens da mochila (paraquedas, mochila a jato, pá, peças). |
| `insignias.jpg` | Doutrinas, patentes e a estrela da vitória. |
| `f35.jpg` | Poses do caça F-35 (nivelado, mergulho, compartimento aberto, soltando, arremetida, subida, avariado): ataque aéreo do Rádio e porta-aviões (`src/render/f35Art.ts`). |
| `f35-efeitos.jpg` | Míssil (caindo, acendendo, voando), pós-combustão, cone de vapor, flares, rastro de condensação, sombra, mira laser, aviso de ataque, destroço e o ícone do caça. |

O pipeline ganhou opções por folha: `boxes` com `notrim` (o quadro guarda o tamanho da caixa, para o
encaixe ficar conhecido), `key` (cor de fundo extra, como a pele atrás dos olhos), `recolor` (pinta
uma região antes do recorte; `'h'` mistura as cores dos lados), `erase` (apaga uma região) e
`out: 'ui'` (grava PNGs avulsos em vez de pôr no atlas), `out: 'icons'` (junta os ícones do HTML em
`public/ui/icons.png` e gera `src/ui/iconAtlas.ts`; `src/ui/icons.ts` monta o HTML de cada um) e
`nogray` (folha só com fundo magenta: o cinza claro é desenho, não fundo).

As mensagens da partida (`src/ui/hud.ts`, `stepBanner`) ficam embaixo, logo acima da água: no
máximo duas na tela, translúcidas, para não tapar a mira.

Para trocar um desenho, edite a folha em `art/sheets/`, rode `npm run sprites` e confira com
`node scripts/sprites.mjs --debug <pasta>`, que grava uma prancha de cada folha com o recorte.

## Telas da casa

Oito telas novas entram na batalha rápida. Cada uma tem um objeto vivo e, às vezes, um chão
especial. Na tela de escolha, cada mapa e cada modo mostra uma descrição embaixo do botão.

| Tela | O que tem |
| --- | --- |
| Banheira | Com o ralo tampado, a água sobe a cada vez. Uma explosão no ralo abre a tampa e a água desce. Os patinhos boiam, vão com o vento e levam quem está em cima. O sabonete escorrega. |
| Jardim na chuva | Sempre chove. Na lama o soldado anda devagar, gasta mais e a granada não quica. A mangueira atingida espirra água, empurra para a frente e apaga o fogo. |
| Trenzinho | Da 3ª vez em diante o trem passa pelo trilho e atropela quem estiver nele. Acertar a chave desvia o trem. |
| Festa | As velas queimam quem encosta. O balão leva o soldado para o alto e estoura, e ele desce de paraquedas. O bolo é macio (crateras maiores). Os presentes no chão trazem mochila a jato. |
| Escrivaninha | A cola gruda e o soldado não anda nem pula. O grampeador atingido dispara para a frente. |
| Sótão escuro | Sempre de noite: só se vê perto dos soldados e das lanternas. As teias grudam. A caixa-surpresa pula em quem chega perto. |
| Casa na árvore | Sempre venta. O pássaro do ninho leva quem chega perto e solta de paraquedas. |
| Garagem | O ímã puxa granadas, tanques e capacetes, até ser atingido. O óleo escorrega. |

## Modos de jogo

| Modo | Como vencer |
| --- | --- |
| Mata-mata | Eliminar todos os inimigos. |
| General | Derrubar o general inimigo. |
| Rei da lata | Ficar na lata e fazer 4 pontos. |
| Bandeira | Encostar na bandeira inimiga. |
| Missão secreta | Cada time recebe uma missão sorteada: eliminar um alvo, causar 160 de dano, terminar 3 vezes no meio ou eliminar 2 inimigos. A missão da CPU fica escondida. |
| Conquista | Três bandeirinhas. Quem termina a vez sozinho perto de uma toma o território. Cada território dá 1 ponto por vez e 12 pontos vencem. |
| Resgate | Um prisioneiro está numa mini cela perto do meio. Uma setinha mostra a cela no começo e depois some. Quem encostar primeiro solta o prisioneiro, e ele entra no time. |
| Forte de travesseiros | Cada time começa atrás de uma parede de travesseiro. Vence quem pegar a bandeira inimiga. |

Os números ficam em `src/data/gadgets.ts`. As regras dos objetos ficam em `src/core/gadgets.ts`, as
dos modos em `src/core/modes.ts` e o desenho das telas em `src/render/sceneArt.ts`.

## O que testar primeiro

Abra o jogo, escolha **Batalha rápida vs CPU** e monte um esquadrão com Granadeiro e Bazuqueiro. Na
tela de esquadrão a doutrina aparece ao vivo: com os dois, você ganha **Artilharia** (+20% de
explosão). Na batalha, mire no bunker de aço cáqui: a granada rompe, o foguete não. É a ideia central
do jogo — nenhuma arma resolve tudo sozinha.

## Site e proteção contra IA

O jogo fica em **https://plasticsoldier.app** (Netlify). Não dá para impedir 100% a cópia de um jogo
de navegador, porque o navegador precisa baixar o código. Por isso o site acumula várias camadas:

| Camada | Onde | O que faz |
| --- | --- | --- |
| Bloqueio | `netlify/edge-functions/block-ai.ts` | Devolve 403 aos robôs de IA e copiadores de site conhecidos (GPTBot, ClaudeBot, PerplexityBot, CCBot, HTTrack...). O `robots.txt` continua liberado. |
| Pedido | `public/robots.txt` | Proíbe os robôs de IA e deixa os buscadores (Google, Bing) indexarem. |
| Etiquetas | `index.html`, `netlify.toml` | `noai, noimageai` e `tdm-reservation` (reserva de mineração de dados, padrão TDMRep em `/.well-known/tdmrep.json`). |
| Direitos | `LICENSE`, menu inicial | Todos os direitos reservados, inclusive para treinar IA. |
| Código | build do Vite | Um só arquivo compactado, sem mapa do código-fonte; o repositório é privado. |

O `npm run dev` e o `npm run preview` aplicam o mesmo bloqueio. Para testar em casa:

```bash
npm run build && npm run preview
curl -A GPTBot -i http://localhost:4173/            # 403
curl -A "Mozilla/5.0 Chrome/140" -I http://localhost:4173/   # 200
```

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
