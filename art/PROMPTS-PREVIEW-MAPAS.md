# Prévias dos mapas: prompts para o Gemini

Hoje a escolha do mapa é um botão que só troca o nome ("MAPA: Quintal") e uma linha de descrição. A proposta é mostrar acima desse botão um cartão com uma ilustração do mapa. O jogador vê o terreno, o clima do lugar e onde cada time começa antes de entrar na partida.

Este guia tem um prompt por mapa. Cada um vai junto com imagens de referência tiradas do próprio jogo, para o Gemini acertar o formato do terreno e não inventar outro mapa.

---

## 1. O que vamos gerar

| Item | Valor |
|---|---|
| Quantidade | 14 ilustrações, uma por mapa de escaramuça |
| Proporção | 16:9, paisagem |
| Tamanho pedido ao Gemini | 1920×1080 (o maior 16:9 que ele fizer) |
| Tamanho final no jogo | eu reduzo para 640×360 e 320×180 (`public/ui/mapas/<id>.png`) |
| Fundo | opaco, sem magenta (é uma imagem inteira, não uma folha de recorte) |
| Texto na imagem | nenhum (o nome do mapa é escrito pelo jogo, por cima) |
| Arquivo | `art/previews/<nn>-<id>.png`, com o mesmo nome da referência |

**Por que 16:9 se o mundo do jogo é mais largo (512×224, cerca de 2,3:1)?** O cartão tem 16:9. O terreno inteiro ocupa a faixa de baixo, larga, e a parte de cima fica para o céu ou a parede do cômodo, onde o jogo escreve o nome do mapa.

---

## 2. Kit de referências (já gerado, está no projeto)

Para cada mapa existem duas imagens prontas:

| Referência | Pasta | O que mostra | Para que serve no prompt |
|---|---|---|---|
| **Silhueta** | `art/referencias/silhuetas/` | O mundo inteiro do mapa visto de lado, em cores chapadas: marrom = terreno destrutível, cinza = aço/indestrutível, rosa = bolo/sabão, azul = água, branco = porcelana/pratos. Barras **verdes** = soldados do time verde; barras **bege** = time caqui; quadradinhos **amarelos** = objetos interativos. | É a planta do mapa. O Gemini deve copiar o **contorno do terreno** e a posição dos times. |
| **Captura** | `art/referencias/mapas/` | Uma tela do jogo de verdade no começo da partida (com a interface por cima). | Mostra as cores, as texturas e o tema que já existem. Ignorar a interface, a mão e o rosto do menino. |

Mais uma referência de **estilo**, igual para todos os mapas:

| Referência | Arquivo | Para que serve |
|---|---|---|
| Soldadinhos | `art/sheets/funcoes-a.jpg` | Mostra como é o soldadinho de plástico desenhado (pose, contorno, sombreado). |

> **Atenção:** a hora do dia nas capturas é sorteada pelo clima da partida. Algumas saíram de noite (Caixa de Areia, Trenzinho, Garagem). Siga a luz pedida em cada prompt, não a da captura.

### Como anexar no Gemini

1. Abra um chat novo para cada mapa (o Gemini mistura mapas quando ficam no mesmo chat).
2. Anexe **nesta ordem**: (1) silhueta, (2) captura, (3) `funcoes-a.jpg`.
3. Cole o **Bloco base de prévia** (seção 3) e logo abaixo o **prompt do mapa** (seção 4).
4. Gere 3 a 4 variações. Escolha a que mais respeitar o contorno da silhueta. Se o terreno sair diferente, responda: *"Mantenha tudo, mas refaça o terreno seguindo exatamente o contorno da Imagem 1."*

---

## 3. Bloco base de prévia (cole sempre antes do prompt do mapa)

