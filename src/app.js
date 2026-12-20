(function () {
  var root = document.documentElement;
  var $ = function (id) { return document.getElementById(id); };
  var all = function (sel) { return [].slice.call(document.querySelectorAll(sel)); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} }
  };

  // A ring round the focused control helps someone using keys and only puzzles someone using a
  // finger. The page is marked while keys are in use, and the styles draw the ring only then.
  // Focus still moves for a touch, so a screen reader follows; it just moves without a ring
  // and without scrolling anything into view.
  document.addEventListener('keydown', function (e) { if (!e.metaKey && !e.ctrlKey && !e.altKey) root.classList.add('keys'); }, true);
  document.addEventListener('pointerdown', function () { root.classList.remove('keys'); }, true);
  // A pad darkens while it is pressed. Safari on a phone shows that only where something listens for a touch.
  document.addEventListener('touchstart', function () {}, { passive: true });
  function still() { return { preventScroll: !root.classList.contains('keys') }; }

  // The language packs: for each language its name, how it is spoken aloud, and the
  // interface words that are set from here. The rest of the text is in the markup.
  var P = JSON.parse($('packs').textContent);
  function t(key) { return P[root.dataset.ui].ui[key]; }

  // Every row holds every language. Nothing below names a language: there is the one
  // being learned and the reader's own.
  function fits(el) {
    var d = el.dataset;
    return (!d.speaker || d.speaker === root.dataset.me) && (!d.listener || d.listener === root.dataset.you);
  }
  // A language's line in a row, in the form that fits who is speaking and to whom.
  function line(li, lang) {
    var lines = li.querySelectorAll('.ph[data-l="' + lang + '"]');
    for (var i = 0; i < lines.length; i++) if (fits(lines[i])) return lines[i];
    return lines[0];
  }
  function target(li) { return line(li, root.dataset.learn); }
  function meaning(li) { return line(li, root.dataset.ui); }
  // Mark the paired lines so the styles can show the two that matter.
  function mark(scope) {
    [].forEach.call((scope || document).querySelectorAll('.x'), function (el) {
      el.classList.toggle('tgt', el.dataset.l === root.dataset.learn);
      el.classList.toggle('nat', el.dataset.l === root.dataset.ui);
    });
  }

  // Audio: recorded clips where a language has them, the device's own voice where it does not.
  var player = new Audio();
  var tts = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  // What is playing: nothing, or one press of a play button. Each press is its own object, so
  // word from an earlier one (that it was cut short, that it ended) can be told from word about
  // this one, and is ignored.
  var playing = null;
  // The pace is one choice for every phrase, made where the phrases are and kept between visits.
  // The button says what it is (1×) and a press turns it to the other: slower, and back.
  var paces = [1, 0.75], rate = parseFloat(store.get('pace')) || (store.get('slow') ? 0.75 : 1);
  if (paces.indexOf(rate) < 0) rate = 1;
  function pace() {
    all('[data-slow]').forEach(function (b) {
      b.firstElementChild.textContent = rate + '×';
      b.classList.toggle('slowed', rate !== 1);
      b.title = t('speed');
      b.setAttribute('aria-label', t('speed') + ' ' + rate + '×');
    });
    player.playbackRate = rate;
  }
  all('[data-slow]').forEach(function (b) {
    b.addEventListener('click', function () {
      rate = paces[(paces.indexOf(rate) + 1) % paces.length];
      store.set('pace', rate === 1 ? '' : String(rate));
      store.set('slow', '');
      pace();
    });
  });

  // The device voice for the language being learned, if it has one.
  function deviceVoice(locale) {
    var voices = speechSynthesis.getVoices(), base = locale.slice(0, 2).toLowerCase();
    function tag(v) { return v.lang.replace('_', '-').toLowerCase(); }
    return voices.filter(function (v) { return tag(v) === locale.toLowerCase(); })[0] ||
           voices.filter(function (v) { return tag(v).slice(0, 2) === base; })[0] || null;
  }
  // A device with no voice for the language would read it in another one, so play is hidden instead.
  // An empty list means the voices have not loaded yet, or the browser does not list them.
  function voiced() {
    var audio = P[root.dataset.learn].audio;
    if (audio.kind === 'clips') return true;
    if (!tts) return false;
    return !speechSynthesis.getVoices().length || !!deviceVoice(audio.locale);
  }
  function checkVoice() { root.classList.toggle('novoice', !voiced()); }
  if (tts && speechSynthesis.addEventListener) {
    speechSynthesis.addEventListener('voiceschanged', checkVoice);
  }

  // While a phrase plays, its words light up as they are said: whole words, in the phrase itself
  // and not in its transliteration, so there is one thing to watch. The clips carry no timings,
  // so the pace is worked out from the clip's length. Where the build gives a line its rhythm
  // (data-pace: a digit for each letter), a stressed vowel lasts longest, then a vowel, then a
  // consonant. Otherwise each letter takes one beat, a space half, and a comma a little longer.
  // A word lights when its first letter is due.
  var lit = null, tick = 0, beats = [0, .3, .6, 1, 1.9, 1.2];
  function light(said) {
    if (!said.isConnected) return;
    var text = said.textContent, body = text.replace(/[\s.,;:!?…]+$/, '').length, at = 0, letters = [], words = [];
    var pace = (said.dataset.pace || '').length === text.length ? said.dataset.pace : '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      letters.push(at);
      if (i < body) at += pace ? beats[pace.charAt(i)] : /[.,;:!?…]/.test(ch) ? 1.5 : /\s/.test(ch) ? .5 : 1;
    }
    said.textContent = '';
    var each = /\s*\S+\s*/g, found;
    while ((found = each.exec(text))) {
      var span = document.createElement('span');
      span.className = 'ch';
      span.textContent = found[0];
      said.appendChild(span);
      words.push({ span: span, start: letters[found.index] });
    }
    lit = { el: said, text: text, words: words, letters: letters, total: at };
  }
  // Light every word that starts before this point, given as a share of the whole phrase.
  function shine(share) {
    if (lit) lit.words.forEach(function (word) { word.span.classList.toggle('said', share > 0 && word.start <= share * lit.total); });
  }
  // The share of the phrase that has been said once the voice reaches a given letter.
  function shareAt(index) {
    var i = Math.floor(index);
    if (!lit) return 0;
    var a = i < lit.letters.length ? lit.letters[i] : lit.total, b = i + 1 < lit.letters.length ? lit.letters[i + 1] : lit.total;
    return (a + (b - a) * (index - i)) / lit.total;
  }
  function unlight() {
    cancelAnimationFrame(tick);
    if (lit) lit.el.textContent = lit.text;
    lit = null;
  }
  // A clip is silent for a moment before the words and for longer after them. The times are
  // measured from the clips by tools/generate_audio.py and kept in each language pack, per
  // voice, since one voice may start later than another.
  var lead = 0.2, tail = 0.43;
  function followClip() {
    if (player.duration) shine((player.currentTime - lead) / (player.duration - lead - tail));
    tick = requestAnimationFrame(followClip);
  }
  // A device voice says when each word starts, where the browser reports it; between words,
  // and where it reports nothing, the pace is a guess from the speaking rate.
  function followVoice(u, length) {
    var from = 0, since = 0, upto = length, reports = false;
    u.onstart = function () { since = performance.now(); };
    u.onboundary = function (e) {
      if (e.name && e.name !== 'word') return;
      var rest = u.text.slice(e.charIndex).search(/\s/);
      reports = true;
      from = e.charIndex;
      since = performance.now();
      upto = e.charIndex + (e.charLength || (rest < 0 ? length : rest));
    };
    (function step() {
      if (since) shine(shareAt(Math.min(from + (performance.now() - since) / 1000 * 14 * u.rate, reports ? upto : length)));
      tick = requestAnimationFrame(step);
    })();
  }

  function stop() {
    var was = playing;
    playing = null;
    unlight();
    player.pause();
    if (tts) speechSynthesis.cancel();
    if (was) was.button.classList.remove('playing');
  }
  // A clip that fails while it is the one playing gets a short message, in the starred phrase's
  // bar, which is where playing is shown. Stopping one clip to start another is not a failure.
  // The message stays until the reader closes it or moves on (plays something, changes screen):
  // it is never taken away on a timer.
  var toast = $('toast');
  function tell(text) {
    $('toast-text').textContent = text;
    toast.hidden = false;
  }
  function untell() { toast.hidden = true; }
  $('toast-close').addEventListener('click', untell);
  player.addEventListener('ended', stop);
  player.addEventListener('error', function () {
    if (playing) tell(t('noaudio'));
    stop();
  });

  function play(li, b) {
    // Pressing a phrase that is playing starts it again: it is how a line gets repeated.
    stop();
    untell();
    var audio = P[root.dataset.learn].audio, said = target(li), mine = { button: b };
    if (audio.kind === 'clips') {
      // The voice follows the speaker.
      var voice = root.dataset.me === 'm' ? 'male' : 'female';
      player.src = 'audio/' + root.dataset.learn + '/' + voice + '/' + said.dataset.clip + '.mp3';
      player.playbackRate = rate;
      lead = audio.lead[voice];
      tail = audio.tail;
      if ('mediaSession' in navigator && window.MediaMetadata) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: said.textContent, artist: P[root.dataset.ui].title, artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] });
      }
      light(said);
      followClip();
      // A clip that cannot start says so. Being cut short by the next phrase is not a failure.
      player.play().catch(function (e) {
        if (playing !== mine) return;
        if (!e || e.name !== 'AbortError') tell(t('noaudio'));
        stop();
      });
    } else {
      if (!voiced()) return;
      var u = new SpeechSynthesisUtterance(said.textContent), v = deviceVoice(audio.locale);
      u.lang = audio.locale;
      if (v) u.voice = v;
      u.rate = 0.95 * rate;
      u.onend = function () { if (playing === mine) stop(); };
      u.onerror = function (e) {
        if (playing !== mine) return;
        if (e.error !== 'canceled' && e.error !== 'interrupted') tell(t('noaudio'));
        stop();
      };
      light(said);
      followVoice(u, said.textContent.length);
      speechSynthesis.speak(u);
    }
    playing = mine;
    b.classList.add('playing');
  }

  var icon = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
  var star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>';
  var ours = $('ours');
  // The starred phrases, in the order their stars were given, known before any pad is drawn, so
  // each star is drawn filled and does not turn. They belong to the device: whoever uses it
  // shares them. (When there could be only one it was kept as 'ours'.) A star on a phrase that
  // was replaced moves to the phrase that took its place.
  var replaced = {{replaced}}, stars = [];
  try { stars = JSON.parse(store.get('stars')) || []; } catch (e) {}
  if (!stars.length && store.get('ours')) stars = [store.get('ours')];
  stars = stars.map(function (key) { return replaced[key] || key; }).filter(function (key, i, list) { return list.indexOf(key) === i; });
  function starred(key) { return stars.indexOf(key) >= 0; }
  // Where a phrase stands among the starred ones: the first star first, and the unstarred after them all.
  function rank(key) { var at = stars.indexOf(key); return at < 0 ? 1e9 : at; }

  function keyOf(li) { return li.dataset.id; }

  function label(li) {
    var pin = li.querySelector('.pin'), b = li.querySelector('.play');
    if (pin) pin.title = t('pin').replace(/[:\s]+$/, '');
    if (pin) pin.setAttribute('aria-label', t('pin') + target(li).textContent);
    if (b) b.setAttribute('aria-label', t('play') + target(li).textContent);
  }

  // Give a row its star and its play button.
  function wire(li) {
    mark(li);
    var pin = document.createElement('button');
    pin.type = 'button';
    pin.className = 'pin';
    pin.innerHTML = star;
    pin.setAttribute('aria-pressed', String(starred(keyOf(li))));
    pin.addEventListener('click', function () { turn(keyOf(li)); });
    li.appendChild(pin);

    // Play leads the row, beside the words it says.
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'play';
    b.innerHTML = icon;
    b.addEventListener('click', function () { play(li, b); });
    // Reached with keys, the whole pad comes into view, since the ring goes round the whole pad.
    b.addEventListener('focus', function () { if (root.classList.contains('keys') && li.closest('.group')) li.scrollIntoView({ block: 'nearest' }); });
    li.insertBefore(b, li.firstChild);
    // A press anywhere on a pad plays it: the mark at its head is the control, and the pad is
    // the room around it. Not a press on the star, and not one made to select the words. The
    // practice card holds more than a pad does, so there only a press on the phrase itself plays.
    li.addEventListener('click', function (e) {
      if (!e.target.closest || e.target.closest('button') || String(getSelection()) || root.classList.contains('novoice')) return;
      var on = e.target.closest('.ph');
      if (li.closest('.card') && !(on && on.classList.contains('tgt'))) return;
      play(li, b);
    });
    label(li);
    return li;
  }

  // The starred phrase's bar is one thing to press: its margins play the phrase too.
  ours.parentNode.addEventListener('click', function (e) {
    var li = ours.firstElementChild;
    if (!li || !toast.hidden || !e.target.closest || e.target.closest('li, button') || String(getSelection()) || root.classList.contains('novoice')) return;
    play(li, li.querySelector('.play'));
  });

  var rows = all('.kit li[data-id]');
  var cards = rows.map(function (li) {
    return { key: keyOf(li), blank: li.cloneNode(true), group: li.closest('.group') };
  });
  rows.forEach(wire);

  rows.forEach(function (li, i) { li.dataset.at = i; });
  // A star on a phrase the kit no longer has is dropped.
  stars = stars.filter(function (key) { return cards.some(function (card) { return card.key === key; }); });

  // The starred phrases. The first of them is the one kept in view, in the bar at the foot of
  // every screen; when there are more, the bar counts them, and a press on the count opens them
  // all on a screen of their own. Nothing is moved under the reader when a star is given or
  // taken: a group puts its starred phrases first the next time it is opened.
  function showStars() {
    var first = stars[0] || null, held = ours.firstElementChild;
    if ((held ? keyOf(held) : null) !== first) {
      ours.textContent = '';
      cards.forEach(function (card) { if (card.key === first) wire(ours.appendChild(card.blank.cloneNode(true))); });
    }
    ours.parentNode.classList.toggle('empty', !first);
    all('.pin').forEach(function (pin) { pin.setAttribute('aria-pressed', String(starred(keyOf(pin.parentNode)))); });
    $('more').hidden = stars.length < 2;
    $('more-count').textContent = stars.length;
    $('more').setAttribute('aria-label', P[root.dataset.ui].starred + ': ' + stars.length);
    seat();
  }
  // A press on a star gives it or takes it away.
  function turn(key) {
    stop();
    var at = stars.indexOf(key);
    if (at < 0) stars.push(key); else stars.splice(at, 1);
    store.set('stars', stars.length ? JSON.stringify(stars) : '');
    store.set('ours', '');
    showStars();
  }
  // A group as it opens: its starred phrases first, in the order of their stars, then the rest
  // in the kit's own order. The starred phrases' own screen is written afresh each time.
  function arrange(g) {
    var list = g.querySelector('ul');
    if (g.id === 'starred') {
      list.textContent = '';
      stars.forEach(function (key) { cards.forEach(function (card) { if (card.key === key) wire(list.appendChild(card.blank.cloneNode(true))); }); });
      return;
    }
    [].slice.call(list.children).sort(function (a, b) { return rank(keyOf(a)) - rank(keyOf(b)) || a.dataset.at - b.dataset.at; })
      .forEach(function (li) { list.appendChild(li); });
  }
  // The bar keeps one height, so a star can be given or taken without anything moving: two
  // lines. A starred phrase of one line has its meaning under it, where the meaning takes one
  // line too; otherwise the phrase has both lines to itself (.two; the meaning is on the
  // phrase's own pad), and one that would need a third is set a size smaller (.small). Only
  // in a window too narrow for a screen can that still not be enough, and there the bar grows
  // sooner than cut a phrase short. (Where a system's letters run wider, a meaning that fits
  // here wraps: it is measured, not assumed.)
  function seat() {
    var box = ours.parentNode, li = ours.firstElementChild;
    box.classList.remove('two', 'small');
    if (!li) return;
    var said = target(li), meant = meaning(li);
    function lines(el) { return el ? Math.round(el.scrollHeight / parseFloat(getComputedStyle(el).lineHeight)) : 0; }
    if (lines(said) > 1 || lines(meant) > 1) box.classList.add('two');
    if (lines(said) > 2) box.classList.add('small');
  }
  var waiting = 0;
  window.addEventListener('resize', function () {
    cancelAnimationFrame(waiting);
    waiting = requestAnimationFrame(seat);
  });

  // The groups. The first screen lists them; a press on one opens it on a screen of its own, as
  // an app does, and Back returns to the list.
  var board = document.querySelector('main'), groups = all('.group');
  function groupNamed(id) {
    var g = id ? $(id) : null;
    return g && g.classList.contains('group') ? g : null;
  }

  // Each group has an address (#sorry). Opening one adds a step to the browser's history, so the
  // phone's back gesture returns to the list, not to wherever the reader was before the kit.
  // The history is in one of three states:
  //   level    no step of ours: back leaves the kit
  //   held     the step a group added is the current one (the browser keeps this, in history.state)
  //   leaving  we have asked to step back and the browser has not yet done it
  // Stepping back takes a moment. Until it lands, a newly opened group waits its turn (queued),
  // so two quick presses can never step back twice and leave the page.
  var leaving = false, queued = null;
  function held() { return !!(history.state && history.state.group); }
  function unstep() {
    if (leaving || !held()) return;
    leaving = true;
    history.back();
  }
  function address(g, step) {
    if (leaving) { queued = step ? g : null; return; }
    try { history[step ? 'pushState' : 'replaceState'](step || held() ? { group: g.id } : null, '', '#' + g.id); } catch (e) {}
  }

  // The screen. Three facts say what is showing, and go() writes every class and attribute the
  // styles read from them. Nothing else sets those.
  //   entered  past the first visit's choices (boot.js sets it from the saved ones)
  //   view     'list' for the phrases, 'practice' for the cards
  //   group    the group that is open, or none: the list of groups
  var screen = { entered: root.classList.contains('chosen'), view: 'list', group: null };
  // A group opened or left by a press is drawn as a phone draws it: the old screen and the new
  // one move together (a view transition), where the browser can do that and the reader has
  // not asked for less motion. `then` runs once the new screen is there: it is where focus moves.
  var calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };
  if (document.startViewTransition) root.classList.add('vt');
  function go(change, then) {
    for (var key in change) screen[key] = change[key];
    if (change.group) arrange(change.group);
    // Two combinations are not screens: another view before going in, and a group open under another view.
    if (!screen.entered) screen.view = 'list';
    if (screen.view !== 'list') screen.group = null;
    function show() {
      untell();
      root.classList.toggle('chosen', screen.entered);
      root.classList.toggle('in', !!screen.group);
      root.dataset.view = screen.view;
      all('button[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.view === screen.view)); });
      groups.forEach(function (g) { g.classList.toggle('on', g === screen.group); });
      // Every screen opens at its top.
      board.scrollTop = 0;
      seat();
      if (then) then();
    }
    // The address names the group that is open. On the list it names nothing.
    if (!screen.group && !leaving && !held() && location.hash) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    }
    if (document.startViewTransition && root.dataset.move && !calm.matches) document.startViewTransition(show); else show();
  }
  // After a change that leaves the reader where they were: write the card again if one is showing.
  function settle() {
    if (screen.view === 'practice') draw();
    seat();
  }

  // Open a group. A press opens it with a step in the history and has it come in from the
  // side; the browser's own back and forward open it as they find it (quiet).
  function pick(g, quiet, then) {
    stop();
    if (!quiet) address(g, !screen.group);
    root.dataset.move = quiet ? '' : 'in';
    go({ view: 'list', group: g }, then);
  }
  // Once a group is there, focus is on its way back.
  function atBack() { screen.group.querySelector('.back').focus(still()); }
  // Back to the list of groups: by a press (which has the list come in from its side), or as
  // the browser's own back finds it.
  function leave(pressed, then) {
    stop();
    root.dataset.move = pressed ? 'out' : '';
    go({ group: null }, then);
  }
  function back() {
    var was = screen.group;
    // Focus goes back to what opened the screen: the group's name on the list, or, for the
    // starred phrases, their count in the bar (or the head of the list, once the count is gone).
    leave(true, function () {
      if (!was) return;
      var from = document.querySelector('#nav a[href="#' + was.id + '"]') || ($('more').hidden ? document.querySelector('#nav a') : $('more'));
      from.focus(still());
    });
    unstep();
  }
  // The groups' names and the ways back are links, so that they work without scripts. With
  // scripts a press on one changes the screen here and goes nowhere.
  all('#nav a').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      pick(groupNamed(a.hash.slice(1)), false, atBack);
    });
  });
  all('.back').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      back();
    });
  });
  // The count in the starred phrase's bar opens the starred phrases, as a press on a group's name opens the group.
  $('more').addEventListener('click', function () { pick($('starred'), false, atBack); });
  // The Escape key goes back too, as it closes things elsewhere.
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && screen.group && !$('about').open) back();
  });
  all('[data-go]').forEach(function (b) {
    b.addEventListener('click', function () {
      pick($(b.dataset.go), false, atBack);
    });
  });
  window.addEventListener('popstate', function (e) {
    if (leaving) {
      leaving = false;
      if (queued) address(queued, true);
      queued = null;
      return;
    }
    // A step that names a group opens it, whichever view is showing: one of ours that the
    // reader came back to, or an address they typed. Any other step is the list.
    var g = groupNamed(e.state && e.state.group) || groupNamed(location.hash.slice(1));
    if (g) pick(g, true); else if (screen.group) leave();
  });
  // An address that names a group opens straight onto it, as a link to one should.
  try { if (history.state) history.replaceState(null, ''); } catch (e) {}
  go({ group: groupNamed(location.hash.slice(1)) });

  // The words that depend on the choices: who is speaking, and the labels.
  function describe() {
    var me = root.dataset.me, you = root.dataset.you;
    pace();
    // The choices in the corner of a screen. Each is a mark; said aloud, and held under a
    // pointer, it is the words: what the choice is, and what it stands at now.
    all('.signs').forEach(function (el) { el.title = me && you ? t('as_' + me + you) : ''; });
    all('[data-toggle]').forEach(function (b) {
      var which = b.dataset.toggle;
      var words = which === 'ui' ? t('i_speak') + ': ' + P[root.dataset.ui].name : which === 'me' ? t('i_am') + ' ' + (me ? t('me_' + me) : '') : t('speaking_to') + ' ' + (you ? t('you_' + you) : '');
      b.setAttribute('aria-label', words);
      if (which === 'ui') b.title = words;
    });
    all('.pick .short').forEach(function (el) { el.textContent = P[root.dataset.ui].short; });
    $('view').setAttribute('aria-label', t('view'));
    $('practice').setAttribute('aria-label', t('practice'));
    $('nav').setAttribute('aria-label', t('groups'));
    document.title = P[root.dataset.ui].title;
    all('li[data-id]').forEach(label);
    countDue();
  }

  function press(name, value) {
    all('[data-set="' + name + '"]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.value === value));
    });
  }
  // Who is speaking, and to whom
  function set(key, value) {
    if (!/^[mf]$/.test(value || '')) return;
    stop();
    root.dataset[key] = value;
    press(key, value);
    // A first visit stays on the choices until the button is pressed; nothing moves under the reader.
    var ready = !!(root.dataset.me && root.dataset.you);
    $('done').disabled = !ready;
    document.querySelector('.hint').classList.toggle('met', ready);
    describe();
    settle();
  }
  all('[data-set]').forEach(function (b) {
    b.addEventListener('click', function () {
      set(b.dataset.set, b.dataset.value);
      // The choices are kept once the reader has gone in. Until then a reload starts over.
      if (screen.entered) store.set(b.dataset.set, b.dataset.value);
    });
  });

  // The two languages: the reader's own, and the one being learned. They are never the same;
  // choosing the other one's language swaps them.
  function speak() {
    root.lang = root.dataset.ui;
    $('ui').value = root.dataset.ui;
    $('learn').value = root.dataset.learn;
    mark();
    cards.forEach(function (card) { mark(card.blank); });
    checkVoice();
    describe();
    // Progress belongs to the language being learned, so a new one starts a new run of cards.
    if (screen.view === 'practice' && run.lang !== root.dataset.learn) deal(); else settle();
  }
  ['ui', 'learn'].forEach(function (which) {
    $(which).addEventListener('change', function () {
      var value = $(which).value, other = which === 'ui' ? 'learn' : 'ui', was = root.dataset[which];
      if (!P[value]) return;
      stop();
      root.dataset[which] = value;
      if (root.dataset[other] === value) root.dataset[other] = was;
      store.set('ui', root.dataset.ui);
      store.set('learn', root.dataset.learn);
      speak();
    });
  });

  // After the first visit the choices live in the top right of a screen, as marks. A press
  // on one turns it to the other: a woman or a man speaking, a woman or a man spoken to, and
  // the reader's own language (the next of them, where there are more than two).
  all('[data-toggle]').forEach(function (b) {
    b.addEventListener('click', function () {
      var which = b.dataset.toggle;
      if (which === 'ui') {
        var codes = Object.keys(P);
        $('ui').value = codes[(codes.indexOf(root.dataset.ui) + 1) % codes.length];
        $('ui').dispatchEvent(new Event('change'));
        return;
      }
      var turned = root.dataset[which] === 'f' ? 'm' : 'f';
      set(which, turned);
      store.set(which, turned);
    });
  });
  // The first visit's button: the choices are kept, and the list of groups opens.
  $('done').addEventListener('click', function () {
    root.dataset.move = '';
    go({ entered: true, view: 'list' }, function () { document.querySelector('#nav a').focus(still()); });
    store.set('me', root.dataset.me);
    store.set('you', root.dataset.you);
  });

  var about = $('about');
  $('about-open').addEventListener('click', function () {
    stop();
    about.showModal ? about.showModal() : about.setAttribute('open', '');
    $('about-text').scrollTop = 0;
  });
  about.addEventListener('click', function (e) { if (e.target === about && about.close) about.close(); });

  // Suggest a phrase: a feeling the reader could not find the words for here, written in their
  // own language and sent, without a name, for the kit's makers to consider. It is the one
  // thing the page ever sends, and only when Send is pressed. Where there is nowhere to send
  // it (no address in the kit), the page does not offer it.
  var suggest = $('suggest');
  function suggestTo() { return (document.querySelector('meta[name="suggest"]') || {}).content || ''; }
  function said(key) { $('suggest-said').textContent = key ? t(key) : ''; $('suggest-said').hidden = !key; }
  $('suggest-open').hidden = !suggestTo();
  $('suggest-open').addEventListener('click', function () {
    stop();
    said('');
    suggest.showModal ? suggest.showModal() : suggest.setAttribute('open', '');
    $('suggest-text').focus(still());
  });
  suggest.addEventListener('click', function (e) { if (e.target === suggest && suggest.close) suggest.close(); });
  $('suggest-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var words = $('suggest-text').value.trim();
    if (!words) { said('suggest_empty'); $('suggest-text').focus(still()); return; }
    $('suggest-send').disabled = true;
    fetch(suggestTo(), { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: words, website: $('suggest-site').value, version: version, ui: root.dataset.ui, learn: root.dataset.learn }) })
      .then(function (r) {
        if (!r.ok) throw new Error(r.status);
        $('suggest-text').value = '';
        said('suggest_thanks');
      })
      .catch(function () { said('suggest_failed'); })
      .then(function () { $('suggest-send').disabled = false; });
  });

  // Practice: see the meaning, say the phrase, then check. A phrase that was known
  // comes back after a longer gap each time; a missed one comes back a few cards later.
  // New phrases come a few at a time, the starred one first.
  var gaps = [1, 2, 4, 8, 16], batch = 5;
  function today() { return Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5); }
  var memory = {};
  try { memory = JSON.parse(store.get('practice')) || {}; } catch (e) {}
  // A record for a phrase the kit no longer has is dropped: the words that took its place are new.
  (function () {
    var live = {}, stale = false;
    cards.forEach(function (card) { live[card.key] = true; });
    Object.keys(memory).forEach(function (id) {
      if (!live[id.slice(id.indexOf(':') + 1)] || !P[id.split(':')[0]]) { delete memory[id]; stale = true; }
    });
    if (stale) store.set('practice', JSON.stringify(memory));
  })();
  // One run of cards. The first in the queue is the card that shows, and `face` is the side of
  // it that is up: 'ask' (the meaning) or 'answer' (the words to say). With no cards left the
  // run is done. draw() writes the whole card from this, so a button can only do what its side allows.
  var run = { queue: [], total: 0, missed: {}, heard: {}, face: 'ask', lang: '' };
  function asking() { return !!run.queue[0] && run.face === 'ask'; }
  function answering() { return !!run.queue[0] && run.face === 'answer'; }

  // Progress belongs to the language being learned.
  function idOf(card) { return root.dataset.learn + ':' + card.key; }
  function isNew(card) { return !memory[idOf(card)]; }
  function isDue(card) { var m = memory[idOf(card)]; return m && m[1] <= today(); }
  // The new phrases still to come today, and the next few of them.
  function newLeft() {
    var begun = cards.filter(function (card) { var m = memory[idOf(card)]; return m && m[2] === today(); }).length;
    return Math.max(0, batch - begun);
  }
  function fresh(count) {
    var mine = cards.filter(function (card) { return isNew(card) && starred(card.key); }).sort(function (a, b) { return rank(a.key) - rank(b.key); });
    return mine.concat(cards.filter(function (card) { return isNew(card) && !starred(card.key); })).slice(0, count);
  }

  // How many phrases are waiting today.
  function countDue() {
    var due = fresh(newLeft()).length, started = false;
    cards.forEach(function (card) {
      if (memory[idOf(card)]) started = true;
      if (isDue(card)) due++;
    });
    // The count appears once practice has begun, so a first visit is not greeted with a number.
    var badge = $('due');
    badge.hidden = !(started && due);
    badge.textContent = due;
    var words = document.createElement('span');
    words.className = 'vh';
    words.textContent = ' ' + t('due');
    badge.appendChild(words);
  }

  // A day's cards are the ones that are due and the day's new ones; more is a further handful of new ones.
  function deal(everything, more) {
    var queue = everything ? cards.slice() : cards.filter(isDue).concat(fresh(more ? batch : newLeft()));
    for (var i = queue.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), swap = queue[i];
      queue[i] = queue[j];
      queue[j] = swap;
    }
    // The starred phrases come first, in the order of their stars.
    queue.sort(function (a, b) { return rank(a.key) - rank(b.key); });
    run = { queue: queue, total: queue.length, missed: {}, heard: {}, face: 'ask', lang: root.dataset.learn };
    draw();
  }
  function draw() {
    var card = run.queue[0], answer = answering(), row = $('p-row');
    stop();
    $('p-play').hidden = !card;
    $('p-done').hidden = !!card;
    $('p-more').hidden = !cards.some(isNew);
    countDue();
    if (card) {
      $('p-count').textContent = (run.total - run.queue.length + 1) + ' / ' + run.total;
      $('p-bar').style.width = (run.total - run.queue.length) / run.total * 100 + '%';
      $('p-group').textContent = card.group.querySelector('h2 .x[data-l="' + root.dataset.ui + '"]').textContent;
      $('p-prompt').textContent = meaning(card.blank).textContent;
      row.textContent = '';
      if (answer) wire(row.appendChild(card.blank.cloneNode(true)));
      row.parentNode.classList.toggle('shown', answer);
      $('p-ask').hidden = $('p-show').hidden = $('p-hear').hidden = answer;
      $('p-again').hidden = $('p-good').hidden = !answer;
    }
  }
  $('p-hear').addEventListener('click', function () {
    if (!asking()) return;
    run.heard[run.queue[0].key] = true;
    play(run.queue[0].blank, $('p-hear'));
  });
  $('p-show').addEventListener('click', function () {
    if (!asking()) return;
    run.face = 'answer';
    draw();
    $('p-good').focus(still());
    $('p-row').querySelector('.play').click();
  });
  $('p-good').addEventListener('click', function () {
    if (!answering()) return;
    var card = run.queue.shift(), id = idOf(card), m = memory[id], step = m ? m[0] : 0;
    // Going round again before a phrase is due is extra practice; it does not change the gap.
    if (run.missed[card.key] || !m || m[1] <= today()) {
      // The third number is the day a phrase was first learned.
      var first = m ? m[2] : today();
      if (run.missed[card.key]) memory[id] = [0, today() + gaps[0], first];
      // Needing to hear it first repeats the last gap instead of lengthening it.
      else if (run.heard[card.key]) memory[id] = [step, today() + gaps[Math.max(step - 1, 0)], first];
      else memory[id] = [Math.min(step + 1, gaps.length - 1), today() + gaps[step], first];
      store.set('practice', JSON.stringify(memory));
    }
    run.face = 'ask';
    draw();
    (run.queue.length ? $('p-show') : $('p-more').hidden ? $('p-all') : $('p-more')).focus(still());
  });
  $('p-again').addEventListener('click', function () {
    if (!answering()) return;
    var card = run.queue.shift();
    run.missed[card.key] = true;
    run.queue.splice(Math.min(3, run.queue.length), 0, card);
    run.face = 'ask';
    draw();
    $('p-show').focus(still());
  });
  $('p-more').addEventListener('click', function () { deal(false, true); $('p-show').focus(still()); });
  $('p-all').addEventListener('click', function () { deal(true); $('p-show').focus(still()); });

  all('button[data-view]').forEach(function (b) {
    b.addEventListener('click', function () {
      stop();
      // A tab opens on its first screen: Phrases on the list of groups, as a tab in an app does.
      // The step that opening a group added to the history goes too, so back is never a dead press.
      if (screen.group) unstep();
      root.dataset.move = '';
      go({ view: b.dataset.view, group: null });
      // Practice goes on from where it was, as a tab in an app keeps its place: a look at a
      // phrase does not start the cards over. A run that is finished, or that
      // was for another language, is dealt again.
      if (screen.view === 'practice') { if (run.queue.length && run.lang === root.dataset.learn) draw(); else deal(); }
    });
  });

  set('me', store.get('me'));
  set('you', store.get('you'));
  showStars();
  // (What was kept under the old name, or under a phrase's old id, is kept as it now stands.)
  if ((store.get('stars') || '') !== (stars.length ? JSON.stringify(stars) : '')) { store.set('stars', stars.length ? JSON.stringify(stars) : ''); store.set('ours', ''); }
  speak();

  // Over the web, keep the page and its clips on the device, so the kit works with no connection.
  // A copy opened from a folder has everything beside it already.
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  // A new version. A page that is opened is always the newest the network has (sw.js asks the
  // network first). A page left open, as an app on a phone is, asks when it comes back to the
  // front whether what is published is still what it is, and if not it starts again as the new
  // one: that is the one moment a reader expects an app to open afresh, and nothing is playing.
  // It tries once for each version, so a network that still hands out the old page is not asked twice.
  var version = '{{version}}';
  function renew() {
    if (!/^https?:$/.test(location.protocol) || document.hidden) return;
    fetch('version.txt', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (now) {
      now = now.trim();
      var tried = null;
      try { tried = sessionStorage.getItem('renewed'); } catch (e) {}
      if (!/^\d{4}\.\d{4}$/.test(now) || now === version || now === tried || document.hidden) return;
      try { sessionStorage.setItem('renewed', now); } catch (e) {}
      location.reload();
    }).catch(function () {});
  }
  document.addEventListener('visibilitychange', renew);
  window.addEventListener('pageshow', function (e) { if (e.persisted) renew(); });
})();
