/* رَجْع — screens, HUD and storage */
var UI = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var el = {
    home: $('home'), howto: $('howto'), pause: $('pause'), over: $('over'),
    hud: $('hud'), scoreVal: $('scoreVal'), waveVal: $('waveVal'), hearts: $('hearts'),
    bestLine: $('bestLine'), rankLine: $('rankLine'), buildTag: $('buildTag'),
    overTitle: $('overTitle'), overScore: $('overScore'), overSub: $('overSub'), overWave: $('overWave'),
    endlessBtn: $('endlessBtn'),
    againBtn: $('againBtn'), again2Btn: $('again2Btn'), shareBtn: $('shareBtn'), homeBtn: $('homeBtn'),
    toast: $('toast'), muteBtn: $('muteBtn'), pauseBtn: $('pauseBtn'),
    banner: $('banner'), bannerWave: $('bannerWave'), bannerSub: $('bannerSub'),
    progFill: $('progFill'), bossBar: $('bossBar'), bossFill: $('bossFill'),
    startBtn: $('startBtn'), howBtn: $('howBtn'), howClose: $('howClose'),
    resumeBtn: $('resumeBtn'), restartBtn: $('restartBtn'), quitBtn: $('quitBtn')
  };

  var toastT = null;
  var progT = null;
  var lastScore = 0;
  var endlessUnlocked = false;

  function store(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function rankFor(s) {
    if (s >= 3000) return 'أسطورة';
    if (s >= 1500) return 'وحش';
    if (s >= 700) return 'محترف';
    if (s >= 250) return 'شاطر';
    return 'مبتدئ';
  }

  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.toast.classList.add('hidden'); }, ms || 1800);
  }

  function hearts(hp, max) {
    if (!el.hearts.children.length) {
      var html = '';
      for (var i = 0; i < max; i++) {
        html += '<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.7-9.4-9A5.3 5.3 0 0 1 12 6.1 5.3 5.3 0 0 1 21.4 12c-1.9 4.3-9.4 9-9.4 9z"/></svg></span>';
      }
      el.hearts.innerHTML = html;
    }
    for (var j = 0; j < el.hearts.children.length; j++) {
      el.hearts.children[j].classList.toggle('off', j >= hp);
    }
  }

  function score(v) {
    lastScore = v;
    el.scoreVal.textContent = v;
  }

  var bannerT = null;
  function showBanner(main, sub) {
    el.bannerWave.textContent = main;
    el.bannerSub.textContent = sub || '';
    el.banner.classList.remove('show');
    void el.banner.offsetWidth;
    el.banner.classList.add('show');
    clearTimeout(bannerT);
    bannerT = setTimeout(function () { el.banner.classList.remove('show'); }, 1600);
  }

  function waveBanner(n) {
    el.waveVal.textContent = 'الموجة ' + n;
    if (n === 6) showBanner('الوحش الكبير', 'آخر موجة');
    else if (n === 1) showBanner('الموجة 1', 'امسك صوابعك في أي حتة');
    else showBanner('الموجة ' + n, '');
  }

  function progress() {
    if (!R || !R.G) return;
    var total = R.G.queue.length + R.enemies;
    var left = total;
    var max = R.G.waveSize || total || 1;
    var pct = Math.max(0, Math.min(1, left / max));
    el.progFill.style.transform = 'scaleX(' + pct.toFixed(3) + ')';
    var boss = R.bossInfo ? R.bossInfo() : null;
    if (boss) {
      el.bossBar.classList.remove('hidden');
      el.bossFill.style.transform = 'scaleX(' + Math.max(0, boss.hp / boss.max).toFixed(3) + ')';
    } else {
      el.bossBar.classList.add('hidden');
    }
  }

  function bestLine() {
    var best = parseInt(store('raj_best', '0'), 10) || 0;
    el.bestLine.textContent = 'أحسن نتيجة: ' + best;
    el.rankLine.textContent = 'رتبتك: ' + rankFor(best);
    var un = store('raj_endless', '') === '1';
    el.endlessBtn.classList.toggle('hidden', !un);
  }

  function showHome() {
    if (progT) { clearInterval(progT); progT = null; }
    el.home.classList.remove('hidden');
    el.over.classList.add('hidden');
    el.pause.classList.add('hidden');
    el.hud.classList.add('hidden');
    bestLine();
  }

  function hideAll() {
    el.home.classList.add('hidden');
    el.over.classList.add('hidden');
    el.pause.classList.add('hidden');
    el.howto.classList.add('hidden');
  }

  function onStart() {
    hideAll();
    el.hud.classList.remove('hidden');
    score(0);
    el.waveVal.textContent = 'الموجة 1';
    el.muteBtn.classList.toggle('muted', Sfx.isMuted());
    if (!store('raj_seen', '')) save('raj_seen', '1');
    progress();
    if (progT) clearInterval(progT);
    progT = setInterval(progress, 180);
  }

  function endScreen(win) {
    el.hud.classList.add('hidden');
    el.over.classList.remove('hidden');
    var s = R.G.score, best = R.G.best;
    el.overScore.textContent = s;
    el.overSub.textContent = R.G.newBest ? 'رقم قياسي جديد' : ('أحسن نتيجة: ' + best);
    el.overWave.textContent = win ? 'خلّصت الست موجات' : ('وصلت للموجة ' + R.G.wave);
    if (win) {
      el.overTitle.textContent = 'خلّصتها';
      el.againBtn.textContent = 'وضع اللا نهاية';
      el.againBtn.dataset.mode = 'endless';
      el.again2Btn.classList.remove('hidden');
      el.again2Btn.textContent = 'العب من الأول';
      endlessUnlocked = true;
    } else {
      el.overTitle.textContent = 'خلصت';
      el.againBtn.textContent = 'العب تاني';
      el.againBtn.dataset.mode = 'normal';
      el.again2Btn.classList.add('hidden');
    }
  }

  function gameOver(g) { if (progT) { clearInterval(progT); progT = null; } endScreen(false); }
  function victory(g) { if (progT) { clearInterval(progT); progT = null; } endScreen(true); }

  var GAME_URL = (location.protocol === 'http:' || location.protocol === 'https:')
    ? (location.origin + location.pathname)
    : 'https://new-era-games.github.io/raj/';

  function shareText() {
    var s = lastScore;
    return 'عملت ' + s + ' نقطة في رَجْع، ورتبتي ' + rankFor(s) + '. جرّب تكسرها: ' + GAME_URL;
  }

  function copyShare() {
    var txt = shareText();
    var done = function () { toast('اتنسخت. ابعتلك براحتك', 1800); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('مقدرتش أنسخ', 1800); }
      document.body.removeChild(ta);
    }
  }

  function bind() {
    el.startBtn.addEventListener('click', function () {
      Sfx.unlock(); Sfx.ui();
      el.home.classList.add('hidden');
      R.start(false);
    });

    el.howBtn.addEventListener('click', function () { Sfx.ui(); el.howto.classList.remove('hidden'); });
    el.howClose.addEventListener('click', function () { Sfx.ui(); el.howto.classList.add('hidden'); });

    el.pauseBtn.addEventListener('click', function () {
      Sfx.ui();
      R.pause();
      el.pause.classList.remove('hidden');
    });
    el.resumeBtn.addEventListener('click', function () { Sfx.ui(); el.pause.classList.add('hidden'); R.resume(); });
    el.restartBtn.addEventListener('click', function () { Sfx.ui(); el.pause.classList.add('hidden'); R.start(false); });
    el.quitBtn.addEventListener('click', function () { Sfx.ui(); R.home(); showHome(); });

    el.againBtn.addEventListener('click', function () {
      Sfx.ui();
      var mode = el.againBtn.dataset.mode;
      R.start(mode === 'endless');
    });
    el.again2Btn.addEventListener('click', function () { Sfx.ui(); R.start(false); });
    el.endlessBtn.addEventListener('click', function () {
      Sfx.ui();
      el.home.classList.add('hidden');
      R.start(true);
    });
    el.shareBtn.addEventListener('click', function () { Sfx.ui(); copyShare(); });
    el.homeBtn.addEventListener('click', function () { Sfx.ui(); R.home(); showHome(); });

    el.muteBtn.addEventListener('click', function () {
      var m = !Sfx.isMuted();
      Sfx.setMuted(m);
      el.muteBtn.classList.toggle('muted', m);
      if (!m) Sfx.ui();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && R.G.state === 'play') {
        R.pause();
        el.pause.classList.remove('hidden');
      }
    });

    window.addEventListener('keydown', function (e) {
      if (e.code === 'Escape' && R.G.state === 'play') { R.pause(); el.pause.classList.remove('hidden'); }
    });
  }

  function boot() {
    bind();
    if (location.protocol === 'file:' && $('getAppBtn')) $('getAppBtn').style.display = 'none';
    el.buildTag.textContent = 'نسخة ' + R.build;
    el.muteBtn.classList.toggle('muted', Sfx.isMuted());
    showHome();
    R.init();
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').then(function (reg) {
          reg.update && reg.update();
        }).catch(function () {});
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  return {
    hearts: hearts, score: score, waveBanner: waveBanner, onStart: onStart,
    gameOver: gameOver, victory: victory, toast: toast, rankFor: rankFor, showHome: showHome
  };
})();
