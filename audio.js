/* رَجْع — sound effects only. No music anywhere, by design. */
var Sfx = (function () {
  var ctx = null, master = null, noise = null;
  var muted = (localStorage.getItem('raj_muted') === '1');
  var chargeOsc = null, chargeGain = null, chargeFilter = null, chargeSrc = null;

  function ac() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      master.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 0.4);
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noise.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(type, f0, f1, dur, vol, delay) {
    var c = ac(); if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function burst(dur, vol, f, q) {
    var c = ac(); if (!c) return;
    var t0 = c.currentTime;
    var s = c.createBufferSource(); s.buffer = noise;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f || 1200; bp.Q.value = q || 0.9;
    var g = c.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(bp); bp.connect(g); g.connect(master);
    s.start(t0); s.stop(t0 + dur + 0.02);
  }

  return {
    unlock: function () { ac(); },
    isMuted: function () { return muted; },
    setMuted: function (m) {
      muted = !!m;
      localStorage.setItem('raj_muted', muted ? '1' : '0');
      if (master) master.gain.value = muted ? 0 : 0.55;
      if (muted) this.chargeStop();
    },
    ui: function () { tone('triangle', 520, 660, 0.06, 0.10); },
    shot: function (p) {
      burst(0.09 + p * 0.06, 0.16 + p * 0.14, 900 + p * 900, 0.7);
      tone('sine', 190 + p * 60, 60, 0.12 + p * 0.1, 0.18 + p * 0.12);
    },
    kill: function (n) {
      var base = 420 + Math.min(8, n || 0) * 55;
      tone('square', base, base * 0.6, 0.09, 0.07);
      burst(0.05, 0.07, 2600, 1.6);
    },
    hurt: function () {
      tone('sawtooth', 180, 50, 0.3, 0.22);
      burst(0.16, 0.12, 420, 0.6);
    },
    wave: function () {
      tone('triangle', 392, 392, 0.1, 0.12);
      tone('triangle', 587, 587, 0.16, 0.12, 0.1);
    },
    clear: function () {
      tone('triangle', 523, 523, 0.1, 0.13);
      tone('triangle', 659, 659, 0.1, 0.13, 0.1);
      tone('triangle', 784, 784, 0.22, 0.13, 0.2);
    },
    over: function () {
      tone('triangle', 330, 330, 0.14, 0.14);
      tone('triangle', 262, 262, 0.14, 0.14, 0.15);
      tone('triangle', 196, 196, 0.42, 0.15, 0.3);
    },
    // charge = a rising air hiss (filtered noise), deliberately not a musical tone
    chargeStart: function () {
      var c = ac(); if (!c || muted) return;
      this.chargeStop();
      chargeSrc = c.createBufferSource();
      chargeSrc.buffer = noise;
      chargeSrc.loop = true;
      chargeFilter = c.createBiquadFilter();
      chargeFilter.type = 'bandpass';
      chargeFilter.frequency.setValueAtTime(420, c.currentTime);
      chargeFilter.Q.value = 1.1;
      chargeGain = c.createGain();
      chargeGain.gain.setValueAtTime(0.0001, c.currentTime);
      chargeGain.gain.exponentialRampToValueAtTime(0.05, c.currentTime + 0.06);
      chargeSrc.connect(chargeFilter); chargeFilter.connect(chargeGain); chargeGain.connect(master);
      chargeSrc.start();
    },
    chargeUpdate: function (p) {
      if (!chargeFilter || !ctx) return;
      chargeFilter.frequency.setTargetAtTime(420 + p * 2100, ctx.currentTime, 0.04);
    },
    chargeStop: function () {
      if (!chargeSrc || !ctx) return;
      var t = ctx.currentTime;
      try {
        chargeGain.gain.cancelScheduledValues(t);
        chargeGain.gain.setTargetAtTime(0.0001, t, 0.02);
        chargeSrc.stop(t + 0.1);
      } catch (e) {}
      chargeSrc = null; chargeGain = null; chargeFilter = null;
    }
  };
})();