```
CONTEXTO
"Soldadinhos" é um jogo de artilharia por turnos 2D em visão lateral (no estilo de Worms e Gunbound). Soldadinhos de plástico de brinquedo (army men) de dois times, VERDE e CAQUI, lutam dentro da casa e do quintal de uma criança. Tudo está na escala de um brinquedo: o soldadinho tem 5 cm, e os objetos da casa são gigantes.
Tom: aventura infantil divertida. Sem sangue, sem pessoas, sem violência realista.

TAREFA
Desenhe a ILUSTRAÇÃO DE PRÉVIA de um mapa do jogo. Ela aparece num cartão na tela de escolha de mapa e precisa mostrar, de relance, o FORMATO DO TERRENO, o TEMA do lugar e ONDE CADA TIME COMEÇA.

IMAGENS ANEXADAS
- Imagem 1 (SILHUETA): é a planta exata do mapa inteiro visto de lado. Copie o contorno do terreno: alturas, buracos, plataformas, pontes, objetos grandes, na mesma ordem da esquerda para a direita e com as mesmas proporções. Cores da silhueta: marrom = terreno; cinza = aço; rosa = bolo ou sabão; azul = água; branco = porcelana ou pratos; barras verdes = soldados do time verde; barras bege = soldados do time caqui; quadrados amarelos = objetos interativos. As cores da silhueta são só códigos; use as cores do tema descritas no prompt.
- Imagem 2 (CAPTURA): uma tela do jogo atual. Use como referência de tema, materiais e paleta. IGNORE a interface (botões, minimapa, cartões, textos), a mão gigante e o rosto do menino ao fundo.
- Imagem 3 (ESTILO DOS SOLDADOS): como os soldadinhos são desenhados no jogo.

ENQUADRAMENTO (obrigatório)
- Formato 16:9, paisagem, 1920×1080.
- Vista LATERAL pura, câmera na altura do chão do mapa, igual ao jogo. Nada de vista de cima, isométrica ou em perspectiva forte. Uma leve profundidade só no fundo.
- O MAPA INTEIRO aparece de ponta a ponta: a borda esquerda da silhueta encosta na borda esquerda da imagem e a direita na direita. Nada cortado e nada sobrando dos lados.
- O terreno ocupa os 60% de BAIXO da imagem. Os 40% de cima ficam para o fundo do cenário (céu, parede ou teto), mais calmo e menos detalhado, porque o jogo escreve o nome do mapa ali.
- Deixe uma faixa livre e escura nos 10% de baixo (água, sombra ou chão do cômodo), onde o jogo põe a etiqueta da prévia.

PERSONAGENS
- Os soldadinhos do time VERDE (plástico verde-exército #3F9A3A) ficam nas posições das barras verdes da silhueta, todos virados para a DIREITA.
- Os soldadinhos do time CAQUI (plástico bege-areia #C8A060) ficam nas posições das barras bege, virados para a ESQUERDA.
- Eles são PEQUENOS, como no jogo: cada soldadinho tem cerca de 1/25 da altura da imagem. Poses de prontidão (mirando, agachado, segurando bazuca ou granada).
- Nenhum outro personagem. Sem crianças, mãos, animais, a não ser que o prompt do mapa peça.

ESTILO VISUAL
- Pixel art de jogo de Game Boy Advance (era 2004, tipo Advance Wars e Pokémon FireRed), ampliada: pixels nítidos e quadrados, cada "pixel de arte" com uns 6×6 pixels da imagem final.
- Contorno escuro de 1 pixel de arte em volta de cada objeto. Sombreado em 3 a 4 tons por material, luz de cima à esquerda.
- Plástico com brilho pequeno e duro. Madeira, papelão, porcelana, tecido e metal com textura de pixel art simples (veios, tramas, rebites), sem textura fotográfica.
- Fundo do cenário um pouco mais claro e dessaturado que o terreno, para o terreno saltar à frente.
- Sem gradiente suave, desfoque, ruído, granulado, vinheta ou anti-aliasing.

PROIBIDO
Texto, letras, números, logotipo, marca d'água, molduras, interface, barras de vida, setas ou mira.
```

---

## 4. Prompts por mapa

Cada prompt vai **depois** do bloco base. Os nomes dos arquivos de referência estão no cabeçalho.

### 01 · Quintal — `01-quintal.png`

```
MAPA: "Quintal" — o mapa clássico. Morro no meio, bunkers de aço e trincheiras.
LUZ: dia de sol, meio da manhã, céu azul-claro com 2 nuvens de algodão.
TERRENO (siga a Imagem 1, da esquerda para a direita):
- Colinas baixas e onduladas de terra marrom com uma camada de grama verde viva no topo, e raízes, pedrinhas e minhocas visíveis no corte da terra.
- Na esquerda e na direita, uma estrutura de VIGAS DE AÇO cinza-azulado em forma de "Π" (pórtico) sobre a grama, como um bunker de brinquedo de metal.
- No CENTRO, um morro mais alto e arredondado com uma CAVERNA escura escavada no topo (o bunker do meio).
- Pequenas valetas de trincheira entre as colinas e poças de água azul na base.
DETALHES DE CENÁRIO: um cone de trânsito laranja de brinquedo, uma lata de refrigerante verde, um balde vermelho, um bloco de montar.
FUNDO: cerca de madeira bege do quintal ocupando a faixa do meio, um bloco de letra "A" gigante de brinquedo ao longe, céu azul acima.
SENSAÇÃO: o campo de batalha clássico, equilibrado e convidativo.
```

