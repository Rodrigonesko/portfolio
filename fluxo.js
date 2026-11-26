// Fluxo do painel "Onde eu atuo": demanda → produto → código → operação → quem usa.
// Desenha as trilhas em SVG a partir da posição real dos nós (funciona na horizontal e,
// no celular, na vertical) e faz pacotes percorrerem o caminho. A cada três pacotes que
// passam pela operação, um volta ao produto pelo arco de "chamados e feedback".
// Respeita o botão Pausar (data-pausado) e "reduzir movimento".
(() => {
  const painel = document.querySelector('.fluxo');
  if (!painel) return;
  const palco = painel.querySelector('.fluxo-palco');
  const svg = painel.querySelector('.fluxo-svg');
  const NS = 'http://www.w3.org/2000/svg';
  const raiz = document.documentElement;
  const menosMovimento = matchMedia('(prefers-reduced-motion: reduce)');

  const VELOCIDADE = 110;   // px por segundo
  const INTERVALO = 1700;   // ms entre pacotes
  const PAUSA_NO = 380;     // ms que o pacote "fica" em cada nó
  const CAUDA = 28;
  const RETORNO_A_CADA = 3;

  let geo = null;           // geometria atual
  let pacotes = [];
  let desdeUltimo = 0;
  let contaOperacao = 0;
  let quadro = 0, ultimo = 0;
  let visivel = false;

  const el = (tag, attrs, pai) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (pai) pai.appendChild(n);
    return n;
  };

  function montar() {
    const nos = [...palco.querySelectorAll('ol > li > .no')];
    const itens = nos.map(n => n.parentElement);
    const caixa = palco.getBoundingClientRect();
    if (!caixa.width || nos.length < 2) { geo = null; return; }

    const centros = nos.map(n => {
      const r = n.getBoundingClientRect();
      return { x: r.left - caixa.left + r.width / 2, y: r.top - caixa.top + r.height / 2, raio: r.width / 2, meiaAltura: r.height / 2 };
    });
    const ini = centros[0], fim = centros[centros.length - 1];
    const horizontal = Math.abs(fim.x - ini.x) > Math.abs(fim.y - ini.y);

    svg.replaceChildren();
    svg.setAttribute('viewBox', `0 0 ${caixa.width} ${caixa.height}`);

    // trilha principal, passando pelo centro de cada nó (os nós ficam por cima e a escondem)
    const d = 'M' + centros.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' L');
    el('path', { class: 'trilha', d }, svg);
    const ida = el('path', { d, fill: 'none', stroke: 'none' }, svg);
    const comprimento = ida.getTotalLength();

    // distância de cada nó ao longo da trilha
    const marcos = [0];
    for (let i = 1; i < centros.length; i++) {
      marcos.push(marcos[i - 1] + Math.hypot(centros[i].x - centros[i - 1].x, centros[i].y - centros[i - 1].y));
    }

    let volta = null;
    if (horizontal) {
      // rótulos de cada trecho, quando cabem entre os nós
      for (let i = 1; i < centros.length; i++) {
        const nome = itens[i].dataset.etapa;
        if (!nome) continue;
        const a = centros[i - 1], b = centros[i];
        const vao = (b.x - b.raio) - (a.x + a.raio);
        const t = el('text', { x: ((a.x + a.raio + b.x - b.raio) / 2).toFixed(1), y: (a.y - 9).toFixed(1), 'text-anchor': 'middle' }, svg);
        t.textContent = nome;
        if (t.getComputedTextLength() + 16 > vao) t.remove();
      }

      // arco de retorno: da operação (índice 3) ao produto (índice 1), por cima dos nós
      if (centros.length >= 4) {
        const op = centros[3], pr = centros[1];
        const topoNo = op.y - op.meiaAltura;
        const alto = topoNo - 26, r = 10;
        const dVolta = `M${op.x},${topoNo} V${alto + r} Q${op.x},${alto} ${op.x - r},${alto} H${pr.x + r} Q${pr.x},${alto} ${pr.x},${alto + r} V${topoNo - 2}`;
        volta = el('path', { d: dVolta, fill: 'none', stroke: 'none' }, svg);

        const meio = (op.x + pr.x) / 2;
        const rotulo = el('text', { class: 'rotulo-retorno', x: meio, y: alto + 3.5, 'text-anchor': 'middle' }, svg);
        rotulo.textContent = 'chamados e feedback';
        const larg = rotulo.getComputedTextLength() || 130;
        const gapE = meio - larg / 2 - 8, gapD = meio + larg / 2 + 8;
        if (gapE - (pr.x + r) < 12) {
          rotulo.remove();
          el('path', { class: 'retorno', d: dVolta }, svg);
        } else {
          el('path', { class: 'retorno', d: `M${op.x},${topoNo} V${alto + r} Q${op.x},${alto} ${op.x - r},${alto} H${gapD}` }, svg);
          el('path', { class: 'retorno', d: `M${gapE},${alto} H${pr.x + r} Q${pr.x},${alto} ${pr.x},${alto + r} V${topoNo - 2}` }, svg);
        }
        // ponta de seta entrando no produto
        el('path', { class: 'seta', d: `M${pr.x - 4},${topoNo - 7} L${pr.x + 4},${topoNo - 7} L${pr.x},${topoNo - 1} Z` }, svg);
      }
    }

    const camada = el('g', {}, svg);
    geo = {
      nos, centros, marcos, ida, comprimento, camada,
      volta, compVolta: volta ? volta.getTotalLength() : 0,
    };
    pacotes = [];
    desdeUltimo = INTERVALO;
    if (!menosMovimento.matches) {
      // começa com o fluxo já em andamento, sem animar os nós nesse aquecimento
      for (let t = 0; t < 7000; t += 50) passo(50, true);
      desenhar();
    }
  }

  function novoPacote(rota) {
    const g = el('g', { class: rota === 'volta' ? 'pacote volta' : 'pacote' }, geo.camada);
    const caminho = rota === 'volta' ? geo.volta : geo.ida;
    const comp = rota === 'volta' ? geo.compVolta : geo.comprimento;
    const cauda = el('path', { class: 'cauda', d: caminho.getAttribute('d'), 'stroke-dasharray': `${CAUDA} ${comp + CAUDA * 2}` }, g);
    const halo = el('circle', { class: 'halo', r: 7 }, g);
    const cabeca = el('circle', { class: 'cabeca', r: rota === 'volta' ? 2.5 : 3 }, g);
    pacotes.push({ rota, caminho, comp, pos: 0, espera: 0, proximo: 1, g, cauda, halo, cabeca });
  }

  function pulsar(i, silencioso) {
    if (silencioso) return;
    const no = geo.nos[i];
    no.classList.remove('chega');
    void no.offsetWidth; // reinicia a animação
    no.classList.add('chega');
  }

  function passo(dt, silencioso) {
    desdeUltimo += dt;
    if (desdeUltimo >= INTERVALO) { desdeUltimo -= INTERVALO; novoPacote('ida'); }

    for (const p of pacotes) {
      if (p.espera > 0) { p.espera -= dt; continue; }
      p.pos += VELOCIDADE * dt / 1000;
      if (p.rota === 'ida') {
        const alvo = geo.marcos[p.proximo];
        if (alvo !== undefined && p.pos >= alvo) {
          p.pos = alvo;
          pulsar(p.proximo, silencioso);
          if (p.proximo === 3 && geo.volta && ++contaOperacao % RETORNO_A_CADA === 0) novoPacote('volta');
          if (p.proximo < geo.marcos.length - 1) p.espera = PAUSA_NO;
          p.proximo++;
        }
      } else if (p.pos >= p.comp && !p.chegou) {
        p.chegou = true;
        pulsar(1, silencioso);
      }
    }
    pacotes = pacotes.filter(p => {
      const acabou = p.pos - CAUDA > p.comp || (p.rota === 'volta' && p.chegou);
      if (acabou) p.g.remove();
      return !acabou;
    });
  }

  function desenhar() {
    for (const p of pacotes) {
      const pt = p.caminho.getPointAtLength(Math.min(p.pos, p.comp));
      p.cabeca.setAttribute('cx', pt.x); p.cabeca.setAttribute('cy', pt.y);
      p.halo.setAttribute('cx', pt.x); p.halo.setAttribute('cy', pt.y);
      p.cauda.setAttribute('stroke-dashoffset', CAUDA - p.pos);
    }
  }

  function quadroAnim(t) {
    const dt = Math.min(t - ultimo, 100);
    ultimo = t;
    if (geo) { passo(dt, false); desenhar(); }
    quadro = requestAnimationFrame(quadroAnim);
  }

  function atualizar() {
    const rodar = visivel && geo && !raiz.hasAttribute('data-pausado') && !menosMovimento.matches;
    if (rodar && !quadro) {
      ultimo = performance.now();
      quadro = requestAnimationFrame(quadroAnim);
    } else if (!rodar && quadro) {
      cancelAnimationFrame(quadro);
      quadro = 0;
    }
  }

  painel.classList.add('pronto');
  montar();

  let agendado = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(agendado);
    agendado = requestAnimationFrame(() => { montar(); atualizar(); });
  }).observe(palco);
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; atualizar(); }).observe(palco);
  new MutationObserver(atualizar).observe(raiz, { attributes: true, attributeFilter: ['data-pausado'] });
  menosMovimento.addEventListener('change', () => { montar(); atualizar(); });
  if (document.fonts) document.fonts.ready.then(() => { montar(); atualizar(); });
})();
