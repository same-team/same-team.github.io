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
  // Slower is one choice for every phrase, made where the phrases are and kept between visits.
  var slowed = !!store.get('slow');
  function pace() {
    all('[data-slow]').forEach(function (b) { b.setAttribute('aria-pressed', String(slowed)); });
    player.playbackRate = slowed ? 0.75 : 1;
  }
  all('[data-slow]').forEach(function (b) {
    b.addEventListener('click', function () {
      slowed = !slowed;
      store.set('slow', slowed ? '1' : '');
      pace();
    });
  });
  pace();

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
    speechSynthesis.addEventListener('voiceschanged', function () { checkVoice(); fit(); });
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
  // A clip that fails while it is the one playing gets a short message. Stopping one
  // clip to start another is not a failure.
  var toast = $('toast'), hiding = 0;
  function tell(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(hiding);
    hiding = setTimeout(function () { toast.hidden = true; }, 5000);
  }
  player.addEventListener('ended', stop);
  player.addEventListener('error', function () {
    if (playing) tell(t('noaudio'));
    stop();
  });

  function play(li, b) {
    // Pressing a phrase that is playing starts it again: it is how a line gets repeated.
    stop();
    var audio = P[root.dataset.learn].audio, said = target(li), mine = { button: b };
    if (audio.kind === 'clips') {
      // The voice follows the speaker.
      var voice = root.dataset.me === 'm' ? 'male' : 'female';
      player.src = 'audio/' + root.dataset.learn + '/' + voice + '/' + said.dataset.clip + '.mp3';
      player.playbackRate = slowed ? 0.75 : 1;
      lead = audio.lead[voice];
      tail = audio.tail;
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
      u.rate = slowed ? 0.7 : 0.95;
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
  var ourKey = null;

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
    pin.setAttribute('aria-pressed', String(keyOf(li) === ourKey));
    pin.addEventListener('click', function () { setOurs(keyOf(li) === ourKey ? null : keyOf(li)); });
    li.appendChild(pin);

    // Play leads the row, beside the words it says.
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'play';
    b.innerHTML = icon;
    b.addEventListener('click', function () { play(li, b); });
    li.insertBefore(b, li.firstChild);
    // A press anywhere on a row plays it, as a row in an app would: the round button is the
    // control, and the row is the room around it. Not a press on the star, and not one made
    // to select the words. The practice card holds more than a row does, so there only a
    // press on the phrase itself plays.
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
    if (!li || !e.target.closest || e.target.closest('li, button') || String(getSelection()) || root.classList.contains('novoice')) return;
    play(li, li.querySelector('.play'));
  });

  var rows = all('.kit li[data-id]');
  var cards = rows.map(function (li) {
    return { key: keyOf(li), blank: li.cloneNode(true), group: li.closest('.group') };
  });
  rows.forEach(wire);

  // Our phrase: one agreed line, kept in view
  function setOurs(key, quiet) {
    stop();
    ourKey = null;
    ours.textContent = '';
    cards.forEach(function (card) {
      if (card.key !== key) return;
      ourKey = key;
      wire(ours.appendChild(card.blank.cloneNode(true)));
    });
    ours.parentNode.classList.toggle('empty', !ourKey);
    all('.pin').forEach(function (pin) {
      pin.setAttribute('aria-pressed', String(keyOf(pin.parentNode) === ourKey));
    });
    if (!quiet) { store.set('ours', ourKey); fit(); }
  }

  // The groups: a menu, and one group showing at a time so the page never has to scroll.
  var groups = all('.group'), nav = $('nav');
  groups.forEach(function (g) {
    if (g.hasAttribute('data-step') && !nav.querySelector('.label')) {
      var p = document.createElement('p');
      p.className = 'label';
      p.innerHTML = document.querySelector('.part').innerHTML;
      nav.appendChild(p);
    }
    var b = g.button = document.createElement('button');
    b.type = 'button';
    [].forEach.call(g.querySelectorAll('h2 .x'), function (name) { b.appendChild(name.cloneNode(true)); });
    b.addEventListener('click', function () { pick(g, true); $('back').focus(still()); });
    nav.appendChild(b);
  });
  // In each part of the menu, the last of an odd number of groups is marked, to take a row of its own.
  [false, true].forEach(function (step) {
    var part = groups.filter(function (g) { return g.hasAttribute('data-step') === step; });
    if (part.length % 2) part[part.length - 1].button.classList.add('odd');
  });
  function showGroup(g) {
    groups.forEach(function (other) {
      other.classList.toggle('on', other === g);
      other.button.setAttribute('aria-current', String(other === g));
    });
  }
  function groupNamed(id) {
    var g = id ? $(id) : null;
    return g && g.classList.contains('group') ? g : null;
  }

  // The screen. Five facts say what is showing, and paint() writes every class and attribute
  // the styles read from them. Nothing else sets those.
  //   entered  past the first visit's choices (boot.js sets it from the saved ones)
  //   editing  the choices are open again, over whichever view was showing
  //   view     'list' for the phrases, 'practice' for the cards
  //   open     a group is open: where the menu has a screen of its own, this is the group's
  //   group    the group that shows
  var screen = { entered: root.classList.contains('chosen'), editing: false, view: 'list', open: false, group: groups[0] };
  function go(change) {
    for (var key in change) screen[key] = change[key];
    // Two combinations are not screens: choosing again before going in, and a group open under Practice.
    if (!screen.entered) screen.editing = false;
    if (screen.view === 'practice') screen.open = false;
    paint();
    // The address names the group that is open. On the menu it names nothing.
    if (!screen.open && !leaving && !held() && location.hash) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    }
  }
  function paint() {
    root.classList.toggle('chosen', screen.entered);
    root.classList.toggle('editing', screen.editing);
    root.classList.toggle('in', screen.open);
    root.dataset.view = screen.view;
    all('button[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.view === screen.view)); });
    showGroup(screen.group);
  }
  // After a change that leaves the reader where they were: lay the screen out again.
  function settle() {
    if (screen.view === 'practice') draw(true); else fit();
  }

  // Each group has an address (#sorry). Where a group takes the whole screen, opening one adds
  // a step to the browser's history, so the phone's back gesture returns to the menu, not to
  // wherever the reader was before the kit. The history is in one of three states:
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
  function pick(g, enter, quiet) {
    var from = screen.view;
    stop();
    if (!quiet) address(g, enter && taking.matches && !screen.open);
    go({ view: 'list', group: g, open: screen.open || !!enter });
    store.set('group', g.id);
    if ((enter && taking.matches) || from !== 'list') fit();
  }
  function leave() {
    stop();
    go({ open: false });
    fit();
    if (screen.group.button.offsetParent) screen.group.button.focus(still());
  }
  $('back').addEventListener('click', function () { leave(); unstep(); });
  window.addEventListener('popstate', function (e) {
    if (leaving) {
      leaving = false;
      if (queued) address(queued, true);
      queued = null;
      return;
    }
    // A step that names a group opens it, whichever view is showing: one of ours that the
    // reader came back to, or an address they typed. Any other step is the menu.
    var g = groupNamed(e.state && e.state.group) || groupNamed(location.hash.slice(1));
    if (g) pick(g, true, true); else if (screen.open) leave();
  });
  all('[data-go]').forEach(function (b) {
    b.addEventListener('click', function () {
      pick($(b.dataset.go), true);
      $('back').focus(still());
    });
  });
  // Open on the group in the address, or the last one opened, or the first.
  // An address opens straight onto its group, as a link to one should.
  var named = groupNamed(location.hash.slice(1));
  try { if (history.state) history.replaceState(null, ''); } catch (e) {}
  go({ group: named || groupNamed(store.get('group')) || groups[0], open: !!named });
  store.set('group', screen.group.id);

  // Fitting: try the roomiest layout first, then step down until nothing has to scroll.
  // The groups are judged together, so the layout does not change from one group to the
  // next. Where the menu has a screen of its own, it is judged on its own.
  // (lean is a phone's step between fit1 and fit2: it gives up the small things first, so that
  // the menu keeps both languages for as long as it can.)
  var levels = [['roomy'], ['cosy'], ['fit1'], ['fit1', 'lean'], ['fit1', 'lean', 'fit2'], ['fit1', 'lean', 'fit2', 'fit3']], level = 0;
  var taking = window.matchMedia('(max-width: 43.99rem), (max-width: 71.99rem) and (max-height: 51.99rem)');
  var boxes = [document.querySelector('main'), document.querySelector('.side'), document.querySelector('.body')];
  function holds() {
    return boxes.every(function (el) { return el.scrollHeight <= el.clientHeight + 1; });
  }
  function holdsAll() {
    var good = true;
    if (taking.matches && !screen.open) return holds();
    // Each group is tried in turn, as if it were open; paint() then puts back what is showing.
    root.classList.add('in');
    for (var i = 0; good && i < groups.length; i++) { showGroup(groups[i]); good = holds(); }
    paint();
    return good;
  }
  function fit(from) {
    var phrases = screen.entered && !screen.editing && screen.view !== 'practice';
    // Trying a layout is not a change the reader made, so nothing fades or slides while it is tried.
    root.classList.add('measuring');
    seat();
    // The credit keeps its place while the layout only loses air (roomy to fit1). From lean on,
    // where the layout starts to lose words, it is the first to go, and comes back only if
    // there is room left once a layout is chosen. Within one run of cards it can go but not
    // come back, so it does not flicker.
    var credit = screen.entered && !screen.editing, lean = 3;
    if (!from) root.classList.toggle('credited', credit);
    for (var i = from || 0; i < levels.length; i++) {
      level = i;
      root.classList.remove('roomy', 'cosy', 'fit1', 'lean', 'fit2', 'fit3');
      levels[i].forEach(function (name) { root.classList.add(name); });
      if (!from && i === lean) root.classList.remove('credited');
      if (phrases ? holdsAll() : holds()) break;
    }
    if (!from && level >= lean) root.classList.toggle('credited', credit);
    if (root.classList.contains('credited') && !(phrases ? holdsAll() : holds())) root.classList.remove('credited');
    void root.offsetWidth;
    root.classList.remove('measuring');
    tint();
  }
  // The browser's own bar takes the colour of whatever is at the top of the page: the starred
  // phrase's bar where it runs across the top, the page itself where it does not.
  function tint() {
    var bar = ours.parentNode, at = bar.getBoundingClientRect();
    var top = bar.offsetParent !== null && at.top < 1 && at.left < 1 && at.height > 0;
    var colour = getComputedStyle(root).getPropertyValue(top ? '--panel' : '--bg').trim();
    all('meta[name="theme-color"]').forEach(function (m) { if (!m.media || window.matchMedia(m.media).matches) m.content = colour; });
  }
  if (window.matchMedia) {
    var scheme = window.matchMedia('(prefers-color-scheme: dark)');
    if (scheme.addEventListener) scheme.addEventListener('change', tint);
  }
  // In its bar on a phone the starred phrase has two lines to itself. It is set as large as fits
  // them, and a phrase of one line leaves the other to its meaning. This is settled before a
  // layout is tried: the bar then has its one height at every level, and the size of the type in
  // it does not depend on the level, so the two cannot unsettle each other.
  function seat() {
    var box = ours.parentNode, li = ours.firstElementChild;
    box.classList.remove('small', 'two', 'tall');
    if (!li) return;
    var said = target(li);
    function lines() { return Math.round(said.scrollHeight / parseFloat(getComputedStyle(said).lineHeight)); }
    if (lines() > 2) box.classList.add('small');
    if (lines() > 2) box.classList.add('tall');
    if (lines() > 1) box.classList.add('two');
  }
  var waiting = 0;
  window.addEventListener('resize', function () {
    cancelAnimationFrame(waiting);
    waiting = requestAnimationFrame(function () { fit(); });
  });

  // The words that depend on the choices: who is speaking, and the labels.
  function describe() {
    var me = root.dataset.me, you = root.dataset.you;
    $('as').textContent = me && you ? t('as_' + me + you) : '';
    all('[data-slow]').forEach(function (b) { b.setAttribute('aria-label', t('slower')); b.title = t('slower'); });
    $('view').setAttribute('aria-label', t('view'));
    $('practice').setAttribute('aria-label', t('practice'));
    nav.setAttribute('aria-label', t('groups'));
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

  $('change').addEventListener('click', function () {
    go({ editing: true });
    fit();
    $('ui').focus(still());
  });
  $('done').addEventListener('click', function () {
    go({ entered: true, editing: false });
    store.set('me', root.dataset.me);
    store.set('you', root.dataset.you);
    settle();
    $('change').focus(still());
  });

  var about = $('about');
  var pages = all('.about .pg'), at = 0;
  function turn(to) {
    at = Math.max(0, Math.min(pages.length - 1, to));
    pages.forEach(function (pg, i) { pg.classList.toggle('on', i === at); });
    $('about-at').textContent = (at + 1) + ' / ' + pages.length;
    $('about-prev').setAttribute('aria-label', t('back'));
    $('about-next').setAttribute('aria-label', t('next'));
    $('about-prev').disabled = at === 0;
    $('about-next').disabled = at === pages.length - 1;
  }
  $('about-prev').addEventListener('click', function () { turn(at - 1); });
  $('about-next').addEventListener('click', function () { turn(at + 1); });
  $('about-open').addEventListener('click', function () {
    stop();
    turn(0);
    about.showModal ? about.showModal() : about.setAttribute('open', '');
  });
  about.addEventListener('click', function (e) { if (e.target === about && about.close) about.close(); });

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
    var mine = cards.filter(function (card) { return isNew(card) && card.key === ourKey; });
    return mine.concat(cards.filter(function (card) { return isNew(card) && card.key !== ourKey; })).slice(0, count);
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
    // The phrase the couple chose as theirs comes first.
    queue.sort(function (a, b) { return (b.key === ourKey) - (a.key === ourKey); });
    run = { queue: queue, total: queue.length, missed: {}, heard: {}, face: 'ask', lang: root.dataset.learn };
    draw(true);
  }
  // Within one run of cards the layout only ever gets tighter, so it does not jump about.
  function draw(fresh) {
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
    fit(fresh ? 0 : level);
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
      // Where the menu and a group do not fit together, Phrases opens on the menu. The step
      // that opening the group added to the history goes too, so back is never a dead press.
      if (screen.open) unstep();
      go({ view: b.dataset.view, open: false });
      if (screen.view === 'practice') deal(); else fit();
    });
  });

  set('me', store.get('me'));
  set('you', store.get('you'));
  // A star on a phrase that was replaced moves to the phrase that took its place.
  var starred = store.get('ours'), replaced = {{replaced}};
  if (replaced[starred]) starred = replaced[starred];
  setOurs(starred, true);
  if (ourKey !== store.get('ours')) store.set('ours', ourKey);
  speak();

  // Over the web, keep the page and its clips on the device, so the kit works with no connection.
  // A copy opened from a folder has everything beside it already.
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
