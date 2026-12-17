// Tools page navigation: search, category chips, keyboard shortcuts, and the
// Cool Letters card's cycling preview.
(() => {
  const grid = document.getElementById('tool-grid');
  const cards = [...grid.querySelectorAll('.card')];
  const search = document.getElementById('tool-search');
  const cats = document.getElementById('tool-cats');
  const empty = document.getElementById('no-tools');
  let cat = 'all';

  function apply() {
    const words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const c of cards) {
      const ok = (cat === 'all' || c.dataset.cat === cat) && words.every(w => c.dataset.keys.includes(w));
      c.hidden = !ok;
      if (ok) shown++;
    }
    // When filtering, every card is the same size so the grid stays tidy.
    grid.classList.toggle('filtered', cat !== 'all' || words.length > 0);
    empty.hidden = shown > 0;
  }

  cats.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    cat = chip.dataset.cat;
    for (const c of cats.children) {
      c.classList.toggle('on', c === chip);
      c.setAttribute('aria-pressed', c === chip);
    }
    apply();
  });
  search.addEventListener('input', apply);
  search.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      // Enter opens the first matching tool.
      const first = cards.find(c => !c.hidden);
      if (first) first.click();
    } else if (e.key === 'Escape' && search.value) {
      e.preventDefault();
      search.value = '';
      apply();
    }
  });
  document.getElementById('clear-search').addEventListener('click', () => {
    search.value = '';
    cat = 'all';
    for (const c of cats.children) {
      c.classList.toggle('on', c.dataset.cat === 'all');
      c.setAttribute('aria-pressed', c.dataset.cat === 'all');
    }
    apply();
    search.focus();
  });
  // Press / anywhere to search.
  addEventListener('keydown', e => {
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !document.querySelector('dialog[open]') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      e.preventDefault();
      search.focus();
    }
  });

  // The Cool Letters card shows its name in a different style every few seconds.
  const sample = document.getElementById('letters-sample');
  const styles = window.coolLetters?.styles.filter(s => ['Fancy', 'Shapes', 'Small', 'Silly'].includes(s.group) && s.name !== 'Zalgo') || [];
  if (sample && styles.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let i = 0;
    setInterval(() => {
      if (document.hidden) return;
      sample.classList.add('swap');
      setTimeout(() => {
        i = (i + 1) % styles.length;
        sample.textContent = styles[i].fn('Cool Letters');
        sample.classList.remove('swap');
      }, 350);
    }, 2200);
  }
})();
