# Decisões e divergências

A especificação manda seguir o documento quando ele e o MVP divergirem, e anotar a divergência aqui.
Isto é essa lista, mais as decisões de arquitetura que o documento deixou em aberto.

## Divergências do MVP, a favor da especificação

### RNG com semente em vez de `Math.random`

A especificação lista "Math.random em todo lugar" como problema conhecido do MVP. Todo sorteio passa
por `core/rng.ts` (mulberry32), e o estado do RNG é um inteiro dentro de `World`. Consequência: uma
partida com a mesma semente e as mesmas entradas se repete igual, o que é o pré-requisito de replay e
de partida online por turnos.

A granulação do terreno é a exceção proposital: usa `hash2(x, y)`, um hash determinístico de
coordenada, não o RNG. Um pixel precisa receber a mesma cor toda vez que for repintado, e repintar
não pode consumir o RNG da partida.

### Planejador da CPU fatiado por quadro

A especificação lista "IA trava o quadro ao planejar (centenas de simulações)" como problema a
corrigir, e sugere Web Worker ou fatias por quadro. Escolhi fatias.

Medição antes da correção, com o planejador rodando de uma vez:

| Esquadrão da CPU | Tempo de uma busca |
| --- | --- |
| 4 fuzileiros | 16 ms |
| granada, bazuca, fuzil, sniper | 588 ms |
| 2 granadas e 2 bazucas | 1.051 ms |
| rádio, granada, bazuca, médico | 1.380 ms |

Um congelamento de 1,4 s por turno da CPU. A busca virou um gerador (`planSearch`) que cede o
controle a cada 8 simulações de tiro; `Planner.step(ms)` gasta um orçamento por quadro.
`AI_BUDGET_MS` é 10 ms dentro dos 16,7 ms do quadro, deixando folga para física e desenho. A busca
termina em uns 2 s de relógio e o jogo nunca sai dos 60 fps. O teste
*"a busca fatiada chega ao mesmo plano da busca de uma vez"* prova que fatiar não muda a escolha.

Por que fatias e não Worker: o planejador lê o mundo inteiro (terreno de 512x224 mais todas as
unidades) e chama a mesma `stepProj` do jogo. Mandar isso para um Worker exigiria serializar o
estado a cada turno ou manter uma cópia sincronizada — mais código e mais chance de divergência entre
a simulação do Worker e a do jogo. Fatiar mantém uma função de física só. Se a busca crescer muito
(bosses dos atos 2 a 5), o Worker volta à mesa.

### Progressão de funções só na campanha

A especificação secção 10 diz que o jogador escolhe 4 entre as funções liberadas, "5 no início; 8
após a Missão 1". Isso está na secção **Campanha**, e aplicá-lo à batalha rápida deixaria Engenheiro,
Atirador e Lança-chamas inacessíveis para quem só quer jogar uma partida avulsa. Decisão: a
progressão (e o descanso de soldados feridos) vale só em `kind === 'campanha'`; batalha rápida e
2 jogadores liberam as 8 funções desde o primeiro minuto.

### `setPointerCapture` protegido

Chamar `setPointerCapture` lança quando o ponteiro já foi solto entre o evento e o tratador. No
navegador isso virava um erro não tratado. A chamada está dentro de `try/catch`: sem captura o botão
ainda responde, só não segue o dedo para fora da área.

### Luz da noite abre buracos no escuro, não pinta por cima

A especificação pede "escuridão de 80% com luzes radiais". A primeira versão desenhava o véu escuro
e depois pintava círculos claros por cima dele, o que enchia a tela de bolhas azuis gigantes em vez
de iluminar o campo.

A luz agora é feita ao contrário: um canvas do tamanho da visão recebe o véu escuro, e cada fonte
de luz é apagada dele com `destination-out` e um gradiente radial. O véu entra entre o mundo
(profundidade 40) e a HUD (60), então escurece o campo sem escurecer os menus.

Nenhuma luz apaga o véu por inteiro, nem no centro: o ponto mais claro guarda um resto de azul. Sem
isso, as áreas iluminadas viravam recortes de dia colados numa cena noturna.

### Água desenhada coluna a coluna

O primeiro desenho pintava a lagoa do nível dela até o fundo do mundo, cobrindo o terreno abaixo.
Agora cada coluna desce do nível daquele `x` até o primeiro pixel sólido. A lagoa fica dentro da
bacia e a enchente da morte súbita sobe por igual.

### Dois layouts, um conjunto de gráficos

A especificação descreve a carcaça de Game Boy Advance com os controles na metade de baixo da tela.
No celular isso é certo. No desktop, a mesma carcaça deixava o jogo numa faixa estreita com dois
terços da janela vazios, e o teclado (que a especificação já previa) ficava escondido.

