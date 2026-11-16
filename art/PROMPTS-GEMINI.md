# Prompts de arte para o Gemini

Este guia lista a arte que o jogo ainda desenha por código (retângulos e círculos) e que pode virar arte desenhada. Para cada peça há um prompt pronto para colar no Gemini. As folhas geradas entram pelo mesmo caminho das que já usamos: `art/sheets/*.jpg` → `scripts/sprites.mjs` → atlas.

## Como usar

1. Cole o **Bloco base** (seção 1) e logo abaixo o prompt da peça. O Gemini esquece o estilo quando o bloco base fica de fora.
2. Gere de 2 a 4 variações e escolha a que respeitar melhor a grade e o fundo magenta.
3. Salve como `art/sheets/<nome-sugerido>.jpg` (1024×1024) ou mande no chat. Do recorte, nomes e escala cuido eu.
4. Se algum quadro vier errado (fora da célula, com sombra no chão, com texto em cima da arte), peça ao Gemini para refazer só aquela célula, mandando a folha junto como referência.

Prioridade sugerida, pelo impacto no jogo:

| # | Peça | Onde aparece | Hoje |
|---|------|--------------|------|
| P1 | Trenzinho elétrico | Mapa "Trenzinho elétrico" | 3 retângulos e 5 bolinhas |
| P2 | Chefes (5 folhas) | Modo Chefe | formas geométricas |
| P3 | Objetos de cenário A | Banheira, Jardim, Festa | retângulos |
| P4 | Objetos de cenário B | Escrivaninha, Sótão, Árvore, Garagem, Resgate | retângulos |
| P5 | Fundos dos 8 temas novos | atrás do terreno | gradiente e formas |
| P6 | Marcas de modo | Conquista e Resgate | bandeira e seta simples |
| P7 | Criança de corpo inteiro | menu e tela de resultado | desenho por código |
| P8 | Abertura (caixa de brinquedos e logo) | primeira tela | desenho por código |
| P9 | Molduras e versos das figurinhas | Álbum | moldura por código |
| P10 | Telas novas | ver seção P10 | não existem |
| P11 | Prévias dos 14 mapas | escolha de mapa | só o nome — ver [PROMPTS-PREVIEW-MAPAS.md](PROMPTS-PREVIEW-MAPAS.md) |

---

## 1. Bloco base (colar SEMPRE antes de cada prompt)

```
CONTEXTO DO JOGO
"Soldadinhos" é um jogo de artilharia por turnos 2D em visão lateral (estilo Worms / Gunbound), jogado no celular e no PC.
Os personagens são soldadinhos de plástico de brinquedo (army men verdes e caqui) lutando dentro da casa e do quintal de uma criança: banheira, jardim, trenzinho elétrico, festa de aniversário, escrivaninha, sótão, casa na árvore, garagem do pai.
Tudo é visto na escala de um brinquedo: um soldadinho tem 5 cm de altura, e os objetos da casa são gigantes perto dele.
O tom é aventura infantil divertida, nunca violência realista: sem sangue, sem pessoas reais feridas. Quando algo é destruído, vira plástico derretido, peças soltas e fumaça de desenho.

ESTILO VISUAL (obrigatório)
- Pixel art de jogo de Game Boy Advance da era 2004 (tipo Pokémon FireRed/LeafGreen e Advance Wars), com leitura limpa em tela pequena.
- Contorno preto ou marrom muito escuro de 1 pixel em toda a silhueta externa. Contornos internos em um tom mais escuro da própria cor.
- Sombreamento em 3 a 4 tons por material (luz, base, sombra, sombra profunda), com a luz vindo de cima à esquerda.
- Plástico com brilho especular pequeno e duro (1 a 3 pixels claros), nunca reflexo suave.
- Cores saturadas e alegres, mas não neon. Nada de gradiente suave, desfoque, ruído, textura fotográfica ou anti-aliasing.
- Pixels nítidos e quadrados: a arte deve parecer desenhada numa grade de pixels e depois ampliada 4×.

FORMATO DA FOLHA (obrigatório, a folha é recortada por um programa)
- Imagem quadrada 1024×1024.
- Fundo inteiro em MAGENTA PURO, #FF00FF, chapado, sem textura, sem vinheta e sem sombra projetada no fundo.
- Grade de linhas pretas retas de 4 px dividindo a folha nas células pedidas. As linhas vão de borda a borda.
- Cada desenho fica centralizado na sua célula, com margem livre de pelo menos 16 px até as linhas da grade. Nenhum desenho encosta ou cruza a grade.
- Rótulo de cada célula em texto branco pequeno, numa faixa no TOPO da célula, separado do desenho por espaço magenta. Nunca escreva sobre o desenho.
- Não use magenta, rosa-choque ou roxo-rosado dentro dos desenhos (o programa apaga essa cor). Para rosa, use rosa-salmão (#F0A0A0) ou vermelho.
- Evite cinza-claro quase branco encostado na borda do desenho; contorne sempre de preto.
- Sem sombra no chão embaixo dos objetos (o jogo desenha a sombra).
- Todos os desenhos da folha na MESMA escala e na MESMA vista: lateral pura (perfil), virados para a DIREITA, salvo quando o prompt pedir outra coisa.
- Nada de cenário, chão ou moldura dentro das células: só o objeto isolado no magenta.

REFERÊNCIA DE ESCALA
Um soldadinho de plástico em pé ocupa cerca de 180 px de altura numa célula de 256 px. Quando o prompt disser "N soldadinhos de altura", use essa medida.
```

