// Block World TV bridge: polls phone-controller state from the local server
// and drives the untouched game with synthetic keyboard + touch events.
// Game facts this relies on (client/src/App.tsx):
//  - WASD/Space keyboard walk/jump; arrow keys turn.
//  - A touch pointerdown anywhere reveals the on-screen touch buttons
//    (Place block / Break block / Jump), which respond to pointerdown/up.
//  - Touch drag on the canvas looks around (no pointer lock needed).
(function () {
  "use strict";
  var status = document.createElement("div");
  status.style.cssText =
    "position:fixed;left:10px;bottom:10px;z-index:99999;background:rgba(0,0,0,.65);" +
    "color:#fff;font:600 14px system-ui;padding:8px 12px;border-radius:10px;pointer-events:none";
  status.textContent = "📱 Waiting for phone controller…";
  document.body.appendChild(status);

  var heldKeys = {}, realKeys = {};
  window.addEventListener("keydown", function(e){ if(e.isTrusted) realKeys[e.key.toLowerCase()]=true; }, true);
  window.addEventListener("keyup", function(e){ if(e.isTrusted){var k=e.key.toLowerCase(); realKeys[k]=false;
    if(heldKeys[k]) setTimeout(function(){ if(heldKeys[k]&&!realKeys[k]) window.dispatchEvent(new KeyboardEvent("keydown",{key:k,bubbles:true})); },0);} }, true);
  window.addEventListener("blur",function(){realKeys={};});
  function setKey(key, down) {
    if (heldKeys[key] === down) return;
    heldKeys[key] = down;
    if (!down && realKeys[key]) return; // never release a real keyboard key
    window.dispatchEvent(
      new KeyboardEvent(down ? "keydown" : "keyup", { key: key, bubbles: true })
    );
  }

  // Reveal touch controls once (game shows them after first touch).
  window.dispatchEvent(
    new PointerEvent("pointerdown", { pointerId: 9001, pointerType: "touch", bubbles: true })
  );

  var heldButtons = {};
  function setButton(label, down) {
    if (heldButtons[label] === down) return;
    var el = document.querySelector('[aria-label="' + label + '"]');
    if (!el) return; // game not started yet; retry next poll
    heldButtons[label] = down;
    el.dispatchEvent(
      new PointerEvent(down ? "pointerdown" : "pointerup", {
        pointerId: 9002,
        pointerType: "touch",
        bubbles: true,
        cancelable: true,
      })
    );
  }

  // Virtual touch-drag look: keep one touch pointer held on the canvas and
  // move it by tilt/drag deltas. Re-press if the game was not started yet.
  var lookX = innerWidth / 2,
    lookY = innerHeight / 2,
    lookActive = false,
    lookAge = 0;
  function ensureLook() {
    var canvas = document.querySelector("canvas");
    if (!canvas) return false;
    if (!lookActive || lookAge > 240) {
      // Re-press periodically: if the first press landed before Play was
      // tapped, the game ignored it (input disabled behind menu).
      if (lookActive)
        window.dispatchEvent(
          new PointerEvent("pointerup", { pointerId: 4242, pointerType: "touch", bubbles: true })
        );
      lookX = innerWidth / 2;
      lookY = innerHeight / 2;
      canvas.dispatchEvent(
        new PointerEvent("pointerdown", {
          pointerId: 4242,
          pointerType: "touch",
          clientX: lookX,
          clientY: lookY,
          bubbles: true,
          cancelable: true,
        })
      );
      lookActive = true;
      lookAge = 0;
    }
    return true;
  }
  function lookBy(dx, dy) {
    if (!dx && !dy) return;
    if (!ensureLook()) return;
    lookX += dx;
    lookY += dy;
    // Keep inside viewport; wrap by re-pressing at centre when near edge.
    if (lookX < 60 || lookX > innerWidth - 60 || lookY < 60 || lookY > innerHeight - 60) {
      lookAge = 999;
      ensureLook();
      lookX += dx;
      lookY += dy;
    }
    window.dispatchEvent(
      new PointerEvent("pointermove", {
        pointerId: 4242,
        pointerType: "touch",
        clientX: lookX,
        clientY: lookY,
        bubbles: true,
      })
    );
  }

  var lastT = performance.now(),
    lastSeen = 0;
  function poll() {
    fetch("/state", { cache: "no-store" })
      .then(function (r) {
        return r.json();
      })
      .then(function (s) {
        var now = performance.now(),
          dt = Math.min(0.25, (now - lastT) / 1000);
        lastT = now;
        lookAge++;
        var fresh = s.age_ms !== null && s.age_ms < 1500;
        status.textContent = fresh
          ? "📱 Phone controller connected"
          : "📱 Waiting for phone controller…";
        status.style.opacity = fresh ? "0.55" : "1";
        if (!fresh) {
          ["w", "a", "s", "d", " "].forEach(function (k) {
            setKey(k, false);
          });
          setButton("Jump", false);
          setButton("Break block", false);
          setButton("Swing sword", false);
          setButton("Place block", false);
          var hh=window.__blockWorldHeadLook||{yaw:0,pitch:0};
          lookBy(hh.yaw*170*dt,hh.pitch*130*dt); // head works without phone
          return;
        }
        lastSeen = now;
        var j = s.joy || { x: 0, y: 0 },
          b = s.buttons || {},
          look = s.look || { yaw: 0, pitch: 0 };
        setKey("w", j.y < -0.35);
        setKey("s", j.y > 0.35);
        setKey("a", j.x < -0.35);
        setKey("d", j.x > 0.35);
        setButton("Jump", !!b.jump);
        setKey(" ", !!b.jump); // fallback if button not rendered
        setButton("Break block", !!b.break);
        setButton("Swing sword", !!b.break);
        setButton("Place block", !!b.place);
        // look.yaw/pitch are rates in -1..1; ~260px/s at full tilt.
        var h=window.__blockWorldHeadLook||{yaw:0,pitch:0};
        // While head-look active, optionally pause phone tilt/drag look so
        // head + phone do not fight. Joystick/buttons/keyboard unaffected.
        var phoneLook=(h.active&&h.pausePhoneLook)?{yaw:0,pitch:0}:look;
        if(h.active&&h.pausePhoneLook)status.textContent="📱 Phone joystick/buttons on · tilt look paused (head on)";
        // Head max ~170px/s yaw (was 90): small head turn, useful speed.
        lookBy((phoneLook.yaw*260+h.yaw*170)*dt,(phoneLook.pitch*200+h.pitch*130)*dt);
      })
      .catch(function () {
        status.textContent = "📱 Controller server unreachable";
      })
      .finally(function () {
        setTimeout(poll, 60);
      });
  }
  poll();
})();