### 02 · Caixa de Areia — `02-caixa-de-areia.png`

```
MAPA: "Caixa de Areia" — castelo de areia do time caqui e um tanque enterrado no meio.
LUZ: fim de tarde dourado, sol baixo à direita, sombras longas para a esquerda, céu laranja-pêssego.
TERRENO:
- Dunas de areia clara (#E0C080) com marcas de pá e pegadas, em ondas suaves.
- No centro-esquerda, uma DUNA GRANDE e alta com um TÚNEL escuro no meio. Dentro do túnel aparece metade de um TANQUE de brinquedo verde enterrado (só a torre e o canhão).
- À direita do centro, um vale estreito e fundo (a vala).
- Na direita, um CASTELO DE AREIA moldado em balde: torres com ameias, paredes com marcas do balde e uma bandeirinha de palito com papel caqui. Os soldadinhos caqui ficam em volta e em cima dele.
DETALHES: um baldinho azul de praia tombado, uma pazinha vermelha fincada, uma forminha de estrela, conchinhas.
FUNDO: a borda de madeira da caixa de areia em primeiro plano do fundo, o gramado e o muro do quintal atrás.
```

### 03 · Cozinha — `03-cozinha.png`

```
MAPA: "Cozinha" — degraus de caixa de papelão e piso de azulejo que não quebra.
LUZ: luz branca e fria da manhã entrando por uma janela no fundo à direita.
TERRENO:
- O chão do mapa é feito de CAIXAS DE PAPELÃO marrom-claro empilhadas, com fita adesiva, abas e setinhas "este lado para cima" (sem letras legíveis).
- No CENTRO, uma pilha mais alta em DEGRAUS (caixas cada vez menores, como uma pirâmide de 3 andares).
- Na direita, uma PRATELEIRA DE AÇO cinza (formato "Π") por cima das caixas.
- Na base, uma faixa de PISO DE AZULEJO branco e cinza-claro, liso e brilhante, com rejunte.
- Duas tigelas de água para pet (azul) encaixadas entre as caixas.
DETALHES: uma lata de molho de tomate, um pote de margarina, uma colher de pau, uma caixinha de leite.
FUNDO: parede de azulejos creme quadriculados, armários de madeira altos, a janela com cortina xadrez, a borda da bancada.
```

### 04 · Quarto — `04-quarto.png`

```
MAPA: "Quarto" — carpete e torres de bloco de montar.
LUZ: luz quente de abajur no fim da tarde, tons lilás e dourados.
TERRENO:
- O chão é um CARPETE felpudo roxo (#6A4AA8) com textura de fios, formando colinas macias (o carpete sobre almofadas e roupas embaixo).
- No CENTRO, uma colina alta de carpete com duas TORRES DE BLOCOS DE MONTAR vermelhos (tipo LEGO, com pinos no topo), uma de cada lado do pico.
- Na direita, uma PONTE DE BLOCOS vermelhos em forma de "Π" sobre o carpete.
- Uma vala na base do centro com um balde de brinquedo azul cheio de água.
DETALHES: blocos de montar soltos em amarelo, azul e verde, uma lata de tinta guache, um carrinho de corrida tombado.
FUNDO: papel de parede listrado azul e branco, uma prateleira com brinquedos, a lateral da cama com colcha ao fundo.
```

### 05 · Porta-aviões — `05-porta-avioes.png`

```
MAPA: "Porta-aviões" — dois porta-aviões de brinquedo frente a frente numa piscina; quem montar o caça com as peças decola.
LUZ: dia de verão muito claro, sol a pino, água brilhando.
TERRENO:
- Uma PISCINA INFLÁVEL infantil com água azul-turquesa transparente cobrindo os 35% de baixo da imagem, com ondinhas e reflexos de sol em pixel art.
- Na ESQUERDA, um PORTA-AVIÕES de brinquedo de plástico cinza-chumbo com casco vermelho abaixo da linha d'água, a PROA virada para o centro (inclinada, como na silhueta) e a TORRE DE COMANDO (ilha) na ponta ESQUERDA, com antena. O convés é plano, com faixas brancas e amarelas de pista e rebites.
- Na DIREITA, um segundo porta-aviões espelhado: proa virada para o centro, ilha na ponta DIREITA.
- Entre os dois, um vão largo só de água.
- Os soldadinhos verdes ficam no convés da esquerda e os caqui no convés da direita.
DETALHES: no convés, um cone laranja, um tambor amarelo e preto e uma rampa de madeira; uma boia de patinho na água; no céu, de longe, um caça F-35 de brinquedo bem pequeno passando.
FUNDO: a borda arredondada da piscina inflável azul e branca, a cerca de madeira do quintal, céu azul-forte.
```

