// Apply the saved choice before first paint, so nothing appears and then moves.
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  // The reader's own language, and the one being learned. They are never the same.
  var codes = {{codes}}, ui = null, learn = null;
  try { ui = localStorage.getItem('ui'); learn = localStorage.getItem('learn'); } catch (e) {}
  if (codes.indexOf(ui) < 0) ui = null;
  if (codes.indexOf(learn) < 0) learn = null;
  // Before there was a choice of languages, only the one being learned was saved, and the other was the reader's.
  if (!ui && learn) ui = learn === 'en' ? 'uk' : 'en';
  if (!ui) {
    var mine = (navigator.language || '').slice(0, 2).toLowerCase();
    ui = codes.indexOf(mine) < 0 ? 'en' : mine;
  }
  if (!learn || learn === ui) learn = ui === 'uk' ? 'en' : 'uk';
  // With two languages, choosing one settles the other, so only one is asked for.
  if (codes.length === 2) root.classList.add('pair');
  root.dataset.ui = ui;
  root.dataset.learn = learn;
  root.lang = ui;
  try {
    var me = localStorage.getItem('me'), you = localStorage.getItem('you');
    if (/^[mf]$/.test(me) && /^[mf]$/.test(you)) {
      root.dataset.me = me;
      root.dataset.you = you;
      root.classList.add('chosen');
    }
  } catch (e) {}
})();
