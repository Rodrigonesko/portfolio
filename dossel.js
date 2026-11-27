/* Dossel. As formas da floresta são amostradas na grade e pintadas com caracteres. */
(() => {
  'use strict';
  const movimento = matchMedia('(prefers-reduced-motion: reduce)');
  const FONTE = '"IBM Plex Mono", ui-monospace, Consolas, monospace';
  const GLIFOS = ".',:;t%SX8#@";
  const AMOSTRAS = 4;
  const VELOCIDADES = [41, 52, 33];
  const INTENSIDADES = [.85, .66, .46];

  let tela, ctx, mata, largura, altura, celula, escala, cores;
  let ativo = false, pausado = false, quadro = 0, anterior = 0, tempo = 0;
  let aves = [], ultimoSusto = -10;

  function ruido(c, r) {
    let h = (c * 374761393 + r * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function criarCamada(w, h, densidade) {
    const imagem = document.createElement('canvas');
    imagem.width = Math.ceil(w * densidade);
    imagem.height = Math.ceil(h * densidade);
    const g = imagem.getContext('2d');
    g.scale(densidade, densidade);
    return { imagem, g };
  }

  function forma(g, cor, caminho, opacidade = 1) {
    g.globalAlpha = opacidade;
    g.fillStyle = cor;
    g.fill(new Path2D(caminho));
    g.globalAlpha = 1;
  }

  function gradiente(g, x, y, xf, yf, paradas) {
    const tinta = g.createLinearGradient(x, y, xf, yf);
    for (const [posicao, cor] of paradas) tinta.addColorStop(posicao, cor);
    return tinta;
  }

  function prepararGrade(g) {
    g.fillStyle = cores.papel;
    g.fillRect(0, 0, largura, altura);
    g.beginPath();
    for (let x = .5; x <= largura; x += celula) { g.moveTo(x, 0); g.lineTo(x, altura); }
    for (let y = .5; y <= altura; y += celula) { g.moveTo(0, y); g.lineTo(largura, y); }
    g.strokeStyle = 'rgba(' + cores.tinta + ',.054)';
    g.stroke();
    g.fillStyle = 'rgba(' + cores.tinta + ',.12)';
    for (let r = 0; r * celula < altura; r++) {
      for (let c = 0; c * celula < largura; c++) {
        if (ruido(c, r) < .54) g.fillRect((c + .5) * celula - .5, (r + .5) * celula - .5, 1, 1);
      }
    }
  }

  // A cobertura e a cor da silhueta determinam a densidade do glifo e a sombra da célula.
  function pintarAscii(g, x, y, w, h, passo, desenharForma) {
    const cols = Math.ceil(w / passo), rows = Math.ceil(h / passo);
    const { imagem, g: molde } = criarCamada(cols * AMOSTRAS, rows * AMOSTRAS, 1);
    molde.scale(AMOSTRAS / passo, AMOSTRAS / passo);
    desenharForma(molde);
    const { data } = molde.getImageData(0, 0, imagem.width, imagem.height);
    g.font = '600 ' + Math.round(passo * .95) + 'px ' + FONTE;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const area = AMOSTRAS * AMOSTRAS * 255;
    const margem = Math.min(1, passo / 10);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let alfa = 0, vermelho = 0, verde = 0, azul = 0;
        for (let j = 0; j < AMOSTRAS; j++) {
          let i = ((r * AMOSTRAS + j) * imagem.width + c * AMOSTRAS) * 4;
          for (let k = 0; k < AMOSTRAS; k++, i += 4) {
            const a = data[i + 3];
            alfa += a;
            vermelho += data[i] * a;
            verde += data[i + 1] * a;
            azul += data[i + 2] * a;
          }
        }
        const cobertura = alfa / area;
        if (cobertura < .045) continue;
        const n = ruido(c + Math.round(x / passo), r + Math.round(y / passo));
        const luminancia = (.21 * vermelho + .72 * verde + .07 * azul) / (255 * alfa);
        const contraste = cores.noite ? (luminancia - .13) / .74 : (.92 - luminancia) / .74;
        const peso = Math.min(1, Math.max(.2, contraste));
        const densidade = Math.min(1, cobertura * (.38 + peso * .63 + (n - .5) * .25));
        const glifo = GLIFOS[Math.round(densidade * (GLIFOS.length - 1))];
        const rgb = [vermelho, verde, azul].map(v => Math.round(v / alfa)).join(',');
        const px = x + c * passo, py = y + r * passo;
        g.fillStyle = 'rgba(' + rgb + ',' + (cobertura * (.09 + densidade * .29)) + ')';
        g.fillRect(px + margem, py + margem, passo - margem, passo - margem);
        g.fillStyle = 'rgba(' + rgb + ',' + Math.min(1, cobertura * (.56 + peso * .64)) + ')';
        g.fillText(glifo, px + passo / 2, py + passo / 2 + .4);
      }
    }
  }

  function pintarCopas(g) {
    g.scale(largura / 100, altura / 100);
    const nevoa = gradiente(g, 0, 100, 0, 52, [
      [0, 'rgba(' + cores.tinta + ',.38)'], [1, 'rgba(' + cores.tinta + ',.08)']
    ]);
    forma(g, nevoa, 'M0 64 Q7 59 11 68 Q18 66 21 75 Q27 73 31 83 Q37 78 43 89 Q51 86 58 96 Q64 91 70 96 Q82 74 100 78 V100 H0Z');
    forma(g, cores.folha, 'M0 3 Q8 5 11 17 Q17 14 21 22 Q28 21 31 29 Q35 29 39 36 Q31 39 25 33 Q19 38 14 30 Q7 38 0 34Z', .22);
    forma(g, cores.folha, 'M100 0 H62 Q64 8 72 8 Q73 15 81 14 Q85 24 91 20 Q92 30 100 32Z', .27);
    forma(g, cores.folha, 'M0 0 H51 Q49 4 43 5 Q39 10 33 7 Q29 15 21 11 Q18 20 12 16 Q6 23 0 20Z', .51);
    forma(g, cores.folha, 'M100 0 H79 Q80 10 86 7 Q87 17 93 15 Q94 24 100 20Z', .53);
    forma(g, cores.casca, 'M8 83 Q10 65 8 48 L6 18 L8 15 Q10 50 13 63 L15 83Z M18 80 L19 58 L18 32 L20 29 L20 58 L23 84Z M91 92 L93 56 L93 21 L96 15 L95 65 L97 92Z', .23);
    forma(g, cores.folha, 'M0 88 Q6 81 12 91 Q18 85 24 96 Q31 89 37 100 H0Z M100 81 Q92 80 87 91 Q79 89 73 100 H100Z', .46);
  }

  function pintarGalho(g, x, y) {
    const espessura = Math.max(celula * 2.1, largura * .019);
    g.translate(x, y);
    const ponta = -largura * .12;
    const borda = largura - x;
    const alcance = borda - largura * .05;
    const topo = -y * .76, base = altura - y;
    const madeira = gradiente(g, 0, -espessura, 0, espessura * 2, [
      [0, cores.cascaClara], [.48, cores.casca], [1, cores.sombra]
    ]);
    const tronco = new Path2D();
    tronco.moveTo(alcance - espessura * .62, base);
    tronco.bezierCurveTo(alcance + espessura * .36, base * .61, alcance - espessura * .55, espessura, alcance, -espessura);
    tronco.quadraticCurveTo(alcance + espessura * .75, topo * .6, borda, topo);
    tronco.lineTo(borda + espessura, topo);
    tronco.quadraticCurveTo(borda - espessura * .08, topo * .26, alcance + espessura, espessura);
    tronco.lineTo(alcance + espessura * 1.18, base);
    tronco.closePath();
    g.globalAlpha = .64;
    g.fillStyle = cores.casca;
    g.fill(tronco);
    g.globalAlpha = 1;
    const galho = new Path2D();
    galho.moveTo(ponta, espessura * .25);
    galho.bezierCurveTo(-espessura * 1.7, espessura * .4, -espessura * .55, 0, 0, 0);
    galho.bezierCurveTo(alcance * .52, -espessura * .15, alcance * .76, espessura * .35, alcance + espessura, -espessura * .8);
    galho.lineTo(alcance + espessura * 1.35, espessura * .9);
    galho.bezierCurveTo(alcance * .76, espessura * 1.51, alcance * .32, espessura * 1.1, 0, espessura * .61);
    galho.quadraticCurveTo(-espessura * 2.3, espessura * .78, ponta, espessura * .25);
    g.fillStyle = madeira;
    g.fill(galho);
    g.strokeStyle = cores.cascaClara;
    g.lineWidth = espessura * .13;
    g.beginPath();
    g.moveTo(ponta + espessura * .64, espessura * .28);
    g.quadraticCurveTo(espessura * -.62, espessura * .48, espessura * .45, espessura * .19);
    g.quadraticCurveTo(alcance * .5, espessura * .03, alcance * .83, espessura * .42);
    g.stroke();
  }

  function pintarSamambaia(g, x, y, comprimento, angulo, cor, opacidade) {
    g.save();
    g.translate(x, y);
    g.rotate(angulo);
    g.scale(comprimento / 100, comprimento / 100);
    g.fillStyle = g.strokeStyle = cor;
    g.globalAlpha = opacidade;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(42, -28, 100, -17);
    g.stroke();
    for (let i = 0; i < 9; i++) {
      const t = (i + 1) / 10;
      const px = 100 * t, py = -56 * t + 39 * t * t;
      const folha = 19 * Math.sin(Math.PI * t) + 6 * (1 - t);
      for (const lado of [-1, 1]) {
        g.globalAlpha = opacidade * (lado < 0 ? 1 : .73);
        g.beginPath();
        g.moveTo(px - 4, py + 1);
        g.quadraticCurveTo(px - 1, py + lado * folha * .82, px + folha * .79, py + lado * folha);
        g.quadraticCurveTo(px + folha * .56, py + lado * folha * .27, px + 2, py);
        g.fill();
      }
    }
    g.restore();
  }

  function pintarCanarinho(g) {
    forma(g, cores.asa, 'M31 24 Q37 27 48 38 Q48 40 45 39 L40 36 L43 40 Q39 39 30 32 L27 28Z');
    forma(g, cores.ouro, 'M33 26 Q40 30 47 38 Q40 35 34 30Z', .8);
    forma(g, cores.bico, 'M21 28 L23 30 L22 34 L25 34 L25 35 L19 35 L19 34 L21 33Z M28 29 L30 31 L29 34 L32 34 L32 35 L26 35 L26 34 L27 33Z');

    const penas = gradiente(g, 13, 9, 33, 34, [[0, cores.luz], [.47, cores.ouro], [1, cores.ouroSombra]]);
    forma(g, penas, 'M12 13 C12 8 17 4 22 5 C28 6 29 11 28 15 C31 16 35 19 37 23 C40 28 35 33 28 33 C20 34 13 30 11 25 C9 21 11 17 12 13Z');
    forma(g, cores.luz, 'M13 15 Q17 13 19 17 Q19 19 17 21 C17 25 20 29 24 31 C17 30 12 26 12 22 Q11 19 13 15Z', .88);
    forma(g, cores.luz, 'M14 10 Q17 5 22 6 Q25 7 26 10 Q22 8 18 9Z', .65);
    forma(g, cores.ouroSombra, 'M20 30 Q27 33 35 28 Q32 33 26 33 Q22 33 20 30Z', .7);

    forma(g, cores.asa, 'M22 17 C25 15 29 17 33 21 Q37 24 39 28 Q38 31 33 30 C27 28 22 24 21 21 Q20 19 22 17Z');
    forma(g, cores.ouro, 'M22 17 C27 15 32 20 35 24 Q31 23 27 22 Q22 21 22 17Z', .9);
    forma(g, cores.luz, 'M23 19 Q28 19 32 22 L33 24 Q27 21 24 21Z', .68);
    forma(g, cores.ouroSombra, 'M25 23 Q32 24 37 27 L38 29 Q31 28 25 23Z');

    forma(g, cores.bico, 'M12 13 Q8 13 5 16 L12 18 L14 16Z');
    forma(g, cores.luz, 'M12 13 Q9 13 6 15 L12 15Z', .76);
    forma(g, cores.ouroSombra, 'M6 16 L13 15 L13 16 L11 17Z');
    forma(g, cores.luz, 'M14.5 12 A2.5 2.2 0 1 0 19.5 12 A2.5 2.2 0 1 0 14.5 12Z');
  }

  function povoar() {
    const celular = largura < 721;
    const grupos = celular ? 4 : 7;
    const bando = [];
    for (let i = 0; i < grupos; i++) {
      const especie = [2, 0, 1, 2, 1, 2, 1][i];
      const direcao = i % 2 ? -1 : 1;
      const base = .24 + i / grupos * .62;
      const frente = (.34 + i * .381966) % 1;
      const quantidade = especie === 0 ? 2 : celular ? 3 : 5;
      for (let j = 0; j < quantidade; j++) {
        const y = base + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * .023;
        const x = (1 + frente - direcao * j * (celular ? .11 : .043)) % 1;
        bando.push({ especie, direcao, x, y, base: y,
          fase: i * 2.1 + j * .85, vel: direcao * VELOCIDADES[especie], impulsoX: 0, impulsoY: 0 });
      }
    }
    return bando;
  }

  function preparar() {
    const trocarDensidade = (largura < 721) !== (innerWidth < 721);
    largura = innerWidth;
    altura = innerHeight;
    if (!largura || !altura) return;
    const celular = largura < 721;
    celula = celular ? 11 : 12;
    escala = Math.min(devicePixelRatio || 1, 2);
    tela.width = Math.round(largura * escala);
    tela.height = Math.round(altura * escala);
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    const estilo = getComputedStyle(document.documentElement);
    const noite = document.documentElement.dataset.theme === 'dark';
    cores = {
      noite,
      papel: estilo.getPropertyValue('--paper').trim(),
      tinta: estilo.getPropertyValue('--glyph').trim(),
      folha: noite ? '#94ba7e' : '#447452',
      casca: noite ? '#829479' : '#5e7050',
      cascaClara: noite ? '#aab091' : '#8c9267',
      sombra: noite ? '#719b89' : '#1b3b34',
      luz: noite ? '#ffe77a' : '#e3b538',
      ouro: noite ? '#e6b840' : '#c69721',
      ouroSombra: noite ? '#b38a36' : '#a47a26',
      asa: noite ? '#9b864d' : '#78652f',
      bico: noite ? '#dca16d' : '#985f38',
    };

    const { imagem, g } = criarCamada(largura, altura, escala);
    mata = imagem;
    prepararGrade(g);
    const passo = celular ? celula / 2 : celula;
    const tamanho = Math.min(largura * (celular ? .65 : .43) / 51, altura * .46 / 42, 13);
    const x = Math.round((largura * (celular ? .94 : .91) - 51 * tamanho) / passo) * passo;
    const topo = celular ? Math.max(118, altura * .16) : altura * .18;
    const y = Math.round(topo / passo) * passo;
    pintarAscii(g, 0, 0, largura, altura, celula, pintarCopas);
    pintarAscii(g, 0, 0, largura, altura, passo, molde => {
      molde.save();
      pintarGalho(molde, x + 26 * tamanho, y + 34.5 * tamanho);
      molde.restore();
      const folha = Math.min(largura * (celular ? .7 : .46), altura * .62);
      pintarSamambaia(molde, largura * .014, altura * 1.04, folha, -1.08, cores.folha, .74);
      pintarSamambaia(molde, largura * .014, altura * 1.04, folha * .9, -.47, cores.folha, .59);
      pintarSamambaia(molde, largura * .017, altura * 1.02, folha * .76, -.02, cores.folha, .52);
      pintarSamambaia(molde, largura * .92, altura * .99, folha * .61, -2.45, cores.folha, .56);
      pintarSamambaia(molde, largura * .98, altura * .08, folha * .65, 2.38, cores.folha, .47);
    });
    pintarAscii(g, x, y, 51 * tamanho, 42 * tamanho, passo, molde => {
      molde.scale(tamanho, tamanho);
      pintarCanarinho(molde);
    });
    g.fillStyle = '#18332b';
    g.fillText('@', x + (Math.floor(17 * tamanho / passo) + .5) * passo,
      y + (Math.floor(12 * tamanho / passo) + .5) * passo + .4);
    if (!aves.length || trocarDensidade) aves = povoar();
    desenhar();
  }

  function desenhar() {
    if (!ativo || !mata) return;
    ctx.drawImage(mata, 0, 0, largura, altura);
    ctx.font = '600 ' + Math.round(celula * .95) + 'px ' + FONTE;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Igual aos peixes do Oceano, cada ave em voo ocupa uma célula inteira da grade.
    for (const ave of aves) {
      const coluna = Math.floor(ave.x * largura / celula);
      const linha = Math.floor(ave.y * altura / celula);
      const fase = Math.sin(tempo * (4 + ave.especie) + ave.fase);
      const planeio = Math.sin(tempo * 1.1 + ave.fase * .3) > .65 && Math.abs(ave.impulsoY) < 12;
      const glifo = planeio || Math.abs(fase) < .4 ? '-' : fase > 0 ? '^' : 'v';
      ctx.fillStyle = 'rgba(' + cores.tinta + ',' + INTENSIDADES[ave.especie] + ')';
      ctx.fillText(glifo, (coluna + .5) * celula, (linha + .5) * celula + .5);
    }
  }

  function animavel() { return ativo && !pausado && !movimento.matches && !document.hidden; }

  function animar(agora) {
    quadro = 0;
    if (!animavel()) return;
    if (!anterior || agora - anterior >= 32) {
      const dt = anterior ? Math.min(.07, (agora - anterior) / 1000) : 0;
      anterior = agora;
      tempo += dt;
      for (const ave of aves) {
        ave.x += (ave.vel + ave.impulsoX) * dt / largura;
        ave.y += (Math.sin(tempo * .8 + ave.fase) * 5 + ave.impulsoY + (ave.base - ave.y) * altura * .6) * dt / altura;
        ave.impulsoX *= Math.exp(-1.4 * dt);
        ave.impulsoY *= Math.exp(-1.4 * dt);
        if (ave.x > 1.04) ave.x = -.035;
        if (ave.x < -.04) ave.x = 1.035;
      }
      desenhar();
    }
    quadro = requestAnimationFrame(animar);
  }

  function sincronizar() {
    cancelAnimationFrame(quadro);
    quadro = 0;
    anterior = 0;
    if (animavel()) quadro = requestAnimationFrame(animar);
  }

  function espantar(x, y, alcance) {
    if (!animavel()) return;
    for (const ave of aves) {
      const dx = ave.x * largura - x, dy = ave.y * altura - y, dist = Math.hypot(dx, dy);
      if (dist >= alcance) continue;
      const forca = 1 - dist / alcance;
      ave.impulsoX = (dx < 0 ? -1 : 1) * 84 * forca;
      ave.impulsoY = -(32 + 60 * forca);
    }
  }

  function ativar(valor) {
    ativo = valor;
    if (ativo) {
      aves = [];
      preparar();
    } else {
      mata = null;
    }
    sincronizar();
  }

  window.Dossel = {
    iniciar(el, inicial) {
      tela = el;
      ctx = el.getContext('2d');
      let redimensionamento = 0;
      addEventListener('resize', () => {
        cancelAnimationFrame(redimensionamento);
        if (ativo) redimensionamento = requestAnimationFrame(() => { if (ativo) preparar(); });
      });
      movimento.addEventListener('change', sincronizar);
      document.addEventListener('visibilitychange', sincronizar);
      if (document.fonts) document.fonts.ready.then(() => { if (ativo) preparar(); });
      el.addEventListener('pointerdown', e => espantar(e.clientX, e.clientY, Infinity));
      addEventListener('pointermove', e => {
        if (!ativo || e.pointerType === 'touch' || tempo - ultimoSusto < .13) return;
        ultimoSusto = tempo;
        espantar(e.clientX, e.clientY, 90);
      }, { passive: true });
      ativar(inicial);
    },
    ativar,
    pausar(v) { pausado = v; sincronizar(); },
    atualizarCores() { if (ativo) preparar(); },
    bolhas(x, y) { espantar(x, y, Infinity); }
  };
})();
