# Paridade com o MVP

Objetivo: o port ficar **exatamente igual** ao MVP (`scripts/_mvp_latest.html`, idêntico ao artifact
publicado). Esta lista compara os dois arquivo a arquivo. Marque `[x]` ao terminar cada item.

Observação: o replay do MVP está desligado (`recordFrame(){return;…}`), então **não** entra na lista.

## 1. Bugs do port (o MVP funciona, o port não)

- [x] Vigia não dispara em quem anda (testava `vx`/`vy`; o MVP usa `moving`). Também deve reapontar para o alvo, câmera lenta e alarme.
- [x] Jogador não entra na lata andando, nem sai com ◀▶ (só a CPU entrava).
- [x] Tanque: entrar andando por cima (no port era R, inacessível para fuzileiro, rádio e engenheiro); avisos de enterrado/quebrado.
- [x] Rádio: segurar A + ◀▶ move o alvo; soltar dispara (cancela se moveu). Armas sem carga disparam ao soltar A.
- [x] Antiaérea: míssil cai, AA trava, dispara rajadas por 20 quadros e o explode no ar; míssil chega 400 ms depois do chamado.
- [x] 2 jogadores: CÁQUI escolhe o próprio esquadrão.
- [x] Inimigo mostrado na tela de esquadrão = inimigo real; sorteio igual ao MVP (8 funções, no máx. 2 iguais).
- [x] XP, ferimentos e liberação de missão só na campanha.
- [x] Patente dá +HP, multiplicador de dano e prefixo no nome na batalha (campanha).
- [x] Bandeira capturada na hora (com teste de altura), não no fim do turno.
- [x] Prévia de trajetória só com alvo marcado e só granada/bazuca; mira em cruz vermelha; laser do atirador até o acerto.
- [x] Regras menores: limite de mira por função (sub 20–90°, lança-míssil 5–80°), passo de mira 1,3, avião a 1,8, reforço surpresa com as 8 funções para o time humano.
- [x] Lança-chamas com partículas físicas (madeira pega fogo ao contato, barril explode); fogo com dano a cada 18 quadros e propagação como no MVP. Também: o port queimava 2 por quadro quem pisava no fogo (removido), explosão apagava fogo (o MVP não apaga) e o barril de tinta agora estoura 60 ms depois, com confete.

## 2. Sistemas que faltam inteiros