### 06 · Mesa de Jantar — `06-mesa-de-jantar.png`

```
MAPA: "Mesa de Jantar" — pratos, copos e saleiros; quem cai da mesa está fora.
LUZ: luz quente de lustre vindo de cima, ambiente de jantar.
TERRENO:
- Uma MESA DE MADEIRA comprida e escura, vista de lado, atravessando toda a largura, com TOALHA vermelha e branca xadrez no tampo. Os soldados lutam em cima do tampo.
- Duas PERNAS de mesa grossas descendo até o chão, uma perto de cada ponta.
- Abaixo da mesa, MUITO espaço vazio até o chão de taco lá embaixo (a queda é fatal; mostre bem a altura).
- No tampo, da esquerda para a direita: PRATOS brancos rasos deitados (vistos de lado), COPOS de vidro transparente azulado, SALEIROS e pimenteiros de metal cinza, alternando como na silhueta.
DETALHES: talheres, guardanapo dobrado, migalhas de pão, uma ervilha.
FUNDO: parede com azulejo branco até a metade, um quadro de natureza-morta, uma janela com céu azul, o lustre no topo.
```

### 07 · Banheira — `07-banheira.png`

```
MAPA: "Banheira" — a água sobe e desce, patos de borracha boiam e o sabonete escorrega.
LUZ: banheiro claro e úmido, luz branca difusa, um pouco de vapor.
TERRENO:
- Na ESQUERDA e na DIREITA, as bordas largas de um GABINETE DE MADEIRA envernizada (tábuas horizontais), altas, onde os times começam. Em cima de cada uma, uma barra de SABONETE rosa-salmão.
- No meio, uma BANHEIRA DE PORCELANA branca vista em corte, com as paredes laterais altas e lisas e o fundo plano.
- No CENTRO da banheira, uma COLUNA branca de porcelana (a saboneteira/apoio) saindo da água, com um sabonete rosa em cima.
- ÁGUA azul-clara com espuma branca enchendo a banheira até metade, e 2 PATINHOS DE BORRACHA amarelos boiando, um de cada lado da coluna.
DETALHES: bolhas de sabão subindo, um frasco de xampu, o ralo com correntinha no fundo, gotas pingando de uma torneira cromada na parede.
FUNDO: azulejos azul-celeste e branco com rejunte, uma toalha listrada pendurada, a janela basculante com vidro fosco.
```

### 08 · Jardim na Chuva — `08-jardim-na-chuva.png`

```
MAPA: "Jardim na chuva" — sempre chove; a lama deixa o soldado lento e a mangueira atingida empurra.
LUZ: dia nublado, cinza-azulado, chuva constante em diagonal (traços de pixel brancos e azul-claros).
TERRENO:
- Colinas de terra ESCURA e encharcada com grama verde-musgo no topo, gotas escorrendo.
- No centro, um morro com uma TOCA escura no topo.
- Duas faixas de LAMA marrom-chocolate brilhante e grossa (uma à esquerda do centro, outra à direita), com poças refletindo o céu.
- Vales com poças de água da chuva.
DETALHES: uma MANGUEIRA de jardim verde enrolada no carretel, um regador, uma minhoca saindo da terra, caracol, folhas de trevo gigantes, caules de flores enormes (tulipas) atrás.
FUNDO: cerca de madeira branca molhada, arbustos escuros, céu pesado de nuvens cinza, respingos.
```

### 09 · Trenzinho Elétrico — `09-trenzinho-eletrico.png`

