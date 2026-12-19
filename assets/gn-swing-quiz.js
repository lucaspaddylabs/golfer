/*
 * GolferNow · ARC ONE swing quiz (EC-100 redesign)
 * Mounts into #gn-quiz. Configure with window.GN_QUIZ before this script runs:
 *   assetBase  – URL prefix for gn-quiz-* files (defaults to this script's asset folder)
 *   assets     – per-file overrides, keyed by file name ("hero.jpg" or "gn-quiz-hero.jpg")
 *   variants   – { arcRight, arcLeft, line, link }
 *   prices     – cents: { arc, arcCompare, line, lineCompare, link, linkCompare }
 *   bundlePrices / bundleCompare – cents keyed by bundle id ("arc", "arc-line", "system")
 *   Bundle savings come from Shopify automatic discounts (qty 2/3/4) — do not apply codes here.
 *   links      – { privacy, terms, refund, shipping }
 *   emailEndpoint, deliveryCutoff ("YYYY-MM-DD" or false), deliveryText, bundleNote, cartUrl, checkoutUrl
 * Optional asset overrides: "insight-home.jpg", "swing-map-left.png", "thumb-link.png".
 * Reset a saved session with ?gnq=reset.
 */
(function () {
  'use strict';

  var root = document.getElementById('gn-quiz');
  if (!root || root.getAttribute('data-gn-mounted') === '1') return;
  root.setAttribute('data-gn-mounted', '1');
  root.classList.add('gn-quiz');

  var CFG = window.GN_QUIZ || {};
  var TOTAL_STEPS = 11;
  var STORE_KEY = 'gnSwingQuiz:v1';
  var LOADING_MS = 3500;
  var HOME_INSIGHT_FALLBACK = 'https://cdn.shopify.com/s/files/1/0986/1755/7338/files/sb-acc1f78db9e4-70bbbf653136-32a2239e-pause-home.jpg';

  var SCRIPT_BASE = (function () {
    var s = document.currentScript || document.querySelector('script[src*="gn-swing-quiz"]');
    if (!s || !s.src) return '';
    return s.src.split('?')[0].replace(/gn-swing-quiz(\.min)?\.js$/, '');
  })();

  /* ---------- helpers ---------- */

  function asset(file) {
    var map = CFG.assets || {};
    if (map[file]) return map[file];
    if (map['gn-quiz-' + file]) return map['gn-quiz-' + file];
    return (CFG.assetBase || SCRIPT_BASE) + 'gn-quiz-' + file;
  }

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC[c]; });
  }

  function money(cents) {
    var sym = CFG.currencySymbol || '$';
    return sym + (Math.round(cents) / 100).toFixed(2);
  }

  function img(file, w, h, cls, alt) {
    return '<img src="' + esc(asset(file)) + '" width="' + w + '" height="' + h + '"' +
      (cls ? ' class="' + cls + '"' : '') + ' alt="' + esc(alt || '') + '">';
  }

  function toggle(list, id, none) {
    if (list.indexOf(id) !== -1) return list.filter(function (x) { return x !== id; });
    if (none && id === none) return [id];
    return list.filter(function (x) { return x !== none; }).concat(id);
  }

  function num(v) {
    v = String(v == null ? '' : v).trim();
    return v === '' ? NaN : Number(v);
  }

  function validScore(v) {
    return isFinite(num(v));
  }

  function validEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());
  }

  function track(name, props) {
    props = props || {};
    try { root.dispatchEvent(new CustomEvent('gn-quiz:' + name, { bubbles: true, detail: props })); } catch (e) { /* old browsers */ }
    try { if (window.posthog && typeof window.posthog.capture === 'function') window.posthog.capture('gn_quiz_' + name, props); } catch (e) { /* noop */ }
    try { if (Array.isArray(window.dataLayer)) window.dataLayer.push(Object.assign({ event: 'gn_quiz_' + name }, props)); } catch (e) { /* noop */ }
  }

  /* ---------- inline icons for options without a Figma asset ---------- */

  var INLINE_ICONS = {
    backyard: '<svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M10 24V17M10 17C6.7 17 5 14.8 5 12.3C5 9.6 7.1 7.5 9.6 7.5C10.3 5.5 12 4 14 4C16.8 4 19 6.2 19 9C19 9.2 19 9.4 19 9.6M10 17C12 17 13.5 16 14.3 14.6M3 24H25M17 24V19M23 24V19M17 19H23M17 21.5H23" stroke="#1D3D2A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    nowhere: '<svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true"><circle cx="14" cy="14" r="10" stroke="#1D3D2A" stroke-width="2"/><path d="M7 21L21 7" stroke="#1D3D2A" stroke-width="2" stroke-linecap="round"/></svg>'
  };

  /* ---------- quiz content ---------- */

  var SCREENS = [
    { id: 'start', type: 'start' },
    {
      id: 'goals', type: 'multi', step: 1, topic: 'YOUR GOALS',
      title: 'What do you want from your game this season?', helper: 'Pick all that apply.',
      options: [
        { id: 'o1', label: 'Hit it farther', icon: 'goal-distance.svg' },
        { id: 'o2', label: 'Strike it more solidly', icon: 'goal-solid.svg' },
        { id: 'o3', label: 'Hit it straighter', icon: 'goal-straighter.svg' },
        { id: 'o4', label: 'Shoot lower scores', icon: 'goal-scores.svg' },
        { id: 'o5', label: 'Play more consistently', icon: 'goal-consistency.svg' },
        { id: 'o6', label: 'Beat my playing partners', icon: 'goal-beat.svg' }
      ]
    },
    {
      id: 'stuck', type: 'single', step: 2, topic: 'YOUR HISTORY',
      title: 'How long have you fought this swing issue?', helper: 'Select one.',
      options: [
        { id: 'o1', label: 'Under a year' },
        { id: 'o2', label: '1 to 2 years' },
        { id: 'o3', label: '3 to 5 years' },
        { id: 'o4', label: 'More than 5 years' },
        { id: 'o5', label: 'They\u2019re getting worse' }
      ]
    },
    {
      id: 'areas', type: 'map', step: 3, topic: 'YOUR SWING', none: 'whole',
      title: 'Where does your swing feel off?', helper: 'Tap the point on the swing, or choose below.',
      options: [
        { id: 'grip', n: 1, label: 'Grip and hands', short: 'Grip', x: 39.94, y: 43.94 },
        { id: 'top', n: 2, label: 'Top of backswing', short: 'Top', x: 46.65, y: 11.21 },
        { id: 'transition', n: 3, label: 'Transition', short: 'Transition', x: 55.59, y: 31.21 },
        { id: 'impact', n: 4, label: 'Impact', short: 'Impact', x: 37.71, y: 83.94 },
        { id: 'whole', label: 'Not sure \u2014 all of it', short: 'All of it' }
      ]
    },
    {
      id: 'miss', type: 'single', step: 4, topic: 'BALL FLIGHT', visual: 'flight',
      title: 'What does your usual miss look like?', helper: 'Shown for a {hand} golfer. Pick the closest match.',
      options: [
        { id: 'o1', label: 'Slice', sub: 'Starts straight, curves hard {right}', short: 'Slice', icon: 'flight-slice.svg' },
        { id: 'o2', label: 'Hook', sub: 'Starts straight, curves hard {left}', short: 'Hook', icon: 'flight-hook.svg' },
        { id: 'o3', label: 'Thin or topped', sub: 'Low, skidding, no height', short: 'Thin', icon: 'flight-thin.svg' },
        { id: 'o4', label: 'Fat or chunked', sub: 'Ground first, ball comes up short', short: 'Fat', icon: 'flight-fat.svg' },
        { id: 'o5', label: 'Weak and high', sub: 'Balloons up, drops short', short: 'Weak & high', icon: 'flight-weak.svg' },
        { id: 'o6', label: 'No pattern', sub: 'It goes everywhere', short: 'No pattern', icon: 'flight-all.svg' }
      ]
    },
    {
      id: 'tried', type: 'multi', step: 5, topic: 'WHAT YOU\u2019VE TRIED', none: 'o1',
      title: 'What training aids or lessons have you tried?', helper: 'Select all that apply.',
      options: [
        { id: 'o1', label: 'Not yet' },
        { id: 'o2', label: 'Alignment sticks' },
        { id: 'o3', label: 'A weighted club or donut' },
        { id: 'o4', label: 'A training grip' },
        { id: 'o5', label: 'Lessons' },
        { id: 'o6', label: 'A swing app or video' },
        { id: 'o7', label: 'Another swing aid' }
      ]
    },
    {
      id: 'signs', type: 'multi', step: 6, topic: 'YOUR HABITS', none: 'o6',
      title: 'Which of these swing habits sound familiar?', helper: 'Select all that apply.',
      options: [
        { id: 'o1', label: 'My power seems to leak out before the ball' },
        { id: 'o2', label: 'I hit behind the ball' },
        { id: 'o3', label: 'I thin or top it' },
        { id: 'o4', label: 'My hands flip at the ball' },
        { id: 'o5', label: 'Great on the range, worse on the course' },
        { id: 'o6', label: 'None of these' }
      ]
    },
    { id: 'pause', type: 'insight', variant: 'casting' },
    {
      id: 'feel', type: 'single', step: 7, topic: 'ON THE COURSE',
      title: 'How do you feel standing over the ball on the first tee?', helper: 'Select one.',
      options: [
        { id: 'o1', label: 'Tense, hoping it goes straight' },
        { id: 'o2', label: 'Embarrassed if I top it' },
        { id: 'o3', label: 'Worried about the hole ahead' },
        { id: 'o4', label: 'Fine, until it goes wrong' },
        { id: 'o5', label: 'Confident' }
      ]
    },
    {
      id: 'spent', type: 'single', step: 8, topic: 'WHAT YOU\u2019VE SPENT',
      title: 'How much have you spent trying to fix your swing?', helper: 'Select one.',
      options: [
        { id: 'o1', label: 'Nothing yet' },
        { id: 'o2', label: 'Under $100' },
        { id: 'o3', label: '$100 to $500' },
        { id: 'o4', label: '$500 to $1,000' },
        { id: 'o5', label: 'More than $1,000' }
      ]
    },
    {
      id: 'frustr', type: 'single', step: 9, topic: 'WHAT BUGS YOU',
      title: 'What frustrates you most on the course?', helper: 'Select one.',
      options: [
        { id: 'o1', label: 'Losing distance', cost: 'Distance' },
        { id: 'o2', label: 'Lost balls', cost: 'Lost balls' },
        { id: 'o3', label: 'One bad hole wrecking the round', cost: 'Big numbers' },
        { id: 'o4', label: 'Watching others hit it past me', cost: 'Distance' },
        { id: 'o5', label: 'Not knowing what to fix', cost: 'Confidence' },
        { id: 'o6', label: 'Nothing really', cost: 'Strokes' }
      ]
    },
    {
      id: 'where', type: 'multi', step: 10, topic: 'YOUR SPACE', none: 'o6', visual: 'place',
      title: 'Where can you take swings?', helper: 'Select all that apply.',
      options: [
        { id: 'o1', label: 'Living room', icon: 'place-living.svg', fit: 'fits the living room you picked' },
        { id: 'o2', label: 'Garage', icon: 'place-garage.svg', fit: 'fits the garage you picked' },
        { id: 'o3', label: 'Backyard', inline: 'backyard', fit: 'fits the backyard you picked' },
        { id: 'o4', label: 'Driving range', icon: 'place-range.svg', fit: 'use it between buckets at the range' },
        { id: 'o5', label: 'Before a round', icon: 'place-before.svg', fit: 'five swings before your round' },
        { id: 'o6', label: 'Almost nowhere right now', inline: 'nowhere', fit: 'collapses to 15.3 inches so it goes anywhere' }
      ]
    },
    { id: 'pause2', type: 'insight', variant: 'home' },
    {
      id: 'score', type: 'score', step: 11, topic: 'YOUR SCORE',
      title: 'Enter your current average score and your target score:',
      helper: 'We use these scores to customize your personal swing release diagnostic.'
    },
    { id: 'loading', type: 'loading' },
    { id: 'email', type: 'email' },
    { id: 'results', type: 'results' }
  ];

  var BY_ID = {};
  SCREENS.forEach(function (s, i) { s.index = i; BY_ID[s.id] = s; });

  function option(qid, oid) {
    var s = BY_ID[qid];
    if (!s || !s.options) return null;
    for (var i = 0; i < s.options.length; i++) if (s.options[i].id === oid) return s.options[i];
    return null;
  }

  /* ---------- commerce config ---------- */

  var VARIANTS = Object.assign({ arcRight: '54635890540890', arcLeft: '54635890508122', line: '52876558008666', link: '52876452299098' }, CFG.variants || {});
  var PRICES = Object.assign({ arc: 4595, arcCompare: 6095 /* TEMP: matches hard-coded quiz was-price $60.95 */, line: 2495, lineCompare: null, link: 2995, linkCompare: null }, CFG.prices || {});

  var BUNDLES = (Array.isArray(CFG.bundles) && CFG.bundles.length ? CFG.bundles : [
    { id: 'arc', title: 'ARC ONE', sub: 'Release timing', items: ['arc'], thumbs: ['thumb1.png'] },
    { id: 'arc-line', title: 'ARC + LINE System', sub: 'Release Timing + Path Alignment', items: ['arc', 'line'], thumbs: ['thumb1.png', 'thumb2.png'], flag: 'MOST POPULAR FIX', recommended: true },
    { id: 'system', title: 'Swing System', sub: 'LINK + ARC + LINE', items: ['link', 'arc', 'line'], thumbs: ['thumb1.png', 'thumb2.png'] }
  ]).map(function (b) {
    var sum = 0, compare = 0;
    b.items.forEach(function (k) {
      sum += Number(PRICES[k]) || 0;
      compare += Number(PRICES[k + 'Compare']) || Number(PRICES[k]) || 0;
    });
    // Match live automatic bundle discounts: 2→$15, 3→$20, 4→$30
    var autoOff = ({ 2: 1500, 3: 2000, 4: 3000 })[b.items.length] || 0;
    var bp = CFG.bundlePrices || {}, bc = CFG.bundleCompare || {};
    return Object.assign({}, b, {
      price: bp[b.id] != null ? Number(bp[b.id]) : Math.max(0, sum - autoOff),
      compare: bc[b.id] != null ? Number(bc[b.id]) : compare
    });
  });

  function variantFor(key) {
    if (key === 'arc') return state.hand === 'left' ? VARIANTS.arcLeft : VARIANTS.arcRight;
    return VARIANTS[key];
  }

  function availableBundles() {
    return BUNDLES.filter(function (b) { return b.items.every(function (k) { return !!variantFor(k); }); });
  }

  function currentBundle() {
    var list = availableBundles();
    var found = list.filter(function (b) { return b.id === state.bundle; })[0];
    return found || list.filter(function (b) { return b.recommended; })[0] || list[0];
  }

  /* ---------- state ---------- */

  function freshState() {
    return { screen: 'start', history: [], hand: null, picks: {}, current: '', goal: '', email: '', bundle: null };
  }

  var state = freshState();
  try {
    var params = new URLSearchParams(window.location.search);
    var saved = params.get('gnq') === 'reset' ? null : JSON.parse(window.sessionStorage.getItem(STORE_KEY) || 'null');
    if (saved && BY_ID[saved.screen]) state = Object.assign(freshState(), saved);
    if (state.screen === 'loading') state.screen = 'email';
    if (state.screen !== 'start' && !state.hand) state = freshState();
  } catch (e) { /* storage unavailable */ }

  function save() {
    try { window.sessionStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* noop */ }
  }

  function picks(qid) { return state.picks[qid] || []; }

  function handWord() { return state.hand === 'left' ? 'left-handed' : 'right-handed'; }

  function fill(text) {
    var left = state.hand === 'left';
    return String(text)
      .replace('{hand}', handWord())
      .replace('{right}', left ? 'left' : 'right')
      .replace('{left}', left ? 'right' : 'left');
  }

  /* ---------- derived profile ---------- */

  function profile() {
    var signs = picks('signs').filter(function (x) { return x !== 'o6'; }).length;
    var casting = signs > 0;
    var areaOrder = ['impact', 'transition', 'top', 'grip', 'whole'];
    var areas = picks('areas');
    var area = null;
    for (var i = 0; i < areaOrder.length; i++) if (areas.indexOf(areaOrder[i]) !== -1) { area = areaOrder[i]; break; }
    var areaOpt = area ? option('areas', area) : null;
    var miss = picks('miss')[0];
    var missOpt = miss ? option('miss', miss) : null;
    var fr = option('frustr', picks('frustr')[0]);
    var cur = num(state.current), goal = num(state.goal);
    var calculatedCut = isFinite(cur) && isFinite(goal) ? Math.round(cur - goal) : 0;
    var fallbackCut = signs >= 2 ? 4 : 3;
    var cut = calculatedCut >= 2 ? calculatedCut : fallbackCut;
    var left = state.hand === 'left';
    var missLine = {
      o1: 'the miss goes ' + (left ? 'left' : 'right'),
      o2: 'the miss goes ' + (left ? 'right' : 'left'),
      o3: 'contact comes up thin',
      o4: 'the club hits the ground first',
      o5: 'the ball balloons and drops short',
      o6: 'the ball can go anywhere'
    }[miss] || 'distance leaks away';
    var place = picks('where').map(function (id) { return option('where', id); }).filter(Boolean)[0];

    return {
      signs: signs,
      casting: casting,
      type: casting ? 'Early release \u00b7 Caster' : 'Release timing \u00b7 Inconsistent',
      headline: casting ? 'You\u2019re an early releaser.' : 'Your release timing is costing you.',
      body: casting
        ? 'Your answers match the classic casting pattern: wrists unhinge early, speed peaks before the ball, and ' + missLine + '.'
        : 'While you ticked no obvious casting signs, maintaining consistent lag and release timing remains essential for solid contact and distance.',
      breaks: areaOpt ? areaOpt.short : 'Release',
      miss: missOpt ? missOpt.short : 'No pattern',
      cost: fr ? fr.cost : 'Distance',
      current: isFinite(cur) ? Math.round(cur) : '',
      goal: isFinite(goal) ? Math.round(goal) : '',
      cut: cut,
      distance: signs >= 3 ? '18\u201325 yards' : signs >= 1 ? '12\u201318 yards' : '8\u201312 yards',
      fit: place ? place.fit : 'fits any room in your home',
      badge: casting ? 'Built for early releasers' : 'Built for better release timing'
    };
  }

  function answersSummary() {
    var out = { hand: state.hand, current: state.current, goal: state.goal };
    SCREENS.forEach(function (s) {
      if (!s.options) return;
      var labels = picks(s.id).map(function (id) { var o = option(s.id, id); return o ? fill(o.label) : id; });
      if (labels.length) out[s.id] = labels;
    });
    return out;
  }

  /* ---------- shared pieces ---------- */

  function stepFor(s) {
    if (s.step) return s.step;
    for (var i = s.index - 1; i >= 0; i--) if (SCREENS[i].step) return SCREENS[i].step;
    return 0;
  }

  function header(o) {
    o = o || {};
    if (o.minimal) {
      return '<header class="gn-quiz__header gn-quiz__header--minimal"><div class="gn-quiz__header-row">' +
        img('logo.png', 80, 44, 'gn-quiz__logo', 'Golfer Now') + '</div></header>';
    }
    var pct = Math.max(0, Math.min(1, o.progress || 0)) * 100;
    var back = o.back
      ? '<button type="button" class="gn-quiz__back" data-action="back">' + img('chevron-left.svg', 18, 18) + '<span>Back</span></button>'
      : '<span class="gn-quiz__back" aria-hidden="true"></span>';
    return '<header class="gn-quiz__header"><div class="gn-quiz__header-row">' + back +
      img('logo.png', 84, 46, 'gn-quiz__logo', 'Golfer Now') +
      '<span class="gn-quiz__step">' + esc(o.label || '') + '</span></div>' +
      '<div class="gn-quiz__progress" role="progressbar" aria-label="Quiz progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(pct) + '">' +
      '<span class="gn-quiz__progress-fill" style="width:' + pct.toFixed(2) + '%"></span></div></header>';
  }

  function stepHeader(s) {
    var n = stepFor(s);
    return header({ back: true, label: 'Step ' + n + ' of ' + TOTAL_STEPS, progress: n / TOTAL_STEPS });
  }

  function footer() {
    var L = Object.assign({
      privacy: '/policies/privacy-policy',
      terms: '/policies/terms-of-service',
      refund: '/policies/refund-policy',
      shipping: '/policies/shipping-policy'
    }, CFG.links || {});
    return '<footer class="gn-quiz__footer">' +
      '<p class="gn-quiz__footer-trust">' + img('lock.svg', 12, 12) + '<span>Secure checkout \u00b7 30-day returns \u00b7 Ships worldwide</span></p>' +
      '<nav class="gn-quiz__footer-links" aria-label="Policies">' +
      '<a href="' + esc(L.privacy) + '">Privacy</a><a href="' + esc(L.terms) + '">Terms</a>' +
      '<a href="' + esc(L.refund) + '">Refunds</a><a href="' + esc(L.shipping) + '">Shipping</a></nav>' +
      '<p class="gn-quiz__footer-legal">\u00a9 ' + new Date().getFullYear() + ' Golfer Now \u00b7 Zinetic LLC</p></footer>';
  }

  function questionHead(s, helper) {
    return '<div class="gn-quiz__question">' +
      '<p class="gn-quiz__eyebrow">QUESTION ' + s.step + ' \u00b7 ' + esc(s.topic) + '</p>' +
      '<h1 class="gn-quiz__title" data-autofocus tabindex="-1">' + esc(s.title) + '</h1>' +
      (helper ? '<p class="gn-quiz__helper">' + esc(helper) + '</p>' : '') + '</div>';
  }

  function cta(o) {
    return '<div class="gn-quiz__cta"><div class="gn-quiz__cta-inner">' +
      '<button type="button" class="gn-quiz__btn gn-quiz__btn--primary" data-action="' + (o.action || 'next') + '"' + (o.disabled ? ' disabled' : '') + '>' +
      '<span>' + esc(o.label || 'Continue') + '</span>' + img('arrow-right.svg', 18, 18, 'gn-quiz__btn-icon') + '</button>' +
      (o.note != null ? '<p class="gn-quiz__cta-note" aria-live="polite">' + esc(o.note) + '</p>' : '') +
      '</div></div>';
  }

  function tick(text) {
    return '<li class="gn-quiz__tick">' + img('tick-circle.svg', 20, 20) + '<span>' + esc(text) + '</span></li>';
  }

  function optionCard(s, o, selected) {
    var multi = s.type === 'multi';
    var visual = '';
    if (o.icon) visual = '<span class="gn-quiz__option-visual">' + img(o.icon, 28, 28, s.visual === 'flight' && state.hand === 'left' ? 'gn-quiz__flip' : '') + '</span>';
    else if (o.inline) visual = '<span class="gn-quiz__option-visual">' + INLINE_ICONS[o.inline] + '</span>';
    return '<button type="button" class="gn-quiz__option' + (selected ? ' is-selected' : '') + (visual ? '' : ' gn-quiz__option--text') + '"' +
      ' role="' + (multi ? 'checkbox' : 'radio') + '" aria-checked="' + selected + '"' +
      ' data-action="pick" data-q="' + s.id + '" data-o="' + o.id + '" data-key="' + s.id + '-' + o.id + '">' +
      visual +
      '<span class="gn-quiz__option-text"><span class="gn-quiz__option-title">' + esc(fill(o.label)) + '</span>' +
      (o.sub ? '<span class="gn-quiz__option-sub">' + esc(fill(o.sub)) + '</span>' : '') + '</span>' +
      '<span class="gn-quiz__control gn-quiz__control--' + (multi ? 'checkbox' : 'radio') + '">' + img('check.svg', 16, 16) + '</span>' +
      '</button>';
  }

  function screenWrap(type, inner, extraClass) {
    return '<div class="gn-quiz__screen gn-quiz__screen--' + type + (extraClass ? ' ' + extraClass : '') + '">' + inner + '</div>';
  }

  /* ---------- renderers ---------- */

  var R = {};

  R.start = function () {
    var proof = '<span class="gn-quiz__stars" aria-label="Rated 4.8 out of 5">\u2605\u2605\u2605\u2605\u2605</span>';
    var title = 'Find the exact moment your swing leaks distance.';
    return screenWrap('start',
      header({ minimal: true }) +
      '<main class="gn-quiz__start">' +
        '<div class="gn-quiz__start-media">' +
          '<img src="' + esc(asset('hero.jpg')) + '" width="1400" height="1738" alt="A golfer holding the ARC ONE swing trainer" fetchpriority="high">' +
          '<div class="gn-quiz__start-media-overlay" aria-hidden="true"></div>' +
          '<p class="gn-quiz__pill gn-quiz__pill--media">60-SECOND SWING DIAGNOSTIC</p>' +
          '<h1 class="gn-quiz__start-title gn-quiz__start-title--media" data-autofocus tabindex="-1">' + esc(title) + '</h1>' +
          '<div class="gn-quiz__start-float" aria-hidden="true">' +
            '<p class="gn-quiz__start-float-label">YOU\u2019LL GET</p>' +
            '<p>\u2713  Release profile</p>' +
            '<p>\u2713  Strokes you can save</p>' +
            '<p>\u2713  14-day drill plan</p>' +
          '</div>' +
        '</div>' +
        '<div class="gn-quiz__start-content">' +
          '<p class="gn-quiz__pill gn-quiz__pill--desktop">60-SECOND SWING DIAGNOSTIC</p>' +
          '<h1 class="gn-quiz__start-title gn-quiz__start-title--desktop">' + esc(title) + '</h1>' +
          '<p class="gn-quiz__start-lead">Answer ' + TOTAL_STEPS + ' quick questions. Get your personal release profile and the 5-minute daily fix that matches it.</p>' +
          '<ul class="gn-quiz__ticks gn-quiz__start-benefits">' +
            tick('See where your release breaks down') +
            tick('Know what it costs you in strokes') +
            tick('Get a plan you can run in your living room') +
          '</ul>' +
          '<p class="gn-quiz__proof gn-quiz__proof--mobile">' + proof + '<span>4.8 Rating \u00b7 10,000+ Profiles Completed \u00b7 Takes 60s</span></p>' +
          '<div class="gn-quiz__hand">' +
            '<h2 class="gn-quiz__hand-title" id="gnq-hand">Which hand do you swing with?</h2>' +
            '<div class="gn-quiz__hand-buttons" role="group" aria-labelledby="gnq-hand">' +
              '<button type="button" class="gn-quiz__btn" data-action="hand" data-hand="right" data-key="hand-right">Right-handed</button>' +
              '<button type="button" class="gn-quiz__btn gn-quiz__btn--secondary" data-action="hand" data-hand="left" data-key="hand-left">Left-handed</button>' +
            '</div>' +
            '<p class="gn-quiz__hand-note gn-quiz__hand-note--mobile">Takes 60 seconds \u00b7 Instant On-Screen Diagnostic</p>' +
            '<p class="gn-quiz__proof gn-quiz__proof--desktop">' + proof + '<span>4.8 Rating \u00b7 10,000+ Profiles Completed \u00b7 Takes 60 seconds \u00b7 Instant On-Screen Diagnostic</span></p>' +
          '</div>' +
        '</div>' +
      '</main>' + footer());
  };

  function optionsScreen(s) {
    var sel = picks(s.id);
    var multi = s.type === 'multi';
    var note = multi ? (sel.length ? sel.length + ' selected' : 'Select all that apply') : 'Single answer \u00b7 moves on automatically';
    var cards = s.options.map(function (o) { return optionCard(s, o, sel.indexOf(o.id) !== -1); }).join('');
    return screenWrap('question',
      stepHeader(s) +
      '<main class="gn-quiz__body">' + questionHead(s, fill(s.helper)) +
        '<div class="gn-quiz__options' + (s.options.length > 6 ? ' gn-quiz__options--long' : '') + '" role="' + (multi ? 'group' : 'radiogroup') + '" aria-label="' + esc(s.title) + '">' + cards + '</div>' +
      '</main>' +
      cta({ disabled: !sel.length, note: note }));
  }
  R.single = optionsScreen;
  R.multi = optionsScreen;

  R.map = function (s) {
    var sel = picks(s.id);
    var left = state.hand === 'left';
    var leftMap = (CFG.assets || {})['swing-map-left.png'];
    var mapSrc = left && leftMap ? leftMap : asset('swing-map.png');
    var mirror = left && !leftMap;
    var pins = s.options.filter(function (o) { return o.n; }).map(function (o) {
      var on = sel.indexOf(o.id) !== -1 || sel.indexOf('whole') !== -1;
      var x = mirror ? (100 - o.x - 8.38) : o.x;
      return '<button type="button" class="gn-quiz__pin' + (on ? ' is-selected' : '') + '" style="left:' + x.toFixed(2) + '%;top:' + o.y.toFixed(2) + '%"' +
        ' data-action="pick" data-q="areas" data-o="' + o.id + '" data-key="pin-' + o.id + '" aria-pressed="' + on + '" aria-label="' + esc(o.label) + '">' + o.n + '</button>' +
        (on && sel.indexOf('whole') === -1 ? '<span class="gn-quiz__pin-tag" style="left:calc(' + x.toFixed(2) + '% + 37px);top:calc(' + o.y.toFixed(2) + '% + 2px)">' + esc(o.label) + '</span>' : '');
    }).join('');
    var chips = s.options.map(function (o) {
      var on = sel.indexOf(o.id) !== -1;
      return '<button type="button" class="gn-quiz__chip' + (on ? ' is-selected' : '') + '" aria-pressed="' + on + '"' +
        ' data-action="pick" data-q="areas" data-o="' + o.id + '" data-key="chip-' + o.id + '">' +
        (o.n ? '<span class="gn-quiz__chip-n">' + o.n + '</span>' : '') + esc(o.label) + '</button>';
    }).join('');
    return screenWrap('question',
      stepHeader(s) +
      '<main class="gn-quiz__body">' + questionHead(s, s.helper) +
        '<div class="gn-quiz__map-wrap">' +
          '<div class="gn-quiz__map">' +
            '<img src="' + esc(mapSrc) + '" width="442" height="674" alt="A ' + handWord() + ' golfer at the top of the backswing"' + (mirror ? ' class="gn-quiz__flip"' : '') + '>' +
            pins +
          '</div>' +
          '<div class="gn-quiz__chips" role="group" aria-label="Swing areas">' + chips + '</div>' +
        '</div>' +
      '</main>' +
      cta({ disabled: !sel.length, note: sel.length ? sel.length + ' selected' : 'Select all that apply' }));
  };

  R.insight = function (s) {
    var casting = s.variant === 'casting';
    var media, eyebrow, title, lead, block, ticks;
    if (casting) {
      media = '<img src="' + esc(asset('insight.png')) + '" width="443" height="674" alt="A golfer swinging the ARC ONE trainer" loading="lazy">';
      eyebrow = 'WHAT YOUR ANSWERS POINT TO';
      title = 'The distance killer: casting the club.';
      lead = 'Casting is when your wrists unhinge too early. Your clubhead speed peaks before the ball, so you swing hard and still come up short.';
      block = '<div class="gn-quiz__timeline">' +
        '<div class="gn-quiz__timeline-phases" aria-hidden="true"><span>TOP</span><span>DOWNSWING</span><span>IMPACT</span><span>FINISH</span></div>' +
        '<div class="gn-quiz__timeline-track" aria-hidden="true"><span class="gn-quiz__timeline-line"></span>' +
          img('early-click.svg', 16, 16, 'gn-quiz__timeline-dot gn-quiz__timeline-dot--early') +
          img('click-ball.svg', 16, 16, 'gn-quiz__timeline-dot gn-quiz__timeline-dot--ball') + '</div>' +
        '<div class="gn-quiz__timeline-legend">' +
          '<div class="gn-quiz__timeline-key"><p class="gn-quiz__timeline-key-title"><span class="gn-quiz__dot gn-quiz__dot--early"></span>Early click</p><p class="gn-quiz__timeline-key-text">You\u2019re casting. Speed is gone before the ball.</p></div>' +
          '<div class="gn-quiz__timeline-key"><p class="gn-quiz__timeline-key-title"><span class="gn-quiz__dot gn-quiz__dot--ball"></span>Click at the ball</p><p class="gn-quiz__timeline-key-text">Lag held. Speed lands where it counts.</p></div>' +
        '</div></div>';
      ticks = ['The click tells you when you release \u2014 by sound', 'No ball, net, app or batteries', 'Five minutes a day in your living room'];
    } else {
      media = '<img src="' + esc((CFG.assets || {})['insight-home.jpg'] || HOME_INSIGHT_FALLBACK) + '" alt="A golfer practising a slow swing in a garage" loading="lazy">';
      eyebrow = 'BUILT FOR HOME PRACTICE';
      title = 'Fix your swing release at home.';
      lead = 'Five to ten minutes a day dials in your timing.';
      block = '<div class="gn-quiz__note-card"><p class="gn-quiz__note-title">Built for effortless daily home practice:</p>' +
        '<ul class="gn-quiz__ticks">' + tick('Safe for indoor half swings in any room.') + tick('No batteries to charge or replace.') + tick('No app or subscription required ever.') + '</ul></div>';
      ticks = null;
    }
    return screenWrap('insight',
      stepHeader(s) +
      '<main class="gn-quiz__body gn-quiz__body--insight">' +
        '<div class="gn-quiz__insight-media">' + media + '</div>' +
        '<div class="gn-quiz__insight-copy">' +
          '<p class="gn-quiz__eyebrow">' + eyebrow + '</p>' +
          '<h1 class="gn-quiz__title" data-autofocus tabindex="-1">' + title + '</h1>' +
          '<p class="gn-quiz__lead">' + lead + '</p>' +
        '</div>' +
        block +
        (ticks ? '<ul class="gn-quiz__ticks">' + ticks.map(tick).join('') + '</ul>'
          : '<p class="gn-quiz__insight-proof">Collapses to 15.3 inches to fit in your golf bag, extending to 26.5 inches.</p>') +
      '</main>' +
      cta({}));
  };

  R.score = function (s) {
    function field(id, label, value) {
      return '<label class="gn-quiz__field" for="gnq-' + id + '">' +
        '<span class="gn-quiz__field-label">' + label + '</span>' +
        '<span class="gn-quiz__input-wrap">' +
          '<input class="gn-quiz__input" id="gnq-' + id + '" data-score="' + id + '" type="number" inputmode="decimal" step="any" placeholder="Score" value="' + esc(value) + '" autocomplete="off">' +
          '<span class="gn-quiz__input-unit">strokes</span>' +
        '</span></label>';
    }
    return screenWrap('question',
      stepHeader(s) +
      '<main class="gn-quiz__body">' + questionHead(s, null) +
        '<div class="gn-quiz__score">' +
          field('current', 'Your average 18-hole score', state.current) +
          field('goal', 'The score you want to shoot', state.goal) +
          '<p class="gn-quiz__error" data-score-error role="alert" hidden></p>' +
          '<p class="gn-quiz__helper">' + esc(s.helper) + '</p>' +
        '</div>' +
      '</main>' +
      cta({ disabled: !scoreState().ok }));
  };

  function scoreState() {
    var c = state.current, g = state.goal;
    var cFilled = String(c == null ? '' : c).trim() !== '';
    var gFilled = String(g == null ? '' : g).trim() !== '';
    var cOk = validScore(c), gOk = validScore(g);
    var error = '';
    if ((cFilled && !cOk) || (gFilled && !gOk)) error = 'Enter a number for each score.';
    return { ok: cOk && gOk, error: error };
  }

  function updateScoreUI() {
    var st = scoreState();
    var btn = root.querySelector('.gn-quiz__cta .gn-quiz__btn');
    var err = root.querySelector('[data-score-error]');
    if (btn) btn.disabled = !st.ok;
    if (err) { err.textContent = st.error; err.hidden = !st.error; }
  }

  R.loading = function () {
    var rows = ['Matching your miss to your release point', 'Estimating the yards you\u2019re losing', 'Picking the drill that fits your space', 'Writing your 14-day plan'];
    var c = 2 * Math.PI * 50;
    return screenWrap('loading',
      header({ back: false, label: 'Analysing', progress: 1 }) +
      '<main class="gn-quiz__body gn-quiz__body--loading" aria-busy="true">' +
        '<div class="gn-quiz__ring">' +
          '<svg width="112" height="112" viewBox="0 0 112 112" aria-hidden="true">' +
            '<circle cx="56" cy="56" r="50" class="gn-quiz__ring-track"/>' +
            '<circle cx="56" cy="56" r="50" class="gn-quiz__ring-bar" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + c.toFixed(2) + '" data-ring/>' +
          '</svg>' +
          '<span class="gn-quiz__ring-value" data-ring-value aria-live="polite">0%</span>' +
        '</div>' +
        '<h1 class="gn-quiz__loading-title" data-autofocus tabindex="-1">Building your swing release profile\u2026</h1>' +
        '<ul class="gn-quiz__checklist">' + rows.map(function (t, i) {
          return '<li class="gn-quiz__check-row" data-check="' + i + '">' +
            '<span class="gn-quiz__check-icon">' + img('tick-circle.svg', 20, 20) + '</span><span>' + esc(t) + '</span></li>';
        }).join('') + '</ul>' +
        '<figure class="gn-quiz__wait-review">' +
          '<p class="gn-quiz__stars" aria-label="5 stars">\u2605\u2605\u2605\u2605\u2605</p>' +
          '<blockquote>\u201cIt works, I\u2019m hitting my drives 20 to 30 yards further. The long par 4s are reachable again.\u201d</blockquote>' +
          '<figcaption>Dave Ridge \u00b7 \u2713 Verified buyer</figcaption>' +
        '</figure>' +
      '</main>');
  };

  R.email = function () {
    var p = profile();
    var L = Object.assign({ privacy: '/policies/privacy-policy' }, CFG.links || {});
    return screenWrap('email',
      header({ back: false, label: 'Profile ready', progress: 1 }) +
      '<main class="gn-quiz__body gn-quiz__body--email">' +
        '<div class="gn-quiz__preview" aria-hidden="true">' +
          '<p class="gn-quiz__eyebrow">YOUR RELEASE PROFILE</p>' +
          '<p class="gn-quiz__preview-type">' + esc(p.type) + '</p>' +
          '<dl class="gn-quiz__preview-rows">' +
            '<div><dt>Breaks down at</dt><dd>' + esc(p.breaks) + '</dd></div>' +
            '<div><dt>Usual miss</dt><dd>' + esc(p.miss) + '</dd></div>' +
            '<div><dt>Est. distance lost</dt><dd>' + esc(p.distance) + '</dd></div>' +
          '</dl>' +
          '<div class="gn-quiz__preview-blur"></div>' +
          '<span class="gn-quiz__preview-pill">\ud83d\udd12 Unlock your full profile</span>' +
        '</div>' +
        '<div class="gn-quiz__email-copy">' +
          '<h1 class="gn-quiz__email-title" data-autofocus tabindex="-1">Where should we send your 14-Day Drill Plan?</h1>' +
          '<p class="gn-quiz__lead">Your swing diagnostic is complete below. Enter your email to receive your printable daily practice routine and swing guide.</p>' +
        '</div>' +
        '<form class="gn-quiz__email-form" data-email-form novalidate>' +
          '<label class="gn-quiz__field" for="gnq-email"><span class="gn-quiz__field-label">Email address</span>' +
            '<input class="gn-quiz__input gn-quiz__input--email" id="gnq-email" type="email" name="email" inputmode="email" autocomplete="email" placeholder="you@example.com" value="' + esc(state.email) + '" required>' +
          '</label>' +
          '<p class="gn-quiz__error" data-email-error role="alert" hidden>Please enter a valid email address.</p>' +
          '<button type="submit" class="gn-quiz__btn gn-quiz__btn--primary"><span>Send My Free 14-Day Plan &amp; View Results</span>' + img('arrow-right.svg', 18, 18, 'gn-quiz__btn-icon') + '</button>' +
        '</form>' +
        '<button type="button" class="gn-quiz__skip" data-action="skip-email">Skip guide, view results on screen</button>' +
        '<p class="gn-quiz__fine">No spam. Unsubscribe anytime. See our <a href="' + esc(L.privacy) + '">Privacy Policy</a>.</p>' +
      '</main>');
  };

  function bundleRow(b, selected) {
    var thumbs = (b.thumbs || []).slice();
    if (b.id === 'system' && (CFG.assets || {})['thumb-link.png']) thumbs.unshift('thumb-link.png');
    var saveText = b.compare > b.price
      ? (b.items.length > 1 ? '<span class="gn-quiz__bundle-save">Save ' + money(b.compare - b.price) + '</span>' : '<s class="gn-quiz__bundle-was">' + money(b.compare) + '</s>')
      : '';
    return '<button type="button" class="gn-quiz__bundle' + (selected ? ' is-selected' : '') + '" role="radio" aria-checked="' + selected + '"' +
      ' data-action="bundle" data-bundle="' + esc(b.id) + '" data-key="bundle-' + esc(b.id) + '">' +
      img(selected ? 'radio-on.svg' : 'radio.svg', 20, 20, 'gn-quiz__bundle-radio') +
      '<span class="gn-quiz__bundle-thumbs">' + thumbs.map(function (t) { return '<span class="gn-quiz__bundle-thumb">' + img(t, 40, 40) + '</span>'; }).join('') + '</span>' +
      '<span class="gn-quiz__bundle-name"><span class="gn-quiz__bundle-title">' + esc(b.title) + '</span><span class="gn-quiz__bundle-sub">' + esc(b.sub) + '</span></span>' +
      '<span class="gn-quiz__bundle-price"><span class="gn-quiz__bundle-now">' + money(b.price) + '</span>' + saveText + '</span>' +
      (b.flag ? '<span class="gn-quiz__bundle-flag">' + esc(b.flag) + '</span>' : '') +
      '</button>';
  }

  function deliveryNote() {
    var evergreen = CFG.deliveryText || 'Order today for same-day dispatch \u00b7 Free US shipping on bundles';
    if (CFG.deliveryCutoff === false) {
      return '<p class="gn-quiz__delivery"><span aria-hidden="true">\ud83d\ude9a</span>' + esc(evergreen) + '</p>';
    }
    var now = new Date();
    var cutoff = CFG.deliveryCutoff ? new Date(CFG.deliveryCutoff + 'T23:59:59') : null;
    if (!cutoff || isNaN(cutoff) || now > cutoff) {
      return '<p class="gn-quiz__delivery"><span aria-hidden="true">\ud83d\ude9a</span>' + esc(evergreen) + '</p>';
    }
    var days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var text = CFG.deliveryText || 'Order by ' + days[cutoff.getDay()] + ' ' + cutoff.getDate() + ' ' + months[cutoff.getMonth()] + ' for Christmas delivery';
    return '<p class="gn-quiz__delivery"><span aria-hidden="true">\ud83d\ude9a</span>' + esc(text) + '</p>';
  }

  R.results = function () {
    var p = profile();
    var bundles = availableBundles();
    var b = currentBundle() || BUNDLES[0];
    var addLabel = 'Add to cart \u2014 ' + money(b.price);
    var hand = state.hand === 'left' ? 'LEFT-HANDED' : 'RIGHT-HANDED';
    var strokes = p.cut === 1 ? 'stroke' : 'strokes';
    var reviews = [
      { img: 'review-1.png', quote: '\u201cIt works, I\u2019m hitting my drives 20 to 30 yards further. My partner in my scramble league is very happy. The long par 4s are reachable again.\u201d', name: 'Dave Ridge', stars: 5 },
      { img: 'review-2.png', quote: '\u201cThe perfect size for indoor practice. It has completely transformed my swing tempo!\u201d', name: 'Marcus G', stars: 5 },
      { img: 'review-3.png', quote: '\u201cUsing the swing trainer is an easy way to evaluate your swing without going to the driving range.\u201d', name: 'J.K.', stars: 4 }
    ];
    var plan = [
      { days: 'Days 1\u20133', title: 'Find the click', text: '10 slow half swings. Learn where it clicks now.' },
      { days: 'Days 4\u201310', title: 'Move it later', text: 'Delay the click until it lands at the ball.' },
      { days: 'Days 11\u201314', title: 'Take it outside', text: '5 swings before your round, then hit the course.' }
    ];

    return screenWrap('results',
      header({ back: false, label: 'Your results', progress: 1 }) +
      '<main class="gn-quiz__results">' +
        '<div class="gn-quiz__results-main">' +
          '<section class="gn-quiz__card gn-quiz__profile" aria-labelledby="gnq-profile">' +
            '<p class="gn-quiz__eyebrow gn-quiz__eyebrow--light">YOUR SWING RELEASE PROFILE</p>' +
            '<h1 class="gn-quiz__profile-title" id="gnq-profile" data-autofocus tabindex="-1">' + esc(p.headline) + '</h1>' +
            '<p class="gn-quiz__profile-body">' + esc(p.body) + '</p>' +
            '<dl class="gn-quiz__stats">' +
              '<div class="gn-quiz__stat"><dt>BREAKS DOWN AT</dt><dd>' + esc(p.breaks) + '</dd></div>' +
              '<div class="gn-quiz__stat"><dt>USUAL MISS</dt><dd>' + esc(p.miss) + '</dd></div>' +
              '<div class="gn-quiz__stat"><dt>COSTING YOU</dt><dd>' + esc(p.cost) + '</dd></div>' +
              '<div class="gn-quiz__stat"><dt>YOUR GOAL</dt><dd>' + esc(p.current) + ' \u2192 ' + esc(p.goal) + '</dd></div>' +
            '</dl>' +
          '</section>' +

          '<section class="gn-quiz__card gn-quiz__chart" aria-labelledby="gnq-chart">' +
            '<p class="gn-quiz__eyebrow">YOUR 14-DAY PROJECTION</p>' +
            '<h2 class="gn-quiz__card-title" id="gnq-chart">Cut ' + p.cut + ' ' + strokes + ' by fixing one move.</h2>' +
            '<div class="gn-quiz__chart-media">' + img('chart.svg', 318, 150, '', 'Projected score dropping faster with ARC ONE feedback than without') + '</div>' +
            '<div class="gn-quiz__chart-axis"><span>Today \u00b7 ' + esc(p.current) + '</span><span>Day 7</span><span>Day 14 \u00b7 ' + esc(p.goal) + '</span></div>' +
            '<ul class="gn-quiz__legend">' +
              '<li><span class="gn-quiz__swatch gn-quiz__swatch--with"></span>With ARC ONE feedback</li>' +
              '<li><span class="gn-quiz__swatch gn-quiz__swatch--without"></span>Practising without feedback</li>' +
            '</ul>' +
            '<p class="gn-quiz__small">Illustrative projection based on your answers and a 5-minute daily routine. Results vary.</p>' +
          '</section>' +

          '<section class="gn-quiz__card gn-quiz__plan" aria-labelledby="gnq-plan">' +
            '<p class="gn-quiz__eyebrow" id="gnq-plan">YOUR 14-DAY PLAN</p>' +
            '<ol class="gn-quiz__plan-list">' + plan.map(function (r) {
              return '<li class="gn-quiz__plan-row"><span class="gn-quiz__plan-days">' + r.days + '</span>' +
                '<span class="gn-quiz__plan-text"><strong>' + r.title + '</strong><span>' + r.text + '</span></span></li>';
            }).join('') + '</ol>' +
            (state.email ? '<p class="gn-quiz__plan-note">Sent to your inbox with your profile.</p>' : '') +
          '</section>' +
        '</div>' +

        '<div class="gn-quiz__offer-col">' +
          '<section class="gn-quiz__card gn-quiz__offer" aria-labelledby="gnq-offer">' +
            '<p class="gn-quiz__eyebrow">YOUR MATCH \u00b7 ' + hand + '</p>' +
            '<div class="gn-quiz__offer-media">' +
              '<img src="' + esc(asset('product.jpg')) + '" alt="The ARC ONE swing trainer" loading="lazy">' +
              '<span class="gn-quiz__offer-badge">' + esc(p.badge) + '</span>' +
            '</div>' +
            '<h2 class="gn-quiz__offer-title" id="gnq-offer">ARC ONE Swing Trainer</h2>' +
            '<p class="gn-quiz__rating"><span class="gn-quiz__stars">\u2605\u2605\u2605\u2605\u2605</span><span>4.8 \u00b7 10,000+ golfers</span></p>' +
            '<ul class="gn-quiz__ticks gn-quiz__reasons">' +
              tick(p.casting ? 'It clicks before impact when you cast, so you hear the fix on every swing' : 'It clicks at your release point, so you hear your timing on every swing') +
              tick('Half swings indoors, no ball needed \u2014 ' + p.fit) +
              tick('Five minutes a day is all your 14-day plan asks for') +
            '</ul>' +
            '<div class="gn-quiz__anchor-box" style="background:#f4f7f5;border-left:3px solid #1D3D2A;padding:12px;margin:16px 0;border-radius:4px;font-size:13px;color:#222;line-height:1.45;">' +
              '<strong>Why golfers choose ARC ONE:</strong> A single 45-minute lesson costs $125+. A box of balls hit out of bounds costs $55. ARC ONE gives you instant sound feedback on thousands of living room swings for less than one lesson.' +
            '</div>' +
            '<div class="gn-quiz__setup-label"><span>CHOOSE YOUR SETUP</span><span>' + esc(CFG.bundleNote || 'Bundles ship free') + '</span></div>' +
            '<p class="gn-quiz__bundle-explainer" style="font-size:13px;color:#555;margin:8px 0 16px;line-height:1.4;">' +
              '<strong>Why combine ARC + LINE?</strong> ARC ONE fixes your wrist release point by sound. LINE trains your clubface to stay square at impact so added distance flies straight.' +
            '</p>' +
            '<div class="gn-quiz__bundles" role="radiogroup" aria-label="Choose your setup">' +
              bundles.map(function (x) { return bundleRow(x, x.id === b.id); }).join('') +
            '</div>' +
            '<button type="button" class="gn-quiz__btn gn-quiz__btn--primary gn-quiz__atc" data-action="add" data-atc-main><span data-atc-label>' + esc(addLabel) + '</span>' + img('arrow-right.svg', 18, 18, 'gn-quiz__btn-icon') + '</button>' +
            '<p class="gn-quiz__error" data-atc-error role="alert" hidden></p>' +
            deliveryNote() +
            '<p class="gn-quiz__trust"><span>30-day risk-free returns</span><span>Secure checkout</span><span>Ships worldwide</span></p>' +
          '</section>' +
        '</div>' +

        '<section class="gn-quiz__reviews" aria-labelledby="gnq-reviews" data-reviews>' +
          '<p class="gn-quiz__eyebrow">GOLFERS WHO FIXED THEIR RELEASE</p>' +
          '<h2 class="gn-quiz__section-title" id="gnq-reviews">They heard the click. Then the ball went further.</h2>' +
          '<div class="gn-quiz__review-track">' + reviews.map(function (r) {
            var stars = Math.max(1, Math.min(5, Number(r.stars) || 5));
            var starStr = '';
            for (var s = 0; s < 5; s++) starStr += s < stars ? '\u2605' : '\u2606';
            return '<article class="gn-quiz__review">' +
              '<div class="gn-quiz__review-media"><img src="' + esc(asset(r.img)) + '" alt="" loading="lazy"></div>' +
              '<div class="gn-quiz__review-body">' +
                '<p class="gn-quiz__review-stars" aria-label="' + stars + ' stars">' + starStr + '</p>' +
                '<p class="gn-quiz__review-quote">' + esc(r.quote) + '</p>' +
                '<p class="gn-quiz__review-name">' + esc(r.name) + '</p>' +
                '<p class="gn-quiz__review-verified">\u2713 Verified buyer</p>' +
              '</div></article>';
          }).join('') + '</div>' +
        '</section>' +

        '<section class="gn-quiz__guarantee" aria-labelledby="gnq-guarantee">' +
          '<img class="gn-quiz__guarantee-bg" src="' + esc(asset('guarantee.png')) + '" alt="" loading="lazy">' +
          '<div class="gn-quiz__guarantee-inner">' +
            '<p class="gn-quiz__eyebrow gn-quiz__eyebrow--light">30 DAYS, RISK-FREE</p>' +
            '<h2 class="gn-quiz__guarantee-title" id="gnq-guarantee">Hear your first clean release this week.</h2>' +
            '<p class="gn-quiz__guarantee-text">Try ARC ONE for 30 days. If your swing doesn\u2019t feel more consistent, send it back for a full refund.</p>' +
            '<button type="button" class="gn-quiz__btn gn-quiz__btn--secondary" data-action="add"><span data-atc-guarantee>Add ' + esc(b.title) + ' \u2014 ' + money(b.price) + '</span>' + img('arrow-right-green.svg', 18, 18, 'gn-quiz__btn-icon') + '</button>' +
            '<button type="button" class="gn-quiz__retake" data-action="retake">Retake the quiz</button>' +
          '</div>' +
        '</section>' +
      '</main>' +
      footer() +
      '<div class="gn-quiz__sticky-atc" data-sticky-atc hidden>' +
        '<div class="gn-quiz__sticky-atc-text"><strong data-sticky-title>' + esc(b.title) + '</strong><span data-sticky-price>' + money(b.price) + (b.items.length > 1 ? ' \u00b7 Free shipping' : '') + '</span></div>' +
        '<button type="button" class="gn-quiz__btn gn-quiz__btn--primary" data-action="add"><span>Add to cart</span>' + img('arrow-right.svg', 18, 18, 'gn-quiz__btn-icon') + '</button>' +
      '</div>');
  };

  /* ---------- after-render hooks ---------- */

  var loadingTimer = null, loadingRaf = null, stickyObserver = null;

  function stopTimers() {
    if (loadingTimer) clearTimeout(loadingTimer);
    if (loadingRaf) cancelAnimationFrame(loadingRaf);
    if (stickyObserver) stickyObserver.disconnect();
    loadingTimer = loadingRaf = stickyObserver = null;
  }

  var AFTER = {
    score: updateScoreUI,
    loading: function () {
      var ring = root.querySelector('[data-ring]');
      var value = root.querySelector('[data-ring-value]');
      var rows = root.querySelectorAll('[data-check]');
      var c = 2 * Math.PI * 50;
      var start = null;
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      function frame(t) {
        if (start == null) start = t;
        var k = Math.min(1, (t - start) / LOADING_MS);
        var eased = reduce ? k : 1 - Math.pow(1 - k, 2);
        if (ring) ring.setAttribute('stroke-dashoffset', (c * (1 - eased)).toFixed(2));
        if (value) value.textContent = Math.round(eased * 100) + '%';
        for (var i = 0; i < rows.length; i++) {
          var at = (i + 1) / (rows.length + 0.4);
          rows[i].classList.toggle('is-done', eased >= at);
          rows[i].classList.toggle('is-active', eased < at && eased >= i / (rows.length + 0.4));
        }
        if (k < 1) loadingRaf = requestAnimationFrame(frame);
      }
      loadingRaf = requestAnimationFrame(frame);
      loadingTimer = setTimeout(function () { if (state.screen === 'loading') go('email', { replace: true }); }, LOADING_MS + 250);
    },
    results: function () {
      var main = root.querySelector('[data-atc-main]');
      var bar = root.querySelector('[data-sticky-atc]');
      var reviews = root.querySelector('[data-reviews]');
      if (!main || !bar || !('IntersectionObserver' in window)) return;
      var mainPast = false;
      var reviewsInView = false;
      function desktop() {
        return window.matchMedia && window.matchMedia('(min-width: 1100px)').matches;
      }
      function syncSticky() {
        var show = !desktop() && mainPast && !reviewsInView;
        bar.hidden = !show;
        root.classList.toggle('gn-quiz--sticky-atc', show);
      }
      var triggerEl = root.querySelector('.gn-quiz__profile') || main;
      stickyObserver = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          var e = entries[i];
          if (e.target === triggerEl) {
            mainPast = !e.isIntersecting && e.boundingClientRect.top < 0;
          } else if (e.target === reviews) {
            reviewsInView = e.isIntersecting || e.boundingClientRect.top < window.innerHeight;
          }
        }
        syncSticky();
      }, { rootMargin: '0px 0px -10% 0px' });
      stickyObserver.observe(triggerEl);
      if (reviews) stickyObserver.observe(reviews);
      if (desktop()) {
        bar.hidden = true;
        root.classList.remove('gn-quiz--sticky-atc');
      }
    }
  };

  /* ---------- navigation ---------- */

  var advanceTimer = null;

  function render(isNew) {
    var s = BY_ID[state.screen] || SCREENS[0];
    var active = document.activeElement;
    var focusKey = !isNew && active && root.contains(active) ? active.getAttribute('data-key') : null;
    if (isNew) stopTimers();
    root.innerHTML = R[s.type](s);
    root.setAttribute('data-screen', s.id);
    root.className = root.className.replace(/\bgn-quiz--screen-\S+/g, '').trim() + ' gn-quiz--screen-' + s.type;
    if (isNew) {
      if (root.firstElementChild) root.firstElementChild.classList.add('is-new');
      var top = root.getBoundingClientRect().top + window.pageYOffset;
      if (window.pageYOffset > top) window.scrollTo(0, Math.max(0, top));
      var t = root.querySelector('[data-autofocus]');
      if (t && s.type !== 'start') try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); }
      if (AFTER[s.type]) AFTER[s.type](s);
    } else if (focusKey) {
      var el = root.querySelector('[data-key="' + focusKey + '"]');
      if (el) try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    }
  }

  function go(id, opts) {
    opts = opts || {};
    clearTimeout(advanceTimer);
    if (!opts.replace && state.screen !== id) state.history.push(state.screen);
    state.screen = id;
    save();
    render(true);
    var s = BY_ID[id];
    track('screen', { screen: id, step: s.step || null });
  }

  function next() {
    var s = BY_ID[state.screen];
    var nextScreen = SCREENS[s.index + 1];
    if (nextScreen) go(nextScreen.id);
  }

  function back() {
    clearTimeout(advanceTimer);
    var prev = state.history.pop();
    while (prev === 'loading') prev = state.history.pop();
    state.screen = prev || 'start';
    save();
    render(true);
  }

  function pick(qid, oid) {
    var s = BY_ID[qid];
    if (!s) return;
    if (s.type === 'single') {
      state.picks[qid] = [oid];
      save();
      render(false);
      clearTimeout(advanceTimer);
      advanceTimer = setTimeout(function () { if (state.screen === qid) next(); }, 320);
      return;
    }
    state.picks[qid] = toggle(picks(qid), oid, s.none);
    save();
    render(false);
  }

  /* ---------- cart ---------- */

  var busy = false;

  function cartBase() {
    return (CFG.cartUrl || (window.routes && window.routes.cart_url) || '/cart').replace(/\/$/, '');
  }

  function cartUrl() {
    return cartBase();
  }

  function checkoutUrl() {
    if (CFG.checkoutUrl) return CFG.checkoutUrl;
    var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
    return root.replace(/\/?$/, '/') + 'checkout';
  }

  function goPaysightCheckout(btn) {
    if (window.PS && typeof window.PS.startCheckout === 'function') {
      window.PS.startCheckout(btn || null);
      return Promise.resolve();
    }
    return fetch(cartBase() + '.js', { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (cart) {
        if (cart && cart.token) {
          window.location.href = 'https://checkout.golfernow.com/checkout?token=' + encodeURIComponent(cart.token);
          return;
        }
        window.location.href = checkoutUrl();
      });
  }

  function clearCartForCheckout() {
    var clearUrl = ((window.routes && window.routes.cart_clear_url) || '/cart/clear').replace(/\.js$/, '') + '.js';
    var updateUrl = ((window.routes && window.routes.cart_update_url) || '/cart/update').replace(/\.js$/, '') + '.js';
    return fetch(cartBase() + '.js', { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (existing) {
        var hasItems = existing && Number(existing.item_count) > 0;
        var hasCodes = existing && Array.isArray(existing.discount_codes) && existing.discount_codes.length > 0;
        var clearStep = hasItems
          ? fetch(clearUrl, {
              method: 'POST',
              headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
            }).then(function (r) { return r.json(); }).then(function (cleared) {
              if (!cleared || (cleared.item_count != null && Number(cleared.item_count) > 0)) {
                throw new Error('Could not clear cart.');
              }
            })
          : Promise.resolve();
        return clearStep.then(function () {
          if (!hasCodes) return;
          return fetch(updateUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            body: JSON.stringify({ discount: '' })
          });
        });
      });
  }

  function addToCart(btn) {
    if (busy) return;
    var b = currentBundle();
    if (!b) {
      window.location.href = CFG.productUrl || '/products/pro-swing-click-trainer';
      return;
    }
    var items = b.items.map(function (k) {
      return { id: Number(variantFor(k)), quantity: 1, properties: { _gn_source: 'swing-quiz', _gn_bundle: b.title } };
    });
    var err = root.querySelector('[data-atc-error]');
    var addBase = ((window.routes && window.routes.cart_add_url) || '/cart/add').replace(/\.js$/, '');
    var buttons = root.querySelectorAll('[data-action="add"]');

    busy = true;
    Array.prototype.forEach.call(buttons, function (x) { x.disabled = true; x.classList.add('is-busy'); });
    if (err) err.hidden = true;
    track('add_to_cart', { bundle: b.id, hand: state.hand, value: b.price / 100 });

    clearCartForCheckout()
      .then(function () {
        return fetch(addBase + '.js', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
          body: JSON.stringify({ items: items })
        });
      })
      .then(function (res) { return res.json().then(function (json) { return { ok: res.ok, json: json }; }); })
      .then(function (r) {
        if (!r.ok || r.json.status) throw new Error(r.json.description || r.json.message || 'Could not add to cart.');
        // Automatic bundle discounts apply in cart/checkout — never layer a code on top.
        return goPaysightCheckout(btn || buttons[0] || null);
      })
      .catch(function (e) {
        busy = false;
        Array.prototype.forEach.call(buttons, function (x) { x.disabled = false; x.classList.remove('is-busy'); });
        if (err) { err.textContent = (e && e.message) || 'Could not add to cart.'; err.hidden = false; }
      });
  }

  function selectBundle(id) {
    state.bundle = id;
    save();
    var b = currentBundle();
    Array.prototype.forEach.call(root.querySelectorAll('.gn-quiz__bundle'), function (el) {
      var on = el.getAttribute('data-bundle') === b.id;
      el.classList.toggle('is-selected', on);
      el.setAttribute('aria-checked', on);
      var radio = el.querySelector('.gn-quiz__bundle-radio');
      if (radio) radio.src = asset(on ? 'radio-on.svg' : 'radio.svg');
    });
    var set = function (sel, text) { var n = root.querySelector(sel); if (n) n.textContent = text; };
    set('[data-atc-label]', 'Add to cart \u2014 ' + money(b.price));
    set('[data-atc-guarantee]', 'Add ' + b.title + ' \u2014 ' + money(b.price));
    set('[data-sticky-title]', b.title);
    set('[data-sticky-price]', money(b.price) + (b.items.length > 1 ? ' \u00b7 Free shipping' : ''));
    track('bundle', { bundle: b.id });
  }

  /* ---------- email ---------- */

  function klaviyoProperties(summary) {
    var props = {
      swing_quiz: 'true',
      swing_quiz_source: 'arc-one-pro-swing-quiz',
      swing_quiz_profile: summary.profile || '',
      swing_quiz_hand: summary.hand || '',
      swing_quiz_current: summary.current != null ? String(summary.current) : '',
      swing_quiz_goal: summary.goal || ''
    };
    Object.keys(summary).forEach(function (key) {
      if (key === 'hand' || key === 'current' || key === 'goal' || key === 'profile') return;
      var val = summary[key];
      if (Array.isArray(val)) props['swing_quiz_' + key] = val.join(', ');
      else if (val != null && val !== '') props['swing_quiz_' + key] = String(val);
    });
    return props;
  }

  function subscribeKlaviyo(email, summary) {
    var company = CFG.klaviyo && CFG.klaviyo.company;
    var list = CFG.klaviyo && CFG.klaviyo.list;
    if (!company || !list || typeof window.fetch !== 'function') return;
    var url = 'https://a.klaviyo.com/client/subscriptions/?company_id=' + encodeURIComponent(company);
    var body = {
      data: {
        type: 'subscription',
        attributes: {
          custom_source: (CFG.klaviyo && CFG.klaviyo.source) || 'ARC ONE Swing Quiz',
          profile: {
            data: {
              type: 'profile',
              attributes: {
                email: email,
                properties: klaviyoProperties(summary)
              }
            }
          }
        },
        relationships: {
          list: { data: { type: 'list', id: list } }
        }
      }
    };
    var asked = {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        revision: '2024-10-15',
        accept: 'application/vnd.api+json'
      },
      body: JSON.stringify(body)
    };
    window.fetch(url, Object.assign({ keepalive: true }, asked))
      .catch(function () { return window.fetch(url, asked); })
      .catch(function () { /* never block results */ });
  }

  function submitEmail(email) {
    state.email = email;
    save();
    var answers = answersSummary();
    var payload = { email: email, answers: answers, profile: profile().type, source: 'swing-quiz' };
    if (CFG.emailEndpoint) {
      fetch(CFG.emailEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true
      }).catch(function () { /* never block results */ });
    }
    subscribeKlaviyo(email, Object.assign({ profile: payload.profile }, answers));
    try {
      if (window.klaviyo && typeof window.klaviyo.identify === 'function') {
        window.klaviyo.identify(Object.assign({ email: email }, klaviyoProperties(Object.assign({ profile: payload.profile }, answers))));
      } else if (Array.isArray(window._learnq)) {
        window._learnq.push(['identify', { $email: email }]);
      }
    } catch (e) { /* noop */ }
    try { root.dispatchEvent(new CustomEvent('gn-quiz:lead', { bubbles: true, detail: payload })); } catch (e) { /* noop */ }
    track('email_submitted', {});
    go('results', { replace: true });
  }

  /* ---------- events ---------- */

  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-action]');
    if (!t || !root.contains(t) || t.disabled) return;
    var a = t.getAttribute('data-action');
    if (a === 'back') back();
    else if (a === 'hand') {
      state.hand = t.getAttribute('data-hand');
      track('hand', { hand: state.hand });
      next();
    } else if (a === 'pick') pick(t.getAttribute('data-q'), t.getAttribute('data-o'));
    else if (a === 'next') {
      var s = BY_ID[state.screen];
      if (s.type === 'score' && !scoreState().ok) return;
      next();
    } else if (a === 'skip-email') {
      track('email_skipped', {});
      go('results', { replace: true });
    } else if (a === 'bundle') selectBundle(t.getAttribute('data-bundle'));
    else if (a === 'add') addToCart(t);
    else if (a === 'retake') {
      state = freshState();
      save();
      track('retake', {});
      render(true);
    }
  });

  root.addEventListener('input', function (e) {
    var key = e.target.getAttribute('data-score');
    if (!key) return;
    state[key] = e.target.value.replace(/[^\d]/g, '').slice(0, 3);
    if (e.target.value !== state[key]) e.target.value = state[key];
    save();
    updateScoreUI();
  });

  root.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.getAttribute('data-score') && scoreState().ok) {
      e.preventDefault();
      next();
    }
  });

  root.addEventListener('submit', function (e) {
    var form = e.target.closest('[data-email-form]');
    if (!form) return;
    e.preventDefault();
    var input = form.querySelector('input[type="email"]');
    var error = root.querySelector('[data-email-error]');
    var value = input ? input.value.trim() : '';
    if (!validEmail(value)) {
      if (error) error.hidden = false;
      if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); }
      return;
    }
    submitEmail(value);
  });

  window.addEventListener('pageshow', function (e) {
    if (e.persisted && state.screen === 'loading') go('email', { replace: true });
  });

  /* ---------- preload + mount ---------- */

  function preload(files) {
    files.forEach(function (f) { var i = new Image(); i.src = asset(f); });
  }

  render(true);
  track('screen', { screen: state.screen });
  var idle = window.requestIdleCallback || function (fn) { return setTimeout(fn, 600); };
  idle(function () {
    preload(['swing-map.png', 'insight.png', 'check.svg', 'arrow-right.svg', 'chevron-left.svg',
      'goal-distance.svg', 'goal-solid.svg', 'goal-straighter.svg', 'goal-scores.svg', 'goal-consistency.svg', 'goal-beat.svg',
      'flight-slice.svg', 'flight-hook.svg', 'flight-thin.svg', 'flight-fat.svg', 'flight-weak.svg', 'flight-all.svg']);
  });
})();
