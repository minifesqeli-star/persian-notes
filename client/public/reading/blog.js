// Progressive enhancement. The full archive, contents and FAQs work without JS.
(() => {
  const get = selector => document.querySelector(selector);
  const search = get('.r-search');
  if (search) {
    const input = search.querySelector('input');
    const trigger = search.querySelector('.r-search-trigger');
    const clear = search.querySelector('.r-clear');
    const filters = get('.r-filters');
    const buttons = [...filters.querySelectorAll('button')];
    const status = get('.r-match');
    const stories = get('.r-stories');
    const normalize = s => s.toLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\s\u200c\u064b-\u065f]/g, '');
    const entries = [...stories.children].map(card => ({
      card, text:normalize(card.textContent + ' ' + card.dataset.keywords)
    }));
    const mobile = matchMedia('(max-width:767px)');
    let topic = 'all';
    function apply(save = true) {
      const query = input.value.trim();
      const tokens = query.split(/\s+/).map(normalize);
      let count = 0;
      for (const {card,text} of entries) {
        card.hidden = (topic !== 'all' && card.dataset.topic !== topic) || !tokens.every(t => text.includes(t));
        if (!card.hidden) count++;
      }
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === topic)));
      status.hidden = topic === 'all' && !query;
      status.querySelector('span').textContent = (count ? count.toLocaleString('fa-IR') + ' مقاله' : 'مقاله‌ای پیدا نشد') +
        (query ? ' برای «' + query + '»' : '');
      stories.classList.toggle('is-filtered', !status.hidden);
      search.classList.toggle('has-query', Boolean(query));
      clear.hidden = !input.value;
      if (save) {
        const url = new URL(location.href);
        if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
        if (topic !== 'all') url.searchParams.set('topic', topic); else url.searchParams.delete('topic');
        history.replaceState(null, '', url);
      }
    }
    function restore() {
      const params = new URLSearchParams(location.search);
      input.value = params.get('q') || '';
      topic = buttons.find(b => b.dataset.filter === params.get('topic'))?.dataset.filter || 'all';
      apply(false);
    }
    function expand(open) {
      const expanded = mobile.matches && open;
      search.classList.toggle('is-open', expanded);
      trigger.setAttribute('aria-expanded', String(expanded || !mobile.matches));
      trigger.setAttribute('aria-label', expanded ? 'پایان تایپ' : 'جستجو در وبلاگ');
      trigger.querySelector('use').setAttribute('href', '/reading/marks.svg#' + (expanded ? 'Check' : 'Magnifier'));
      if (open) input.focus({preventScroll:true});
    }
    // On touch Safari a tapped button need not receive focus. Keep the field
    // mounted until its clear/finish handler has run.
    [trigger, clear].forEach(button => button.addEventListener('pointerdown', e => e.preventDefault()));
    trigger.addEventListener('click', () => {
      if (!search.classList.contains('is-open')) return expand(true);
      expand(false);
      trigger.focus({preventScroll:true});
    });
    search.addEventListener('focusout', e => {
      if (!search.contains(e.relatedTarget)) expand(false);
    });
    input.addEventListener('input', () => apply());
    clear.addEventListener('click', () => { input.value = ''; input.focus(); apply(); });
    input.addEventListener('keydown', e => {
      if (e.isComposing || !['Escape','Enter'].includes(e.key)) return;
      e.preventDefault();
      if (!mobile.matches && e.key === 'Escape') {
        input.value = '';
        apply();
        return;
      }
      expand(false);
      trigger.focus({preventScroll:true});
    });
    document.addEventListener('keydown', e => {
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && e.target !== input) {
        e.preventDefault();
        expand(true);
      }
    });
    buttons.forEach(b => b.addEventListener('click', () => { topic = b.dataset.filter; apply(); }));
    status.querySelector('button').addEventListener('click', () => {
      topic = 'all'; input.value = ''; apply(); buttons[0].focus();
    });
    mobile.addEventListener('change', () => expand(false));
    addEventListener('pageshow', restore);
    search.hidden = filters.hidden = false;
    expand(false);
    restore();
    return;
  }

  const toc = get('.r-toc');
  if (!toc) return;
  const narrow = matchMedia('(max-width:900px)');
  const layout = () => { toc.open = !narrow.matches; };
  layout();
  narrow.addEventListener('change', layout);
  const targets = [...toc.querySelectorAll('a')].map(link => ({link, target:get(link.hash)}));
  toc.addEventListener('click', e => {
    if (e.target.closest('a') && narrow.matches) toc.open = false;
  });
  const progress = get('.r-progress');
  const body = get('.r-prose');
  let active, frame;
  function update() {
    frame = null;
    const rect = body.getBoundingClientRect();
    const percent = (innerHeight - rect.top) / rect.height;
    progress.style.transform = 'scaleX(' + Math.min(1, Math.max(0, percent)) + ')';
    const current = targets.filter(t => t.target.getBoundingClientRect().top <= 130).pop();
    if (current === active) return;
    active?.link.removeAttribute('aria-current');
    active = current;
    active?.link.setAttribute('aria-current', 'location');
  }
  function queue() { if (!frame) frame = requestAnimationFrame(update); }
  addEventListener('scroll', queue, {passive:true});
  addEventListener('resize', queue);
  if (window.ResizeObserver) new ResizeObserver(queue).observe(body);
  update();

  const copy = get('.r-copy');
  copy.hidden = false;
  let timer;
  copy.addEventListener('click', async () => {
    const link = get('link[rel=canonical]').href;
    try {
      await navigator.clipboard.writeText(link);
      const label = copy.querySelector('span');
      label.textContent = 'کپی شد';
      clearTimeout(timer);
      timer = setTimeout(() => { label.textContent = 'کپی لینک'; }, 2200);
    } catch { window.prompt('لینک مقاله', link); }
  });
})();
