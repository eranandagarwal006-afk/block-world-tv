/* Block World — generalised world export/import (any player).
   Save file: .blockworld.json  {format, formatVersion, game, exportedAt,
   worldName, edits, player, checksum}  checksum = SHA-256 of canonical
   JSON of {edits, player}. Works in browser and Node (tests). */
(function (root) {
  "use strict";
  var FORMAT = "block-world-save";
  var FORMAT_VERSION = 1;
  var GAME = "block-world";
  var MAX_BYTES = 5 * 1024 * 1024;      // reject absurd files
  var MAX_EDITS = 200000;
  var WORLD_KEY = "block-world-tv:world";
  var PENDING_KEY = "block-world-tv:pending";
  var BACKUP_KEY = "block-world-tv:backup";
  var PLAYER_KEYS = ["hearts","apples","enchantedApples","gems","flowers","cakes",
    "chestApples","chestEnchantedApples","chestGems","chestFlowers","chestCakes"];

  function canonical(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + canonical(v[k]);
    }).join(",") + "}";
  }
  function sha256(text) {
    if (typeof require === "function") {
      try { return Promise.resolve(require("crypto").createHash("sha256").update(text, "utf8").digest("hex")); } catch (e) {}
    }
    if (root.crypto && root.crypto.subtle) {
      return root.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
        .then(function (buf) {
          return Array.from(new Uint8Array(buf)).map(function (b) {
            return b.toString(16).padStart(2, "0");
          }).join("");
        });
    }
    return Promise.reject(new Error("SHA-256 unavailable in this browser context"));
  }
  function cleanEdits(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new Error("Save has no block edits object");
    var keys = Object.keys(raw);
    if (keys.length > MAX_EDITS) throw new Error("Save has too many edits (" + keys.length + ")");
    var out = {};
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (!/^-?\d{1,4},-?\d{1,4},-?\d{1,4}$/.test(k))
        throw new Error("Bad block position in save: " + JSON.stringify(k.slice(0, 40)));
      var v = raw[k];
      if (!Number.isInteger(v) || v < 0 || v > 255)
        throw new Error("Bad block id at " + k + ": " + JSON.stringify(v));
      out[k] = v;
    }
    return out;
  }
  function cleanPlayer(raw) {
    if (raw === null || raw === undefined) return null;
    if (typeof raw !== "object" || Array.isArray(raw)) throw new Error("Bad player state in save");
    var out = {};
    PLAYER_KEYS.forEach(function (k) {
      var v = raw[k];
      if (v === undefined) return;
      if (typeof v !== "number" || !Number.isFinite(v)) throw new Error("Bad player value: " + k);
      out[k] = k === "hearts" ? Math.min(5, Math.max(1, Math.round(v)))
                               : Math.min(999, Math.max(0, Math.round(v)));
    });
    return out;
  }
  function buildSave(edits, player, worldName) { try { return buildSaveInner(edits, player, worldName); } catch (e) { return Promise.reject(e); } }
  function buildSaveInner(edits, player, worldName) {
    var cleanE = cleanEdits(edits), cleanP = cleanPlayer(player);
    return sha256(canonical({ edits: cleanE, player: cleanP })).then(function (sum) {
      return {
        format: FORMAT, formatVersion: FORMAT_VERSION, game: GAME,
        exportedAt: new Date().toISOString(),
        worldName: String(worldName || "My Block World").slice(0, 80),
        editCount: Object.keys(cleanE).length,
        edits: cleanE, player: cleanP, checksum: sum
      };
    });
  }
  function parseSave(text) { try { return parseSaveInner(text); } catch (e) { return Promise.reject(e); } }
  function parseSaveInner(text) {
    if (typeof text !== "string" || text.trim() === "") throw new Error("File is empty");
    if (text.length > MAX_BYTES) throw new Error("File too large (over 5 MB) — not a Block World save");
    var obj;
    try { obj = JSON.parse(text); } catch (e) { throw new Error("File is not valid JSON (corrupt or truncated?)"); }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("Save file has wrong shape");
    if (obj.format !== FORMAT) throw new Error("Not a Block World save file (format=" + JSON.stringify(obj.format) + ")");
    if (obj.game !== GAME) throw new Error("Save is for a different game: " + JSON.stringify(obj.game));
    if (obj.formatVersion !== FORMAT_VERSION)
      throw new Error("Unsupported save version " + JSON.stringify(obj.formatVersion) + " (this build reads version " + FORMAT_VERSION + ")");
    var edits = cleanEdits(obj.edits), player = cleanPlayer(obj.player);
    if (typeof obj.checksum !== "string" || !/^[0-9a-f]{64}$/.test(obj.checksum))
      throw new Error("Save checksum missing or malformed");
    return sha256(canonical({ edits: edits, player: player })).then(function (sum) {
      if (sum !== obj.checksum) throw new Error("Checksum mismatch — file is corrupt or was edited");
      return { edits: edits, player: player,
               worldName: String(obj.worldName || "Imported world").slice(0, 80),
               exportedAt: obj.exportedAt || null, editCount: Object.keys(edits).length };
    });
  }
  /* Read current world from a localStorage-like store. Pending (unsaved
     edits) wins over the main world key, matching the game's own load. */
  function readCurrent(store) {
    function get(k) { try { var r = store.getItem(k); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
    var pending = get(PENDING_KEY), world = get(WORLD_KEY);
    var src = (pending && pending.edits) ? pending : world;
    if (!src || !src.edits) return null;
    return { edits: cleanEdits(src.edits), player: cleanPlayer(src.player || null),
             source: src === pending ? "pending" : "world" };
  }
  /* Import into store. NEVER silent: caller must confirm first if a world
     exists. Always writes pre-import backup to BACKUP_KEY and returns it. */
  function importInto(store, parsed) {
    var current = null;
    try { current = readCurrent(store); } catch (e) { current = null; }
    var backup = null;
    if (current && Object.keys(current.edits).length > 0) {
      backup = { edits: current.edits, player: current.player, kind: "load" };
      store.setItem(BACKUP_KEY, JSON.stringify(backup));
    }
    var now = new Date().toISOString();
    store.setItem(WORLD_KEY, JSON.stringify({
      edits: parsed.edits, player: parsed.player, savedAt: now,
      version: Date.now()
    }));
    store.removeItem(PENDING_KEY);
    // Read-back verification
    var check = readCurrent(store);
    if (!check || canonical(check.edits) !== canonical(parsed.edits))
      throw new Error("Import read-back failed — world not changed safely, backup kept");
    return { backup: backup, editCount: parsed.editCount };
  }

  var api = { FORMAT: FORMAT, FORMAT_VERSION: FORMAT_VERSION, GAME: GAME,
    MAX_BYTES: MAX_BYTES, WORLD_KEY: WORLD_KEY, PENDING_KEY: PENDING_KEY,
    BACKUP_KEY: BACKUP_KEY, canonical: canonical, cleanEdits: cleanEdits,
    cleanPlayer: cleanPlayer, buildSave: buildSave, parseSave: parseSave,
    readCurrent: readCurrent, importInto: importInto };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BlockWorldTransfer = api;

  /* ---- Browser UI panel (skipped in Node) ---- */
  if (typeof document === "undefined") return;
  function el(tag, css, text) {
    var e = document.createElement(tag); e.style.cssText = css;
    if (text) e.textContent = text; return e;
  }
  function download(name, text) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function safeName(n) { return (n || "block-world").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "block-world"; }
  function init() {
    var panel = el("div", "position:fixed;right:10px;bottom:10px;z-index:99999;background:rgba(16,24,39,.94);color:#fff;font:14px system-ui;padding:10px 12px;border-radius:12px;max-width:300px;box-shadow:0 4px 18px rgba(0,0,0,.4)");
    panel.appendChild(el("div", "font-weight:700;margin-bottom:6px", "🌍 World save file"));
    var status = el("div", "font-size:12px;opacity:.9;margin-top:6px;white-space:pre-wrap", "");
    var nameIn = el("input", "width:100%;box-sizing:border-box;margin-bottom:6px;padding:6px;border-radius:8px;border:0");
    nameIn.placeholder = "World name (e.g. My castle)"; nameIn.maxLength = 80;
    var btnCss = "display:block;width:100%;margin:4px 0;padding:9px;border:0;border-radius:9px;font-size:15px;cursor:pointer";
    var expBtn = el("button", btnCss + ";background:#ffcf3f", "⬇ Export world to file");
    var impBtn = el("button", btnCss + ";background:#7ee08a", "⬆ Import world from file");
    var fileIn = el("input", "display:none"); fileIn.type = "file";
    fileIn.accept = ".json,.blockworld.json,application/json";
    panel.appendChild(nameIn); panel.appendChild(expBtn);
    panel.appendChild(impBtn); panel.appendChild(fileIn); panel.appendChild(status);
    document.body.appendChild(panel);
    function say(m) { status.textContent = m; }
    expBtn.onclick = function () {
      try {
        var cur = readCurrent(window.localStorage);
        if (!cur) { say("No saved world found in this browser yet. Play/build first, wait for save, then export."); return; }
        buildSave(cur.edits, cur.player, nameIn.value).then(function (save) {
          download(safeName(save.worldName) + ".blockworld.json", JSON.stringify(save, null, 2));
          say("Exported " + save.editCount + " block changes. Keep the file safe — it IS the world.");
        }).catch(function (e) { say("Export failed: " + e.message); });
      } catch (e) { say("Export failed: " + e.message); }
    };
    impBtn.onclick = function () { fileIn.click(); };
    fileIn.onchange = function () {
      var f = fileIn.files && fileIn.files[0]; fileIn.value = "";
      if (!f) return;
      if (f.size === 0) { say("Import failed: file is empty."); return; }
      if (f.size > MAX_BYTES) { say("Import failed: file over 5 MB, not a save."); return; }
      f.text().then(function (text) { return parseSave(text); }).then(function (parsed) {
        var cur = null; try { cur = readCurrent(window.localStorage); } catch (e) {}
        var curCount = cur ? Object.keys(cur.edits).length : 0;
        var msg = "Import \"" + parsed.worldName + "\" (" + parsed.editCount + " block changes" +
          (parsed.exportedAt ? ", exported " + parsed.exportedAt : "") + ")?";
        if (curCount > 0) msg += "\n\nThis REPLACES the current world here (" + curCount +
          " block changes). A backup of the current world is kept in this browser, " +
          "but export it to a file first if it matters.";
        if (!window.confirm(msg)) { say("Import cancelled. Nothing changed."); return; }
        var res = importInto(window.localStorage, parsed);
        say("Imported " + res.editCount + " block changes" +
          (res.backup ? " (previous world backed up in browser)" : "") +
          ". Reloading game…");
        setTimeout(function () { location.reload(); }, 900);
      }).catch(function (e) { say("Import failed: " + e.message + "\nNothing was changed."); });
    };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(typeof window !== "undefined" ? window : globalThis);
