# Changelog

## Em andamento — Caça F-35 no ataque aéreo e no porta-aviões

- Ataque do Rádio: o avião a hélice deu lugar a um F-35 de brinquedo. Ele vem nivelado com rastro
  de condensação, mergulha, abre o compartimento, solta o míssil em cima do alvo e arremete com
  pós-combustão e cone de vapor; passando por uma antiaérea, solta flares. A sombra dele corre pelo
  chão e uma placa de aviso pisca no alvo enquanto ele chega.
- O míssil do caça cai apagado, acende e voa com a chama piscando.
- A mira do Rádio virou a mira laser.
- Porta-aviões: o caça montado é o F-35, parado no convés; incompleto, aparece avariado e meio
  apagado. Na decolagem corre com pós-combustão, sobe, mergulha com o compartimento aberto e
  arremete depois do míssil. Explodido no convés, deixa o destroço por alguns segundos.
- O ✈ da etiqueta do porta-aviões virou o ícone do caça.
- Tudo isso é só desenho (`src/render/f35Art.ts`): o núcleo do jogo não mudou.

## Em andamento — Retratos dos soldados, ícones desenhados e mensagens embaixo

### Mensagens da partida

- Os anúncios ("BAIXA!", "TANQUE DESTRUÍDO!", "VEZ DO CÁQUI"...) saíam um de cada vez, grandes, no
  meio da tela, e uma sequência deles tapava a mira. Agora ficam embaixo, logo acima da água, em
  letra pequena sobre fundo translúcido: no máximo duas ao mesmo tempo, a mais velha some quando chega
  outra, repetidas são ignoradas e a fila guarda só as 4 mais novas. No desktop a pilha fica acima
  dos cartões.

### Arte nova

- Retratos das 8 funções (folha `retratos`), cada uma com a cara normal e "em ação". Os cartões
  da partida mostram o retrato; quem está atirando, ou com pouca vida, faz a cara de ação. A escolha
  do esquadrão e a tela de XP da campanha também mostram o retrato.
- Ícones de armas e itens (folha `icones-itens`): arma de cada cartão, paraquedas, mochila a jato,
  pá e peças na barra da mochila.
- Insígnias (folha `insignias`): as 11 doutrinas na linha de doutrina e no menu, as 4 patentes no
  XP da campanha e a estrela da vitória.
- Favicon e ícones do app com o rosto do soldado de bazuca (`art/icon/soldado-rosto.jpg`).

## Em andamento — Criança desenhada, mãos com braço longo, interface e som no celular

### Arte nova

- Rosto da criança com a arte das folhas `crianca-rosto` e `crianca-expressoes`: 10 expressões
  montadas por humor, menor e mais apagado atrás da cerca, como na referência do quintal.
- Mãos da folha `maos`: pegar, aberta, esguicho e joinha. A manga da folha terminava na borda do
  quadro; agora uma manga listrada feita por código continua do punho, dobra o cotovelo e sobe até
  fora da tela, sem emenda. O joinha aparece às vezes quando a criança gosta de uma jogada.
- Interface da folha `interface2`: barra de força, moldura do minimapa, caixas, cartões, barra de
  vida, vento, relógio e faixa de anúncio.

### Som e vibração no celular

- iPhone: a trilha gravada (`<audio>`) segurava a sessão de áudio como mídia no menu. Na partida,
  quase todos os mapas usam trilha sintetizada; sem o `<audio>` tocando, a sessão voltava a
  "ambiente" e a chave de silencioso calava os efeitos. Um `<audio>` mudo em loop (só no iOS) mantém
  a sessão como mídia o jogo inteiro.
- iPhone não tem `navigator.vibrate`: a vibração usa o toque do interruptor nativo do Safari
  (iOS 18+), com mais toques nos estrondos maiores.
- Android: uma vibração por quadro, a mais forte (cada chamada ao `vibrate` cancela a anterior), e
  mínimo de 40 ms: os 25 ms do ferimento ficavam abaixo do que muitos motores chegam a ligar.

## 0.5.0 — Vento, avião com paraquedistas, mão da criança

### Mão da criança posicionando o esquadrão (fase `setup`)

- Nova fase de jogo, antes do turno 1: a mão desce do topo da tela, alterna
  verde e cáqui, e só então cada soldado aparece (`placed: true`) — era um
  campo que simplesmente já vinha preenchido.
- A câmera acompanha a mão: antes, metade da sequência acontecia fora da
  tela porque a ordem alterna os dois lados do mapa.
- Botão A ou B pula a sequência inteira na hora (a especificação chama isso
  de "pulável").
- `tests/core/terrain.test.ts` ganhou um teste travando a ordem — ela
  precisa ser estável quadro a quadro; um bug inicial a recalculava
  filtrando por "ainda não colocado", o que a fazia encolher e pular
  soldados.

### Avião de suprimentos com paraquedista de verdade