```
MAPA: "Trenzinho elétrico" — a cada turno um trem atravessa o tapete e atropela quem está no trilho; o túnel protege e a chave desvia o trem.
LUZ: quarto à noite, iluminado por uma luminária de mesa (círculo de luz quente amarela no centro), resto em azul-escuro aconchegante.
TERRENO:
- Na ESQUERDA e na DIREITA, duas PLATAFORMAS ALTAS de madeira (como caixas de brinquedos ou estações), onde os times começam.
- No meio, o chão PLANO coberto por um TAPETE listrado em vermelho e azul-marinho.
- Atravessando todo o chão plano, um TRILHO de ferromodelo (trilho prateado sobre dormentes marrons).
- No CENTRO, um MONTE de papel machê verde com um TÚNEL por onde o trilho passa.
- Perto de cada plataforma, uma CHAVE DE DESVIO vermelha de trilho e um sinal ferroviário.
- Um TRENZINHO vermelho a vapor com 2 vagões (amarelo e azul) saindo do túnel em direção à direita, farol aceso e fumacinha branca.
DETALHES: árvores de miniatura, uma estaçãozinha com relógio, o transformador da pista com fios.
FUNDO: parede do quarto com pôster, uma prateleira com cartola de mágico e brinquedos, janela com noite estrelada.
```

### 10 · Festa de Aniversário — `10-festa-de-aniversario.png`

```
MAPA: "Festa de aniversário" — o bolo é macio, as velas queimam, o balão leva o soldado para o alto e os presentes têm mochila a jato.
LUZ: festa diurna muito colorida, luz quente e alegre.
TERRENO:
- O chão é uma MESA com TOALHA de papel listrada em rosa e branco.
- No CENTRO, um BOLO DE ANIVERSÁRIO enorme de 2 andares: cobertura rosa-morango (#F4A0B0) com granulado colorido e camadas de recheio visíveis na lateral. No topo, 4 VELAS acesas listradas.
- Dos dois lados do bolo, PRESENTES embrulhados (caixas com laço) e uma CAIXA-SURPRESA com ponto de interrogação.
- BALÕES de festa (vermelho, azul, amarelo, verde) presos por barbante subindo dos dois lados.
DETALHES: chapéus de festa, língua-de-sogra, confete espalhado, copinhos de papel, um blocão de montar colorido.
FUNDO: parede rosa-clara com bandeirolas triangulares coloridas penduradas de ponta a ponta, mais balões perto do teto.
```

### 11 · Escrivaninha — `11-escrivaninha.png`

```
MAPA: "Escrivaninha" — lápis e régua viram pontes entre os livros; a cola gruda quem pisa e o grampeador atingido dispara.
LUZ: luminária de mesa à esquerda, luz quente de estudo; o resto do ambiente em tom de madeira.
TERRENO:
- O chão é o TAMPO de uma escrivaninha de madeira (veios horizontais).
- Na ESQUERDA e na DIREITA, duas PILHAS DE LIVROS grossos vistos pela lombada (azul, vermelho, verde, amarelo), altas, onde os times começam.
- Entre cada pilha e o meio, uma PONTE: na esquerda uma RÉGUA de plástico transparente, na direita um LÁPIS amarelo gigante deitado. As pontes se apoiam em hastes (borracha, apontador) no meio.
- Duas POÇAS DE COLA branca no tampo, embaixo das pontes.
- Um GRAMPEADOR vermelho de mesa no chão, de lado.
DETALHES: borracha rosa-salmão, clipes, apontador, um caderno aberto com rabiscos (sem texto legível), tampinha de caneta.
FUNDO: parede com quadro de cortiça cheio de desenhos de criança e bilhetes (sem letras), a luminária articulada, uma janela.
```

### 12 · Sótão Escuro — `12-sotao-escuro.png`

```
MAPA: "Sótão escuro" — só se vê perto dos seus soldados e das lanternas; a teia segura e a caixa-surpresa pula.
LUZ: ESCURO de verdade. O ambiente fica azul-marinho quase preto. Só há luz em três lugares: círculos de luz quente das LANTERNAS de brinquedo perto dos soldados e um feixe de luar azul entrando pela janelinha redonda. Poeira brilhando no feixe.
TERRENO:
- O chão é um ASSOALHO de tábuas velhas.
- Três CAIXAS/BAÚS de madeira altos (esquerda-centro, centro e direita-centro), com tampas e cantoneiras de metal.
- Entre os baús, duas grandes TEIAS DE ARANHA cinza-prateadas, da altura dos baús.
- Lanternas de brinquedo amarelas acesas espalhadas pelo chão.
DETALHES: uma caixa-surpresa fechada, um cavalinho de balanço antigo coberto por lençol, caixas de papelão, um manequim de costura ao fundo, uma aranha de desenho simpática na teia.
FUNDO: vigas de madeira do telhado em diagonal, a janelinha redonda com lua cheia.
ATENÇÃO: o terreno e os soldados precisam continuar legíveis dentro das áreas de luz. O escuro é atmosfera, não pode virar uma tela preta.
```

