(function () {
  "use strict";

  var R = window.CardRenderer;
  var BRAND = "DISTROUBLED";

  var $ = function (id) { return document.getElementById(id); };
  var lyricsInput = $("lyricsInput");
  var titleInput = $("titleInput");
  var artistInput = $("artistInput");
  var overlayRange = $("overlayRange");
  var previewCanvas = $("cardCanvas");
  var downloadBtn = $("downloadBtn");
  var exportStatus = $("exportStatus");
  var bgWarning = $("bgWarning");
  var clearBgBtn = $("clearBgBtn");
  var bgFileInput = $("bgFileInput");
  var bgLinkInput = $("bgLinkInput");

  var state = { theme: "classic", image: null, objectUrl: null };
  var renderToken = 0;

  lyricsInput.value = "Paste your lyric here,\none line per white pill";
  titleInput.value = "Song Title";
  artistInput.value = "Artist";

  function getLines() {
    return lyricsInput.value
      .split("\n")
      .map(function (l) { return l.trim(); })
      .filter(Boolean)
      .slice(0, 60);
  }

  function currentState() {
    return {
      lines: getLines(),
      title: titleInput.value.trim(),
      artist: artistInput.value.trim(),
      brand: BRAND,
      theme: state.theme,
      overlay: Number(overlayRange.value) / 100,
      image: state.image,
    };
  }

  /** Canvas only uses a font once it is loaded, so wait for exactly what we draw. */
  function ensureFonts(s) {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var sample = s.lines.join(" ");
    var credit = R.formatCredit(s.artist, s.title);
    return Promise.all([
      document.fonts.load(R.font(R.LYRIC_WEIGHT, R.BASE_FONT), sample),
      document.fonts.load(R.font(R.CREDIT_WEIGHT, R.CREDIT_SIZE), credit),
      document.fonts.load(R.font(R.LOGO_WEIGHT, R.LOGO_SIZE), BRAND),
    ]).catch(function () {});
  }

  function showStatus(info) {
    if (info.truncated) {
      exportStatus.textContent = "Too much text for one card: the last lines were trimmed. Shorten the lyric.";
      exportStatus.className = "export-status warn";
    } else {
      exportStatus.textContent = "Text size " + info.fontSize + "px · " + info.rows + (info.rows === 1 ? " row" : " rows");
      exportStatus.className = "export-status";
    }
  }

  function renderPreview() {
    var token = ++renderToken;
    var s = currentState();
    ensureFonts(s).then(function () {
      if (token !== renderToken) return; // a newer render superseded this one
      showStatus(R.renderCard(previewCanvas, s));
      downloadBtn.disabled = false;
    });
  }

  var raf = 0;
  function scheduleRender() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(renderPreview);
  }

  // ---- Background photo -------------------------------------------------

  function warn(msg) {
    bgWarning.textContent = msg || "";
    bgWarning.hidden = !msg;
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      // Remote images need an explicit CORS request or the export would be
      // blocked later; local blob:/data: images never taint the canvas.
      if (!/^(blob:|data:)/.test(src)) img.crossOrigin = "anonymous";
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("load failed")); };
      img.src = src;
    });
  }

  function setBackground(img, objectUrl) {
    if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
    state.objectUrl = objectUrl || null;
    state.image = img;
    clearBgBtn.hidden = !img;
    warn("");
    scheduleRender();
  }

  $("uploadBgBtn").addEventListener("click", function () { bgFileInput.click(); });

  bgFileInput.addEventListener("change", function () {
    var file = bgFileInput.files && bgFileInput.files[0];
    bgFileInput.value = "";
    if (!file) return;
    var url = URL.createObjectURL(file);
    loadImage(url).then(
      function (img) { setBackground(img, url); },
      function () { URL.revokeObjectURL(url); warn("That file could not be read as an image."); }
    );
  });

  $("useLinkBtn").addEventListener("click", useLink);
  bgLinkInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") { e.preventDefault(); useLink(); }
  });

  function useLink() {
    var raw = bgLinkInput.value.trim();
    var url;
    try { url = new URL(raw); } catch (e) { url = null; }
    if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) {
      warn("Enter a full image link starting with http:// or https://");
      return;
    }
    warn("Loading…");
    // Fetch into a local blob so the export can never be blocked by CORS.
    fetch(url.href)
      .then(function (r) { if (!r.ok) throw new Error("bad status"); return r.blob(); })
      .then(function (blob) {
        var local = URL.createObjectURL(blob);
        return loadImage(local).then(
          function (img) { setBackground(img, local); },
          function (err) { URL.revokeObjectURL(local); throw err; }
        );
      })
      .catch(function () {
        // Fall back to a direct CORS-enabled image load.
        loadImage(url.href).then(
          function (img) { setBackground(img, null); },
          function () { warn("That site blocks other pages from using its image. Download it and use Upload image instead."); }
        );
      });
  }

  clearBgBtn.addEventListener("click", function () {
    bgLinkInput.value = "";
    setBackground(null, null);
  });

  // ---- Form -----------------------------------------------------------

  [lyricsInput, titleInput, artistInput].forEach(function (el) {
    el.addEventListener("input", scheduleRender);
  });
  overlayRange.addEventListener("input", scheduleRender);

  $("themeGrid").addEventListener("click", function (e) {
    var btn = e.target.closest(".theme-swatch");
    if (!btn) return;
    state.theme = btn.getAttribute("data-theme");
    document.querySelectorAll(".theme-swatch").forEach(function (b) {
      b.classList.toggle("active", b === btn);
    });
    scheduleRender();
  });

  // ---- Export: render fresh at 1080 x 1080 with the same renderer --------

  function slug(s) {
    return (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  downloadBtn.addEventListener("click", function () {
    var s = currentState();
    downloadBtn.disabled = true;
    ensureFonts(s).then(function () {
      var canvas = document.createElement("canvas");
      R.renderCard(canvas, s);
      canvas.toBlob(function (blob) {
        downloadBtn.disabled = false;
        if (!blob) { exportStatus.textContent = "Export failed."; exportStatus.className = "export-status warn"; return; }
        var a = document.createElement("a");
        var href = URL.createObjectURL(blob);
        a.href = href;
        a.download = ([slug(s.artist), slug(s.title)].filter(Boolean).join("-") || "lyric-card") + ".png";
        a.click();
        setTimeout(function () { URL.revokeObjectURL(href); }, 1000);
      }, "image/png");
    });
  });

  // Re-render when web fonts finish loading (first visit)
  if (document.fonts && document.fonts.addEventListener) {
    document.fonts.addEventListener("loadingdone", scheduleRender);
  }
  renderPreview();
})();