---

## P1. Trenzinho elétrico — `trem.jpg`

**No jogo:** no mapa "Trenzinho elétrico" um trem de brinquedo corre sobre trilhos na mesa e atropela quem estiver na linha. Passa por cima dos soldados, nos dois sentidos (o jogo espelha a arte). Tamanho no jogo: uns 60 px de largura por 22 px de altura, quase 3 soldadinhos de comprimento por 1 de altura.

```
[cole o Bloco base acima]

PEÇA: trenzinho elétrico de brinquedo, estilo ferromodelo infantil de lata e plástico dos anos 80 (tipo trem de corda/pilha de presente de Natal), com rodas pretas de plástico, frisos dourados e rebites.

GRADE: 2 colunas × 4 linhas (8 células de 512×256). Rótulos no topo de cada célula.

Linha 1
  - "loco-1": locomotiva a vapor de brinquedo, vista lateral virada para a direita. Corpo vermelho-tomate (#D03030) com caldeira cilíndrica, chaminé preta alta na frente, cabine do maquinista atrás com janela amarela iluminada, para-choque frontal "limpa-trilhos" (cow-catcher) dourado, farol redondo amarelo aceso na frente, 3 rodas motrizes grandes ligadas por biela prateada. Bielas na posição 1 (biela no alto).
  - "loco-2": a mesma locomotiva, idêntica em tudo, com a biela e os raios das rodas girados 1/4 de volta (biela na frente). É o quadro 2 da animação das rodas.
Linha 2
  - "loco-3": idem, biela embaixo (quadro 3).
  - "loco-4": idem, biela atrás (quadro 4).
Linha 3
  - "vagao-carga": vagão de carga aberto amarelo-mostarda (#E0A020) com borda branca no topo, carregado de blocos de montar coloridos e um dado. 2 rodas.
  - "vagao-passag": vagão de passageiros azul-royal (#3A70C0) com teto branco curvo, 3 janelinhas amarelas e engate dos dois lados. 2 rodas.
Linha 4
  - "trem-fumaca": 4 nuvenzinhas de fumaça de vapor brancas e cinza-azuladas, de tamanhos crescentes, lado a lado (animação da chaminé). Contorno cinza-azulado escuro, não preto.
  - "trem-tombado": a locomotiva descarrilada, caída de lado (rodas para fora), amassada, uma roda solta, saindo fumaça escura da chaminé. Mesma escala.

PROPORÇÕES: a locomotiva tem 2,5 vezes a altura de um soldadinho e cerca de 2 vezes a largura dessa altura; cada vagão tem 3/4 da altura da locomotiva. Todas as rodas ficam na mesma linha de base em todas as células (as peças se encaixam lado a lado no jogo). A frente da locomotiva aponta para a DIREITA.
Os 4 quadros da locomotiva precisam ser idênticos pixel a pixel, mudando só as rodas e a biela.
```

**Extra opcional — `trilhos.jpg`** (hoje o trilho é uma linha):

