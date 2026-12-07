(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const SAMPLE_NOTES = [
    ["A0", 21], ["C1", 24], ["Ds1", 27], ["Fs1", 30], ["A1", 33],
    ["C2", 36], ["Ds2", 39], ["Fs2", 42], ["A2", 45], ["C3", 48],
    ["Ds3", 51], ["Fs3", 54], ["A3", 57], ["C4", 60], ["Ds4", 63],
    ["Fs4", 66], ["A4", 69], ["C5", 72], ["Ds5", 75], ["Fs5", 78],
    ["A5", 81], ["C6", 84], ["Ds6", 87], ["Fs6", 90], ["A6", 93],
    ["C7", 96], ["Ds7", 99], ["Fs7", 102], ["A7", 105], ["C8", 108],
  ];

  const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const BLACK_CLASSES = new Set([1, 3, 6, 8, 10]);
  const WINDOW_SECONDS = 5.5;
  const LEFT_COLOR = "#38bdf8";
  const RIGHT_COLOR = "#fbbf24";

  const ALIASES = {
    "圣诞快乐劳伦斯先生": "merry christmas mr lawrence",
    "天空之城": "castle in the sky",
    "卡农": "canon",
    "致爱丽丝": "fur elise",
    "梦中的婚礼": "mariage d amour",
    "秋日私语": "a comme amour",
    "水边的阿狄丽娜": "ballade pour adeline",
    "童年的回忆": "souvenirs d enfance",
    "千与千寻": "always with me",
    "菊次郎的夏天": "summer",
    "哈尔的移动城堡": "howls moving castle",
    "龙猫": "my neighbor totoro",
    "幽灵公主": "princess mononoke",
    "风之谷": "nausicaa",
    "魔女宅急便": "kikis delivery service",
    "你的名字": "your name",
    "火影忍者": "naruto",
    "海贼王": "one piece",
    "名侦探柯南": "detective conan",
    "数码宝贝": "digimon",
    "灌篮高手": "slam dunk",
    "超级玛丽": "super mario",
    "俄罗斯方块": "tetris",
    "欢乐颂": "ode to joy",
    "月光奏鸣曲": "moonlight sonata",
    "土耳其进行曲": "turkish march",
    "野蜂飞舞": "flight of the bumblebee",
    "克罗地亚狂想曲": "croatian rhapsody",
    "出埃及记": "exodus",
    "星空": "starry sky",
    "river flows in you": "river flows in you",
  };

  const CHIPS = ["圣诞快乐劳伦斯先生", "天空之城", "卡农", "致爱丽丝", "River Flows in You"];

  const DIFFICULTY = {
    beginner: "入门",
    easy: "简单",
    intermediate: "进阶",
    advanced: "高级",
    expert: "专家",
    hard: "困难",
  };

  const els = {
    searchView: $("#search-view"),
    playerView: $("#player-view"),
    form: $("#search-form"),
    q: $("#q"),
    searchBtn: $("#search-btn"),
    chips: $("#chips"),
    loadingState: $("#loading-state"),
    resultsWrap: $("#results-wrap"),
    results: $("#results"),
    resultsCount: $("#results-count"),
    resultsNote: $("#results-note"),
    emptyState: $("#empty-state"),
    emptyTitle: $("#empty-title"),
    emptyText: $("#empty-text"),
    status: $("#status"),
    toast: $("#toast"),
    backBtn: $("#back-btn"),
    songTitle: $("#song-title"),
    songSub: $("#song-sub"),
    sourceLink: $("#source-link"),
    downloadLink: $("#download-link"),
    stage: $("#stage"),
    canvas: $("#canvas"),
    overlay: $("#stage-overlay"),
    overlayMsg: $("#stage-msg"),
    retryBtn: $("#retry-btn"),
    playBtn: $("#play-btn"),
    restartBtn: $("#restart-btn"),
    seek: $("#seek"),
    curTime: $("#cur-time"),
    durTime: $("#dur-time"),
    speed: $("#speed"),
    volume: $("#volume"),
    leftVol: $("#left-vol"),
    importMidiBtn: $("#import-midi-btn"),
    importXmlBtn: $("#import-xml-btn"),
    assistantBtn: $("#assistant-btn"),
    fileMidi: $("#file-midi"),
    fileXml: $("#file-xml"),
    assistantModal: $("#assistant-modal"),
    assistantClose: $("#assistant-close"),
    assistantCancel: $("#assistant-cancel"),
    copyPromptBtn: $("#copy-prompt-btn"),
    promptText: $("#prompt-text"),
    xmlPaste: $("#xml-paste"),
    xmlPlayBtn: $("#xml-play-btn"),
  };

  const state = {
    view: "search",
    track: null,
    notes: [],
    maxDur: 0,
    duration: 0,
    ready: false,
    playing: false,
    speed: 1,
    volume: 0.8,
    leftVolume: 0.65,
    pausedAt: 0,
    currentTime: 0,
    startCtxTime: 0,
    startScoreTime: 0,
    noteIndex: 0,
    scrubbing: false,
  };

  const ctx2d = els.canvas.getContext("2d", { alpha: false });
  let layout = null;
  let audioCtx = null;
  let compressor = null;
  let leftBus = null;
  let master = null;
  const buffers = new Map();
  let sampleMidis = [];
  let samplesPromise = null;
  const voices = new Set();
  let schedTimer = 0;
  let searchSeq = 0;
  let loadSeq = 0;
  let lastAriaSecond = -1;
  let toastTimer = 0;

  function fmtTime(seconds) {
    const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  }

  function fmtCount(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n.toLocaleString("zh-CN") : "";
  }

  function difficultyLabel(value) {
    if (!value) return "";
    return DIFFICULTY[String(value).toLowerCase()] || String(value);
  }

  function displayTitle(title) {
    const value = String(title || "");
    if (!/[A-Z]/.test(value) && /[a-z]/.test(value)) {
      return value.replace(/(^|[\s\-_/(])([a-z])/g, (_, prefix, letter) => prefix + letter.toUpperCase());
    }
    return value;
  }

  function noteLabel(midi) {
    return `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
  }

  function isBlackKey(midi) {
    return BLACK_CLASSES.has(midi % 12);
  }

  function lowerBound(notes, time) {
    let lo = 0;
    let hi = notes.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (notes[mid].t < time) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  function timeoutSignal(ms) {
    if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
      return AbortSignal.timeout(ms);
    }
    const controller = new AbortController();
    window.setTimeout(() => controller.abort(), ms);
    return controller.signal;
  }

  function errorMessage(error, fallback) {
    if (error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      return "请求超时，请稍后再试";
    }
    return error instanceof Error && error.message ? error.message : fallback;
  }

  function toast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      els.toast.hidden = true;
    }, 5000);
  }

  function resolveQuery(raw) {
    const trimmed = raw.trim();
    const mapped = ALIASES[trimmed] || ALIASES[trimmed.toLowerCase()];
    return { query: mapped || trimmed, note: mapped ? `已按「${mapped}」搜索` : "" };
  }

  function showEmpty(raw, resolved, error) {
    els.emptyTitle.textContent = `没找到「${raw}」`;
    const parts = [];
    if (error) parts.push(error.endsWith("。") ? error : `${error}。`);
    if (resolved.note) parts.push(`${resolved.note}。`);
    if (/[\u4e00-\u9fff]/.test(raw)) parts.push("中文歌名可以换成对应的英文名再试。");
    parts.push("曲库以英文标题为主，试试英文名或演奏者，比如「Merry Christmas Mr. Lawrence」「Canon in D」。");
    els.emptyText.textContent = parts.join(" ");
    els.emptyState.hidden = false;
    requestAnimationFrame(() => {
      els.emptyState.scrollIntoView({
        block: "center",
        behavior: REDUCED ? "auto" : "smooth",
      });
    });
  }

  function renderChips() {
    const fragment = document.createDocumentFragment();
    CHIPS.forEach((label) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chip";
      button.textContent = label;
      button.addEventListener("click", () => {
        els.q.value = label;
        runSearch(label);
      });
      fragment.append(button);
    });
    els.chips.append(fragment);
  }

  function renderResults(items, resolved) {
    const fragment = document.createDocumentFragment();
    items.forEach((item, index) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "result-card";
      card.style.setProperty("--delay", `${Math.min(index, 12) * 26}ms`);

      const top = document.createElement("span");
      top.className = "r-top";

      const badge = document.createElement("span");
      badge.className = item.piano ? "badge piano" : "badge";
      badge.textContent = item.piano ? "钢琴" : "MIDI";
      top.append(badge);

      const dur = document.createElement("span");
      dur.className = "r-dur";
      dur.textContent = item.duration || (item.durationSec ? fmtTime(item.durationSec) : "--");
      top.append(dur);

      const title = document.createElement("span");
      title.className = "r-title";
      title.textContent = displayTitle(item.title);

      const artist = document.createElement("span");
      artist.className = "r-artist";
      artist.textContent = item.artist || "";

      const meta = document.createElement("span");
      meta.className = "r-meta";
      const bits = [];
      if (item.difficulty) bits.push(difficultyLabel(item.difficulty));
      if (item.noteCount) bits.push(`${fmtCount(item.noteCount)} 音符`);
      if (!bits.length) bits.push("点击取谱");
      bits.forEach((text, i) => {
        const span = document.createElement("span");
        if (i > 0) span.className = "sep-dot";
        span.textContent = text;
        meta.append(span);
      });

      const play = document.createElement("span");
      play.className = "r-play";
      play.textContent = "播放";
      meta.append(play);

      card.append(top, title, artist, meta);
      card.addEventListener("click", () => openTrack(item));
      fragment.append(card);
    });

    els.results.replaceChildren(fragment);
    els.resultsCount.textContent = `${items.length} 首`;
    els.resultsNote.textContent = [resolved.note, "来源：HamieNET 开放 MIDI 档案"]
      .filter(Boolean)
      .join(" · ");
    els.resultsWrap.hidden = false;
    requestAnimationFrame(() => {
      els.resultsWrap.scrollIntoView({
        block: "start",
        behavior: REDUCED ? "auto" : "smooth",
      });
    });
  }

  async function runSearch(raw, options = {}) {
    const trimmed = (raw || "").trim();
    if (!trimmed) {
      els.q.focus();
      return;
    }
    if (state.view !== "search") showView("search");

    const resolved = resolveQuery(trimmed);
    const seq = ++searchSeq;

    els.searchBtn.classList.add("is-loading");
    els.searchBtn.disabled = true;
    els.searchBtn.setAttribute("aria-busy", "true");
    els.loadingState.hidden = false;
    els.resultsWrap.hidden = true;
    els.emptyState.hidden = true;

    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(resolved.query)}`, {
        headers: { Accept: "application/json" },
        signal: timeoutSignal(25000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "搜索失败，请稍后再试");
      if (seq !== searchSeq) return;

      let items = Array.isArray(data.results) ? data.results : [];
      let resultNote = resolved.note;
      if (!items.length && resolved.query !== trimmed) {
        const fallbackResponse = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          headers: { Accept: "application/json" },
          signal: timeoutSignal(25000),
        });
        const fallbackData = await fallbackResponse.json().catch(() => ({}));
        if (fallbackResponse.ok && Array.isArray(fallbackData.results) && fallbackData.results.length) {
          items = fallbackData.results;
          resultNote = `已按中文原名「${trimmed}」搜索`;
        }
        if (seq !== searchSeq) return;
      }
      if (options.updateUrl !== false) {
        const url = new URL(window.location.href);
        url.searchParams.set("q", trimmed);
        window.history.replaceState(null, "", url);
      }

      els.loadingState.hidden = true;
      if (items.length) {
        renderResults(items, { note: resultNote });
        els.status.textContent = `找到 ${items.length} 首曲目`;
      } else {
        showEmpty(trimmed, resolved, "");
        els.status.textContent = "没有找到曲目";
      }
    } catch (error) {
      if (seq !== searchSeq) return;
      els.loadingState.hidden = true;
      const message = errorMessage(error, "搜索失败，请稍后再试");
      showEmpty(trimmed, resolved, message);
      els.status.textContent = "搜索失败";
      toast(message);
    } finally {
      if (seq === searchSeq) {
        els.searchBtn.classList.remove("is-loading");
        els.searchBtn.disabled = false;
        els.searchBtn.removeAttribute("aria-busy");
      }
    }
  }

  function ensureAudio() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error("这个浏览器不支持 Web Audio");
      audioCtx = new AudioContextClass();
      compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 8;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.006;
      compressor.release.value = 0.3;

      const highpass = audioCtx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 35;
      highpass.Q.value = 0.7;

      const lowShelf = audioCtx.createBiquadFilter();
      lowShelf.type = "lowshelf";
      lowShelf.frequency.value = 200;
      lowShelf.gain.value = -2.5;

      const highShelf = audioCtx.createBiquadFilter();
      highShelf.type = "highshelf";
      highShelf.frequency.value = 2500;
      highShelf.gain.value = 2.5;

      leftBus = audioCtx.createGain();
      leftBus.gain.value = state.leftVolume;
      leftBus.connect(compressor);

      master = audioCtx.createGain();
      master.gain.value = state.volume * 0.9;
      compressor.connect(highpass);
      highpass.connect(lowShelf);
      lowShelf.connect(highShelf);
      highShelf.connect(master);
      master.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
  }

  function decodeBuffer(arrayBuffer) {
    return new Promise((resolve, reject) => {
      const maybePromise = audioCtx.decodeAudioData(arrayBuffer, resolve, reject);
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(resolve, reject);
      }
    });
  }

  function loadSamples(onProgress) {
    ensureAudio();
    if (samplesPromise) return samplesPromise;

    samplesPromise = (async () => {
      let done = 0;
      await Promise.all(
        SAMPLE_NOTES.map(async ([name, midi]) => {
          try {
            const response = await fetch(`/samples/${name}.mp3`);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const buffer = await decodeBuffer(await response.arrayBuffer());
            buffers.set(midi, buffer);
          } catch (error) {
            console.warn("sample failed", name, error);
          } finally {
            done += 1;
            if (onProgress) onProgress(done, SAMPLE_NOTES.length);
          }
        })
      );
      sampleMidis = [...buffers.keys()].sort((a, b) => a - b);
      if (!sampleMidis.length) throw new Error("钢琴音色加载失败，请重试");
      return true;
    })().catch((error) => {
      samplesPromise = null;
      throw error;
    });

    return samplesPromise;
  }

  function nearestSample(midi) {
    if (!sampleMidis.length) return null;
    let lo = 0;
    let hi = sampleMidis.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sampleMidis[mid] < midi) lo = mid + 1;
      else hi = mid;
    }
    let best = sampleMidis[lo];
    if (lo > 0 && Math.abs(sampleMidis[lo - 1] - midi) <= Math.abs(best - midi)) {
      best = sampleMidis[lo - 1];
    }
    const buffer = buffers.get(best);
    if (!buffer) return null;
    return { buffer, rate: Math.pow(2, (midi - best) / 12) };
  }

  function scoreTime() {
    if (!state.playing || !audioCtx) return state.pausedAt;
    return (
      state.startScoreTime +
      Math.max(0, audioCtx.currentTime - state.startCtxTime) * state.speed
    );
  }

  function playNote(note, when) {
    if (!audioCtx) return;
    if (note.left && state.leftVolume <= 0.001) return;
    const sample = nearestSample(note.m);
    if (!sample) return;

    const source = audioCtx.createBufferSource();
    source.buffer = sample.buffer;
    source.playbackRate.value = sample.rate;

    const gain = audioCtx.createGain();
    const velocity = clamp(Number(note.v) || 0.7, 0.05, 1);
    const peak = clamp(0.38 * Math.pow(0.28 + 0.72 * velocity, 1.15), 0.0001, 0.7);
    const start = Math.max(when, audioCtx.currentTime);
    const release = start + Math.max(0.08, (note.audioD || note.d) / state.speed);

    const fadeStart = Math.max(start + 0.01, release - 0.02);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.008);
    if (fadeStart > start + 0.008) {
      gain.gain.setValueAtTime(peak, fadeStart);
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, release + 0.12);

    source.connect(gain);
    gain.connect(note.left ? leftBus : compressor);
    source.start(start);
    source.stop(release + 0.16);

    const voice = { source, gain };
    voices.add(voice);
    source.onended = () => {
      voices.delete(voice);
      try {
        gain.disconnect();
      } catch {
      }
    };
  }

  function stopVoices(fade = 0.03) {
    if (!audioCtx) {
      voices.clear();
      return;
    }
    const now = audioCtx.currentTime;
    voices.forEach((voice) => {
      try {
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setTargetAtTime(0.0001, now, fade);
        voice.source.stop(now + fade * 3 + 0.02);
      } catch {
      }
    });
    voices.clear();
  }

  function scheduleAhead() {
    if (!state.playing || !audioCtx) return;
    const target = scoreTime() + 1.5;
    while (state.noteIndex < state.notes.length) {
      const note = state.notes[state.noteIndex];
      if (note.t > target) break;
      const when = state.startCtxTime + (note.t - state.startScoreTime) / state.speed;
      if (when >= audioCtx.currentTime - 0.03) playNote(note, when);
      state.noteIndex += 1;
    }
  }

  function setScheduler(on) {
    if (on) {
      if (!schedTimer) schedTimer = window.setInterval(scheduleAhead, 70);
    } else if (schedTimer) {
      window.clearInterval(schedTimer);
      schedTimer = 0;
    }
  }

  function updatePlayButton() {
    els.playBtn.dataset.playing = state.playing ? "true" : "false";
    els.playBtn.setAttribute("aria-label", state.playing ? "暂停" : "播放");
    els.playBtn.disabled = !state.ready;
    els.restartBtn.disabled = !state.ready;
    els.seek.disabled = !state.ready;
  }

  function updateTimeUi(force = false) {
    const duration = state.duration || 0;
    const current = clamp(state.playing ? scoreTime() : state.pausedAt, 0, duration);
    state.currentTime = current;
    els.curTime.textContent = fmtTime(current);
    els.durTime.textContent = fmtTime(duration);

    if (!state.scrubbing) {
      const progress = duration ? (current / duration) * 100 : 0;
      els.seek.value = String(Math.round(progress * 10));
      els.seek.style.setProperty("--p", `${progress.toFixed(2)}%`);
      const second = Math.floor(current);
      if (force || second !== lastAriaSecond) {
        lastAriaSecond = second;
        els.seek.setAttribute("aria-valuetext", `${fmtTime(current)} / ${fmtTime(duration)}`);
      }
    }
  }

  function playFrom(time) {
    if (!state.ready) return;
    ensureAudio();
    let start = clamp(time, 0, state.duration);
    if (start >= state.duration - 0.05) start = 0;

    stopVoices(0.015);
    state.pausedAt = start;
    state.startScoreTime = start;
    state.startCtxTime = audioCtx.currentTime + 0.08;
    state.noteIndex = lowerBound(state.notes, start);
    state.playing = true;
    setScheduler(true);
    scheduleAhead();
    updatePlayButton();
    updateTimeUi(true);
  }

  function pause() {
    if (!state.playing) return;
    const current = scoreTime();
    state.playing = false;
    state.pausedAt = clamp(current, 0, state.duration);
    stopVoices();
    setScheduler(false);
    updatePlayButton();
    updateTimeUi(true);
  }

  function togglePlay() {
    if (!state.ready) return;
    if (state.playing) {
      pause();
      return;
    }
    try {
      playFrom(state.pausedAt);
    } catch (error) {
      toast(errorMessage(error, "无法播放"));
    }
  }

  function seekTo(time) {
    if (!state.ready) return;
    const target = clamp(time, 0, state.duration);
    const wasPlaying = state.playing;

    if (wasPlaying) stopVoices(0.012);
    state.pausedAt = target;

    if (wasPlaying && target < state.duration - 0.05) {
      state.startScoreTime = target;
      state.startCtxTime = audioCtx.currentTime + 0.05;
      state.noteIndex = lowerBound(state.notes, target);
      state.playing = true;
      scheduleAhead();
    } else if (wasPlaying) {
      state.playing = false;
      setScheduler(false);
    }

    updatePlayButton();
    updateTimeUi(true);
  }

  function restart() {
    if (!state.ready) return;
    if (state.playing) {
      seekTo(0);
    } else {
      state.pausedAt = 0;
      updateTimeUi(true);
    }
  }

  function setSpeed(value) {
    const speed = Number(value);
    if (!Number.isFinite(speed) || speed <= 0) return;
    const current = state.playing ? scoreTime() : state.pausedAt;
    const wasPlaying = state.playing;

    if (wasPlaying) stopVoices(0.012);
    state.speed = speed;
    state.pausedAt = clamp(current, 0, state.duration);

    if (wasPlaying) {
      state.startScoreTime = state.pausedAt;
      state.startCtxTime = audioCtx.currentTime + 0.05;
      state.noteIndex = lowerBound(state.notes, state.pausedAt);
      state.playing = true;
      scheduleAhead();
    }

    updateTimeUi(true);
    try {
      localStorage.setItem("piano.speed", String(speed));
    } catch {
    }
  }

  function applyLeftVolume() {
    const value = clamp(Number(els.leftVol.value) || 0, 0, 100);
    state.leftVolume = value / 100;
    if (audioCtx && leftBus) {
      leftBus.gain.setTargetAtTime(state.leftVolume, audioCtx.currentTime, 0.02);
    }
    els.leftVol.style.setProperty("--p", `${value}%`);
    els.leftVol.setAttribute("aria-valuetext", `${value}%`);
    try {
      localStorage.setItem("piano.leftVol", String(value));
    } catch {
    }
  }

  function applyVolume() {
    const value = clamp(Number(els.volume.value) || 0, 0, 100);
    state.volume = value / 100;
    if (audioCtx && master) {
      master.gain.setTargetAtTime(state.volume * 0.9, audioCtx.currentTime, 0.02);
    }
    els.volume.style.setProperty("--p", `${value}%`);
    els.volume.setAttribute("aria-valuetext", `${value}%`);
    try {
      localStorage.setItem("piano.volume", String(value));
    } catch {
    }
  }

  function renderSongMeta(item, actualDuration, actualNotes) {
    const bits = [];
    if (item.artist) bits.push(item.artist);
    const duration = actualDuration || item.duration;
    if (duration) bits.push(actualDuration ? fmtTime(actualDuration) : duration);
    if (item.difficulty) bits.push(difficultyLabel(item.difficulty));
    const notes = actualNotes || item.noteCount;
    if (notes) bits.push(`${fmtCount(notes)} 个音符`);
    els.songSub.textContent = bits.join(" · ");
  }

  function buildNotes(midi, extraPedals) {
    const notes = [];
    let maxDur = 0;
    let duration = Number(midi.duration) || 0;

    const pedalEvents = [];
    midi.tracks.forEach((track) => {
      const cc64 = track.controlChanges && track.controlChanges[64];
      if (!cc64) return;
      cc64.forEach((event) => {
        const t = Number(event.time);
        if (!Number.isFinite(t)) return;
        pedalEvents.push({ t: Math.max(0, t), down: Number(event.value) >= 1 });
      });
    });
    if (Array.isArray(extraPedals)) {
      extraPedals.forEach((event) => {
        if (event && Number.isFinite(event.t)) {
          pedalEvents.push({ t: Math.max(0, event.t), down: !!event.down });
        }
      });
    }
    pedalEvents.sort((a, b) => a.t - b.t);

    midi.tracks.forEach((track) => {
      if (track.channel === 9) return;
      const name = String(track.name || "").toLowerCase();
      let forced = null;
      if (/(^|\b)(left|bass|l\.?h\.?)(\b|$)/.test(name)) forced = "L";
      else if (/(^|\b)(right|melody|treble|lead|r\.?h\.?)(\b|$)/.test(name)) forced = "R";

      track.notes.forEach((note) => {
        const midiNumber = Number(note.midi);
        if (!Number.isFinite(note.time) || !Number.isFinite(midiNumber)) return;
        if (midiNumber < 21 || midiNumber > 108) return;
        const t = Math.max(0, note.time);
        const d = Math.max(0.04, Number(note.duration) || 0);
        notes.push({
          t,
          d,
          audioD: d,
          m: Math.round(midiNumber),
          v: Number(note.velocity) || 0.7,
          left: forced ? forced === "L" : midiNumber < 60,
        });
      });
    });

    notes.sort((a, b) => a.t - b.t || a.m - b.m);

    if (pedalEvents.length) {
      notes.forEach((note) => {
        const naturalEnd = note.t + note.d;
        let pedalDown = false;
        let pedalUp = Infinity;
        for (let i = pedalEvents.length - 1; i >= 0; i -= 1) {
          if (pedalEvents[i].t <= naturalEnd) {
            pedalDown = pedalEvents[i].down;
            if (pedalDown) {
              for (let j = i + 1; j < pedalEvents.length; j += 1) {
                if (!pedalEvents[j].down) { pedalUp = pedalEvents[j].t; break; }
              }
            }
            break;
          }
        }
        if (pedalDown && pedalUp > naturalEnd) {
          note.audioD = Math.min(pedalUp, naturalEnd + 2.5) - note.t;
          note.sustained = true;
        }
      });
    }

    notes.forEach((note) => {
      const audible = note.audioD || note.d;
      if (audible > maxDur) maxDur = audible;
      if (note.t + audible > duration) duration = note.t + audible;
    });

    return { notes, duration, maxDur };
  }

  function setOverlay(kind, message) {
    els.overlay.hidden = kind === "done";
    els.overlay.dataset.state = kind;
    els.overlayMsg.textContent = message || "";
    els.stage.setAttribute("aria-busy", kind === "loading" ? "true" : "false");
    const spinner = els.overlay.querySelector(".spinner");
    if (spinner) spinner.hidden = kind !== "loading";
    els.retryBtn.hidden = kind !== "error";
    if (kind === "error") {
      requestAnimationFrame(() => els.retryBtn.focus({ preventScroll: true }));
    }
  }

  const CONVERT_PROMPT = [
    "请把这张乐谱照片转换成 MusicXML 格式的乐谱文件。要求：",
    "1. 只输出 MusicXML 代码（从 <score-partwise> 开始），不要输出任何解释文字。",
    "2. 准确识别音高、时值、调号、拍号与速度。",
    "3. 钢琴谱请用两个声部（<staff>1</staff> 右手，<staff>2</staff> 左手）。",
    "4. 保留延音踏板标记（<pedal type=\"start\"/> 与 <pedal type=\"stop\"/>）。",
    "5. 无法辨认的地方请凭乐理合理推测，不要留空或输出占位符。",
    "6. 确保 XML 结构完整、可被 MuseScore 打开。",
    "",
    "乐谱图片见附件。",
  ].join("\n");

  function describeFile(file) {
    const name = file && file.name ? String(file.name) : "本地琴谱";
    return name.replace(/\.[^.]+$/, "");
  }

  function prepareBuilt(built) {
    if (!built.notes.length) throw new Error("这份琴谱没有可播放的音符");
    if (built.duration > 60 * 30) throw new Error("这首超过 30 分钟，暂时不加载");
    if (built.notes[0].t > 1.2) {
      const shift = built.notes[0].t - 0.4;
      built.notes.forEach((note) => {
        note.t = Math.max(0, note.t - shift);
      });
      built.duration = Math.max(0.2, built.duration - shift);
    }
    return built;
  }

  async function openLocalScore(arrayBuffer, title, kind, extraPedals) {
    const seq = ++loadSeq;
    state.track = { id: "", title, url: "", local: true, kind };
    state.ready = false;
    state.playing = false;
    state.notes = [];
    state.maxDur = 0;
    state.duration = 0;
    state.pausedAt = 0;
    state.currentTime = 0;
    state.noteIndex = 0;

    stopVoices(0.01);
    setScheduler(false);
    updatePlayButton();
    els.songTitle.textContent = displayTitle(title);
    els.sourceLink.href = "https://www.musicxml.com";
    els.downloadLink.removeAttribute("href");
    els.downloadLink.setAttribute("aria-disabled", "true");
    els.curTime.textContent = "0:00";
    els.durTime.textContent = "0:00";
    els.seek.value = "0";
    els.seek.style.setProperty("--p", "0%");
    els.seek.setAttribute("aria-valuetext", "0:00 / 0:00");
    lastAriaSecond = -1;

    showView("player");
    els.songTitle.focus({ preventScroll: true });
    setOverlay("loading", "正在解析琴谱…");

    try {
      ensureAudio();
      if (typeof Midi === "undefined") throw new Error("MIDI 解析器没有加载");
      const midi = new Midi(arrayBuffer);
      const built = buildNotes(midi, extraPedals);
      prepareBuilt(built);
      if (seq !== loadSeq) return;

      state.notes = built.notes;
      state.duration = built.duration;
      state.maxDur = built.maxDur;
      renderSongMeta(state.track, state.duration, state.notes.length);
      els.durTime.textContent = fmtTime(state.duration);
      els.seek.setAttribute("aria-valuetext", `0:00 / ${fmtTime(state.duration)}`);
      els.status.textContent = `已导入 ${title}，共 ${state.notes.length} 个音符`;

      setupOverlayProgress();
      await loadSamples((done, total) => {
        if (seq === loadSeq) {
          els.overlayMsg.textContent = `正在加载钢琴音色 ${done}/${total}…`;
        }
      });
      if (seq !== loadSeq) return;

      state.ready = true;
      updatePlayButton();
      updateTimeUi(true);
      resizeCanvas();
      setOverlay("done", "");
    } catch (error) {
      if (seq !== loadSeq) return;
      const message = errorMessage(error, "导入失败，请检查文件格式");
      setOverlay("error", message);
      toast(message);
    }
  }

  async function importMidiFile(file) {
    if (!file) return;
    const size = file.size || 0;
    if (size > 20 * 1024 * 1024) {
      toast("MIDI 文件不能超过 20 MB");
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      await openLocalScore(buffer, describeFile(file), "MIDI");
    } catch (error) {
      toast(errorMessage(error, "读取 MIDI 失败"));
    }
  }

  function quarterToSec(quarter, breakpoints) {
    if (!breakpoints.length) return 0;
    let i = 0;
    while (i < breakpoints.length - 1 && breakpoints[i + 1].quarterPos <= quarter) i += 1;
    const a = breakpoints[i];
    const b = breakpoints[Math.min(i + 1, breakpoints.length - 1)];
    if (b.quarterPos <= a.quarterPos) return a.midiSec;
    const ratio = (quarter - a.quarterPos) / (b.quarterPos - a.quarterPos);
    return a.midiSec + ratio * (b.midiSec - a.midiSec);
  }

  function extractMusicXmlPedals(score) {
    const M = window.MusicXmlIO;
    if (!M || !M.getPedalMarkings || !M.generatePlaybackTimeline) return [];
    const marks = M.getPedalMarkings(score);
    if (!marks.length) return [];
    const timeline = M.generatePlaybackTimeline(score);
    const starts = new Map();
    timeline.breakpoints.forEach((bp) => {
      if (!starts.has(bp.measureNumber)) starts.set(bp.measureNumber, bp.quarterPos);
    });
    let fallback = 0;
    const measureStart = (index, number) => {
      if (starts.has(number)) return starts.get(number);
      return fallback;
    };
    const events = [];
    const part = score.parts && score.parts[0];
    if (!part || !part.measures) return events;
    part.measures.forEach((measure, mi) => {
      const mq = measureStart(mi, measure.number);
      let tick = 0;
      let measureTicks = 0;
      measure.entries.forEach((entry) => {
        if (entry.type === "note") {
          tick += Number(entry.duration) || 0;
          measureTicks += Number(entry.duration) || 0;
        } else if (entry.type === "backup") {
          tick -= Number(entry.duration) || 0;
        } else if (entry.type === "forward") {
          tick += Number(entry.duration) || 0;
        } else if (entry.type === "direction" && entry.directionTypes) {
          const pedal = entry.directionTypes.find((d) => d.kind === "pedal");
          if (pedal) {
            const divisions = M.getDivisions ? (M.getDivisions(score, { part: 0 }) || 1) : 1;
            const quarter = mq + tick / divisions;
            events.push({ t: quarterToSec(quarter, timeline.breakpoints), down: pedal.type === "start" });
          }
        }
      });
      fallback = mq + measureTicks / 4;
    });
    return events.sort((a, b) => a.t - b.t);
  }

  async function importMusicXmlText(text, title) {
    const raw = String(text || "").trim();
    if (!raw) {
      toast("请先粘贴 MusicXML 内容");
      return;
    }
    if (typeof MusicXmlIO === "undefined") {
      toast("MusicXML 解析器没有加载");
      return;
    }
    try {
      let score = null;
      const rawText = raw.replace(/^```(?:xml)?\s*/i, "").replace(/```\s*$/, "");
      if (/^\s*<score-partwise/i.test(rawText)) {
        score = MusicXmlIO.parse(rawText);
      } else if (rawText.includes("<score-partwise")) {
        const start = rawText.indexOf("<score-partwise");
        const end = rawText.lastIndexOf("</score-partwise>");
        if (end > start) score = MusicXmlIO.parse(rawText.slice(start, end + 17));
      }
      if (!score) throw new Error("没有找到有效的 MusicXML 内容");

      const midiBytes = MusicXmlIO.exportMidi(score, { tempo: 120 });
      const buffer = midiBytes.buffer instanceof ArrayBuffer
        ? midiBytes.buffer.slice(midiBytes.byteOffset, midiBytes.byteOffset + midiBytes.byteLength)
        : midiBytes;
      const pedals = extractMusicXmlPedals(score);
      await openLocalScore(buffer, title || "本地琴谱", "MusicXML", pedals);
    } catch (error) {
      toast(errorMessage(error, "MusicXML 解析失败，请检查内容是否完整"));
    }
  }

  async function importMusicXmlFile(file) {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      toast("MusicXML 文件不能超过 20 MB");
      return;
    }
    try {
      const text = await file.text();
      await importMusicXmlText(text, describeFile(file));
    } catch (error) {
      toast(errorMessage(error, "读取 MusicXML 失败"));
    }
  }

  function openAssistant() {
    els.promptText.value = CONVERT_PROMPT;
    els.xmlPaste.value = "";
    els.assistantModal.hidden = false;
    els.xmlPaste.focus();
  }

  function closeAssistant() {
    els.assistantModal.hidden = true;
    els.promptText.value = "";
    els.xmlPaste.value = "";
  }

  async function openTrack(item) {
    const seq = ++loadSeq;
    state.track = item;
    state.ready = false;
    state.playing = false;
    state.notes = [];
    state.maxDur = 0;
    state.duration = 0;
    state.pausedAt = 0;
    state.currentTime = 0;
    state.noteIndex = 0;

    stopVoices(0.01);
    setScheduler(false);
    updatePlayButton();

    els.songTitle.textContent = displayTitle(item.title);
    renderSongMeta(item);
    els.sourceLink.href = item.url || "https://www.hamienet.com";
    els.downloadLink.removeAttribute("href");
    els.downloadLink.setAttribute("aria-disabled", "true");
    els.curTime.textContent = "0:00";
    els.durTime.textContent = "0:00";
    els.seek.value = "0";
    els.seek.style.setProperty("--p", "0%");
    els.seek.setAttribute("aria-valuetext", "0:00 / 0:00");
    lastAriaSecond = -1;

    showView("player");
    els.songTitle.focus({ preventScroll: true });
    setOverlay("loading", "正在取谱…");

    try {
      ensureAudio();
      const response = await fetch(`/api/midi/${encodeURIComponent(item.id)}`, {
        signal: timeoutSignal(60000),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "取谱失败，请稍后重试");
      }
      const arrayBuffer = await response.arrayBuffer();
      if (seq !== loadSeq) return;

      if (typeof Midi === "undefined") throw new Error("MIDI 解析器没有加载");
      const midi = new Midi(arrayBuffer);
      const built = buildNotes(midi);
      if (!built.notes.length) throw new Error("这首 MIDI 没有可播放的音符");
      if (built.duration > 60 * 30) throw new Error("这首超过 30 分钟，暂时不加载");
      if (built.notes[0].t > 1.2) {
        const shift = built.notes[0].t - 0.4;
        built.notes.forEach((note) => {
          note.t = Math.max(0, note.t - shift);
        });
        built.duration = Math.max(0.2, built.duration - shift);
      }
      if (seq !== loadSeq) return;

      state.notes = built.notes;
      state.duration = built.duration;
      state.maxDur = built.maxDur;
      renderSongMeta(item, state.duration, state.notes.length);
      els.durTime.textContent = fmtTime(state.duration);
      els.seek.setAttribute("aria-valuetext", `0:00 / ${fmtTime(state.duration)}`);
      els.downloadLink.href = `/api/midi/${encodeURIComponent(item.id)}?download=1`;
      els.downloadLink.removeAttribute("aria-disabled");

      setupOverlayProgress();
      await loadSamples((done, total) => {
        if (seq === loadSeq) {
          els.overlayMsg.textContent = `正在加载钢琴音色 ${done}/${total}…`;
        }
      });
      if (seq !== loadSeq) return;

      state.ready = true;
      updatePlayButton();
      updateTimeUi(true);
      resizeCanvas();
      setOverlay("done", "");
    } catch (error) {
      if (seq !== loadSeq) return;
      const message = errorMessage(error, "加载失败，请重试");
      setOverlay("error", message);
      toast(message);
    }
  }

  function setupOverlayProgress() {
    els.overlayMsg.textContent = "正在加载钢琴音色…";
    const spinner = els.overlay.querySelector(".spinner");
    if (spinner) spinner.hidden = false;
    els.retryBtn.hidden = true;
    els.stage.setAttribute("aria-busy", "true");
    els.overlay.hidden = false;
    els.overlay.dataset.state = "loading";
  }

  function showView(view) {
    state.view = view;
    els.searchView.hidden = view !== "search";
    els.playerView.hidden = view !== "player";
    window.scrollTo({ top: 0, behavior: "auto" });
    document.title = view === "player" && state.track
      ? `${displayTitle(state.track.title)} · 落键`
      : "落键 · 搜歌练琴";
    if (view === "player") {
      requestAnimationFrame(resizeCanvas);
    }
  }

  function goBack() {
    loadSeq += 1;
    if (state.playing) pause();
    state.playing = false;
    stopVoices(0.01);
    setScheduler(false);
    showView("search");
    requestAnimationFrame(() => els.q.focus({ preventScroll: true }));
  }

  function computeLayout(width, height) {
    const kbH = Math.round(Math.max(88, Math.min(142, height * 0.23)));
    const kbTop = height - kbH;
    const keys = new Map();
    const whites = [];

    for (let midi = 21; midi <= 108; midi += 1) {
      if (!isBlackKey(midi)) whites.push(midi);
    }

    const whiteW = width / whites.length;
    let whiteIndex = 0;
    for (let midi = 21; midi <= 108; midi += 1) {
      if (!isBlackKey(midi)) {
        keys.set(midi, { midi, x: whiteIndex * whiteW, w: whiteW, black: false });
        whiteIndex += 1;
      } else {
        const blackW = whiteW * 0.62;
        keys.set(midi, {
          midi,
          x: whiteIndex * whiteW - blackW / 2,
          w: blackW,
          black: true,
        });
      }
    }

    const background = ctx2d.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, "#0c1122");
    background.addColorStop(0.72, "#080b15");
    background.addColorStop(1, "#070a12");

    const whiteGradient = ctx2d.createLinearGradient(0, kbTop, 0, height);
    whiteGradient.addColorStop(0, "#f6f1e6");
    whiteGradient.addColorStop(1, "#d6cebc");

    const blackGradient = ctx2d.createLinearGradient(0, kbTop, 0, kbTop + kbH * 0.62);
    blackGradient.addColorStop(0, "#242a3a");
    blackGradient.addColorStop(1, "#090c14");

    const nowGradient = ctx2d.createLinearGradient(0, 0, width, 0);
    nowGradient.addColorStop(0, "rgba(56,189,248,0)");
    nowGradient.addColorStop(0.35, "rgba(56,189,248,0.38)");
    nowGradient.addColorStop(0.65, "rgba(251,191,36,0.38)");
    nowGradient.addColorStop(1, "rgba(251,191,36,0)");

    return {
      width,
      height,
      kbH,
      kbTop,
      fallH: kbTop,
      whiteW,
      keys,
      whites,
      background,
      whiteGradient,
      blackGradient,
      nowGradient,
    };
  }

  function resizeCanvas() {
    if (!ctx2d) return;
    const rect = els.canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(rect.width * dpr);
    const pixelHeight = Math.round(rect.height * dpr);
    if (els.canvas.width !== pixelWidth || els.canvas.height !== pixelHeight) {
      els.canvas.width = pixelWidth;
      els.canvas.height = pixelHeight;
    }
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout = computeLayout(rect.width, rect.height);
    draw();
  }

  function drawKeyboard(activeKeys) {
    if (!layout) return;
    const { kbTop, kbH, height, whiteW, keys } = layout;

    ctx2d.fillStyle = "#05070d";
    ctx2d.fillRect(0, kbTop, layout.width, kbH);

    for (const midi of layout.whites) {
      const key = keys.get(midi);
      const active = activeKeys.get(midi);
      ctx2d.fillStyle = active
        ? (active === "left" ? LEFT_COLOR : RIGHT_COLOR)
        : layout.whiteGradient;
      ctx2d.fillRect(key.x, kbTop, Math.max(1, key.w - 0.8), kbH);
      ctx2d.fillStyle = active ? "rgba(255,255,255,0.38)" : "rgba(0,0,0,0.09)";
      ctx2d.fillRect(key.x, kbTop, Math.max(1, key.w - 0.8), active ? 2 : 1);
      if (midi % 12 === 0 && whiteW >= 16) {
        ctx2d.fillStyle = active ? "rgba(9,12,20,0.82)" : "rgba(30,33,41,0.88)";
        ctx2d.font = '11px "SFMono-Regular", Menlo, Consolas, monospace';
        ctx2d.textAlign = "center";
        ctx2d.fillText(noteLabel(midi), key.x + key.w / 2, height - 9);
      }
    }

    for (let midi = 21; midi <= 108; midi += 1) {
      if (!isBlackKey(midi)) continue;
      const key = keys.get(midi);
      const active = activeKeys.get(midi);
      const blackH = Math.round(kbH * 0.62);
      if (active) {
        ctx2d.save();
        ctx2d.shadowColor = active === "left" ? "rgba(56,189,248,0.65)" : "rgba(251,191,36,0.65)";
        ctx2d.shadowBlur = 16;
        ctx2d.fillStyle = active === "left" ? LEFT_COLOR : RIGHT_COLOR;
        ctx2d.fillRect(key.x, kbTop, key.w, blackH);
        ctx2d.restore();
      } else {
        ctx2d.fillStyle = layout.blackGradient;
        ctx2d.fillRect(key.x, kbTop, key.w, blackH);
        ctx2d.fillStyle = "rgba(255,255,255,0.12)";
        ctx2d.fillRect(key.x + 1, kbTop + 1, Math.max(1, key.w - 2), 1);
      }
    }
  }

  function drawNote(note, time) {
    if (!layout) return;
    const key = layout.keys.get(note.m);
    if (!key) return;

    const bottom = layout.kbTop - ((note.t - time) / WINDOW_SECONDS) * layout.fallH;
    const barHeight = Math.max(6, (note.d / WINDOW_SECONDS) * layout.fallH);
    const top = bottom - barHeight;
    if (bottom <= 0 || top >= layout.kbTop) return;

    const y = Math.max(0, top);
    const h = Math.min(layout.kbTop, bottom) - y;
    if (h < 1) return;

    const width = key.black ? key.w - 1.5 : key.w * 0.8;
    const x = key.x + (key.w - width) / 2;
    const activeNow = note.t <= time && note.t + note.d >= time;
    const color = note.left ? LEFT_COLOR : RIGHT_COLOR;

    ctx2d.save();
    ctx2d.globalAlpha = activeNow ? 1 : 0.82;
    if (activeNow) {
      ctx2d.shadowColor = note.left ? "rgba(56,189,248,0.6)" : "rgba(251,191,36,0.6)";
      ctx2d.shadowBlur = 14;
    }
    ctx2d.fillStyle = color;
    if (typeof ctx2d.roundRect === "function") {
      ctx2d.beginPath();
      ctx2d.roundRect(x, y, width, h, Math.min(3.5, width / 3));
      ctx2d.fill();
    } else {
      ctx2d.fillRect(x, y, width, h);
    }
    if (!activeNow && h > 9) {
      ctx2d.shadowBlur = 0;
      ctx2d.globalAlpha = 0.32;
      ctx2d.fillStyle = "#ffffff";
      ctx2d.fillRect(x + 1.5, y + 1.5, Math.max(1, width - 3), 1.2);
    }
    ctx2d.restore();
  }

  function draw() {
    if (!layout) return;
    const { width, height, kbTop, nowGradient, keys, whites } = layout;
    const time = state.playing ? scoreTime() : state.pausedAt;

    ctx2d.fillStyle = layout.background;
    ctx2d.fillRect(0, 0, width, height);

    for (const midi of whites) {
      if (midi % 12 !== 0) continue;
      const key = keys.get(midi);
      ctx2d.fillStyle = "rgba(255,255,255,0.035)";
      ctx2d.fillRect(key.x, 0, 1, kbTop);
    }

    const activeKeys = new Map();
    if (state.notes.length) {
      const from = lowerBound(state.notes, time - Math.max(0.2, state.maxDur));
      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.rect(0, 0, width, kbTop);
      ctx2d.clip();
      for (let i = from; i < state.notes.length; i += 1) {
        const note = state.notes[i];
        if (note.t > time + WINDOW_SECONDS) break;
        if (note.t + note.d < time) continue;
        if (note.t <= time) activeKeys.set(note.m, note.left ? "left" : "right");
        drawNote(note, time);
      }
      ctx2d.restore();
    }

    drawKeyboard(activeKeys);
    ctx2d.fillStyle = nowGradient;
    ctx2d.fillRect(0, kbTop - 1, width, 2);

    updateTimeUi();

    if (state.playing && scoreTime() >= state.duration + 0.6) {
      endPlayback();
    }
  }

  function endPlayback() {
    state.playing = false;
    state.pausedAt = state.duration;
    setScheduler(false);
    stopVoices(0.05);
    updatePlayButton();
    updateTimeUi(true);
  }

  function loop() {
    requestAnimationFrame(loop);
    if (state.view === "player" && state.ready && !document.hidden) draw();
  }

  function initPrefs() {
    try {
      const savedSpeed = Number(localStorage.getItem("piano.speed"));
      if ([0.5, 0.75, 1, 1.25, 1.5].includes(savedSpeed)) {
        state.speed = savedSpeed;
        els.speed.value = String(savedSpeed);
      }
      const savedVolume = Number.parseInt(localStorage.getItem("piano.volume") || "", 10);
      if (Number.isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 100) {
        state.volume = savedVolume / 100;
        els.volume.value = String(savedVolume);
      }
      const savedLeft = Number.parseInt(localStorage.getItem("piano.leftVol") || "", 10);
      if (Number.isFinite(savedLeft) && savedLeft >= 0 && savedLeft <= 100) {
        state.leftVolume = savedLeft / 100;
        els.leftVol.value = String(savedLeft);
      }
    } catch {
    }
    els.volume.style.setProperty("--p", `${els.volume.value}%`);
    els.volume.setAttribute("aria-valuetext", `${els.volume.value}%`);
    els.leftVol.style.setProperty("--p", `${els.leftVol.value}%`);
    els.leftVol.setAttribute("aria-valuetext", `${els.leftVol.value}%`);
  }

  els.form.addEventListener("submit", (event) => {
    event.preventDefault();
    runSearch(els.q.value);
  });

  els.importMidiBtn.addEventListener("click", () => els.fileMidi.click());
  els.importXmlBtn.addEventListener("click", () => els.fileXml.click());
  els.assistantBtn.addEventListener("click", openAssistant);
  els.assistantClose.addEventListener("click", closeAssistant);
  els.assistantCancel.addEventListener("click", closeAssistant);
  els.assistantModal.addEventListener("click", (event) => {
    if (event.target === els.assistantModal) closeAssistant();
  });
  els.copyPromptBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(els.promptText.value);
      toast("提示词已复制");
    } catch {
      els.promptText.select();
      toast("请手动复制选中的提示词");
    }
  });
  els.xmlPlayBtn.addEventListener("click", () => {
    importMusicXmlText(els.xmlPaste.value, "粘贴的琴谱");
  });
  els.fileMidi.addEventListener("change", () => {
    const file = els.fileMidi.files && els.fileMidi.files[0];
    if (file) importMidiFile(file);
    els.fileMidi.value = "";
  });
  els.fileXml.addEventListener("change", () => {
    const file = els.fileXml.files && els.fileXml.files[0];
    if (file) importMusicXmlFile(file);
    els.fileXml.value = "";
  });

  document.addEventListener("dragover", (event) => {
    if (!event.dataTransfer) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });
  document.addEventListener("dragleave", (event) => {
    if (event.target === document.documentElement || event.target === document.body) {
      document.body.classList.remove("is-dragover");
    }
  });
  document.addEventListener("drop", (event) => {
    if (!event.dataTransfer || !event.dataTransfer.files || !event.dataTransfer.files.length) return;
    event.preventDefault();
    document.body.classList.remove("is-dragover");
    const file = event.dataTransfer.files[0];
    const name = (file.name || "").toLowerCase();
    if (/\.(mid|midi)$/.test(name)) importMidiFile(file);
    else if (/\.(musicxml|mxl|xml)$/.test(name)) importMusicXmlFile(file);
    else toast("请拖入 .mid / .musicxml / .mxl 文件");
  });
  document.addEventListener("dragenter", (event) => {
    if (event.dataTransfer && Array.from(event.dataTransfer.types || []).includes("Files")) {
      document.body.classList.add("is-dragover");
    }
  });

  els.backBtn.addEventListener("click", goBack);
  els.playBtn.addEventListener("click", togglePlay);
  els.restartBtn.addEventListener("click", restart);
  els.retryBtn.addEventListener("click", () => {
    if (state.track) openTrack(state.track);
  });

  els.seek.addEventListener("input", () => {
    if (!state.ready) return;
    state.scrubbing = true;
    const time = (state.duration * Number(els.seek.value)) / 1000;
    els.curTime.textContent = fmtTime(time);
    els.seek.style.setProperty("--p", `${(Number(els.seek.value) / 10).toFixed(2)}%`);
    els.seek.setAttribute("aria-valuetext", `${fmtTime(time)} / ${fmtTime(state.duration)}`);
  });

  els.seek.addEventListener("change", () => {
    state.scrubbing = false;
    if (!state.ready) return;
    seekTo((state.duration * Number(els.seek.value)) / 1000);
  });

  els.speed.addEventListener("change", () => {
    setSpeed(els.speed.value);
  });

  els.volume.addEventListener("input", applyVolume);
  els.leftVol.addEventListener("input", applyLeftVolume);

  document.addEventListener("keydown", (event) => {
    if (state.view !== "player") return;
    const active = document.activeElement;
    const tag = active ? active.tagName : "";
    if (/^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(tag) || (active && active.isContentEditable)) {
      return;
    }
    if (event.code === "Space") {
      event.preventDefault();
      togglePlay();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      seekTo((state.playing ? scoreTime() : state.pausedAt) - 5);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      seekTo((state.playing ? scoreTime() : state.pausedAt) + 5);
    } else if (event.key.toLowerCase() === "r") {
      event.preventDefault();
      restart();
    }
  });

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => {
      if (state.view === "player") resizeCanvas();
    });
    observer.observe(els.stage);
  } else {
    window.addEventListener("resize", () => {
      if (state.view === "player") resizeCanvas();
    });
  }

  window.__piano = {
    get state() {
      return {
        ready: state.ready,
        playing: state.playing,
        time: state.playing ? scoreTime() : state.pausedAt,
        duration: state.duration,
        notes: state.notes.length,
        title: state.track ? state.track.title : "",
      };
    },
    play: togglePlay,
    pause,
    seek: seekTo,
    audio: {
      get ctx() { return audioCtx; },
      get master() { return master; },
      get samples() { return sampleMidis.slice(); },
      get loaded() { return buffers.size; },
    },
  };

  renderChips();
  initPrefs();
  updatePlayButton();
  els.seek.style.setProperty("--p", "0%");
  requestAnimationFrame(loop);

  const initial = new URLSearchParams(window.location.search).get("q");
  if (initial && initial.trim()) {
    els.q.value = initial.trim();
    runSearch(initial, { updateUrl: false });
  }
})();
