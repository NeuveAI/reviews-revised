// The talk player: one slide at a time, click steps, clips that play only on their
// slide, and a presenter view kept in step with the audience window.
(() => {
  "use strict";

  const W = 1920, H = 1080;
  const stage = document.getElementById("stage");
  const frame = document.getElementById("frame");
  const notes = JSON.parse(document.getElementById("notes-data").textContent);
  const templates = [...stage.children].map((s) => s.outerHTML); // pristine copies for previews
  const slides = [...stage.children];
  const total = slides.length;
  const isPresenter = new URLSearchParams(location.search).has("presenter");
  const channel = "BroadcastChannel" in window ? new BroadcastChannel("neuve-talk") : null;

  // Clips: each picture that names a clip becomes a muted, looping video with the picture as poster.
  for (const img of stage.querySelectorAll("img[data-video]")) {
    const v = document.createElement("video");
    v.className = img.className;
    v.setAttribute("style", img.getAttribute("style") || "");
    v.poster = img.getAttribute("src");
    v.dataset.src = img.dataset.video;
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = "none";
    v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
    v.setAttribute("aria-label", img.alt || "");
    img.replaceWith(v);
  }

  // As in Slides: pinned elements listed before a slide's first flow child sit behind the flow content.
  const layer = (slide) => {
    for (const c of slide.children) {
      const pos = getComputedStyle(c).position;
      if (pos !== "absolute" && pos !== "fixed") break;
      c.style.zIndex = "-1";
    }
  };

  const fragmentsOf = (slide) => {
    const list = [...slide.querySelectorAll(".fragment")];
    const keyed = list.map((el, order) => ({ el, order, idx: el.dataset.fragmentIndex != null ? +el.dataset.fragmentIndex : Infinity }));
    keyed.sort((a, b) => (a.idx - b.idx) || (a.order - b.order));
    // elements sharing an index reveal on the same click
    const steps = [];
    for (const k of keyed) {
      const last = steps[steps.length - 1];
      if (last && k.idx !== Infinity && last.idx === k.idx) last.els.push(k.el);
      else steps.push({ idx: k.idx, els: [k.el] });
    }
    return steps.map((s) => s.els);
  };
  const steps = slides.map(fragmentsOf);

  let i = 0, step = 0;

  const fromHash = () => {
    const m = location.hash.match(/^#(\d+)(?:\.(\d+))?/);
    if (!m) return null;
    const n = Math.min(Math.max(+m[1] - 1, 0), total - 1);
    return { i: n, step: Math.min(+(m[2] || 0), steps[n].length) };
  };

  // ---------- audience ----------
  const fit = () => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const s = Math.min(vw / W, vh / H);
    frame.style.width = `${W * s}px`; frame.style.height = `${H * s}px`;
    frame.style.left = `${(vw - W * s) / 2}px`; frame.style.top = `${(vh - H * s) / 2}px`;
    stage.style.transform = `scale(${s})`;
  };

  const applySteps = (slide, groups, n) => {
    slide.querySelectorAll(".fragment").forEach((el) => el.classList.remove("visible", "current-fragment"));
    groups.slice(0, n).forEach((els, k) => els.forEach((el) => {
      el.classList.add("visible");
      if (k === n - 1) el.classList.add("current-fragment");
    }));
  };

  const loadClips = (slide) => slide.querySelectorAll("video").forEach((v) => {
    if (!v.src && v.dataset.src) { v.src = v.dataset.src; v.preload = "auto"; }
  });
  const playClips = (slide) => slide.querySelectorAll("video").forEach((v) => {
    loadClips(slide);
    const p = v.play(); if (p && p.catch) p.catch(() => {});
  });
  const stopClips = (slide) => slide.querySelectorAll("video").forEach((v) => { v.pause(); try { v.currentTime = 0; } catch (_) {} });

  let shown = -1;
  const render = () => {
    const slide = slides[i];
    if (shown !== i) {
      const prev = slides[shown];
      if (prev) {
        prev.classList.remove("active");
        prev.classList.add("leaving");
        stopClips(prev);
        setTimeout(() => prev.classList.remove("leaving"), 420);
      }
      slide.classList.remove("leaving");
      slide.classList.add("active");
      layer(slide);
      playClips(slide);
      if (slides[i + 1]) loadClips(slides[i + 1]);
      shown = i;
    }
    applySteps(slide, steps[i], step);
    document.getElementById("count").textContent = `${i + 1} / ${total}`;
    const hash = `#${i + 1}${step ? "." + step : ""}`;
    if (location.hash !== hash) history.replaceState(null, "", hash);
  };

  // ---------- shared navigation ----------
  const go = (ni, nstep, from) => {
    ni = Math.min(Math.max(ni, 0), total - 1);
    nstep = Math.min(Math.max(nstep, 0), steps[ni].length);
    if (ni === i && nstep === step && from !== "init") return;
    i = ni; step = nstep;
    if (isPresenter) renderPresenter(); else render();
    if (from !== "remote" && channel) channel.postMessage({ type: "go", i, step });
  };
  const next = () => (step < steps[i].length ? go(i, step + 1) : go(i + 1, 0));
  const prev = () => (step > 0 ? go(i, step - 1) : go(i - 1, steps[Math.max(i - 1, 0)].length));

  let blank = false;
  const setBlank = (on, from) => {
    blank = on;
    if (!isPresenter) document.getElementById("blank").hidden = !on;
    if (from !== "remote" && channel) channel.postMessage({ type: "blank", on });
  };

  const openPresenter = () => {
    const url = new URL(location.href);
    url.searchParams.set("presenter", "");
    url.hash = location.hash;
    window.open(url.toString(), "neuve-talk-presenter", "width=1280,height=800");
  };
  const fullscreen = () => {
    const el = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen();
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
  };

  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter", "n", "N"].includes(k)) { e.preventDefault(); next(); }
    else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace", "p", "P"].includes(k)) { e.preventDefault(); prev(); }
    else if (k === "Home") go(0, 0);
    else if (k === "End") go(total - 1, steps[total - 1].length);
    else if (k === "f" || k === "F") { if (isPresenter) channel && channel.postMessage({ type: "fullscreen" }); else fullscreen(); }
    else if (k === "s" || k === "S") { if (!isPresenter) openPresenter(); }
    else if (k === "b" || k === "B" || k === ".") setBlank(!blank);
  });

  if (channel) channel.onmessage = ({ data }) => {
    if (data.type === "go") go(data.i, data.step, "remote");
    else if (data.type === "blank") setBlank(data.on, "remote");
    else if (data.type === "hello" && !isPresenter) channel.postMessage({ type: "go", i, step });
    else if (data.type === "fullscreen" && !isPresenter) fullscreen();
  };

  // ---------- presenter ----------
  const pNow = document.getElementById("p-now"), pNext = document.getElementById("p-next");
  const previewStage = (host) => {
    const st = document.createElement("div");
    st.className = "stage"; host.replaceChildren(st);
    new ResizeObserver(() => { st.style.transform = `scale(${host.clientWidth / W})`; }).observe(host);
    return st;
  };
  let nowStage, nextStage;
  const showIn = (st, index, n) => {
    if (index >= total) { st.replaceChildren(); st.innerHTML = '<div class="p-end" style="width:1920px;height:1080px;font-size:72px">End of the talk</div>'; return; }
    st.innerHTML = templates[index];
    const s = st.firstElementChild;
    s.classList.add("active");
    layer(s);
    applySteps(s, fragmentsOf(s), n);
  };
  const cueify = (text) => text.split(/\n\s*\n/).map((para) => {
    const esc = para.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
    return `<p>${esc.replace(/\[([^\]]+)\]/g, '<span class="cue">[$1]</span>')}</p>`;
  }).join("");

  const renderPresenter = () => {
    showIn(nowStage, i, step);
    const more = step < steps[i].length;
    showIn(nextStage, more ? i : i + 1, more ? step + 1 : 0);
    document.getElementById("p-pos").textContent = `Slide ${i + 1} of ${total}`;
    document.getElementById("p-step").textContent = steps[i].length
      ? `Click ${step} of ${steps[i].length}${more ? " · next: the next click on this slide" : ""}` : "No clicks on this slide";
    const n = notes[i] || {};
    document.getElementById("p-section").textContent = n.section ? `Notes · ${n.section}` : "Notes";
    document.getElementById("p-notes").innerHTML = cueify(n.notes || "");
    document.title = `Presenter · ${i + 1}/${total}`;
  };

  const startPresenter = () => {
    document.getElementById("audience").hidden = true;
    document.getElementById("presenter").hidden = false;
    nowStage = previewStage(pNow); nextStage = previewStage(pNext);
    let started = null, banked = 0, timer = null;
    const fmt = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
    const tick = () => {
      document.getElementById("p-elapsed").textContent = fmt(banked + (started ? Date.now() - started : 0));
      document.getElementById("p-clock").textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    };
    setInterval(tick, 500); tick();
    document.getElementById("p-toggle").onclick = (e) => {
      if (started) { banked += Date.now() - started; started = null; e.target.textContent = "Resume"; }
      else { started = Date.now(); e.target.textContent = "Pause"; }
    };
    document.getElementById("p-reset").onclick = () => { banked = 0; started = started ? Date.now() : null; tick(); };
    let size = 22;
    const notesEl = document.getElementById("p-notes");
    document.getElementById("p-bigger").onclick = () => { size = Math.min(40, size + 2); notesEl.style.setProperty("--notes", size + "px"); };
    document.getElementById("p-smaller").onclick = () => { size = Math.max(14, size - 2); notesEl.style.setProperty("--notes", size + "px"); };
    pNow.addEventListener("click", next);
    pNext.addEventListener("click", next);
    renderPresenter();
    if (channel) channel.postMessage({ type: "hello" });
  };

  // ---------- pointer and touch on the audience view ----------
  const hud = document.getElementById("hud");
  let hudTimer;
  const showHud = () => { hud.classList.add("show"); clearTimeout(hudTimer); hudTimer = setTimeout(() => hud.classList.remove("show"), 2200); };
  document.addEventListener("mousemove", showHud);
  hud.addEventListener("click", (e) => {
    const act = e.target.closest("button") && e.target.closest("button").dataset.act;
    if (act === "next") next(); else if (act === "prev") prev();
    else if (act === "presenter") openPresenter(); else if (act === "fullscreen") fullscreen();
    e.stopPropagation();
  });
  frame.addEventListener("click", (e) => {
    const r = frame.getBoundingClientRect();
    if (e.clientX - r.left < r.width * 0.3) prev(); else next();
  });
  let tx = null, ty = null;
  frame.addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  frame.addEventListener("touchend", (e) => {
    if (tx == null) return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    tx = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { e.preventDefault(); dx < 0 ? next() : prev(); }
  });
  document.getElementById("blank").addEventListener("click", () => setBlank(false));

  // ---------- start ----------
  const start = fromHash() || { i: 0, step: 0 };
  i = start.i; step = start.step;
  if (isPresenter) startPresenter();
  else {
    fit(); addEventListener("resize", fit);
    render();
    addEventListener("hashchange", () => { const h = fromHash(); if (h) go(h.i, h.step); });
    showHud();
  }
})();