```
[Bloco base]
PEÇA: trilhos de ferromodelo de brinquedo. GRADE 2×4.
"trilho-reto": trecho reto de trilho plástico cinza-chumbo sobre dormentes marrons, visto de lado com leve inclinação de cima (3/4 lateral), largo, desenhado para repetir lado a lado sem emenda (as bordas esquerda e direita casam).
"trilho-ponte": o mesmo trilho sobre uma pontezinha de plástico vermelha com treliça.
"trilho-fim": para-choque de fim de linha com bloco vermelho e listras.
"trilho-sinal": semáforo ferroviário de brinquedo com luz verde acesa.
"trilho-sinal-r": o mesmo semáforo com luz vermelha acesa.
"tunel": boca de túnel de papel machê verde-musgo, com pedrinhas pintadas, aberta à direita.
"estacao": plataforma de estaçãozinha de plástico com placa em branco, bancada e relógio.
"chave": alavanca de troca de trilho vermelha e amarela.
Altura do trilho: 1/4 de soldadinho.
```

---

## P2. Chefes — 1 folha por chefe

**No jogo:** o Modo Chefe tem 5 chefes enormes que ocupam um bom pedaço da tela. São desenhados virados para a direita, e o jogo espelha quando precisa. Hoje são formas geométricas. Cada chefe precisa de parado (2 quadros), ataque, tomando dano e derrotado.

### Molde comum (use em todos e troque o bloco CHEFE)

```
[Bloco base]

PEÇA: chefe do modo Chefe. Ele é ENORME perto dos soldadinhos: cerca de 4 soldadinhos de altura. É uma ameaça cômica, nunca assustadora de verdade: expressão marota, olhos grandes e expressivos de desenho animado.

GRADE: 2 colunas × 2 linhas (4 células de 512×512). Rótulos no topo.
  - "<id>-idle1": pose parada, respirando (quadro 1).
  - "<id>-idle2": mesma pose, quadro 2 da respiração (corpo 2-3% mais alto ou outra mudança sutil). Mesmo contorno e mesma posição dos pés/base.
  - "<id>-atk": pose de ataque descrita abaixo, no pico do movimento.
  - "<id>-hit": tomando dano. Corpo recuado, olhos apertados em "X" ou espiral, pequenas estrelinhas de impacto amarelas em volta (estrelas dentro da célula).
O chefe derrotado vai numa 2ª folha opcional, "<id>-down": caído, estrelinhas girando na cabeça, fumacinha cinza.

A base (patas, rodas, pulso) fica na MESMA altura em todas as células, alinhada pela parte de baixo, com o chefe virado para a DIREITA.

CHEFE: <cole aqui um dos blocos abaixo>
```

### Blocos dos 5 chefes

**`chefe-gato.jpg` — O Gato**
```
Gato doméstico laranja rajado (tigrado), gordinho, sentado de lado olhando para a direita, rabo erguido em ponto de interrogação, coleira vermelha com guizo dourado. Olhos verdes grandes com pupila em fenda.
Ataque: patada para a frente com as garras de fora e a boca aberta num "fsssst".
Paleta: laranja #E08830, laranja-escuro #A85818, creme da barriga #F8E0B0, focinho rosa-salmão (NUNCA magenta).
```

**`chefe-aspirador.jpg` — O Aspirador de Pó**
```
Aspirador de pó de trenó antigo dos anos 90, vermelho com detalhes cromados, sobre 2 rodinhas, mangueira sanfonada cinza saindo da frente e terminando no bocal largo que fica no chão à direita. Painel com 2 faróis redondos fazendo papel de olhos zangados e uma grelha de ventilação fazendo de boca.
Ataque: bocal erguido sugando, com linhas de vento curvas em azul-claro entrando no bocal e um soldadinho de plástico pequenininho sendo puxado.
Paleta: vermelho #C82828, cromo em 3 tons de cinza-azulado, mangueira cinza-chumbo.
```

**`chefe-robo.jpg` — O Robô de Pilha**
```
Robô de brinquedo de lata estilo anos 60 (tin toy robot), quadradão, cinza-prata com rebites, antena com bolinha vermelha, visor com dois olhos redondos amarelos acesos, boca de grade, peito com mostradores coloridos e uma chave de corda nas costas. Braços em garra, pernas curtas com esteira.
Ataque: abre o peito e dispara um raio de faísca azul-elétrico pela frente; os olhos ficam vermelhos.
Paleta: prata em 4 tons, detalhes vermelho e amarelo, luz azul #60C0FF.
```