- [x] Caixas de paraquedas: avião larga caixas; tipos curativo, munição, dourada, reforço, peças, armadilha. Paraquedista do reforço sai do avião (y 22) com aviso "PARAQUEDISTA LANÇADO!".
- [x] Bola de futebol (empurra e fere 10).
- [x] Irrigador visual (bico e jato d'água).
- [ ] Mochila (L): menu; reforço paraquedista com mira do salto (desvio sem rádio); ponte de palito; pá/túnel; corda com pêndulo; contagem de paraquedas.
- [ ] Boss Rolo Compressor: placa de aço, chave de corda, 3 fases, X vermelho, avanço que esmaga, barra do boss, turno alternado boss/escolta, morte em explosões.
- [ ] Campanha: tela de missões (6 atos, 2 jogáveis, cadeados, ★), recrutamento com patente/XP, inimigo fixo por missão, briefing do boss, botão PRÓXIMA.
- [ ] Fim de partida (mão levanta o vencedor, aplauso e confete já feitos; falta conferir telas/botões): mão levanta o vencedor, criança aplaude, confete; texto com rodadas; botões JOGAR DE NOVO / CAMPANHA / MENU.
- [x] Morte súbita: mão com mangueira jorrando, "HORA DA ENCHENTE!!".

## 3. Apresentação

- [x] Briefing dentro da tela, depois da montagem, com quem fala (SARGENTO VERDE / JUIZ); roteiros BRIEF, BRIEF2, BRIEF_BOSS.
- [x] Criança: balão de fala com as frases; mão detalhada (manga listrada, dedos, pinça); lado sorteado; etapa de marcha; "TOQUE P/ PULAR".
- [ ] Título com campo de batalha animado ao fundo.
- [ ] Pausa como caixinha dentro da tela, navegada pelo direcional.
- [x] HUD: itens (🪂/🔧), rótulo dinâmico do R, status nos cartões (👁🎯🥫🛡✨, MÍSSIL×n), avisos da linha de info, cronômetro de fuga 🏃.
- [x] Sobre o soldado: barra de combustível, barra de força, olho da vigia, cantoneiras de marcado, balão "!", gota na beirada, ondas do rádio, coroa VIP, chamas ao derreter, flash branco, queda gradual, poça derretida.
- [x] Desenho de lata, antiaérea, tanque por estado, avião, bandeira, caixas, projéteis; contador da granada; rastro do último tiro; anel e clarão de explosão; faixas da câmera lenta; minimapa clicável; folhas.

## 4. Arte e escala

- [x] Voltar aos sprites 30×30 do MVP (`composeUnit`), ao `colorFor` do terreno e às alturas originais dos mapas (escudos −15, castelo −28 com ameias).
- [x] Layout: a cena agora é sempre 240×160 (224 em retrato), como no MVP; no desktop o canvas só é ampliado.
- Caminho recomendado: traduzir as funções de desenho do MVP quase linha a linha para um canvas exibido como `CanvasTexture`.

## Renderizador

- [x] `src/render/mvp/MvpView.ts`: desenho transcrito do MVP (composeUnit, drawKidFace, mão, drawUnit com barra de força, tanque, antiaérea, lata, caixas, água, noite, chuva, minimapa, zoom). O Phaser antigo foi movido para `_legacy/`.
- [x] Núcleo emite os efeitos do MVP (partículas, pops, rastros, foco da câmera, humor da criança) e roda a arrumação da mão com as falas do MVP.
- [x] Textos de funções, nomes, doutrinas, projetos e anúncios com acento, iguais ao MVP.

## Extras além do MVP (2026-11-06)
- Cartões dos soldados rolam (máx. ~2 linhas) e não empurram mais o direcional/botões.
- Ataque aéreo do rádio: um bombardeiro cruza o céu (1 s) e solta o míssil sobre o alvo.
- Evento "rádios de reforço": um avião larga um rádio no lado de cada time; só o dono pega; quem pega chama um paraquedista.
- Abertura com uma caixa de brinquedo (`src/ui/intro.ts`); soldadinhos recortados de `public/intro/soldados.jpg` (folha 1333x800, fundo magenta). `?intro` força a abertura, `?debug` expõe `window.__debug`.
- Nome do jogo em inglês: PLASTIC SOLDIERS — BACKYARD WAR. Som mais grave (compressor mestre, sub-grave nas explosões) e trilha militar em ré menor.
- CPU busca caixas e rádios (bônus no caminho do tiro ou viagem só para pegar).
- Desafio do dia (semente pela data, CPU difícil, recorde por dia no save).
- Trilha por mapa, vibração em toda explosão (opção na pausa), pausa dentro do palco (MVP).
- Telas de vitória/derrota/empate com a criança animada.
- Online por código de sala (PeerJS + lockstep com verificação de sincronia).

## Extras (2026-11-07)
- Submarino enterrado: um de cada time, fundo no próprio lado (18–34% da largura). Só aparece o periscópio piscando; explodir a terra de cima desenterra. Só soldados do time dono entram (andando por cima). Dentro: ◀▶ vira, ▲▼ mira, segure A; 3 mísseis balísticos (`smissile`) que a antiaérea não intercepta. R sai.
- Reforço escolhido: L/Q abre a mochila e o jogador escolhe a função do paraquedista. Da rodada 4 em diante o rádio achado guarda o reforço na mochila (antes disso chega um soldado sorteado). A CPU gasta o dela no começo da vez.
- CPU com veículos: pontua explosões que cavam até o próprio submarino/tanque enterrado, planeja entrar em veículo pronto por perto e simula os tiros de dentro do tanque/submarino.
- Abertura: depois que a caixa abre, um avião cruza o quarto e solta mais um soldadinho de paraquedas listrado.
- Modo Bandeira já existia: tocar a bandeira inimiga vence na hora.