- O avião (`Plane`) agora voa de um lado ao outro do mapa e larga a entrega
  exatamente quando passa por cima do alvo — reforço surpresa ou peças de
  engenheiro — em vez de creditar o efeito na hora do anúncio.
- Reaproveita o mesmo RNG com semente do núcleo; nenhuma mudança na
  arquitetura determinística.

### Vento com mais efeito

- Vendaval agora aplica o jolt aleatório de ±0,8 durante a mira que a
  especificação pede (secção 8) — antes só dobrava o vento no início do
  turno.
- Rajadas visíveis (riscos atravessando o céu) em qualquer clima com vento,
  mais densas no vendaval.
- Paraquedas pessoal ganhou um dossel desenhado acima do soldado; antes só a
  pose do braço mudava, nada indicava visualmente que ele estava pendurado.

### Correção de performance

- O sorteio da rajada ambiente rodava a cada quadro, mesmo sem nada para
  sortear — isso dobrou o tempo do teste de partida completa (de ~40s para
  ~70-145s, com variação alta). Agora roda a cada 6 quadros, com a chance
  compensada; o tempo voltou ao normal.

## 0.4.0 — Soldados no tamanho da referência

Os bonecos tinham 18 px de corpo, contra os ~23 px da referência. Mais importante que a proporção
na tela, faltava **pixel para desenhar detalhe**. Três mudanças que precisam andar juntas:

- **Visão do desktop de 320 x 180 para 384 x 216.** Continua 16:9 e dá 5x inteiro em 1080p.
- **Corpo do sprite de 18 para 24 px**, no canvas de 40 x 40. Agora cabe capacete com aba e brilho,
  rosto de perfil com nariz, gola, dobras do casaco, cinturão, bolsa na cintura e coturno.
- **Hitbox de 16 para 20 px**, e o teto dos bunkers de 25 para 30 px do chão. Sem isso o boneco
  atravessava o teto e levava tiro que passava acima da cabeça.

Também cresceram: armas (fuzil de 11 para 14 px, sniper de 15 para 19), base de plástico, mochila
do rádio, tanque do lança-chamas, pá do engenheiro e coroa do General.

### Outras correções

- Matacões de rocha maiores (14 x 11) com fiadas deslocadas e contorno, em vez de uma grade regular
  que lia como concreto. A camada começa mais fundo (y 192) e volta a ser um detalhe de beira d'água.
- Novo teste trava a folga do bunker, para uma próxima mudança de tamanho não quebrar o mapa.

## 0.3.0 — Arte aproximada da referência

A cena foi reconstruída olhando a referência de arte ponto a ponto.

### Terreno

- O pintor passou a medir a **profundidade** de cada pixel, o que permite capim com topo claro e
  raiz escura, terra que escurece para dentro e rocha em blocos.
- Terra com torrões em duas escalas, pedrinhas claras e buracos escuros.
- Rocha em matacões com contorno e brilho no topo, no lugar das faixas onduladas.
- Capim mais espesso, em rampa de seis tons, e que **some nas paredes íngremes**: antes descia pelo
  paredão como uma fita verde.
- Tufos mais densos, com altura variável, e moitas penduradas na beirada dos barrancos.
- Paredes de barranco com estria vertical.

### Cenário

- Cerca reconstruída: tábuas mais largas com veio de madeira, ponta em bico, travessa com pregos e
  fresta de sombra entre as tábuas.
- Criança redesenhada na ordem certa: volume do cabelo, rosto por cima, e só então a franja em
  mechas largas. Ganhou orelhas, sobrancelhas grossas, nariz, olhos com contorno e brilho na pupila,
  e sorriso largo.
- **Biruta de vento** num poste, como na referência: mostra direção e força dentro da cena, então dá
  para mirar olhando o campo em vez da barra da HUD.
- Caixotes de madeira com travamento em X, baldes e blocos de montar com pinos.
- Fogueira em três tons com brasas subindo.

### Correções

- A franja da criança cobria a testa inteira e empurrava as sobrancelhas para cima dos olhos.
- Os cartões cobriam o chão no desktop; a faixa ficou mais curta e translúcida.

## 0.2.0 — Layout de desktop e arte revista

### Dois layouts, os mesmos gráficos

- Layout de desktop: a tela do jogo ocupa a janela inteira, sem a carcaça de console. Antes o jogo
  era uma faixa estreita com dois terços da janela vazios.
- Resolução interna de 320 x 180 no desktop, 16:9 exato, que escala por número inteiro em 1080p e
  1440p. Pixel quadrado em vez de borrado.
- HUD e cartões flutuam sobre o canvas; legenda do teclado no canto, que some ao começar a jogar.
- Botão para trocar de modo na mão, com a escolha salva.
- O celular continua com a carcaça de GBA e os botões na tela.

### Sprites redesenhados a partir das referências

- Soldados no estilo das figuras de plástico: capacete com aba, rosto de perfil, dobras do casaco,
  cinturão, coturnos e base oval. 32x32 com o corpo rente à hitbox de 16 px, para continuarem
  cabendo nas trincheiras e sob o teto dos bunkers.