**`chefe-carrinho.jpg` — O Carrinho de Controle Remoto**
```
Carrinho de controle remoto off-road (buggy), azul com faixas amarelas, rodas gigantes com cravos, antena longa e fina com bandeirinha, para-choque com "dentes" pintados e faróis que viram olhos bravos. Número "7" na lateral.
Ataque: empinando de frente (wheelie) com as rodas dianteiras no ar, poeira saindo de trás.
Paleta: azul #2858C8, amarelo #F0C040, pneus pretos com cravos cinza.
O carrinho tem 2,5 soldadinhos de altura e 5 de comprimento: use células largas (pode virar 2×4 com células 512×256).
```

**`chefe-irmao.jpg` — O Irmão Mais Velho (a mão)**
```
Só a MÃO e o antebraço de um garoto de uns 12 anos entrando pela borda de CIMA da célula, com manga de camiseta listrada vermelha e branca no punho. Pele em tons quentes, unhas curtas, um band-aid no dedo indicador. A mão é gigante: a palma tem 4 soldadinhos de largura.
Poses: "irmao-idle1/2": mão aberta pairando, dedos levemente mexendo. "irmao-atk": peteleco (dedo médio armado no polegar, prestes a soltar). "irmao-hit": mão recolhida sacudindo, com estrelinhas de dor.
Sem rosto nem corpo; a mão é o chefe.
```

---

## P3. Objetos de cenário A — `objetos-casa-a.jpg`

**No jogo:** objetos que reagem a tiro ou a toque e mudam de estado (ligado/desligado, inteiro/usado). Cada estado é uma célula.

```
[Bloco base]

PEÇA: objetos interativos de cenário. GRADE 4×4 (16 células de 256×256). Rótulos no topo. Vista lateral. Escala indicada em "soldadinhos de altura" (sold.).

Linha 1 — BANHEIRA
  "ralo-fechado": tampa de ralo de borracha cinza sobre o fundo da banheira, presa por uma correntinha de bolinhas prateada que sobe na diagonal até a borda superior direita da célula. 0,4 sold. de largura.
  "ralo-aberto": a tampa caída de lado, ainda presa na corrente, e um redemoinho de água azul-claro girando no buraco.
  "patinho": patinho de borracha amarelo (#F8CC28) clássico de banheira, bico laranja, olhinho preto com brilho, virado para a direita. 1 sold. de altura.
  "patinho-squeak": o mesmo patinho achatado, apertado, com linhas de "squeak" saindo do bico.
Linha 2 — JARDIM
  "mangueira": carretel de mangueira de jardim verde enrolada, com bico de metal dourado apontando para a direita. 0,8 sold.
  "mangueira-on": a mesma, com um jato de água azul-claro forte saindo do bico (o jato vai até a borda da célula, sem encostar).
  "regador": regador de metal verde com bico chuveiro.
  "minhoca": minhoca rosa-salmão saindo de um buraquinho na terra, sorridente.
Linha 3 — FESTA DE ANIVERSÁRIO
  "vela-apagada": vela de aniversário fina listrada azul e branca em espiral, pavio preto com um fiozinho de fumaça. 1 sold.
  "vela-acesa1": a mesma vela com chama laranja e miolo amarelo-claro (quadro 1).
  "vela-acesa2": idem, chama tremulando para o outro lado (quadro 2).
  "balao": balão de festa vermelho brilhante com nó e barbante branco fino caindo reto até embaixo. 2 sold. de altura no total.
Linha 4 — FESTA (cont.)
  "balao-azul", "balao-amarelo", "balao-verde": o mesmo balão nas cores #4878E0, #F0C040, #48B060 (idênticos no formato).
  "caixa-surpresa": caixa-surpresa de manivela (jack-in-the-box) fechada, vermelha com bordas amarelas e manivela prateada do lado direito. 1 sold.
```

E a 2ª parte da festa, `objetos-casa-a2.jpg`:

