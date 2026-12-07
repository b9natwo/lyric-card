(function (root) {
  "use strict";

  var SIZE = 1080;
  var FOOTER_H = 156; // solid footer bar
  var RULE_H = 3; // thin rule between photo and footer
  var IMAGE_H = SIZE - FOOTER_H - RULE_H; // photo / lyric area (921)
  var MARGIN = 58; // left & right margin
  var PILL_MAX_W = Math.round(SIZE * 0.82); // widest a pill may be
  var BOTTOM_GAP = 76; // last pill bottom -> photo bottom
  var TOP_GAP = 52; // keep text clear of the top edge

  var BASE_FONT = 44; // starting lyric size (shrinks only if text won't fit)
  var MIN_FONT = 18;
  var LYRIC_WEIGHT = 400;
  var PAD_X = 0.3; // em
  var PILL_H = 1.56; // em
  var PILL_GAP = 0.28; // em
  var BASELINE_SHIFT = 0.28; // em: centres ascender..descender box in the pill

  var CREDIT_WEIGHT = 400;
  var CREDIT_SIZE = 33;
  var CREDIT_MIN = 20;
  var LOGO_WEIGHT = 700;
  var LOGO_SIZE = 30;
  var LOGO_TRACK = 0.5; // em, extra advance between letters
  var LOGO_MAX_W = Math.round(SIZE * 0.34);

  var FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';

  var THEMES = {
    classic: {
      pillBg: "#ffffff", pillFg: "#111111",
      footerBg: "#000000", footerFg: "#ffffff",
      footerLine: "rgba(255,255,255,0.95)", logoFg: "#ffffff",
    },
    midnight: {
      pillBg: "#e8eaf6", pillFg: "#0d1025",
      footerBg: "#0a0a14", footerFg: "#c5c8e0",
      footerLine: "rgba(140,150,220,0.7)", logoFg: "#a8b0ff",
    },
    paper: {
      pillBg: "#1a1a1a", pillFg: "#f5f0e8",
      footerBg: "#111111", footerFg: "#f0ebe3",
      footerLine: "rgba(255,255,255,0.45)", logoFg: "#f0ebe3",
    },
    neon: {
      pillBg: "#00ff9d", pillFg: "#04140e",
      footerBg: "#050805", footerFg: "#b8ffd9",
      footerLine: "rgba(0,255,157,0.75)", logoFg: "#00ff9d",
    },
    gold: {
      pillBg: "#f5e6b8", pillFg: "#1a1508",
      footerBg: "#120e06", footerFg: "#e8d48b",
      footerLine: "rgba(201,162,39,0.8)", logoFg: "#c9a227",
    },
    rose: {
      pillBg: "#ffd6e0", pillFg: "#2a0e16",
      footerBg: "#14080c", footerFg: "#ffb3c4",
      footerLine: "rgba(232,90,122,0.75)", logoFg: "#e85a7a",
    },
  };

  /** Font shorthand used for BOTH measuring and drawing. */
  function font(weight, size) {
    return weight + " " + size + "px " + FONT;
  }

  /** Photo scaled to cover a box, centred (same framing Genius uses). */
  function drawImageCover(ctx, img, x, y, w, h) {
    var iw = img.naturalWidth || img.width;
    var ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    var boxRatio = w / h;
    var sx, sy, sw, sh;
    if (iw / ih > boxRatio) {
      sh = ih; sw = sh * boxRatio; sx = (iw - sw) / 2; sy = 0;
    } else {
      sw = iw; sh = sw / boxRatio; sx = 0; sy = (ih - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }

  /**
   * Greedy word wrap. A single word wider than the box is broken by
   * character instead of overflowing the pill.
   */
  function wrapText(ctx, text, maxW) {
    var out = [];
    var line = "";
    var words = text.split(/\s+/).filter(Boolean);
    words.forEach(function (word) {
      if (ctx.measureText(word).width > maxW) {
        if (line) { out.push(line); line = ""; }
        var chunk = "";
        Array.from(word).forEach(function (ch) {
          if (chunk && ctx.measureText(chunk + ch).width > maxW) {
            out.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        });
        line = chunk;
        return;
      }
      var test = line ? line + " " + word : word;
      if (line && ctx.measureText(test).width > maxW) {
        out.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) out.push(line);
    return out;
  }

  /**
   * Picks the largest lyric size (up to BASE_FONT) at which every row fits
   * the available height. Same size is used to measure and to draw.
   */
  function layoutLyrics(ctx, lines, availH) {
    function measure(size) {
      ctx.font = font(LYRIC_WEIGHT, size);
      var padX = size * PAD_X;
      var inner = PILL_MAX_W - padX * 2;
      var rows = [];
      lines.forEach(function (l) {
        wrapText(ctx, l, inner).forEach(function (r) { rows.push(r); });
      });
      var rowH = size * PILL_H;
      var gap = size * PILL_GAP;
      var total = rows.length * rowH + Math.max(0, rows.length - 1) * gap;
      return { size: size, rows: rows, rowH: rowH, gap: gap, padX: padX, total: total, truncated: false };
    }
    var layout;
    for (var size = BASE_FONT; size >= MIN_FONT; size--) {
      layout = measure(size);
      if (layout.total <= availH) return layout;
    }
    // Still too much text at the smallest size: keep what fits, mark it.
    layout = measure(MIN_FONT);
    var maxRows = Math.max(1, Math.floor((availH + layout.gap) / (layout.rowH + layout.gap)));
    if (layout.rows.length > maxRows) {
      layout.rows = layout.rows.slice(0, maxRows);
      var last = layout.rows[maxRows - 1];
      ctx.font = font(LYRIC_WEIGHT, MIN_FONT);
      var maxW = PILL_MAX_W - layout.padX * 2;
      while (last.length > 1 && ctx.measureText(last + "…").width > maxW) last = last.slice(0, -1);
      layout.rows[maxRows - 1] = last.replace(/\s+$/, "") + "…";
      layout.total = maxRows * layout.rowH + (maxRows - 1) * layout.gap;
      layout.truncated = true;
    }
    return layout;
  }

  /** Footer credit:  ARTIST, “TITLE”  (curly quotes, like Genius). */
  function formatCredit(artist, title) {
    var a = (artist || "Artist").toUpperCase();
    var t = (title || "Song Title").toUpperCase();
    return a + ", \u201C" + t + "\u201D";
  }

  /** Width of a tracked-out string (advance per letter + tracking). */
  function trackedWidth(ctx, text, track) {
    var w = 0;
    var chars = Array.from(text);
    chars.forEach(function (ch, i) {
      w += ctx.measureText(ch).width;
      if (i < chars.length - 1) w += track;
    });
    return w;
  }

  function drawTracked(ctx, text, rightX, baseline, track) {
    var chars = Array.from(text);
    var x = rightX - trackedWidth(ctx, text, track);
    chars.forEach(function (ch) {
      ctx.fillText(ch, x, baseline);
      x += ctx.measureText(ch).width + track;
    });
  }

  /**
   * Draws the whole card onto `canvas` (any element/OffscreenCanvas with a
   * 2d context). Resizes it to 1080 x 1080 first.
   *
   * state: { lines: string[], title, artist, brand, theme, overlay, image }
   * returns { fontSize, rows, truncated }
   */
  function renderCard(canvas, state) {
    canvas.width = SIZE;
    canvas.height = SIZE;
    var ctx = canvas.getContext("2d");
    var theme = THEMES[state.theme] || THEMES.classic;
    var overlay = Math.max(0, Math.min(1, state.overlay || 0));

    // 1. Photo area (cover-fit into the area above the footer, like Genius)
    ctx.fillStyle = "#111111";
    ctx.fillRect(0, 0, SIZE, SIZE);
    if (state.image) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, SIZE, IMAGE_H);
      ctx.clip();
      drawImageCover(ctx, state.image, 0, 0, SIZE, IMAGE_H);
      ctx.restore();
    }
    if (overlay > 0) {
      ctx.fillStyle = "rgba(0,0,0," + overlay + ")";
      ctx.fillRect(0, 0, SIZE, IMAGE_H);
    }

    // 2. Lyric pills, anchored to the bottom of the photo area, growing up
    var lines = (state.lines && state.lines.length ? state.lines : [state.title || "Song Title"]);
    var layout = layoutLyrics(ctx, lines, IMAGE_H - BOTTOM_GAP - TOP_GAP);
    ctx.font = font(LYRIC_WEIGHT, layout.size);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    var y = IMAGE_H - BOTTOM_GAP - layout.total;
    layout.rows.forEach(function (row) {
      var pillW = Math.min(PILL_MAX_W, ctx.measureText(row).width + layout.padX * 2);
      ctx.fillStyle = theme.pillBg;
      ctx.fillRect(MARGIN, y, pillW, layout.rowH);
      ctx.fillStyle = theme.pillFg;
      ctx.fillText(row, MARGIN + layout.padX, y + layout.rowH / 2 + layout.size * BASELINE_SHIFT);
      y += layout.rowH + layout.gap;
    });

    // 3. Rule + solid footer bar
    ctx.fillStyle = theme.footerLine;
    ctx.fillRect(0, IMAGE_H, SIZE, RULE_H);
    ctx.fillStyle = theme.footerBg;
    ctx.fillRect(0, IMAGE_H + RULE_H, SIZE, FOOTER_H);
    var midY = IMAGE_H + RULE_H + FOOTER_H / 2;

    // 4. Wordmark (right), sized first so the credit knows how much room it has
    var brand = (state.brand || "").toUpperCase();
    var logoSize = LOGO_SIZE;
    var logoW = 0;
    if (brand) {
      ctx.font = font(LOGO_WEIGHT, logoSize);
      logoW = trackedWidth(ctx, brand, logoSize * LOGO_TRACK);
      while (logoW > LOGO_MAX_W && logoSize > 16) {
        logoSize -= 1;
        ctx.font = font(LOGO_WEIGHT, logoSize);
        logoW = trackedWidth(ctx, brand, logoSize * LOGO_TRACK);
      }
      ctx.fillStyle = theme.logoFg;
      drawTracked(ctx, brand, SIZE - MARGIN, midY + logoSize * 0.3635, logoSize * LOGO_TRACK);
    }

    // 5. Credit (left): shrink to fit beside the wordmark, then ellipsize
    var credit = formatCredit(state.artist, state.title);
    var creditMaxW = SIZE - MARGIN * 2 - logoW - (logoW ? 48 : 0);
    var cs = CREDIT_SIZE;
    ctx.font = font(CREDIT_WEIGHT, cs);
    while (ctx.measureText(credit).width > creditMaxW && cs > CREDIT_MIN) {
      cs -= 1;
      ctx.font = font(CREDIT_WEIGHT, cs);
    }
    if (ctx.measureText(credit).width > creditMaxW) {
      var body = credit.slice(0, -1);
      while (body.length > 1 && ctx.measureText(body.replace(/\s+$/, "") + "…\u201D").width > creditMaxW) body = body.slice(0, -1);
      credit = body.replace(/\s+$/, "") + "…\u201D";
    }
    ctx.fillStyle = theme.footerFg;
    ctx.textAlign = "left";
    ctx.fillText(credit, MARGIN, midY + cs * 0.3635);

    return { fontSize: layout.size, rows: layout.rows.length, truncated: layout.truncated };
  }

  var api = {
    SIZE: SIZE, FONT: FONT, THEMES: THEMES,
    LYRIC_WEIGHT: LYRIC_WEIGHT, CREDIT_WEIGHT: CREDIT_WEIGHT, LOGO_WEIGHT: LOGO_WEIGHT,
    BASE_FONT: BASE_FONT, CREDIT_SIZE: CREDIT_SIZE, LOGO_SIZE: LOGO_SIZE,
    renderCard: renderCard, formatCredit: formatCredit, wrapText: wrapText, font: font,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CardRenderer = api;
})(typeof window !== "undefined" ? window : globalThis);
