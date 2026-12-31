/* Reflect with Thayyil: the small amount of script the site needs in the browser. */
(function () {
  "use strict";
  var C = window.RWT || { s: {} }, S = C.s;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  function toast(msg) {
    var el = $("#toast"); if (!el) return;
    el.textContent = msg; el.classList.add("on");
    clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove("on"); }, 2600);
  }
  var PLAY = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  var PAUSE = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>';
  var fmt = function (s) { if (!isFinite(s)) return "–:––"; s = Math.floor(s); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

  /* Menu */
  function menu(open) {
    var s = $("#sheet"); if (!s) return;
    s.classList.toggle("open", open);
    var b = $('.bar [data-act="menu"]'); if (b) b.setAttribute("aria-expanded", open ? "true" : "false");
    document.body.style.overflow = open ? "hidden" : "";
  }

  /* Audio: the "Listen to this message" bar */
  $$("[data-audio]").forEach(function (bar) {
    var a = $("audio", bar), btn = $('[data-act="aplay"]', bar), trk = $(".track", bar), fill = $(".abar", bar), el = $(".ael", bar), du = $(".adur", bar), sp = $('[data-act="speed"]', bar);
    var speeds = [1, 1.25, 1.5], si = 0;
    function upd() {
      var p = a.duration ? a.currentTime / a.duration * 100 : 0;
      fill.style.width = p + "%"; el.textContent = fmt(a.currentTime); trk.setAttribute("aria-valuenow", Math.round(p));
    }
    a.addEventListener("loadedmetadata", function () { du.textContent = fmt(a.duration); });
    a.addEventListener("timeupdate", upd);
    a.addEventListener("play", function () { btn.innerHTML = PAUSE; btn.setAttribute("aria-label", S.pause); });
    a.addEventListener("pause", function () { btn.innerHTML = PLAY; btn.setAttribute("aria-label", S.play); });
    a.addEventListener("ended", function () { a.currentTime = 0; upd(); });
    btn.addEventListener("click", function () {
      $$("audio").forEach(function (o) { if (o !== a) o.pause(); });
      if (a.paused) a.play(); else a.pause();
    });
    function seekTo(f) { if (a.duration) { a.currentTime = Math.max(0, Math.min(1, f)) * a.duration; upd(); } }
    trk.addEventListener("click", function (e) { var r = trk.getBoundingClientRect(); seekTo((e.clientX - r.left) / r.width); });
    trk.addEventListener("keydown", function (e) {
      if (!a.duration) return;
      if (e.key === "ArrowRight") { a.currentTime = Math.min(a.duration, a.currentTime + 10); e.preventDefault(); }
      if (e.key === "ArrowLeft") { a.currentTime = Math.max(0, a.currentTime - 10); e.preventDefault(); }
    });
    sp.addEventListener("click", function () { si = (si + 1) % speeds.length; a.playbackRate = speeds[si]; sp.textContent = speeds[si] + "×"; });
  });

  /* Text size, remembered between visits */
  var art = $(".art");
  function size(z) {
    if (!art) return;
    art.style.fontSize = (18 * z) + "px";
    $$("[data-size]").forEach(function (b) { b.setAttribute("aria-pressed", String(parseFloat(b.dataset.size) === z)); });
  }
  var z0 = parseFloat(store.get("rwt-size") || "1"); if (z0 !== 1) size(z0);

  /* Amen on reflections, remembered on this device */
  var amens = {}; try { amens = JSON.parse(store.get("rwt-amen") || "{}"); } catch (e) {}
  function amenShow(b) { var on = !!amens[b.dataset.amen]; b.setAttribute("aria-pressed", String(on)); b.textContent = on ? S.amened : S.amen; }
  $$("[data-amen]").forEach(amenShow);

  /* Reflections form: preselect the message it came from */
  var about = new URLSearchParams(location.search).get("about"), sel = $("#r-about");
  if (about && sel) { sel.value = about; if (sel.value !== about) sel.value = ""; }
  if (location.hash === "#rform") { var ta = $("#r-text"); if (ta) setTimeout(function () { ta.focus({ preventScroll: true }); }, 300); }

  /* Countdown to launch, on the launch card only. After midnight, look for the new home page and open it once it is there. */
  var cd = $("[data-countdown]");
  if (cd) {
    var end = Date.parse(cd.dataset.countdown), units = $$(".cdu", cd), looks = 0;
    var look = function () {
      if (looks++ >= 40) return;
      fetch(location.pathname, { cache: "reload" })
        .then(function (r) { return r.ok ? r.text() : "data-countdown"; })
        .then(function (h) { if (h.indexOf("data-countdown") < 0) location.reload(); else setTimeout(look, 30000); })
        .catch(function () { setTimeout(look, 30000); });
    };
    var tick = function () {
      var ms = end - Date.now(), left = Math.ceil(ms / 1000);
      if (left <= 0) {
        var done = $(".cdd", cd);
        $(".cdt", cd).hidden = true; done.textContent = done.dataset.done;
        // Visitors look at slightly different times, so they don't all ask at once
        setTimeout(look, ms < -90000 ? 0 : 60000 + Math.random() * 30000);
        return;
      }
      [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60].forEach(function (n, i) {
        $("b", units[i]).textContent = n;
        $("i", units[i]).textContent = n === 1 ? units[i].dataset.one : units[i].dataset.many;
      });
      setTimeout(tick, ms % 1000 || 1000);
    };
    tick();
  }

  /* Clicks */
  document.addEventListener("click", function (e) {
    var t = e.target;
    var sl = t.closest("[data-setlang]"); if (sl) store.set("rwt-lang", sl.dataset.setlang);
    if (t.closest("#sheet a")) menu(false);
    var hf = t.closest("[data-hf]");
    if (hf) {
      $$("[data-hf]").forEach(function (b) { b.setAttribute("aria-pressed", String(b === hf)); });
      $$("[data-list]").forEach(function (l) { l.hidden = l.dataset.list !== hf.dataset.hf; });
      return;
    }
    var sz = t.closest("[data-size]");
    if (sz) { var z = parseFloat(sz.dataset.size); size(z); store.set("rwt-size", String(z)); return; }
    var am = t.closest("[data-amen]");
    if (am) { var id = am.dataset.amen; if (amens[id]) delete amens[id]; else amens[id] = 1; store.set("rwt-amen", JSON.stringify(amens)); $$('[data-amen="' + id + '"]').forEach(amenShow); return; }
    var yt = t.closest("[data-yt]");
    if (yt) {
      var f = document.createElement("iframe");
      f.src = "https://www.youtube-nocookie.com/embed/" + yt.dataset.yt + "?autoplay=1&rel=0";
      f.title = yt.getAttribute("aria-label") || "Video";
      f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      f.allowFullscreen = true;
      var box = document.createElement("div"); box.className = "vid"; box.appendChild(f);
      $$("audio").forEach(function (o) { o.pause(); });
      yt.replaceWith(box);
      return;
    }
    var a = t.closest("[data-act]"); if (!a) return;
    var act = a.dataset.act;
    if (act === "menu") menu(true);
    else if (act === "close") menu(false);
    else if (act === "copy") {
      var u = a.dataset.url, done = function () { a.textContent = S.copied; setTimeout(function () { a.textContent = S.copyLink; }, 2500); };
      if (navigator.clipboard) navigator.clipboard.writeText(u).then(done, function () { toast(u); });
      else toast(u);
    }
    else if (act === "again") {
      var th = a.closest(".thanks"), fm = th && th.previousElementSibling;
      if (fm && fm.tagName === "FORM") { fm.reset(); fm.hidden = false; th.hidden = true; fm.scrollIntoView({ block: "start" }); }
    }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") menu(false); });

  /* Forms: sent to Mathew's email through Web3Forms */
  var RULES = {
    prayer: { subject: "New prayer request", err: "#pd-err", check: function (f) {
      if (!f.request.value.trim()) { f.request.focus(); return S.needReq; }
      if (!f.agree.checked) return S.needAgree; } },
    refl: { subject: "New reflection to review", err: "#r-err", check: function (f) {
      if (!f.reflection.value.trim()) { f.reflection.focus(); return S.rNeed; }
      if (!f.consent.checked) return S.rNeedC; } },
    guest: { subject: "New Guest Voice submission", err: "#g-err", check: function (f) {
      if (!f.name.value.trim() || !f.contact.value.trim() || !f.passage.value.trim() || (!f.link.value.trim() && !f.message.value.trim())) return S.gNeed;
      if (!f.agree.checked) return S.gNeedC; } }
  };
  document.addEventListener("submit", function (e) {
    var f = e.target, kind = f.dataset.form, R = RULES[kind];
    if (!R) return;
    e.preventDefault();
    var err = $(R.err), problem = R.check(f);
    if (problem) { err.textContent = problem; return; }
    err.textContent = "";
    if (f.botcheck && f.botcheck.checked) return;
    var data = { access_key: C.key, subject: R.subject + " · Reflect with Thayyil", from_name: "Reflect with Thayyil website", language: C.lang, page: location.href };
    $$("input,select,textarea", f).forEach(function (el) {
      if (!el.name || el.name === "botcheck") return;
      if ((el.type === "radio" || el.type === "checkbox") && !el.checked) return;
      data[el.name] = el.value;
    });
    if (kind === "refl" && sel) {
      data.message = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : "";
      data.message_link = sel.value ? location.origin + "/" + sel.value + "/" : "";
      delete data.about;
    }
    var btn = $('button[type="submit"]', f), label = btn.textContent;
    btn.disabled = true; btn.textContent = S.sending;
    fetch("https://api.web3forms.com/submit", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.success) throw new Error(j.message || "Failed"); }); })
      .then(function () {
        f.hidden = true;
        var th = f.nextElementSibling; if (th) { th.hidden = false; th.scrollIntoView({ block: "center" }); }
      })
      .catch(function () { err.textContent = S.sendErr; })
      .then(function () { btn.disabled = false; btn.textContent = label; });
  });
})();