```
[Bloco base]
GRADE 4×4.
"caixa-aberta": a caixa-surpresa aberta, palhacinho de brinquedo pulando numa mola prateada, rosto branco, nariz vermelho, chapéu de bobo. 2,5 sold.
"caixa-mola1", "caixa-mola2": o palhaço em 2 alturas de mola (balanço).
"bolo": bolo de aniversário com cobertura branca e granulado, prato dourado, visto de lado. 3 sold. de altura.
"chapeu-festa", "lingua-sogra", "confete" (punhado de confetes coloridos), "presente" (caixa com laço).
"estoura-1", "estoura-2", "estoura-3": balão estourando em 3 quadros (balão, rasgo com linhas de impacto, pedaços de borracha voando).
Demais células vazias (magenta).
```

---

## P4. Objetos de cenário B — `objetos-casa-b.jpg`

```
[Bloco base]

PEÇA: objetos interativos de cenário. GRADE 4×4 (256×256). Rótulos no topo.

Linha 1 — ESCRIVANINHA
  "grampeador": grampeador de mesa vermelho e cinza-chumbo, fechado, de lado, ponta virada para a direita. 1,5 sold. de comprimento.
  "grampeador-aberto": o mesmo, aberto, mostrando a fileira de grampos prateados.
  "grampo": um grampo prateado solto (projétil), bem pequeno.
  "interruptor": interruptor/chave de alavanca de brinquedo de eletrônica em base cinza, alavanca para a esquerda e LED vermelho aceso.
Linha 2 — ESCRIVANINHA / SÓTÃO
  "interruptor-on": o mesmo com a alavanca para a direita e o LED verde aceso.
  "luminaria": luminária de mesa articulada com cúpula amarela, acesa, cone de luz amarelo suave para baixo (o cone é pixel art em 2 tons com transparência simulada por dithering, não gradiente).
  "luminaria-off": a mesma apagada, cúpula escura.
  "lampada-quebrada": lâmpada pendente do sótão estourada, filamento exposto, cacos.
Linha 3 — CASA NA ÁRVORE
  "ninho": ninho de gravetos marrons entrelaçados, visto de lado, com 2 ovinhos azul-claro. 1 sold. de largura.
  "passaro": passarinho azul-acinzentado (pardal/sabiá de desenho), bico laranja, pousado, virado para a direita. 0,5 sold.
  "passaro-voo1", "passaro-voo2": o mesmo voando, asas em cima e asas embaixo.
Linha 4 — GARAGEM e RESGATE
  "ima": ímã em ferradura vermelho com pontas prateadas, pendurado por uma corrente vinda do topo da célula, pontas para baixo. 1,5 sold.
  "ima-on": o mesmo com faíscas e linhas de campo magnético azul-claro saindo das pontas.
  "cela": jaula de brinquedo com grades cinza-claro contornadas de preto, cadeado dourado na direita e um soldadinho de plástico CINZA (prisioneiro) dentro, acenando com um braço para cima. 1,3 sold.
  "cela-aberta": a jaula aberta, porta tombada no chão, cadeado aberto, sem o prisioneiro.
```

---

## P5. Fundos dos 8 temas novos

**No jogo:** o fundo fica atrás do terreno e se move devagar (paralaxe). A tela visível tem 240×160 px no jogo (retrato: 240×224); o mundo tem 512 px de largura. Nesta folha o fundo não leva magenta: é uma imagem inteira e opaca. As camadas de primeiro plano vão em outra folha, com magenta.

```
[NÃO use as regras de magenta/grade do Bloco base; use só CONTEXTO e ESTILO]

PEÇA: fundo de fase panorâmico para jogo de artilharia 2D lateral, pixel art GBA.
FORMATO: imagem 2048×1024 (proporção 2:1), opaca, sem personagens, sem texto, sem interface.
COMPOSIÇÃO:
  - Terço de baixo mais simples e escuro (o terreno jogável do jogo fica por cima dele e cobre essa área).
  - Meio e topo com o ambiente, detalhado mas sem roubar atenção: contraste baixo, cores um pouco dessaturadas e mais claras que o primeiro plano (perspectiva atmosférica).
  - As bordas esquerda e direita casam (a imagem repete na horizontal sem emenda).
  - Ponto de vista de um soldadinho de 5 cm: tudo é gigante, câmera baixa, perto do chão.
TEMA: <cole um dos temas abaixo>
```

