/* Ilustração animada de "Onde eu atuo": uma demanda entra como ponto vazado, vira um quadrado
   cheio em Código e segue para a Operação.

   Código próprio. A linguagem visual se inspira nas ilustrações do Arc UI (https://uiarc.dev);
   nada vem dos componentes pagos (Arc Pro). */
(() => {
  'use strict';
  const palco = document.getElementById('ilustracao');
  if (!palco) return;

  const NS = 'http://www.w3.org/2000/svg';
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)');
  const svg = palco.querySelector('.ilustracao__trilhas');
  const entradas = [...palco.querySelectorAll('[data-zona="produto"] .ilustracao__no')];
  const saidas = [...palco.querySelectorAll('[data-zona="operacao"] .ilustracao__no')];
  const nucleo = palco.querySelector('.ilustracao__nucleo');
  const anel = palco.querySelector('.ilustracao__anel');
  const pulso = palco.querySelector('.ilustracao__pulso');
  const legendas = [...palco.parentElement.querySelectorAll('.ilustracao__legenda [data-zona]')];

  // segundos: um ciclo leva seis demandas; cada uma percorre entrada, núcleo e saída
  const CICLO = 6.6, IDA = 1.5, NO_NUCLEO = .5, VOLTA = 1.5;
  const DEMANDAS = [0, 2, 1, 0, 1, 2].map((origem, i) => ({ origem, inicio: i * CICLO / 6 }));
  const AMOSTRAS = 48, RASTRO = 26, TAMANHO = 9;

  let trilhasEntrada = [], trilhasSaida = [], pecas = [], portaNucleo = {};
  let pronto = false, visivel = false, pausado = false, foco = null;
  let tempo = 2.6, velocidade = 1, angulo = 0, quadro = 0, antes = 0;

  const limitar = v => Math.max(0, Math.min(1, v));
  const suave = f => (f < .5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2);
  const entre = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

  function criar(nome, classe, pai, atributos = {}) {
    const el = document.createElementNS(NS, nome);
    el.setAttribute('class', classe);
    for (const [chave, valor] of Object.entries(atributos)) el.setAttribute(chave, valor);
    pai.appendChild(el);
    return el;
  }

  // posição a uma fração f da curva, lida de uma tabela medida uma vez por desenho
  function ponto(trilha, f) {
    const i = limitar(f) * AMOSTRAS;
    const a = Math.floor(i), b = Math.min(AMOSTRAS, a + 1);
    return entre(trilha.pontos[a], trilha.pontos[b], i - a);
  }

  function desenhar() {
    const area = palco.getBoundingClientRect();
    pronto = area.width > 0 && area.height > 0;
    if (!pronto) return;
    svg.setAttribute('viewBox', `0 0 ${area.width} ${area.height}`);
    svg.replaceChildren();

    const caixa = el => {
      const b = el.getBoundingClientRect();
      return { x: b.left - area.left, y: b.top - area.top, w: b.width, h: b.height };
    };
    const n = caixa(nucleo);
    // em telas estreitas as entradas ficam lado a lado e o fluxo desce
    const vertical = Math.abs(caixa(entradas[0]).y - caixa(entradas[1]).y) < 2;
    portaNucleo = {
      entra: vertical ? [n.x + n.w / 2, n.y] : [n.x, n.y + n.h / 2],
      centro: [n.x + n.w / 2, n.y + n.h / 2],
      sai: vertical ? [n.x + n.w / 2, n.y + n.h] : [n.x + n.w, n.y + n.h / 2],
    };

    const camadas = ['trilhas', 'rastros', 'demandas', 'portas'].reduce((todas, nome) => {
      todas[nome] = criar('g', 'camada-' + nome, svg);
      return todas;
    }, {});

    function curva(a, b) {
      const k = .62;
      const d = vertical
        ? `M${a} C${a[0]},${a[1] + (b[1] - a[1]) * k} ${b[0]},${b[1] - (b[1] - a[1]) * k} ${b}`
        : `M${a} C${a[0] + (b[0] - a[0]) * k},${a[1]} ${b[0] - (b[0] - a[0]) * k},${b[1]} ${b}`;
      const el = criar('path', 'trilha', camadas.trilhas, { d });
      const comprimento = el.getTotalLength();
      const pontos = Array.from({ length: AMOSTRAS + 1 }, (_, i) => {
        const p = el.getPointAtLength(comprimento * i / AMOSTRAS);
        return [p.x, p.y];
      });
      return { el, d, comprimento, pontos };
    }
    const porta = ([cx, cy]) => criar('circle', 'porta', camadas.portas, { cx, cy, r: 3 });

    trilhasEntrada = entradas.map(no => {
      const c = caixa(no);
      const inicio = vertical ? [c.x + c.w / 2, c.y + c.h] : [c.x + c.w, c.y + c.h / 2];
      porta(inicio);
      return curva(inicio, portaNucleo.entra);
    });
    trilhasSaida = saidas.map(no => {
      const c = caixa(no);
      const fim = vertical ? [c.x + c.w / 2, c.y] : [c.x, c.y + c.h / 2];
      porta(fim);
      return curva(portaNucleo.sai, fim);
    });

    const peca = trilha => ({
      rastro: criar('path', 'rastro', camadas.rastros, {
        d: trilha.d, 'stroke-dasharray': `${RASTRO} ${trilha.comprimento + RASTRO}`,
      }),
      marca: criar('rect', 'demanda', camadas.demandas),
    });
    pecas = DEMANDAS.map(d => ({ entrada: peca(trilhasEntrada[d.origem]), saidas: trilhasSaida.map(peca) }));
    destacar();
  }

  // forma 0 = ponto vazado (demanda); forma 1 = quadrado cheio (software)
  function marcar(el, [x, y], forma, opacidade, tamanho = TAMANHO) {
    el.setAttribute('x', x - tamanho / 2);
    el.setAttribute('y', y - tamanho / 2);
    el.setAttribute('width', tamanho);
    el.setAttribute('height', tamanho);
    el.setAttribute('rx', (tamanho / 2) * (1 - forma) + 2 * forma);
    el.setAttribute('opacity', opacidade);
    el.classList.toggle('demanda--pronta', forma > .5);
  }
  function arrastar(el, trilha, f, opacidade) {
    el.setAttribute('stroke-dashoffset', RASTRO - f * trilha.comprimento);
    el.setAttribute('opacity', opacidade);
  }
  function esconder(p) {
    p.marca.setAttribute('opacity', 0);
    p.rastro.setAttribute('opacity', 0);
  }

  // com um nó em foco, o que não passa por ele fica apagado
  function peso(origem, destino) {
    if (!foco) return 1;
    if (foco.zona === 'produto' && foco.indice !== undefined) return origem === foco.indice ? 1 : .15;
    if (foco.zona === 'operacao' && foco.indice !== undefined) return destino === foco.indice ? 1 : .15;
    if (foco.zona === 'produto') return destino === undefined ? 1 : .15;
    if (foco.zona === 'operacao') return destino === undefined ? .15 : 1;
    return 1;
  }

  // quadro parado para "reduzir movimento": uma demanda em cada entrada e um quadrado em cada saída
  function pintarParado() {
    pecas.forEach((p, i) => {
      esconder(p.entrada);
      p.saidas.forEach(esconder);
      if (i >= trilhasEntrada.length) return;
      marcar(p.entrada.marca, ponto(trilhasEntrada[DEMANDAS[i].origem], .5), 0, peso(DEMANDAS[i].origem));
      marcar(p.saidas[i].marca, ponto(trilhasSaida[i], .55), 1, peso(DEMANDAS[i].origem, i));
    });
    [...entradas, ...saidas].forEach(no => no.style.removeProperty('--brilho'));
    pulso.style.opacity = 0;
  }

  function pintar() {
    if (!pronto) return 0;
    if (reduzir.matches) { pintarParado(); return 0; }
    const brilhoEntrada = [0, 0, 0], brilhoSaida = [0, 0, 0];
    let impulso = 0;

    DEMANDAS.forEach((demanda, i) => {
      const t = (((tempo - demanda.inicio) % CICLO) + CICLO) % CICLO;
      const { origem } = demanda;
      const p = pecas[i];

      if (t < .6) brilhoEntrada[origem] = Math.max(brilhoEntrada[origem], 1 - t / .6);
      if (t < IDA) {
        const f = suave(t / IDA);
        marcar(p.entrada.marca, ponto(trilhasEntrada[origem], f), 0, peso(origem) * limitar(t / .15));
        arrastar(p.entrada.rastro, trilhasEntrada[origem], f, peso(origem) * limitar((1 - f) / .12));
      } else if (t < IDA + NO_NUCLEO) {
        const g = (t - IDA) / NO_NUCLEO;
        const posicao = g < .5
          ? entre(portaNucleo.entra, portaNucleo.centro, g * 2)
          : entre(portaNucleo.centro, portaNucleo.sai, g * 2 - 1);
        marcar(p.entrada.marca, posicao, limitar((g - .3) / .4), peso(origem), TAMANHO + 4 * Math.sin(Math.PI * g));
        p.entrada.rastro.setAttribute('opacity', 0);
      } else {
        esconder(p.entrada);
      }

      const desdeNucleo = t - IDA;
      if (desdeNucleo >= 0 && desdeNucleo < .7) impulso = Math.max(impulso, 1 - desdeNucleo / .7);

      const s = t - IDA - NO_NUCLEO;
      p.saidas.forEach((saida, j) => {
        const chegada = s - VOLTA;
        if (chegada >= 0 && chegada < .7) brilhoSaida[j] = Math.max(brilhoSaida[j], 1 - chegada / .7);
        if (s < 0 || s >= VOLTA) { esconder(saida); return; }
        const f = suave(s / VOLTA);
        // um quadrado sai inteiro; as outras cópias aparecem conforme se separam dele
        const surgir = j === i % trilhasSaida.length ? 1 : limitar(f / .35);
        const opacidade = peso(origem, j) * surgir * limitar((1 - f) / .06);
        marcar(saida.marca, ponto(trilhasSaida[j], f), 1, opacidade);
        arrastar(saida.rastro, trilhasSaida[j], f, opacidade);
      });
    });

    entradas.forEach((no, i) => no.style.setProperty('--brilho', brilhoEntrada[i].toFixed(2)));
    saidas.forEach((no, i) => no.style.setProperty('--brilho', brilhoSaida[i].toFixed(2)));
    pulso.style.opacity = (impulso * .6).toFixed(2);
    pulso.style.transform = `scale(${(1 + (1 - impulso) * .28).toFixed(3)})`;
    return impulso;
  }

  // ---------- laço: só roda visível, com a aba ativa e sem pausa ----------
  const velocidadeAlvo = () => (pausado ? 0 : foco ? .35 : 1);
  const podeRodar = () => pronto && visivel && !document.hidden && !reduzir.matches;

  function passo(agora) {
    quadro = 0;
    if (!podeRodar()) return;
    const dt = Math.max(0, Math.min(.05, (agora - antes) / 1000));
    antes = agora;
    // pausar e desacelerar acontecem aos poucos, não em um quadro
    velocidade += (velocidadeAlvo() - velocidade) * Math.min(1, dt * 7);
    if (velocidadeAlvo() === 0 && velocidade < .02) { velocidade = 0; return; }
    tempo += dt * velocidade;
    angulo = (angulo + dt * velocidade * (22 + 150 * pintar())) % 360;
    anel.style.transform = `rotate(${angulo.toFixed(1)}deg)`;
    quadro = requestAnimationFrame(passo);
  }
  function atualizar() {
    if (!quadro) pintar();
    if (!quadro && podeRodar() && (velocidadeAlvo() > 0 || velocidade > 0)) {
      antes = performance.now();
      quadro = requestAnimationFrame(passo);
    }
  }

  // ---------- passar o cursor destaca um caminho ----------
  function destacar() {
    palco.toggleAttribute('data-foco', !!foco);
    const acende = (zona, i) => !foco || foco.zona === 'codigo' || (foco.zona === zona && (foco.indice === undefined || foco.indice === i));
    [['produto', entradas, trilhasEntrada], ['operacao', saidas, trilhasSaida]].forEach(([zona, nos, trilhas]) => {
      nos.forEach((no, i) => {
        const ativo = acende(zona, i);
        no.toggleAttribute('data-ativo', ativo);
        trilhas[i]?.el.toggleAttribute('data-ativa', !!foco && ativo);
      });
    });
  }
  function ligarFoco(el, valor) {
    el.addEventListener('pointerenter', e => {
      if (e.pointerType === 'touch') return;
      foco = valor; destacar(); atualizar();
    });
    el.addEventListener('pointerleave', () => { foco = null; destacar(); atualizar(); });
  }
  entradas.forEach((no, indice) => ligarFoco(no, { zona: 'produto', indice }));
  saidas.forEach((no, indice) => ligarFoco(no, { zona: 'operacao', indice }));
  ligarFoco(nucleo, { zona: 'codigo' });
  legendas.forEach(item => ligarFoco(item, { zona: item.dataset.zona }));

  const redesenhar = () => { desenhar(); atualizar(); };
  new ResizeObserver(redesenhar).observe(palco);
  new IntersectionObserver(([entrada]) => { visivel = entrada.isIntersecting; atualizar(); }).observe(palco);
  document.fonts?.ready.then(redesenhar);
  document.addEventListener('visibilitychange', atualizar);
  reduzir.addEventListener('change', redesenhar);

  window.Ilustracao = {
    pausar(valor) { pausado = valor; atualizar(); },
  };
})();