Agora há dois layouts, escolhidos por `src/ui/layout.ts`:

| | Celular | Desktop |
| --- | --- | --- |
| Condição | padrão | apontador preciso e janela ≥ 820 px em paisagem |
| Resolução interna | 240 x 224 | 320 x 180 |
| Controles | botões de GBA na tela | teclado, com legenda no canto |
| Tela do jogo | dentro da moldura do console | janela inteira |

320 x 180 é 16:9 exato, então escala por número inteiro nas telas comuns: 6x em 1080p, 8x em 1440p.
Isso mantém o pixel quadrado em vez de borrado, que é o motivo de não ter escolhido um valor
qualquer que coubesse na janela.

Os dois layouts usam **os mesmos gráficos**: mesmos sprites, mesmo terreno, mesmo cenário. O que
muda é o enquadramento e o controle. O botão no canto superior direito troca de modo na mão, e a
escolha fica salva.

### O soldado cresceu junto com a hitbox, não sozinho

Medindo a referência de arte: a cena tem cerca de 220 pixels lógicos de altura e o soldado ocupa
uns 10% dela, ou seja, uns 23 px. A primeira versão desenhava 18 px numa visão de 180, o que dá a
mesma proporção mas **menos pixels de desenho** — e é o pixel que carrega o detalhe.

A correção foi em três frentes ao mesmo tempo, porque mexer numa só quebra as outras:

| | Antes | Agora |
| --- | --- | --- |
| Visão do desktop | 320 x 180 | 384 x 216 |
| Corpo do sprite | 18 px | 24 px |
| Hitbox (UNIT_HH) | 16 px | 20 px |
| Teto do bunker | 25 px do chão | 30 px do chão |

Por que a hitbox teve de subir junto: um boneco desenhado muito mais alto que o próprio volume de
colisão atravessa o teto dos bunkers e leva tiro que passa visivelmente acima da cabeça. E por que
o bunker teve de subir junto: com o teto no lugar antigo, o soldado não cabia mais em pé lá dentro.
Há um teste em `tests/core/terrain.test.ts` que trava esse vão, para a próxima mudança de tamanho
não quebrar o mapa em silêncio.

384 x 216 continua 16:9 e dá 5x inteiro em 1080p.

### Sprites redesenhados a partir das referências de arte

A especificação secção 11 traz uma tabela de sprite (cabeça 11x7, torso 11x5, pernas 11x4). As
referências que vieram depois (figuras de plástico no estilo Metal Slug) pedem mais detalhe:
capacete com aba, rosto de perfil, dobras do casaco, cinturão, coturnos e a base oval de plástico.

O sprite agora é 32x32 com o pé em (16, 26) e o corpo com 18 px de altura, contra 16 px de hitbox.
Manter o corpo rente ao volume de colisão importa: um boneco alto demais atravessaria o teto dos
bunkers de aço e não caberia nas trincheiras, que a especificação dimensiona em pixels.

O que a referência mostra e foi incorporado: aba do capacete, bolsa na cintura, linha do cinturão,
coturnos separados, base oval, e por função a mochila do rádio com antena, o tanque do
lança-chamas com mangueira, a pá do engenheiro e a luneta do atirador.

Braços e armas continuam desenhados por código no ângulo da mira, porque precisam girar com ela.

### Profundidade do pixel, não espessura da camada

O terreno ganhou textura porque o pintor passou a saber **quantos pixels sólidos existem acima** de
cada pixel. Sem essa informação toda a camada recebia a mesma cor e o barranco virava uma mancha
lisa; com ela, o capim tem topo claro e raiz escura, a terra escurece para dentro e a rocha ganha
blocos. É medido uma vez por coluna durante a repintura, então não custa nada por pixel.

### Capim some nas paredes íngremes

A espessura do capim agora cai com a inclinação do terreno e zera no que é quase vertical. Na
referência a grama cobre o alto do barranco e para na beirada. Com espessura igual em tudo, ela
descia pelo paredão como uma fita verde, que foi o defeito mais visível da primeira tentativa.

### Terreno e cenário mais próximos da referência

A referência de cena mostra onde a riqueza visual realmente mora, e não é no tamanho dos bonecos:

- **Terra** com torrões (hash em blocos de 4 px), pedrinhas e buracos escuros, não ruído liso.
- **Rocha em camadas** abaixo de y 186, com estratos ondulados: dá profundidade ao corte que as
  explosões abrem.
- **Capim** em lâminas de três tons, com fio claro na borda de cima e linha de solo escura logo
  abaixo.
- **Tufos** pendurados na borda, para o chão não terminar numa linha reta.
- **Paredes de barranco** mais escuras que o miolo.
- **Nuvens** de três bolhas empilhadas com base fria, não retângulos.
- **Blocos de montar** ao fundo com pinos em cima.
- **Criança** com sobrancelhas e orelhas; a camiseta agora começa na linha da cerca, antes vazava
  como uma faixa solta sob o queixo.