| Arquivo | Tema |
|---|---|
| `fundo-banheira.jpg` | Interior de banheira de porcelana branca vista de dentro, azulejos azul-celeste com rejunte branco ao fundo, torneira cromada gigante pingando, frasco de xampu e sabonete na borda, vapor suave. Água ocupa o terço de baixo. |
| `fundo-jardim.jpg` | Jardim sob chuva fina: caules de flores e folhas enormes, gotas grossas caindo em linhas diagonais, cerca de madeira branca ao longe, céu cinza-azulado, poças refletindo. |
| `fundo-trem.jpg` | Tampo de mesa de ferromodelo: grama sintética, montanha de papel machê com túnel, casinhas e árvores de miniatura, fiação, transformador da pista; atrás, a parede do quarto com pôster e janela à noite. |
| `fundo-festa.jpg` | Mesa de festa infantil: toalha de papel colorida, bolo gigante ao fundo, copos e pratos de papel, bandeirolas e balões no teto, guirlanda "parabéns" sem letras legíveis, luz quente. |
| `fundo-escrivaninha.jpg` | Escrivaninha de estudante: estojo, lápis gigantes em pé num pote, régua, borracha, caderno aberto com rabiscos, monitor antigo ao fundo com brilho azul, luminária. |
| `fundo-sotao.jpg` | Sótão escuro: vigas de madeira inclinadas, baú antigo, teias, caixas de papelão, janelinha redonda com luar azul, poeira no feixe de luz. Bem escuro (o jogo escurece mais ainda com "névoa de guerra"). |
| `fundo-arvore.jpg` | Interior de casa na árvore: tábuas pregadas tortas, janela aberta para galhos e folhas, desenhos de criança presos na parede, corda, binóculo de brinquedo; luz de fim de tarde dourada. |
| `fundo-garagem.jpg` | Garagem do pai: parede de chapa perfurada com ferramentas penduradas, bancada, latas de tinta, pneu, bicicleta ao fundo, lâmpada fluorescente, chão de cimento com mancha de óleo. |

**Primeiro plano de cada tema — `frente-<tema>.jpg`** (com magenta, grade 2×4):

```
[Bloco base]
PEÇA: elementos de primeiro plano que passam NA FRENTE da ação, na borda de baixo da tela, para dar profundidade. Grade 2 colunas × 4 linhas (512×256). Desenhos largos, recortados embaixo em linha reta (eles "saem" da borda inferior da tela).
TEMA <tema>: 8 peças variadas, ex. para a Festa: borda de prato de papel, copo tombado, serpentinas, pedaço de bolo, garfo de plástico, chapéu caído, confetes, vela apagada.
Cores um pouco mais escuras e saturadas que o fundo.
```

---

## P6. Marcas de modo — `marcas-modo.jpg`

```
[Bloco base]
PEÇA: marcadores dos modos de jogo. GRADE 4×4 (256×256). Rótulos no topo.
Linha 1 — CONQUISTA (bandeira em mastro de palito de picolé fincado numa base de massinha)
  "conq-neutra": bandeira branca/cinza-clara contornada de preto, tremulando para a direita.
  "conq-verde": bandeira verde-exército com estrela branca.
  "conq-caqui": bandeira caqui/areia com estrela marrom.
  "conq-disputa": bandeira meio verde, meio caqui, com raio amarelo no meio.
Linha 2 — animação da bandeira tremulando
  "conq-onda1" a "conq-onda4": a bandeira neutra em 4 quadros de ondulação.
Linha 3 — RESGATE
  "resg-seta1", "resg-seta2": seta de cartolina amarela com contorno preto apontando para BAIXO, com 2 quadros de "quique".
  "resg-zona": tapete/base de extração (pedaço de papelão com "H" pintado e listras amarelas e pretas), visto de lado em leve 3/4.
  "resg-fumaca": sinalizador de fumaça verde de brinquedo soltando fumaça.
Linha 4 — EXTRAS
  "alvo": mira/alvo de dardos de brinquedo (velcro) para o modo treino.
  "bau-tesouro": baú de pirata de brinquedo fechado (modo bônus futuro).
  "bau-aberto": aberto, com moedas de chocolate douradas.
  "trofeu": troféu de plástico dourado de campeonato infantil.
```

---

## P7. Criança de corpo inteiro — `crianca-corpo.jpg`

