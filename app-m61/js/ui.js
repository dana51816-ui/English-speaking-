/* WORDPLAY shared UI: audio, sound effects, host character, feedback helpers. */
(function (WP) {
  "use strict";
  const U = WP.UI = {};
  U.esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  U.prefs = () => WP.Store.data.profile.settings;

  /* ---------- speech: Claude voice where the viewer offers it, browser voice otherwise ---------- */
  let tts = null, voice = null;
  U.initVoice = async function () {
    // iPhone: the built-in voice speaks only after a first tap has 'unlocked' it, so a silent utterance goes out on the first touch
    // iPhone silent switch: the built-in voice and the sound effects stay mute in silent mode unless the page asks for media playback.
    // audioSession (Safari 17+) asks directly; a short silent <audio> clip on the first tap does the same on older versions.
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
    const silent = () => { try { const sr = 8000, n = 800, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, t) => { for (let k = 0; k < t.length; k++) v.setUint8(o + k, t.charCodeAt(k)); }; w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true); const a = apEl(); a.src = URL.createObjectURL(new Blob([b], { type: "audio/wav" })); a.play().catch(() => {}); } catch (e) {} };
    const unlock = () => { silent(); try { if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); speechSynthesis.resume && speechSynthesis.resume(); } } catch (e) {} try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch (e) {} };
    document.addEventListener("pointerdown", unlock, { once: true, capture: true }); document.addEventListener("touchend", unlock, { once: true, capture: true });
    try { speechSynthesis.onvoiceschanged = pick; pick(); } catch (e) {}
    fetch("audio/index.json").then(r => r.ok ? r.json() : null).then(j => { if (j && j.keys) { AP.idx = j; VI.rec = Object.keys(j.keys).length; } }).catch(() => {});
    try { if (window.claude && window.claude.use) tts = await window.claude.use("tts"); } catch (e) { tts = null; }
  };
  function pick() { try { const vs = speechSynthesis.getVoices().filter(v => /^en(-|_)(US|GB)/i.test(v.lang)); const pref = ["Samantha", "Ava", "Allison", "Google US English", "Microsoft Aria", "Microsoft Jenny", "Karen", "Daniel"]; voice = pref.map(p => vs.find(v => v.name.indexOf(p) !== -1)).find(Boolean) || vs[0] || null; const pref2 = ["Daniel", "Alex", "Fred", "Google UK English Male", "Microsoft Guy", "Aaron", "Arthur", "Tom"]; voice2 = pref2.map(p => vs.find(v => v.name.indexOf(p) !== -1 && v !== voice)).find(Boolean) || vs.find(v => v !== voice) || voice; } catch (e) {} }
  let voice2 = null;
  const playing = on => document.querySelectorAll(".wave-card,.orb-wrap,.lu5-stage").forEach(c => c.classList.toggle("playing", on));
  /* M5.5 speech: the Claude voice where the viewer offers it; if it is missing or refuses, the device voice.
     U.voiceInfo() tells which engine actually spoke and the last error, for the sound check in settings. */
  const VI = { engine: "", err: "", spoke: 0 };
  U.voiceInfo = () => ({ rec: VI.rec || 0, claude: !!tts, device: !!window.speechSynthesis, voices: (() => { try { return speechSynthesis.getVoices().length; } catch (e) { return 0; } })(), engine: VI.engine, err: VI.err, spoke: VI.spoke });
  function native(lines, rate) {
    try {
      if (!window.speechSynthesis) { VI.err = "no-device-voice"; playing(false); return; }
      speechSynthesis.cancel(); if (speechSynthesis.paused) speechSynthesis.resume();
      lines.forEach((l, i) => {
        const u = new SpeechSynthesisUtterance(l.t); u.lang = "en-US"; const vv = l.v && l.v !== "a" && l.v !== "me" && l.v !== "la" ? voice2 : voice; if (vv) u.voice = vv; u.rate = rate; if (l.v) u.pitch = vv === voice2 ? .92 : 1.04;
        u.onstart = () => { VI.engine = "device"; VI.spoke++; };
        if (i === lines.length - 1) { u.onend = () => playing(false); u.onerror = e => { VI.err = "device:" + (e && e.error || "error"); playing(false); }; }
        speechSynthesis.speak(u);
      });
    } catch (e) { VI.err = "device:" + e.message; playing(false); }
  }
  /* M6.1 recorded voices: every English line is pre-recorded (natural American English, a voice per character),
     shipped in packs inside the artifact and played as ordinary audio. Works the same in the Claude app and in Safari. */
  const AP = { idx: null, packs: {}, loading: {}, urls: {}, el: null, run: 0, last: null };
  function apEl() { if (!AP.el) { AP.el = new Audio(); AP.el.setAttribute("playsinline", ""); AP.el.preload = "auto"; } return AP.el; }
  U.akey = (v, t) => (v || "n") + "|" + String(t).replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
  function pack(i) {
    const name = AP.idx.packs[i];
    if (AP.packs[name]) return Promise.resolve(AP.packs[name]);
    return AP.loading[name] = AP.loading[name] || fetch("audio/" + name + ".json").then(r => { if (!r.ok) throw new Error("pack " + r.status); return r.json(); }).then(j => (AP.packs[name] = j)).catch(e => { delete AP.loading[name]; throw e; });
  }
  U.audioWarm = texts => { if (!AP.idx) return; const need = new Set(); texts.forEach(k => { const i = AP.idx.keys[k]; if (i !== undefined) need.add(i); }); need.forEach(i => pack(i).catch(() => {})); };
  function url(k) {
    if (AP.urls[k]) return AP.urls[k];
    const b64 = AP.packs[AP.idx.packs[AP.idx.keys[k]]][k], bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return AP.urls[k] = URL.createObjectURL(new Blob([u8], { type: "audio/mpeg" }));
  }
  function recorded(lines, rate) {
    if (!AP.idx) return false;
    const keys = lines.map(l => U.akey(l.v && l.v !== "a" && l.v !== "b" ? l.v : (l.v === "b" ? "lb" : l.v === "a" ? "me" : "n"), l.t));
    if (!keys.every(k => AP.idx.keys[k] !== undefined)) return false;
    const run = ++AP.run, el = apEl(), slow = rate < .75;
    Promise.all(keys.map(k => pack(AP.idx.keys[k]))).then(() => {
      let i = 0;
      const next = () => {
        if (run !== AP.run) return;
        if (i >= keys.length) { playing(false); return; }
        el.src = url(keys[i++]); el.playbackRate = slow ? .72 : 1; try { el.preservesPitch = true; el.webkitPreservesPitch = true; } catch (e) {}
        el.onended = () => setTimeout(next, keys.length > 1 ? 280 : 0);
        el.onerror = () => { VI.err = "rec:decode"; if (run === AP.run) native(lines.slice(i - 1), rate); };
        el.play().then(() => { VI.engine = "rec"; VI.spoke++; }, e => { VI.err = "rec:" + (e && e.name || "blocked"); if (run === AP.run) native(lines.slice(i - 1), rate); });
      };
      next();
    }, () => { VI.err = "rec:load"; if (run === AP.run) native(lines, rate); });
    return true;
  }
  /* replay the last thing said, at normal pace or slowly */
  U.replay = slow => { if (AP.last) speak(AP.last.lines, slow ? .65 : AP.last.rate, AP.last.wait, true); };
  U.canReplay = () => !!AP.last;
  function speak(lines, rate, wait, again) {
    if (!again) AP.last = { lines, rate: rate < .75 ? .92 : rate, wait };
    playing(true); clearTimeout(U.say.t); U.say.t = setTimeout(() => playing(false), wait * (rate < .75 ? 1.5 : 1));
    try { speechSynthesis.cancel(); } catch (e) {}
    if (recorded(lines, rate)) return;
    if (tts) {
      tts.speak(lines.map(l => l.v ? { text: l.t.replace(/[{}]/g, ""), voice: l.v === "a" || l.v === "me" || l.v === "la" ? "airy" : "rounded", language: "en" } : { text: l.t, language: "en" }), { rate: Math.max(.7, Math.min(1.5, rate + .08)) })
        .then(() => { VI.engine = "claude"; VI.spoke++; playing(false); }, e => {
          const c = (e && e.code) || "error"; VI.err = "claude:" + c;
          if (c !== "busy" && c !== "rate_limited") { if (c === "not_granted" || c === "unavailable" || c === "unsupported") tts = null; native(lines, rate); } else playing(false);
        });
      return;
    }
    native(lines, rate);
  }
  U.say = function (parts, rate) { speak((Array.isArray(parts) ? parts : [parts]).map(t => ({ t })), rate || .92, 8000); };
  /* a short exchange in two voices. lines: [{t, v: "a" | "b"}] */
  U.sayLines = function (lines, rate) { speak(lines, rate || .92, 14000); };

  /* M5.5 cast: original characters the player meets in conversations. Flat, warm, readable at 40px. */
  U.CAST = {
    sam: { n: "Sam", skin: "#E9B996", hair: "#2A211D", st: "short", top: "#3E6E8E", gl: 1 },
    mia: { n: "Mia", skin: "#C98E6B", hair: "#3B241A", st: "bun", top: "#8C3B4A" },
    ava: { n: "Ava", skin: "#F1C7A5", hair: "#B5552E", st: "curly", top: "#D99A4B" },
    leo: { n: "Leo", skin: "#B97B57", hair: "#1E1716", st: "beard", top: "#4E6A57" },
    noa: { n: "Noa", skin: "#EBC2A0", hair: "#D9A441", st: "long", top: "#5B4A8A" },
    ben: { n: "Ben", skin: "#D9A37F", hair: "#6A5446", st: "wavy", top: "#6E4B3A" }
  };
  U.castFor = icon => ({ briefcase: ["sam", "mia"], handshake: ["mia", "sam"], coin: ["ben", "mia"], phone: ["sam", "noa"], house: ["ava", "ben"], plane: ["ben", "ava"], heart: ["ava", "noa"], dumbbell: ["ben", "ava"], clapper: ["noa", "leo"], chat: ["leo", "ava"], mic: ["mia", "sam"], podium: ["sam", "mia"], cup: ["leo", "ben"], fork: ["leo", "ava"], quote: ["ava", "leo"], mask: ["noa", "ben"], tv: ["noa", "ava"] }[icon] || ["ava", "sam"]);
  U.person = function (id, mood, cls) {
    const c = U.CAST[id] || U.CAST.ava, m = mood || "n";
    const mouth = { n: '<path d="M28 41 q4 1.6 8 0" stroke="#5A2E24" stroke-width="1.6" fill="none" stroke-linecap="round"/>', h: '<path d="M27 39.5 q5 5 10 0" stroke="#5A2E24" stroke-width="1.8" fill="none" stroke-linecap="round"/>', w: '<path d="M27 39 q5 6.5 10 0z" fill="#5A2E24"/>', s: '<ellipse cx="32" cy="41" rx="2.2" ry="2.6" fill="#5A2E24"/>', t: '<path d="M28 41.5 q4 -1.8 8 0" stroke="#5A2E24" stroke-width="1.6" fill="none" stroke-linecap="round"/>' }[m] || "";
    const brows = m === "s" || m === "t" ? '<path d="M24 28.5 l5 -1.5 M35 27 l5 1.5" stroke="' + c.hair + '" stroke-width="1.5" stroke-linecap="round"/>' : '<path d="M24 27.5 q2.5 -1.5 5 0 M35 27.5 q2.5 -1.5 5 0" stroke="' + c.hair + '" stroke-width="1.5" fill="none" stroke-linecap="round"/>';
    const hairBack = { long: '<path d="M18 30 q-2 22 4 28 h20 q6 -6 4 -28z" fill="' + c.hair + '"/>', curly: '<g fill="' + c.hair + '">' + [[19, 26], [22, 18], [30, 14], [38, 15], [45, 21], [46, 30], [18, 34], [46, 37]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="6.5"/>').join("") + '</g>', bun: '<circle cx="32" cy="11" r="6" fill="' + c.hair + '"/>' }[c.st] || "";
    const hairTop = { short: '<path d="M20 29 q0 -14 12 -14 q12 0 12 14 q-3 -7 -12 -7 q-8 0 -12 7z" fill="' + c.hair + '"/>', bun: '<path d="M20 30 q0 -15 12 -15 q12 0 12 15 q-4 -9 -12 -9 q-8 0 -12 9z" fill="' + c.hair + '"/>', long: '<path d="M19 33 q-1 -18 13 -18 q14 0 13 18 q-3 -10 -13 -11 q-9 1 -13 11z" fill="' + c.hair + '"/>', curly: "", beard: '<path d="M20 28 q0 -13 12 -13 q12 0 12 13 q-5 -5 -12 -5 q-7 0 -12 5z" fill="' + c.hair + '"/><path d="M21 34 q1 13 11 13 q10 0 11 -13 q-2 7 -11 7 q-9 0 -11 -7z" fill="' + c.hair + '"/>', wavy: '<path d="M19 30 q-1 -15 13 -15 q14 0 13 15 q-2 -4 -5 -4 q-2 3 -5 0 q-3 3 -6 0 q-3 3 -5 0 q-3 0 -5 4z" fill="' + c.hair + '"/>' }[c.st] || "";
    return '<svg class="person ' + (cls || "") + ' m-' + m + '" viewBox="0 0 64 64" aria-hidden="true">' + hairBack +
      '<path d="M10 64 q2 -14 22 -14 q20 0 22 14z" fill="' + c.top + '"/><path d="M26 47 h12 v5 q-6 4 -12 0z" fill="' + c.skin + '" opacity=".9"/>' +
      '<ellipse cx="32" cy="32" rx="12.5" ry="14" fill="' + c.skin + '"/>' + hairTop + brows +
      '<g class="eyes"><ellipse cx="27" cy="32" rx="1.6" ry="' + (m === "h" || m === "w" ? 1.1 : 1.9) + '" fill="#2A211D"/><ellipse cx="37" cy="32" rx="1.6" ry="' + (m === "h" || m === "w" ? 1.1 : 1.9) + '" fill="#2A211D"/></g>' +
      '<circle cx="24" cy="37" r="2.4" fill="#E58A7A" opacity=".35"/><circle cx="40" cy="37" r="2.4" fill="#E58A7A" opacity=".35"/>' + mouth +
      (c.gl ? '<g fill="none" stroke="#2A211D" stroke-width="1.2"><circle cx="27" cy="32" r="4.2"/><circle cx="37" cy="32" r="4.2"/><path d="M31.2 32 h1.6"/></g>' : '') + '</svg>';
  };
  U.hush = () => { AP.run++; try { if (AP.el) AP.el.pause(); } catch (e) {} try { if (tts) tts.stop(); else speechSynthesis.cancel(); } catch (e) {} playing(false); };

  /* ---------- sound effects ---------- */
  let ac = null;
  U.tone = function (kind) {
    if (!U.prefs().sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime;
      const seq = { ok: [[784, 0], [1175, .07]], bad: [[233, 0], [196, .1]], flip: [[660, 0], [880, .05]], pair: [[988, 0], [1319, .06]], combo: [[784, 0], [988, .06], [1319, .12]], tap: [[520, 0]], end: [[523, 0], [784, .08], [1047, .16], [1568, .26]], unlock: [[659, 0], [784, .1], [988, .2], [1319, .3], [1568, .42]] }[kind] || [[600, 0]];
      seq.forEach(([f, d]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = kind === "bad" ? "triangle" : "sine"; o.frequency.value = f; g.gain.setValueAtTime(.0001, t + d); g.gain.exponentialRampToValueAtTime(kind === "bad" ? .1 : .15, t + d + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d + .3); o.connect(g); g.connect(ac.destination); o.start(t + d); o.stop(t + d + .33); });
    } catch (e) {}
  };

  /* ---------- particles ---------- */
  U.burst = function (el, n) {
    if (!el || !el.getBoundingClientRect) return;
    const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const cols = ["#F6C35B", "#FFF2DC", "#E8B44C", "#E0795E", "#7FB8AE", "#FFE3A6"];
    for (let i = 0; i < (n || 16); i++) {
      const p = document.createElement("i"); p.className = "burst"; p.style.left = cx + "px"; p.style.top = cy + "px"; p.style.background = cols[i % cols.length];
      if (i % 3 === 0) p.style.borderRadius = "50%";
      document.body.appendChild(p);
      const a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 70;
      const an = p.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: "translate(calc(-50% + " + Math.cos(a) * d + "px), calc(-50% + " + (Math.sin(a) * d + 20) + "px)) rotate(" + (Math.random() * 540) + "deg) scale(.5)", opacity: 0 }], { duration: 620, easing: "cubic-bezier(.2,.8,.3,1)" });
      an.onfinish = () => p.remove();
    }
  };
  U.fly = function (fromEl, toEl, text, onDone) {
    if (!fromEl || !toEl) return;
    const r = fromEl.getBoundingClientRect(), t = toEl.getBoundingClientRect();
    const c = document.createElement("span"); c.className = "flychip"; c.textContent = text;
    c.style.left = (r.left + r.width / 2) + "px"; c.style.top = (r.top + r.height / 2) + "px";
    document.body.appendChild(c);
    const tx = t.left + t.width / 2 - (r.left + r.width / 2), ty = t.top + t.height / 2 - (r.top + r.height / 2);
    const an = c.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: "translate(calc(-50% + " + tx * .5 + "px), calc(-50% + " + (ty * .5 - 40) + "px)) scale(.9)", opacity: 1, offset: .5 }, { transform: "translate(calc(-50% + " + tx + "px), calc(-50% + " + ty + "px)) scale(.3)", opacity: .2 }], { duration: 650, easing: "cubic-bezier(.5,0,.3,1)" });
    an.onfinish = () => { c.remove(); if (onDone) onDone(); };
  };

  /* ---------- host: Margo (M4 rig) ----------
     A bust rig: head, hair, hat, coat and a scarf tail that sways. Faces: n neutral, h happy, w wow, s oops, k wink. */
  U.wardrobe = () => Object.assign({ hat: "beret", hatColor: "#F2B33D", scarf: "#C8323C" }, (WP.Store.data && WP.Store.data.profile.wardrobe) || {});
  function hatSVG(w) {
    const c = w.hatColor;
    if (w.hat === "tophat") return '<ellipse cx="100" cy="46" rx="56" ry="9" fill="' + c + '"/><rect x="66" y="-4" width="68" height="50" rx="5" fill="' + c + '"/><rect x="66" y="32" width="68" height="9" fill="#C65A40"/><rect x="72" y="-2" width="10" height="34" rx="4" fill="#fff" opacity=".12"/>';
    if (w.hat === "crown") return '<path d="M58 50 L62 8 L81 30 L100 0 L119 30 L138 8 L142 50Z" fill="' + c + '" stroke="#B07F2A" stroke-width="2.5" stroke-linejoin="round"/><circle cx="100" cy="36" r="5" fill="#C65A40"/><circle cx="76" cy="40" r="3.5" fill="#1F5C66"/><circle cx="124" cy="40" r="3.5" fill="#1F5C66"/>';
    if (w.hat === "cap") return '<path d="M56 54 Q58 16 100 14 Q142 16 144 54Z" fill="' + c + '"/><path d="M100 50 L170 46 Q168 60 140 60 L100 58Z" fill="' + c + '"/><path d="M100 50 L170 46 Q168 60 140 60 L100 58Z" fill="#000" opacity=".18"/><circle cx="100" cy="15" r="4" fill="#000" opacity=".2"/>';
    return '<path d="M44 52 Q52 12 106 12 Q158 14 158 42 Q130 35 100 39 Q70 43 44 52Z" fill="' + c + '"/><path d="M44 52 Q70 43 100 39 Q130 35 158 42 L158 47 Q130 41 100 45 Q70 49 45 57Z" fill="#000" opacity=".22"/><path d="M62 30 Q80 18 104 18" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".25"/><rect x="108" y="3" width="7" height="12" rx="3.5" fill="' + c + '"/>';
  }
  const EYES = (cx) => '<path d="M' + (cx - 9) + ' 89 Q' + cx + ' 81 ' + (cx + 9) + ' 89 Q' + cx + ' 95 ' + (cx - 9) + ' 89Z" fill="#fff"/><circle cx="' + cx + '" cy="89" r="4.7" fill="#2A1A2E"/><circle cx="' + (cx + 1.6) + '" cy="87.3" r="1.6" fill="#fff"/>';
  const FACE =
    '<g class="f-n"><path d="M75 76 Q85 70 95 75M105 75 Q115 70 125 76" stroke="#3B1D38" stroke-width="3.6" fill="none" stroke-linecap="round"/><g class="blink">' + EYES(86) + EYES(114) + '</g>' +
      '<path d="M76 88 Q86 79 96 88M104 88 Q114 79 124 88" stroke="#2A1A2E" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M90 113 Q101 120 111 112" stroke="#B8324F" stroke-width="3.4" fill="none" stroke-linecap="round"/></g>' +
    '<g class="f-h"><path d="M75 71 Q85 64 95 70M105 70 Q115 64 125 71" stroke="#3B1D38" stroke-width="3.6" fill="none" stroke-linecap="round"/><path d="M77 90 Q86 81 95 90M105 90 Q114 81 123 90" stroke="#2A1A2E" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
      '<path d="M85 109 Q100 129 115 109 Q100 114 85 109Z" fill="#7E1E36"/><path d="M88 110 Q100 113 112 110 L111 113 Q100 116 89 113Z" fill="#fff"/></g>' +
    '<g class="f-w"><path d="M74 69 Q85 61 95 67M105 67 Q115 61 126 69" stroke="#3B1D38" stroke-width="3.6" fill="none" stroke-linecap="round"/>' + EYES(86) + EYES(114) + '<ellipse cx="100" cy="115" rx="6" ry="7.5" fill="#7E1E36"/></g>' +
    '<g class="f-s"><path d="M76 74 Q84 72 94 77M106 70 Q116 66 125 71" stroke="#3B1D38" stroke-width="3.6" fill="none" stroke-linecap="round"/>' + EYES(85).replace(/r="4.7"/, 'r="4.2"') + EYES(113).replace(/r="4.7"/, 'r="4.2"') +
      '<path d="M91 116 Q96 111 101 116 Q106 121 110 115" stroke="#B8324F" stroke-width="3.4" fill="none" stroke-linecap="round"/></g>' +
    '<g class="f-k"><path d="M75 74 Q85 68 95 73M105 70 Q115 64 125 70" stroke="#3B1D38" stroke-width="3.6" fill="none" stroke-linecap="round"/>' + EYES(86) + '<path d="M105 89 Q114 84 123 89" stroke="#2A1A2E" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
      '<path d="M90 112 Q103 122 113 109" stroke="#B8324F" stroke-width="3.6" fill="none" stroke-linecap="round"/></g>';
  /* ---------- Margo M5: a flat editorial character with a skeleton ----------
     Joints rotate through CSS custom properties, so every pose is data and transitions are free.
     Faces: n neutral, h happy, w wow, s oops, k wink, t thinking. */
  const POSES = {
    idle:  { ls: 8, le: -6, rs: -8, re: 6, hd: 0, ll: 0, rl: 0 },
    wave:  { ls: 8, le: -6, rs: -140, re: -20, hd: 5 },
    point: { ls: 8, le: -6, rs: -88, re: 0, hd: -4 },
    think: { ls: 10, le: -8, rs: 15, re: 150, hd: 8 },
    cheer: { ls: 150, le: 10, rs: -150, re: -10, hd: 0 },
    oops:  { ls: 30, le: 90, rs: -30, re: -90, hd: -9 },
    proud: { ls: 35, le: -84, rs: -35, re: 84, hd: 4 },
    clap:  { ls: -15, le: -93, rs: 15, re: 93, hd: 2 },
    walk:  { ls: 14, le: -10, rs: -14, re: 10, hd: 0 }
  };
  function hatSVG(w) {
    const c = w.hatColor;
    if (w.hat === "tophat") return '<ellipse cx="61" cy="29" rx="19" ry="4" fill="' + c + '"/><rect x="50" y="9" width="22" height="20" rx="2" fill="' + c + '"/><rect x="50" y="23" width="22" height="3.5" fill="#B4532F"/>';
    if (w.hat === "crown") return '<path d="M45 30 L47 15 L54 23 L61 12 L68 23 L75 15 L77 30Z" fill="' + c + '" stroke="#9A6A1E" stroke-width="1" stroke-linejoin="round"/><circle cx="61" cy="25" r="1.8" fill="#B4532F"/>';
    if (w.hat === "cap") return '<path d="M45 33 Q46 17 61 16 Q76 17 77 33Z" fill="' + c + '"/><path d="M61 31 L86 30 Q85 35 75 35 L61 34Z" fill="' + c + '"/><path d="M61 31 L86 30 Q85 35 75 35 L61 34Z" fill="#000" opacity=".15"/>';
    return '<ellipse cx="62" cy="27.5" rx="18" ry="6.2" fill="' + c + '" transform="rotate(-10 62 27.5)"/><path d="M45 31 Q61 26 79 25" stroke="#000" stroke-opacity=".18" stroke-width="1.6" fill="none"/><rect x="63" y="19" width="2.6" height="4.5" rx="1.3" fill="' + c + '"/>';
  }
  const EYE = (x, r) => '<g class="blink"><ellipse cx="' + x + '" cy="45" rx="' + (r || 1.9) + '" ry="' + ((r || 1.9) * 1.3) + '" fill="#2A211D"/><circle cx="' + (x + .6) + '" cy="44" r=".55" fill="#fff"/></g>';
  const FACES =
    '<g class="f-n"><path d="M50.5 39.5 Q54 38 57 39.4M63 39.4 Q66 38 69.5 39.5" stroke="#3B2433" stroke-width="1.5" fill="none" stroke-linecap="round"/>' + EYE(54) + EYE(66) + '<path d="M56.5 52.5 Q60 55 63.5 52.3" stroke="#8E3E22" stroke-width="1.5" fill="none" stroke-linecap="round"/></g>' +
    '<g class="f-h"><path d="M50.5 38 Q54 36 57 37.8M63 37.8 Q66 36 69.5 38" stroke="#3B2433" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M51.5 45.5 Q54 42.5 56.5 45.5M63.5 45.5 Q66 42.5 68.5 45.5" stroke="#2A211D" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M55.5 51.5 Q60 58 64.5 51.5Z" fill="#7A2A1A"/></g>' +
    '<g class="f-w"><path d="M50 37 Q54 34.5 57 36.6M63 36.6 Q66 34.5 70 37" stroke="#3B2433" stroke-width="1.5" fill="none" stroke-linecap="round"/>' + EYE(54, 2.3) + EYE(66, 2.3) + '<ellipse cx="60" cy="53.5" rx="2.2" ry="2.8" fill="#7A2A1A"/></g>' +
    '<g class="f-s"><path d="M51 39 Q54 39.5 57 41M63 41 Q66 39.5 69 39" stroke="#3B2433" stroke-width="1.5" fill="none" stroke-linecap="round"/>' + EYE(54, 1.7) + EYE(66, 1.7) + '<path d="M56.5 54 Q58.3 52.4 60 54 Q61.7 55.6 63.5 54" stroke="#8E3E22" stroke-width="1.5" fill="none" stroke-linecap="round"/></g>' +
    '<g class="f-k"><path d="M50.5 39.5 Q54 38 57 39.4M63 38 Q66 36.5 69.5 38" stroke="#3B2433" stroke-width="1.5" fill="none" stroke-linecap="round"/>' + EYE(54) + '<path d="M63.5 45.5 Q66 43.5 68.5 45.5" stroke="#2A211D" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M56 52.6 Q61 56 65 51.4" stroke="#8E3E22" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>' +
    '<g class="f-t"><path d="M50.5 39.8 Q54 39 57 40M63 37.6 Q66 36 69.5 37.4" stroke="#3B2433" stroke-width="1.5" fill="none" stroke-linecap="round"/><ellipse cx="55" cy="44.2" rx="1.8" ry="2.3" fill="#2A211D"/><ellipse cx="67" cy="44.2" rx="1.8" ry="2.3" fill="#2A211D"/><path d="M57 53 L62.5 52.4" stroke="#8E3E22" stroke-width="1.5" stroke-linecap="round"/></g>';
  const J = (cls, x, y, inner) => '<g class="j ' + cls + '" style="transform-origin:' + x + 'px ' + y + 'px">' + inner + '</g>';
  function arm(side, x, lantern) {
    const s = side === "l" ? "l" : "r";
    const lamp = lantern > 0 ? '<g class="lantern"><path d="M' + x + ' 133 v5" stroke="#2A211D" stroke-width="1"/><circle cx="' + x + '" cy="146" r="' + (9 + lantern * 9).toFixed(1) + '" fill="#FFD99A" opacity="' + (.12 + lantern * .3).toFixed(2) + '"/><rect x="' + (x - 4.5) + '" y="138" width="9" height="12" rx="2" fill="#FFE3A6" stroke="#2A211D" stroke-width="1.2"/><path d="M' + (x - 5.5) + ' 138 h11" stroke="#2A211D" stroke-width="1.6"/></g>' : "";
    return J("j-" + s + "s", x, 74, '<rect x="' + (x - 4.5) + '" y="72" width="9" height="32" rx="4.5" fill="#B4532F"/>' +
      J("j-" + s + "e", x, 102, '<rect x="' + (x - 4) + '" y="100" width="8" height="28" rx="4" fill="#A54A29"/><circle cx="' + x + '" cy="130" r="4.8" fill="#E9B793"/>' + lamp));
  }
  function leg(side, x) {
    return J("j-" + side + "l", x, 128, '<rect x="' + (x - 4.5) + '" y="126" width="9" height="56" rx="4.5" fill="#2A211D"/><ellipse cx="' + (x + (side === "l" ? -2 : 2)) + '" cy="184" rx="7.5" ry="4" fill="#1E1716"/>');
  }
  function rig(w, cls, pose) {
    const P = POSES[pose || "idle"];
    const vars = Object.keys(P).map(k => "--" + k + ":" + P[k] + "deg").join(";");
    return '<svg class="margo rig ' + (cls || "") + '" data-face="n" data-pose="' + (pose || "idle") + '" viewBox="0 0 120 192" style="' + vars + '" aria-hidden="true"><g class="rb">' +
      '<ellipse cx="60" cy="188" rx="24" ry="3.4" fill="#000" opacity=".16"/>' +
      leg("l", 53) + leg("r", 67) +
      arm("l", 43, U.lanternLevel || 0) +
      '<g class="torso"><path d="M44 70 Q60 64 76 70 L86 140 Q60 146 34 140Z" fill="#B4532F"/><path d="M60 72 L60 141" stroke="#8E3E22" stroke-width="1.2"/><path d="M48 70 L60 96 L54 70Z" fill="#8E3E22"/><path d="M72 70 L60 96 L66 70Z" fill="#8E3E22"/>' +
      '<rect x="38" y="112" width="44" height="4" rx="2" fill="#8E3E22"/><circle cx="64" cy="104" r="1.5" fill="#D99A4B"/><circle cx="64" cy="124" r="1.5" fill="#D99A4B"/>' +
      '<g class="scarf-t" style="transform-origin:66px 70px"><path d="M63 68 L70 96 L63 97 L59 70Z" fill="' + w.scarf + '"/><path d="M62 82 L68 81.5M64 90 L69.5 89.5" stroke="#000" stroke-opacity=".15" stroke-width="1.5"/></g>' +
      '<path d="M47 63 Q60 71 73 63 L74 70 Q60 78 46 70Z" fill="' + w.scarf + '"/><path d="M47 63 Q60 71 73 63 L73.4 66 Q60 74 46.6 66Z" fill="#fff" opacity=".16"/></g>' +
      arm("r", 77) +
      J("j-hd", 60, 66, '<rect x="56" y="56" width="8" height="10" rx="3" fill="#DFA77F"/>' +
        '<path d="M43 46 Q41 25 60 24 Q79 25 77 46 L78 62 Q72 66 67 60 L60 58 L53 60 Q48 66 42 62Z" fill="#3B2433"/>' +
        '<ellipse cx="60" cy="45" rx="14.5" ry="16.5" fill="#E9B793"/>' +
        '<path d="M45.5 44 Q46 30 60 29.5 Q74 30 74.5 44 Q70 36 63 37 Q57 33 52 37.5 Q48 38 45.5 44Z" fill="#3B2433"/>' +
        '<circle cx="75" cy="52" r="2.2" fill="none" stroke="#D99A4B" stroke-width="1.2"/>' +
        '<ellipse cx="51.5" cy="50" rx="3" ry="1.8" fill="#E57C5E" opacity=".35"/><ellipse cx="68.5" cy="50" rx="3" ry="1.8" fill="#E57C5E" opacity=".35"/>' +
        FACES + hatSVG(w)) +
      '</g></svg>';
  }
  U.rig = (cls, pose) => rig(U.wardrobe(), cls, pose);
  U.avatar = (cls) => rig(U.wardrobe(), cls, "idle");
  U.figure = () => rig(U.wardrobe(), "full", "proud");
  U.pose = function (el, pose, face) {
    const list = el ? [el] : document.querySelectorAll(".margo.rig");
    list.forEach(m => { const P = POSES[pose] || POSES.idle; Object.keys(POSES.idle).forEach(k => m.style.setProperty("--" + k, (P[k] != null ? P[k] : POSES.idle[k]) + "deg")); m.setAttribute("data-pose", pose); if (face) m.setAttribute("data-face", face);
      m.classList.remove("jump"); if (pose === "cheer") { void m.getBoundingClientRect(); m.classList.add("jump"); } });
  };
  U.face = function (f) { document.querySelectorAll(".margo").forEach(m => m.setAttribute("data-face", f)); };
  U.hop = function () { document.querySelectorAll(".host").forEach(h => { h.classList.remove("hop"); void h.offsetWidth; h.classList.add("hop"); }); };

  const LINES = {
    homeTap: ["אני סופרת אורות. הגעתי לשבעה עשר, ועכשיו התבלבלתי.", "הפנס שלי מתחזק כשאת זוכרת, לא כשלוחצים עליי. אבל נחמד.", "מילה שחוזרים עליה היום נשארת גם בשבוע הבא. ככה זה עובד.", "ראית את החתול ליד המגדל? הוא מופיע רק כשמשהו באמת נלמד.", "יש לי תחושה שמישהו מחכה לנו בעמק הבא.", "אני לא ממהרת. גם את לא צריכה.", "את יודעת מה הכי אני אוהבת? רגע שבו מילה ישנה פתאום נשלפת."],
    morning: ["בוקר. הקפה שלי עוד חם, והדרך כבר מוארת.", "בוקר טוב. סבב קצר לפני שהיום מתחיל?"],
    evening: ["ערב. השעה הכי טובה לשמור על אורות.", "ערב טוב. כמה מילים לפני שהעמק נרדם?"],
    night: ["מאוחר. סבב קצר, ואז לישון. הזיכרון עובד גם בשינה.", "לילה. אני כבר עם פיג'מה, אבל בשבילך יוצאת."],
    found: ["משהו השתנה בעמק. כדאי להציץ ביומן.", "ראית? מישהו חדש הגיע. זה בזכות המילים שזכרת."],
    start: ["יוצאות לדרך. אני אחרייך.", "הדרך מוארת בדיוק כמו שהשארנו אותה.", "יש כמה אורות שמחכים לנו. בואי.", "נעליים נוחות? מצוין."],
    firstNew: ["מילה חדשה. תני לה רגע, היא עוד מתביישת.", "מילה חדשה בדרך. שימי לב להטעמה.", "זו חדשה. לא צריך לזכור עכשיו, רק להכיר."],
    combo3: ["שלוש ברצף. הדרך נהיית קצרה יותר.", "שלוש. אני כבר לא צריכה להצביע.", "רצף. אני הולכת מהר יותר כשאת ככה."],
    combo6: ["שש ברצף. את מובילה, אני רק מחזיקה פנס.", "שש. העמק מתחיל להאיר."],
    combo9: ["תשע. אני מתחילה לחשוד שאת לא צריכה אותי.", "תשע ברצף. רשמתי."],
    match: ["זוגות. כל מילה מחפשת את הבית שלה.", "התאמות. בלי למהר, בלי לנחש."],
    scene: ["תסתכלי טוב. התשובה מסתתרת בתמונה.", "סצנה. המילה כבר נמצאת שם."],
    ok1: ["כן. זה נשאר.", "בדיוק.", "נקי.", "יפה. בלי היסוס.", "זה היה מהיר מדי בשביל מישהי שלומדת.", "עוד אור בדרך."],
    miss1: ["קרוב. היא תחזור עוד מעט, ואז תזהי אותה.", "טעות עכשיו היא זיכרון מחר.", "שווה רגע להסתכל על התשובה.", "היא תחזור. אני כבר שמתי עליה עין."],
    longRecall: ["זכרת אחרי כמה ימים. זה בדיוק מה שסופר.", "את זו לא ראינו הרבה זמן. ועדיין.", "זיכרון ארוך. זה האור החזק."],
    recover: ["חזרת אליה ותפסת אותה. ככה זה עובד.", "קודם טעות, עכשיו נכון. היא שלך יותר עכשיו.", "תיקון. זה שווה יותר מתשובה ראשונה."],
    half: ["חצי הדרך.", "אנחנו באמצע. הנוף רק משתפר."],
    confuse: ["את השתיים האלה כולם מבלבלים. ההבדל קטן וחשוב.", "זה בדיוק הבלבול ששווה ללמוד עכשיו."],
    tap: ["אני כאן. ממשיכות?", "כל אור שם למעלה הוא מילה שזכרת.", "מילה קשה חוזרת יותר. מילה קלה פחות. ככה זה עובד.", "יש לי פנס. הוא נהיה חזק יותר ככל שאת זוכרת."]
  };
  const used = {}; let quipT = null; U.lastQuip = -99;
  U.line = function (kind) { const pool = LINES[kind] || [kind]; used[kind] = used[kind] || []; let o = pool.filter(l => used[kind].indexOf(l) === -1); if (!o.length) { used[kind] = []; o = pool; } const l = o[Math.floor(Math.random() * o.length)]; used[kind].push(l); return l; };
  U.quip = function (kindOrText, face, force, step) {
    if (!force && step != null && step - U.lastQuip < 4) return;
    if (step != null) U.lastQuip = step;
    const el = document.getElementById("quip"); if (!el) return;
    U.face(face || "h"); U.hop();
    el.textContent = LINES[kindOrText] ? U.line(kindOrText) : kindOrText; el.classList.add("on");
    clearTimeout(quipT); quipT = setTimeout(() => { if (!el.classList.contains("q6")) el.classList.remove("on"); U.face("n"); }, 2700);
  };


  /* Margo rises from the edge of the stage to react, then leaves. Never blocks taps. */
  let peekT = null;
  U.peek = function (kind) {
    const pose = kind === "oops" ? "oops" : kind === "wow" ? "cheer" : kind === "streak" ? "clap" : "cheer";
    U.pose(null, pose, kind === "oops" ? "s" : kind === "wow" ? "k" : "h");
    clearTimeout(peekT); peekT = setTimeout(() => U.pose(null, document.body.classList.contains("in-session") ? "walk" : "idle", "n"), 1500);
    document.dispatchEvent(new CustomEvent("wp:react", { detail: kind }));
  };

  /* A small silhouette per world, drawn from the chapter icon. */
  U.skyline = function (icon) {
    let g = "";
    const rnd = (i, k) => (Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
    if (icon === "briefcase" || icon === "handshake" || icon === "phone") {
      for (let i = 0, x = 0; x < 300; i++) { const w = 18 + Math.abs(rnd(i, 1)) * 22, h = 18 + Math.abs(rnd(i, 2)) * 40; g += '<rect x="' + x + '" y="' + (60 - h) + '" width="' + w + '" height="' + h + '" rx="2"/>'; for (let wy = 64 - h; wy < 54; wy += 9) g += '<rect class="win" x="' + (x + 5) + '" y="' + wy + '" width="4" height="4"/><rect class="win" x="' + (x + w - 9) + '" y="' + wy + '" width="4" height="4"/>'; x += w + 4; }
    } else if (icon === "house" || icon === "heart") {
      for (let i = 0, x = 6; x < 290; i++) { const w = 30 + Math.abs(rnd(i, 3)) * 16, h = 20 + Math.abs(rnd(i, 4)) * 14; g += '<path d="M' + x + ' 60V' + (60 - h) + 'L' + (x + w / 2) + ' ' + (44 - h) + 'L' + (x + w) + ' ' + (60 - h) + 'V60z"/><rect class="win" x="' + (x + w / 2 - 4) + '" y="' + (66 - h) + '" width="8" height="8"/>'; x += w + 8; }
    } else if (icon === "clapper") {
      g += '<rect x="0" y="40" width="300" height="20"/>'; for (let x = 6; x < 300; x += 22) g += '<rect class="win" x="' + x + '" y="44" width="12" height="12" rx="2"/>';
      g += '<path class="beam" d="M60 0L20 40h80zM240 0l-40 40h80z"/>';
    } else if (icon === "plane") {
      g += '<path d="M0 60c30-24 60-24 90 0zM80 60c40-30 80-30 120 0zM190 60c35-22 75-22 110 0z"/><path class="win" d="M210 14l40-6-8 6 12 0-4 4-40 2z"/>';
    } else if (icon === "coin") {
      for (let i = 0, x = 14; x < 290; i++, x += 42) { const n = 2 + Math.floor(Math.abs(rnd(i, 5)) * 5); for (let k = 0; k < n; k++) g += '<ellipse cx="' + (x + 14) + '" cy="' + (56 - k * 7) + '" rx="14" ry="4"/>'; }
    } else {
      g += '<path d="M0 60C40 30 70 30 110 50S190 20 230 40 280 46 300 40V60z"/><circle class="win" cx="250" cy="16" r="9"/>';
    }
    return '<svg class="skyline" viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true">' + g + '</svg>';
  };

  /* ---------- small illustrations ---------- */
  U.PICS = {
    lever: '<svg viewBox="0 0 64 64"><path d="M26 50l6-12 6 12z" fill="#F2B33D"/><path d="M6 44l52-18" stroke="#22172F" stroke-width="4" stroke-linecap="round"/><rect x="40" y="10" width="18" height="16" rx="2" fill="#E5485A" transform="rotate(-19 49 18)"/><circle cx="10" cy="38" r="5" fill="#3FC1C9"/></svg>',
    glass: '<svg viewBox="0 0 64 64"><path d="M20 8h24c0 16-4 24-12 24S20 24 20 8z" fill="#D9F0F2" stroke="#22172F" stroke-width="2.5"/><path d="M32 32v16M22 52h20" stroke="#22172F" stroke-width="2.5" stroke-linecap="round"/><path d="M30 10l-3 7 5 3-3 8" fill="none" stroke="#E5485A" stroke-width="2"/></svg>',
    sprout: '<svg viewBox="0 0 64 64"><path d="M32 56V30" stroke="#1FA978" stroke-width="4" stroke-linecap="round"/><path d="M32 34c-14 0-18-10-18-16 10 0 18 6 18 16zM32 30c0-12 8-18 18-18 0 8-6 18-18 18z" fill="#1FA978"/><path d="M12 58h40" stroke="#8C6B4A" stroke-width="4" stroke-linecap="round"/><circle cx="52" cy="10" r="5" fill="#F2B33D"/></svg>',
    clock: '<svg viewBox="0 0 64 64"><circle cx="30" cy="34" r="20" fill="#fff" stroke="#22172F" stroke-width="3"/><path d="M30 22v12l8 5" stroke="#22172F" stroke-width="3" stroke-linecap="round" fill="none"/><text x="46" y="16" font-family="Fraunces,serif" font-weight="800" font-size="13" fill="#8F7CFF">z</text><text x="53" y="9" font-family="Fraunces,serif" font-weight="800" font-size="10" fill="#8F7CFF">z</text></svg>',
    bottle: '<svg viewBox="0 0 64 64"><path d="M26 6h12v12l8 10v28H18V28l8-10z" fill="#D9F0F2" stroke="#22172F" stroke-width="2.5" stroke-linejoin="round"/><g fill="#FF7A59"><circle cx="24" cy="48" r="3"/><circle cx="32" cy="48" r="3"/><circle cx="40" cy="48" r="3"/><circle cx="28" cy="40" r="3"/><circle cx="36" cy="40" r="3"/><circle cx="32" cy="32" r="3"/><circle cx="32" cy="22" r="2.6"/></g></svg>'
  };
  U.ICON = {
    podium: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="18" height="11" rx="1.5"/><path d="M7 11l3-3 3 2 4-4"/><path d="M12 15v5M8 20h8"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    cup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3"/></svg>',
    fork: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 2-2.5 5-2 8h2v10"/></svg>',
    quote: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 18c0-6 2-9 6-11l1 1.6C8.6 10 8 11.6 8 13h3v5zM13 18c0-6 2-9 6-11l1 1.6c-2.4 1.4-3 3-3 4.4h3v5z"/></svg>',
    mask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 7c3-2 15-2 18 0 0 6-3 10-6 10-1.5 0-2-2-3-2s-1.5 2-3 2C6 17 3 13 3 7z"/><path d="M7 10h3M14 10h3"/></svg>',
    tv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="7" width="18" height="12" rx="2"/><path d="M8 3l4 4 4-4"/></svg>',
    conv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M19 9h1a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-1v2.5L16 18h-3"/></svg>',
    say: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3a8 8 0 0 0-6.9 12L4 20l5-1.4A8 8 0 1 0 12 3z"/><path d="M9 10.5h.01M12 10.5h.01M15 10.5h.01" stroke-width="2.6"/></svg>',
    lu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>',
    listen: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
    gap: '<svg viewBox="0 0 24 24" width="18" height="18"><rect x="3" y="9" width="7" height="6" rx="1.5" fill="currentColor"/><rect x="12" y="9" width="9" height="6" rx="1.5" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="2 2"/></svg>',
    recall: '<svg viewBox="0 0 24 24" width="18" height="18"><rect x="4" y="5" width="16" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 10a3 3 0 1 1 4 2.8V14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="13" cy="17" r="1" fill="currentColor"/></svg>',
    match: '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="6" cy="7" r="3" fill="currentColor"/><circle cx="18" cy="17" r="3" fill="currentColor"/><path d="M8 9l8 6" stroke="currentColor" stroke-width="2"/></svg>',
    scene: '<svg viewBox="0 0 24 24" width="18" height="18"><rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 16l4-5 3 3 2-2 3 4z" fill="currentColor"/></svg>',
    intro: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 3l2.4 5.6 6 .5-4.6 4 1.4 6L12 16l-5.2 3.1 1.4-6-4.6-4 6-.5z" fill="currentColor"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
    check: '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cross: '<svg width="14" height="14" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
    gear: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    home: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/></svg>',
    dumbbell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/></svg>',
    book: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7M8 11h7"/></svg>',
    shirt: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M8 3l-5 4 3 4 2-1v11h8V10l2 1 3-4-5-4c-1 2-2.5 3-4 3S9 5 8 3z"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="currentColor"/></svg>',
    gem: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 3h12l4 6-10 12L2 9z" fill="currentColor"/><path d="M2 9h20M9 3l3 6 3-6M12 9v12" stroke="rgba(0,0,0,.25)" stroke-width="1.2" fill="none"/></svg>',
    briefcase: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/></svg>',
    house: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    handshake: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12l4-4 4 2 3-2 3 1 4-1 2 4"/><path d="M6 8l-2 6 5 5 3-2 3 2 4-4"/><path d="M10 15l2 2M12 13l2 2"/></svg>',
    clapper: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="9" width="18" height="12" rx="2"/><path d="M3 9l2-5 16 0-2 5M8 4l-1 5M14 4l-1 5"/></svg>',
    plane: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M2 13l20-8-6 16-3-7z"/><path d="M13 14l-4 4"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/></svg>',
    coin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M15 9a3 3 0 0 0-3-1.5c-2 0-3 1-3 2.2 0 3 6 1.6 6 4.6 0 1.2-1 2.2-3 2.2A3.3 3.3 0 0 1 9 15M12 6v2M12 16v2"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.2 6.1 20.5l1.3-6.6-4.9-4.6 6.6-.8z" fill="currentColor"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M9 20h6M12 14v6"/></svg>',
    build: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="13" width="7" height="6" rx="1.5"/><rect x="12" y="13" width="9" height="6" rx="1.5"/><rect x="6" y="5" width="9" height="6" rx="1.5"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v10H9l-5 4z"/></svg>',
    flame: '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z" fill="#E0795E"/><path d="M12 12c1 2 3 3 3 5a3 3 0 0 1-6 0c0-1.5 1-2.5 1.5-3 .2 1 .8 1.5 1.5 1.5 0-1.5-.5-2.5 0-3.5z" fill="#F6C35B"/></svg>',
    map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
    chest: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 10h18v9H3zM3 10a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5"/><path d="M10 13h4v3h-4z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
  };

  U.fb = function (ok, head, item, extra) {
    const cls = ok === true ? "ok" : ok === false ? "bad" : "info";
    return '<div class="fb ' + cls + '"><span class="mark">' + (ok === false ? U.ICON.cross : U.ICON.check) + '</span><div class="body"><div class="head">' + head + '</div>' +
      (item ? '<span class="w">' + U.esc(item.en) + '</span><div>' + U.esc(item.he) + '</div>' : '') + (extra || '') + '</div></div>';
  };
  U.diff = c => '<div class="diff"><div class="row"><bdi class="en">' + U.esc(c[0]) + '</bdi><span>' + U.esc(c[1]) + '</span></div><div class="row"><bdi class="en">' + U.esc(c[2]) + '</bdi><span>' + U.esc(c[3]) + '</span></div></div>';
  U.marked = (it, size) => '<p class="sent"' + (size ? ' style="font-size:' + size + 'px"' : '') + '>' + U.esc(it.pre) + '<mark>' + U.esc(it.ans) + '</mark>' + U.esc(it.post) + '</p>';
})(window.WP = window.WP || {});
