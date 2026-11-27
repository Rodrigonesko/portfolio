/* Liga a página: cenas do fundo, controles, perfil e menu de seções. */
(() => {
  'use strict';
  const { trocar, abas, menu, segmentado, linhaDoTempo, detalhes, copiar } = window.Componentes;
  const canvas = document.getElementById('fundo');
  const root = document.documentElement;
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)');

  document.getElementById('ano').textContent = new Date().getFullYear();

  // cenas do fundo: uma por tema
  const CENAS = { oceano: Oceano, dossel: Dossel, matcha: Jardim };
  const NOMES = { oceano: 'Oceano', dossel: 'Dossel', matcha: 'Matcha' };
  const cenaAtiva = () => CENAS[root.dataset.cena] || Oceano;
  for (const [nome, cena] of Object.entries(CENAS)) cena.iniciar(canvas, nome === root.dataset.cena);

  // pausar
  const bPausa = document.getElementById('pausar');
  let pausado = false;
  try { pausado = localStorage.getItem('pausado') === '1'; } catch (e) {}
  function aplicarPausa() {
    root.toggleAttribute('data-pausado', pausado);
    const rotulo = pausado ? 'Retomar' : 'Pausar';
    bPausa.querySelector('.rotulo').textContent = rotulo;
    bPausa.title = pausado ? 'Retomar animações' : 'Pausar animações';
    bPausa.setAttribute('aria-label', bPausa.title);
    trocar(bPausa, pausado ? 'tocar' : 'pausar');
    // o botão vale para as cenas do fundo e para a ilustração de "Onde eu atuo"
    [...Object.values(CENAS), window.Ilustracao].forEach(c => c?.pausar(pausado));
  }
  bPausa.addEventListener('click', () => {
    pausado = !pausado;
    try { localStorage.setItem('pausado', pausado ? '1' : '0'); } catch (e) {}
    aplicarPausa();
  });
  aplicarPausa(); // a escolha vale também na próxima visita
  const atualizarPausa = () => { bPausa.hidden = reduzir.matches; };
  reduzir.addEventListener('change', atualizarPausa);
  atualizarPausa();

  // claro / escuro
  const bTema = document.getElementById('tema');
  function aplicarRotuloTema() {
    const escuro = root.dataset.theme === 'dark';
    bTema.querySelector('.rotulo').textContent = escuro ? 'Claro' : 'Escuro';
    bTema.title = escuro ? 'Mudar para tema claro' : 'Mudar para tema escuro';
    bTema.setAttribute('aria-label', bTema.title);
  }
  bTema.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('tema', root.dataset.theme); } catch (e) {}
    aplicarRotuloTema();
    cenaAtiva().atualizarCores();
  });
  aplicarRotuloTema();

  // modo de visualização da arte
  const bArte = document.getElementById('arte-btn');
  let rolagemAntesDaArte = 0;
  function mostrarSoArte(ativo) {
    if (ativo) rolagemAntesDaArte = scrollY;
    root.toggleAttribute('data-so-arte', ativo);
    const rotulo = ativo ? 'Voltar ao site' : 'Ver arte ASCII';
    bArte.querySelector('.rotulo').textContent = rotulo;
    trocar(bArte, ativo ? 'voltar' : 'ver');
    bArte.setAttribute('aria-expanded', String(!ativo));
    bArte.setAttribute('aria-label', rotulo);
    bArte.title = rotulo;
    if (!ativo) scrollTo({ top: rolagemAntesDaArte, behavior: 'instant' });
    bArte.focus({ preventScroll: true });
  }
  bArte.hidden = false;
  bArte.addEventListener('click', () => mostrarSoArte(!root.hasAttribute('data-so-arte')));

  // seletor de tema (cena + paleta)
  const bCena = document.getElementById('cena-btn');
  const itensCena = [...document.querySelectorAll('[data-cena-btn]')];
  const menuCena = menu({
    botao: bCena,
    painel: document.getElementById('cena-menu'),
    aoEscolher: item => trocarCena(item.dataset.cenaBtn),
  });
  function marcarCena() {
    const c = root.dataset.cena;
    document.getElementById('cena-rotulo').textContent = NOMES[c];
    bCena.setAttribute('aria-label', 'Tema: ' + NOMES[c] + '. Escolher tema');
    menuCena.marcar(itensCena.find(i => i.dataset.cenaBtn === c));
  }
  function trocarCena(c) {
    if (c === root.dataset.cena || !CENAS[c]) return;
    cenaAtiva().ativar(false);
    root.dataset.cena = c;
    try { localStorage.setItem('cena', c); } catch (e) {}
    marcarCena();
    CENAS[c].ativar(true);
  }
  marcarCena();

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (menuCena.aberto) menuCena.fechar(true);
    else if (root.hasAttribute('data-so-arte')) mostrarSoArte(false);
  });

  // componentes de conteúdo
  document.querySelectorAll('.tempo').forEach(linhaDoTempo);
  document.querySelectorAll('[data-abre]').forEach(detalhes);
  document.querySelectorAll('[data-copiar]').forEach(copiar);

  // menu de seções
  const links = [...document.querySelectorAll('.pilula a')];
  const faixa = document.querySelector('.faixa');
  const menuSecoes = abas(faixa);
  let linkAtivo = null;
  const secoes = [...document.querySelectorAll('main section')];
  // a seção atual é a última visível cujo topo já passou de 40% da tela
  function marcarSecao() {
    let atual = null;
    const fim = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    for (const s of secoes) {
      if (!s.offsetParent && getComputedStyle(s).display === 'none') continue;
      if (s.getBoundingClientRect().top < innerHeight * 0.4 || fim) atual = s;
    }
    // uma seção sem item próprio no menu (GitHub) destaca o item indicado em data-menu
    const alvo = atual && '#' + (atual.dataset.menu || atual.id);
    links.forEach(l => {
      if (l.hash === alvo) l.setAttribute('aria-current', 'true');
      else l.removeAttribute('aria-current');
    });
    const novo = links.find(l => l.hasAttribute('aria-current')) || null;
    menuSecoes.marcar(novo);
    // no celular o menu desliza: traz a seção atual para dentro da faixa (Contato já fica fixo)
    if (novo === linkAtivo) return;
    linkAtivo = novo;
    if (novo && faixa.contains(novo) && faixa.scrollWidth > faixa.clientWidth) {
      faixa.scrollTo({ left: novo.offsetLeft - (faixa.clientWidth - novo.offsetWidth) / 2, behavior: reduzir.matches ? 'instant' : 'smooth' });
    }
  }
  let agendado = false;
  addEventListener('scroll', () => {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(() => { agendado = false; marcarSecao(); });
  }, { passive: true });

  // perfil profissional / pessoal
  const TITULOS = {
    pro: 'Rodrigo Onesko Dias | Desenvolvedor full stack',
    pessoal: 'Rodrigo Onesko Dias | Pessoal',
  };
  const seletor = document.querySelector('.perfis');
  let trocaPendente = 0;
  const perfis = segmentado(seletor, botao => trocarPerfil(botao.dataset.perfilBtn, botao));
  function marcarPerfil() {
    const p = root.dataset.perfil;
    perfis.marcar(b => b.dataset.perfilBtn === p);
    document.title = TITULOS[p];
  }
  function trocarPerfil(p, botao) {
    const main = document.getElementById('conteudo');
    clearTimeout(trocaPendente);
    main.classList.remove('trocando');
    if (p === root.dataset.perfil) return;
    const aplicar = () => {
      // o conteúdo acima do seletor muda de altura: compensa para o botão não sair de baixo do cursor
      const antes = botao.getBoundingClientRect().top;
      seletor.style.marginTop = '';
      root.dataset.perfil = p;
      marcarPerfil();
      try { localStorage.setItem('perfil', p); } catch (e) {}
      try {
        const u = new URL(location.href);
        if (p === 'pessoal') u.searchParams.set('perfil', 'pessoal'); else u.searchParams.delete('perfil');
        history.replaceState(null, '', u);
      } catch (e) {}
      scrollBy({ top: botao.getBoundingClientRect().top - antes, behavior: 'instant' });
      // no topo da página não há rolagem para devolver: a diferença vira espaço acima do seletor
      const resto = antes - botao.getBoundingClientRect().top;
      if (resto > 0.5) seletor.style.marginTop = `calc(var(--perfis-topo) + ${resto}px)`;
      // atualiza a paleta e dispara o efeito da cena ativa
      cenaAtiva().atualizarCores();
      const r = botao.getBoundingClientRect();
      cenaAtiva().bolhas(r.left + r.width / 2, r.top + r.height / 2, 14);
      main.classList.remove('trocando');
      marcarSecao();
    };
    if (reduzir.matches) { aplicar(); return; }
    main.classList.add('trocando');
    trocaPendente = setTimeout(aplicar, 180);
  }
  addEventListener('resize', () => { seletor.style.marginTop = ''; });
  marcarPerfil();
  marcarSecao();
})();