**No jogo:** no menu e na tela de resultado aparece a criança "dona" dos soldadinhos, com humor diferente para vitória e derrota. O rosto já tem arte (`crianca-rosto.jpg` e `crianca-expressoes.jpg`); mande essas duas folhas junto como referência para manter o mesmo personagem.

```
[Bloco base]
REFERÊNCIA: [anexe crianca-rosto.jpg e crianca-expressoes.jpg] — é o MESMO menino: mesmo rosto, cabelo, cores de pele e roupa.
PEÇA: o menino de uns 7 anos de corpo inteiro, sentado de pernas cruzadas no chão (como quem brinca com os soldadinhos), visto de FRENTE em 3/4, nesta folha não de perfil. Camiseta e bermuda do mesmo jeito da referência, tênis com velcro, joelho com band-aid.
GRADE 2×2 (512×512). Rótulos no topo.
  "kid-feliz": braços para o alto comemorando, boca aberta rindo, olhos fechados de alegria.
  "kid-triste": ombros caídos, beicinho, uma lágrima de desenho, segurando um soldadinho quebrado.
  "kid-pensando": mão no queixo, olhando para cima, segurando um soldadinho na outra mão.
  "kid-brincando": segurando um tanque de plástico com as duas mãos fazendo "vrum".
Mesma altura e mesma posição de quadril em todas as células.
```

---

## P8. Abertura — `abertura.jpg`

**No jogo:** a primeira tela mostra o quintal, uma caixa de brinquedos que cai e abre, os soldadinhos saindo, aviõezinhos duelando e o título.

```
[Bloco base]
PEÇA: peças da animação de abertura. GRADE 2×4 (512×256). Rótulos no topo.
  "caixa-fechada": caixa de papelão de brinquedo retrô "100 SOLDADINHOS" (texto em letras de desenho, pode ser em português), com ilustração de batalha na tampa, celofane brilhando, código de barras. Vista em 3/4 de frente.
  "caixa-aberta": a mesma caixa com as abas abertas e soldadinhos verdes e caqui transbordando.
  "caixa-amassa": a caixa achatada no impacto com o chão (squash), poeira saindo das laterais.
  "aviao-verde": aviãozinho de caça de plástico verde da 2ª Guerra (hélice), estilo brinquedo, de lado virado para a direita.
  "aviao-caqui": o mesmo avião em caqui com cocar diferente.
  "paraquedista": soldadinho descendo de paraquedas de saquinho plástico branco amarrado com barbante.
  "bloco-abc": cubo de madeira de brinquedo com letras A, B, C em cores primárias, em 3/4.
  "baralho": pilha de cartas de baralho de costas, com uma carta caída.
```

**Logo — `logo.jpg`**:

```
[ESTILO do Bloco base; fundo MAGENTA #FF00FF chapado, sem grade]
PEÇA: logotipo do jogo "SOLDADINHOS", 1024×512.
Letras grossas de plástico verde-exército injetado, como se fossem peças de um kit de brinquedo ainda presas no galho de plástico (sprue) cinza, com brilho especular duro. Contorno preto grosso de 2 px e uma segunda borda bege. Um soldadinho de plástico apoiado na letra "S" inicial, apontando o rifle para cima, e um capacete pendurado no "O". Leve inclinação para cima da esquerda para a direita.
Pixel art GBA, sem gradiente suave, sem sombra no fundo, nada em magenta dentro do logo.
```

---

## P9. Álbum de figurinhas — `album-molduras.jpg`

**No jogo:** o Álbum guarda figurinhas das peças conquistadas. Hoje a moldura e o "verso" (figurinha que falta) são desenhados por código.

```
[Bloco base]
PEÇA: molduras de figurinha colecionável de álbum infantil anos 90, em pixel art. GRADE 4×4 (256×256), cada moldura em pé (proporção 3:4), centralizada, com a janela interna em MAGENTA (onde o jogo coloca o desenho).
Linha 1: "fig-comum" (borda branca com cantos arredondados), "fig-rara" (borda prateada com brilho), "fig-epica" (borda dourada com estrelinhas), "fig-lendaria" (borda holográfica em faixas de cores frias; NÃO use rosa-magenta).
Linha 2: "fig-verso": verso da figurinha que falta, com o "?" grande e o padrão de listras de um envelope; "fig-pacote": pacotinho de figurinhas fechado e brilhante; "fig-pacote-aberto": rasgado com 5 figurinhas saindo; "fig-cola": tubo de cola branca de escola.
Linha 3: "selo-novo" (estrela "NOVO!" vermelha), "selo-repetida" (carimbo "REPETIDA"), "fita-adesiva" (pedaço de fita durex em diagonal), "canto-dobrado" (canto de página de álbum dobrado).
Linha 4 vazia.
```