- Equipamento por função mais marcado: mochila e antena do rádio, tanque e mangueira do
  lança-chamas, pá do engenheiro, luneta do atirador, cruz do médico no capacete.
- Tanque de guerra maior, com torre, escotilha, esteira que corre e rodas.

### Cenário e terreno

- Terra com torrões, pedrinhas e buracos; rocha em camadas no fundo do mundo.
- Capim em lâminas de três tons, com fio claro na borda e linha de solo abaixo.
- Tufos de capim pendurados nas bordas do terreno.
- Nuvens de três bolhas em vez de retângulos; blocos de montar ao fundo com pinos.
- Criança com sobrancelhas e orelhas; camiseta e mãos na cerca corrigidas.
- Barras de vida sobre cada soldado, com seta na unidade ativa e alvo em quem está marcado.

### Correções

- **Noite:** as luzes eram pintadas por cima da escuridão, o que enchia a tela de bolhas azuis
  gigantes. Agora a luz abre buracos no véu escuro, com queda suave, e a cena lê como noite.
- A camiseta da criança vazava como uma faixa solta acima da cerca.
- Os dedos na cerca eram retângulos cor de pele espalhados; viraram duas mãos.

## 0.1.0 — Marco 1: núcleo jogável

Primeira versão de produção, reescrita do MVP em TypeScript + Phaser 4 + Vite seguindo a
especificação de handoff. Uma partida inteira contra a CPU no Quintal roda do título ao resultado.

### Núcleo determinístico

- Simulação em TypeScript puro, sem Phaser e sem DOM, em passo fixo de 60 Hz com acumulador.
- RNG com semente (mulberry32) e estado serializável: a mesma semente repete a partida.
- Estado inteiro do jogo em um objeto serializável, pronto para replay e partida online por turnos.
- Fila de eventos como única saída para render e áudio.

### Terreno e física

- Bitmap de materiais de 512x224 com 9 materiais, repintado só na região suja.
- `carve` com rompimento de aço, `crumble` com teto de 70 pedaços, lagoas, trincheiras, cavidades.
- Colisão por amostragem de pontos, subpassos de no máximo 1 px, gravidade de 0,12 px/quadro².
- Queda com dano acima de vy 4,6, paraquedas pessoal que abre sozinho, afogamento, atrito por clima.
- Projéteis com as velocidades, gravidades e respostas ao vento da especificação.

### Combate

- 8 funções de soldado e 2 veículos, com os danos e raios das tabelas da especificação.
- Explosões com raio de dano 1,75x, empurrão, rompimento de aço e destruição de estruturas.
- 11 doutrinas, com bônus e penalidades aplicados ao vivo conforme quem está vivo.
- Marcação, combo, moral, munição dourada e a tabela de efetividade contra veículos.
- Vigia com cone visível, antiaérea que intercepta míssil, lata, tanque enterrado e quebrado, fogo.

### Turnos

- Máquina de turnos completa: vento, queimaduras, lata, irrigadores, doutrinas, moral, evento.
- Morte súbita a partir do turno 26, com a água subindo 4 px por turno.
- 4 modos de vitória: mata-mata, Proteja o General, Rei da Lata e Bandeira.
- 4 climas, incluindo noite com escuridão e luzes radiais.

### CPU

- Planejador que simula os tiros com a mesma função de física do jogo.
- Busca fatiada por quadro (10 ms de orçamento): nenhum congelamento, 60 fps mantidos.
- 3 dificuldades, com o erro aplicado depois da escolha do plano.

### Apresentação

- 4 mapas: Quintal, Caixa de Areia, Cozinha e Quarto, descritos como dados.
- Sprites desenhados pixel a pixel, sem arquivo de imagem, com as paletas da especificação.
- Cenário com céu, sol, estrelas, nuvens, cerca e o rosto da criança, que segue o projétil e muda de
  expressão.
- Interface GBA/FireRed: carcaça, cartões de soldado, doutrinas ao vivo, anúncios, minimapa.
- Áudio sintetizado com WebAudio e sequenciador chiptune de 3 trilhas.
- Todos os textos em `src/i18n/pt-BR.json`.
- Save em localStorage com versão de schema: campanha, XP, patentes, ferimentos e opções.
- PWA com manifest e ícones gerados por código.

### Qualidade

- 67 testes de núcleo (Vitest): terreno, física, dano, doutrinas, efetividade e IA.
- 2 testes de ponta a ponta (Playwright): 10 turnos de partida sem erro de console.
- TypeScript estrito e ESLint com regras que usam tipos, ambos limpos.

### Correções sobre o MVP

- `Math.random` espalhado trocado por RNG com semente.
- Planejador da CPU não congela mais o quadro (medido em até 1,4 s antes).
- `setPointerCapture` protegido contra erro quando o ponteiro já foi solto.
- Água das lagoas desenhada dentro da bacia em vez de cobrir o terreno abaixo.
