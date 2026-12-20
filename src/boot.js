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
  // Every line is there in both languages, and the styles show the two that matter by their
  // marks (.tgt, .nat). The page's own script marks them, but it runs last, and a slow phone
  // can draw the page before then: the title missing, then arriving and pushing the rest down.
  // So each line is marked here as it is read in, before it is first drawn.
  var marking = new MutationObserver(function (records) {
    records.forEach(function (record) {
      [].forEach.call(record.addedNodes, function (node) {
        if (node.nodeType !== 1) return;
        var lines = [].slice.call(node.querySelectorAll('.x'));
        if (node.classList.contains('x')) lines.push(node);
        lines.forEach(function (el) {
          el.classList.toggle('tgt', el.dataset.l === learn);
          el.classList.toggle('nat', el.dataset.l === ui);
        });
      });
    });
  });
  marking.observe(root, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', function () { marking.disconnect(); });
  try {
    var me = localStorage.getItem('me'), you = localStorage.getItem('you');
    if (/^[mf]$/.test(me) && /^[mf]$/.test(you)) {
      root.dataset.me = me;
      root.dataset.you = you;
      root.classList.add('chosen');
    }
  } catch (e) {}
})();
