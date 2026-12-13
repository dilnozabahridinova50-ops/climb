/**
 * Application Bootstrapper: Input Bindings (Keyboard + Multi-Touch Pedals) & Resize Handling
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});

  function bindKeyboardControls() {
    const keysDown = new Set();

    function syncKeys() {
      const gas = keysDown.has('ArrowRight') || keysDown.has('KeyD');
      const brake = keysDown.has('ArrowLeft') || keysDown.has('KeyA');
      const stabilize = keysDown.has('Space');
      HCR.Game.setInput('gas', gas);
      HCR.Game.setInput('brake', brake);
      HCR.Game.setInput('stabilize', stabilize);
    }

    window.addEventListener('keydown', (e) => {
      if (HCR.UI.getCurrentScreen() !== 'game') return;

      if (['ArrowRight', 'ArrowLeft', 'Space', 'KeyD', 'KeyA'].includes(e.code)) {
        e.preventDefault();
        HCR.Audio.unlock();
        keysDown.add(e.code);
        syncKeys();
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        const st = HCR.Game.getState();
        if (st === 'playing') HCR.Game.pause();
        else if (st === 'paused') HCR.Game.resume();
      } else if (e.code === 'KeyR') {
        const st = HCR.Game.getState();
        if (st === 'paused' || st === 'gameover') {
          HCR.Game.restart();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (keysDown.has(e.code)) {
        keysDown.delete(e.code);
        syncKeys();
      }
    });

    window.addEventListener('blur', () => {
      keysDown.clear();
      syncKeys();
    });
  }

  function bindPedalControls() {
    const bindHoldButton = (selector, inputKey) => {
      const el = document.querySelector(selector);
      if (!el) return;
      const activePointers = new Set();

      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        HCR.Audio.unlock();
        activePointers.add(e.pointerId);
        try {
          el.setPointerCapture(e.pointerId);
        } catch (err) {}
        HCR.Game.setInput(inputKey, true);
      });

      const release = (e) => {
        activePointers.delete(e.pointerId);
        if (activePointers.size === 0) {
          HCR.Game.setInput(inputKey, false);
        }
      };

      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
    };

    bindHoldButton('#pedal-gas', 'gas');
    bindHoldButton('#pedal-brake', 'brake');
    bindHoldButton('#btn-stabilize', 'stabilize');
  }

  $(function () {
    HCR.UI.init();
    bindKeyboardControls();
    bindPedalControls();

    window.addEventListener('resize', () => {
      HCR.Game.resize();
      HCR.Garage.resize();
    });
  });
})(window);