---

## P10. Telas novas (propostas)

São telas que o jogo ainda não tem. Cada uma precisa de código novo; a arte pode vir antes.

### P10a. Mapa da casa (seleção de fase) — `mapa-casa.jpg`
Hoje a fase é escolhida num botão que troca o nome. A ideia é uma planta da casa onde cada cômodo é uma fase, com cadeado nas fases que ainda faltam.

```
[CONTEXTO e ESTILO do Bloco base; imagem OPACA 2048×1536, sem grade]
PEÇA: mapa ilustrado da casa da criança, visto de cima em perspectiva isométrica suave, como um "mapa de mundo" de jogo de GBA (tipo mapa de Advance Wars / Super Mario World). Casa de 2 andares em corte, com o quintal e o jardim em volta.
Cômodos visíveis e reconhecíveis: quintal com caixa de areia; cozinha; quarto da criança; mesa de jantar; banheiro com banheira; jardim; quarto com trenzinho elétrico na mesa; sala com festa de aniversário; escritório com escrivaninha; sótão (topo); casa na árvore (lado de fora, na árvore do quintal); garagem com carro e bancada; piscina inflável com porta-aviões de brinquedo.
Cada cômodo tem um espaço livre e plano no centro onde o jogo vai colocar o ícone da fase. Sem texto, sem números, sem personagens. Caminho pontilhado de pegadas de soldadinho ligando os cômodos.
```
Peças soltas para essa tela (`mapa-pecas.jpg`, Bloco base, grade 4×4): "pino-fase" (alfinete de mapa verde), "pino-atual" (pino piscando com estrela), "cadeado", "bandeira-vencida", "estrela-1/2/3" (avaliação), "pegada".

### P10b. Quartel (escolha do esquadrão) — `quartel.jpg`
Fundo para a tela onde se escolhem os soldados.
```
[CONTEXTO e ESTILO; opaco 2048×1024]
Quartel-general improvisado pela criança dentro de uma caixa de sapato: paredes de papelão com mapa desenhado de giz de cera, mesa de tampinhas, beliche de caixa de fósforo, lanterna como holofote, bandeira feita com guardanapo. Centro livre e mais escuro para os cartões dos soldados. Sem personagens.
```

### P10c. Vitória e derrota ilustradas — `fim-partida.jpg`
```
[Bloco base; GRADE 2×2 (512×512)]
"vitoria": soldadinhos verdes erguendo um colega nos ombros com a bandeira no alto, confete caindo.
"derrota": soldadinhos derretidos e tombados, bandeira branca de lenço numa vareta, fumaça cômica.
"empate": dois soldadinhos (verde e caqui) apertando as mãos.
"chefe-vencido": soldadinhos em cima do chefe caído (use o gato, que é o mais icônico), pose de foto.
```

### P10d. Tela de carregamento / dicas — `dicas.jpg`
```
[Bloco base; GRADE 4×4]
16 vinhetas pequenas ilustrando dicas do jogo, cada uma com 1 soldadinho fazendo a ação: mirar com o vento, jogar granada que quica, cavar trincheira (engenheiro), curar (médico), chamar avião pelo rádio, se esconder atrás de um bloco, pular na água, usar o paraquedas, pegar caixa de suprimento, atirar de longe (atirador), lança-chamas, bazuca, construir rampa, empurrar com explosão, tomar dano de queda, comemorar.
```

---

## Checklist antes de mandar a folha

- [ ] Fundo magenta puro e chapado (com conta-gotas: FF00FF).
- [ ] Grade preta inteira, linhas retas, sem desenho encostando.
- [ ] Rótulos fora da arte.
- [ ] Mesma escala e mesma vista em toda a folha.
- [ ] Quadros de animação com a base no mesmo lugar.
- [ ] Nada rosa-magenta dentro dos desenhos.
- [ ] Contorno escuro fechado em volta de cada peça.