- **Mãos** na cerca com dorso, unha e vinco do nó, agrupadas: soltas, os dedos viravam retângulos
  cor de pele.
- **Barras de vida** flutuando sobre cada soldado, com seta na unidade ativa e alvo vermelho em
  quem está marcado. No desktop os cartões ficam longe do olho, e a referência já mostrava isso.

### Teto do desenho procedural, e o caminho para arte externa

Depois de três rodadas de ajuste (sprite maior, render em 2x, corpo em polígonos
em vez de linhas de pixel), os soldados e o tanque se aproximaram da
referência mas não a igualam — pixel art desenhada à mão usa decisões de
sombreamento e contorno que não viram fórmula facilmente. Este projeto não
tem uma ferramenta de geração de imagem; o teto do que dá para fazer por
código está perto do alcançado aqui.

Caminho combinado com o usuário: gerar os sprites de verdade com um gerador
de imagem externo (Gemini), como arquivos PNG separados por pose (não uma
folha única — modelos de imagem erram o alinhamento entre células de uma
folha com frequência), e trocar o desenho procedural por essas texturas. O
código já carrega texturas via `CanvasTexture`; aceitar PNGs prontos é uma
troca na criação da textura (`makeCanvasTexture` → carregar arquivo), não
uma reescrita. Efeitos abstratos (explosão, água, rajada de vento, a mão)
continuam procedurais — a fidelidade importa para personagem e veículo, não
para formas simples.

## Decisões de arquitetura que o documento deixou em aberto

### Phaser desenha; o núcleo não o conhece

`src/core` não importa Phaser nem toca em DOM, e os testes de núcleo rodam em Node puro. A cena
`BattleScene` roda o núcleo em passo fixo com acumulador e desenha o resultado. A comunicação de volta
é a fila `world.events`: som, tremor, zoom, partículas e anúncios saem dela.

### Texto da interface em DOM, jogo em canvas

Os menus FireRed, a HUD e os controles GBA são DOM com CSS; só a tela do jogo é canvas. A fonte
Press Start 2P fica nítida em qualquer escala, os menus alcançam leitor de tela e teclado, e a
carcaça do console é CSS em vez de pixels desenhados. O MVP já fazia assim.

### Mapas declarativos

`data/maps.ts` descreve cada mapa como dados (altura base, senoides, gaussianas, zonas planas,
trincheiras, lagoas, blocos de material, cavidades, posições). `core/levels.ts` interpreta. Um mapa
novo é um objeto, não uma função nova — e os números continuam todos em `data/`.

## O que falta para a paridade com o MVP

Em ordem de valor. Nada aqui está pela metade: ou está feito, ou não foi começado.

| Falta | Marco | Observação |
| --- | --- | --- |
| Caixas de paraquedas e avião de suprimentos | M2 | O evento existe e entrega peças direto ao time; faltam as caixas que caem, os 6 tipos e a armadilha |
| Bola de futebol e irrigador visual | M2 | O irrigador já molha e apaga fogo; a bola virou rajada de vento |
| Mochila completa (L) | M2 | Ponte de palito, pá, corda de barbante e a tela da mochila |
| Boss Rolo Compressor e campanha | M3 | O mapa `boss1` existe; faltam placa, chave, solda, 3 fases, avanço e esmagamento |
| Mão da criança montando o campo | M3 | O rosto, os olhos que seguem e as expressões já estão; falta a mão 3D-pixel e a fase `setup` |
| Replay do turno | M4 | O MVP tinha o esqueleto desligado |
| Sombra e flash de dano nos sprites | M4 | O sprite é redesenhado por quadro; falta o flash branco ao ser atingido |

## Problemas conhecidos do MVP, estado da correção

| Problema do MVP | Estado |
| --- | --- |
| `Math.random` em todo lugar | Corrigido: RNG com semente no núcleo |
| Estado global mutável num arquivo só | Corrigido: núcleo em módulos, estado serializável, eventos |
| IA trava o quadro ao planejar | Corrigido: busca fatiada, 10 ms por quadro |
| CPU não usa mochila nem pilota tanque | Em aberto: planos de rota e de tanque ainda não existem |
| Atravessar lagoas a pé exige pular | Em aberto: a IA ainda não considera pulos |
| Desenterrar o tanque derruba a lata | Em aberto: decisão de design |
| `ctx.filter` não existe no Safari | Não se aplica: o cinza dos veículos usa `tint` do Phaser |
| Vibração só no Android | Em aberto: falta o plugin Haptics do Capacitor |
| Progresso salvo só no navegador | Parcial: `exportSave`/`importSave` existem; falta a tela |