### 13 · Casa na Árvore — `13-casa-na-arvore.png`

```
MAPA: "Casa na árvore" — casinhas no alto e queda longa; sempre venta e o pássaro do ninho leva quem chega perto.
LUZ: fim de tarde dourado, folhas iluminadas por trás (contraluz suave), céu laranja e azul.
TERRENO:
- No CENTRO, o TRONCO grosso de uma árvore subindo do chão até o topo da imagem, com casca texturizada e um NINHO de gravetos no alto com um passarinho azul.
- Saindo do tronco, GALHOS grossos e retos para os dois lados, em 2 alturas, servindo de pontes.
- Na ESQUERDA e na DIREITA, duas PLATAFORMAS de casa na árvore feitas de tábuas pregadas tortas, sobre PILARES de madeira finos e altos, com cordinha e um cercadinho.
- Lá embaixo, o gramado verde do quintal, BEM LONGE (mostre a altura da queda).
DETALHES: escada de corda, um balde pendurado numa roldana, uma bandeirinha de pirata feita à mão (sem caveira; use uma estrela), folhas voando ao vento.
FUNDO: copas de árvores verdes, telhado da casa ao longe, céu de fim de tarde.
```

### 14 · Garagem do Pai — `14-garagem-do-pai.png`

```
MAPA: "Garagem do pai" — o óleo escorrega, o ímã gigante puxa tanque e capacetes e a lata de tinta explode colorida.
LUZ: garagem fechada, iluminada por uma lâmpada fluorescente branco-esverdeada no teto; cantos escuros.
TERRENO:
- O chão é um PISO DE CIMENTO cinza com rachaduras.
- Duas MANCHAS DE ÓLEO pretas e brilhantes no chão (uma de cada lado do centro), com reflexo arco-íris sutil.
- Na esquerda, duas LATAS DE TINTA amarelas abertas.
- Na esquerda-centro, uma CAIXA DE FERRAMENTAS de metal cinza fechada, com alça.
- Na direita, uma BANCADA/CAVALETE de madeira em forma de "Π".
- Pendurado do teto por uma corrente, sobre o meio do mapa, um ÍMÃ EM FERRADURA vermelho gigante com pontas prateadas.
DETALHES: chave inglesa, parafusos e porcas espalhados, um pneu encostado, um galão vermelho.
FUNDO: parede de chapa perfurada com ferramentas penduradas (martelo, alicate, serrote), uma bicicleta e a porta de enrolar da garagem.
```

---

## 5. Variações úteis (opcional)

São pedidos curtos para colar **depois** de aprovar a prévia, no mesmo chat:

- **Versão retrato (celular), 9:16:** *"Faça a mesma ilustração em 1080×1920. Mostre só a METADE ESQUERDA do mapa (o lado do time verde), com o terreno nos 45% de baixo e o fundo do cenário em cima."* (Útil se o cartão ficar em pé no celular.)
- **Miniatura quadrada para o Álbum, 1:1:** *"Recorte para 1080×1080 centrado no elemento mais marcante do mapa (o bolo, o trem, os porta-aviões...), com os soldadinhos em volta."*
- **Prévia de chefe:** o mapa "Quintal plano" (o do chefe) não está nesta lista. Quando quisermos, use o prompt do Quintal, peça um terreno plano com um pilar de degraus no centro e coloque o chefe da fase como silhueta ameaçadora no fundo.

---

## 6. Checklist antes de me mandar

- [ ] O contorno do terreno bate com a silhueta (mesmas alturas e buracos, na mesma ordem).
- [ ] O mapa aparece inteiro, de borda a borda.
- [ ] Time verde à esquerda, virado para a direita; caqui à direita, virado para a esquerda; soldados pequenos.
- [ ] Os 40% de cima são calmos, sem nada importante (ali vai o nome do mapa).
- [ ] Sem texto, interface, mão ou rosto de criança.
- [ ] Pixel art nítida, sem desfoque.
- [ ] Nome do arquivo igual ao da referência (`09-trenzinho-eletrico.png`).

Com as imagens prontas, eu monto o cartão na tela de escolha de mapa: prévia, nome por cima, descrição embaixo e as setas ◀ ▶ para trocar.
