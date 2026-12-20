/**
 * Client JS slice 3: cold-open cinema finale, test chime, audio unlock, UI event listeners, and bootstrap.
 */

export const SIMULATOR_SCRIPT_EVENTS_JS = `      function showCinemaControlsTemporarily() {
        cinemaOverlay.classList.add('controls-visible');
        if (state.controlsHideTimer !== null) {
          clearTimeout(state.controlsHideTimer);
        }
        state.controlsHideTimer = setTimeout(() => {
          cinemaOverlay.classList.remove('controls-visible');
          state.controlsHideTimer = null;
        }, 2500);
      }

      function launchObservationFinale() {
        if (state.inFinale) return;
        clearFinaleTimers();
        stopAudio();
        state.inFinale = true;
        state.cinemaVisible = false;
        state.awaitingContinue = false;
        state.awaitingFinaleContinue = false;
        state.awaitingSingleChoice = false;
        state.needsAudioUnlock = false;
        updateUnlockBanner();

        const videoUrl =
          (bundle && bundle.vaultUrls && bundle.vaultUrls['intro_s01_sterling']) ||
          '/vault/video/intro_s01_sterling.mp4';

        coldOpenVideo.muted = false;
        coldOpenVideo.volume = state.volume;
        if (coldOpenVideo.getAttribute('src') !== videoUrl) {
          coldOpenVideo.src = videoUrl;
        }
        coldOpenVideo.currentTime = 0;
        coldOpenVideo
          .play()
          .then(() => {
            if (!state.cinemaVisible) {
              coldOpenVideo.pause();
              coldOpenVideo.currentTime = 0;
            }
          })
          .catch(() => {});

        dialoguePanel.classList.add('fading-out');
        scenePlateImg.classList.remove('event-horizon-zoom');
        eventHorizonFlash.classList.remove('swelling');
        void scenePlateImg.offsetWidth;
        scenePlateImg.classList.add('event-horizon-zoom');

        state.flashTimer = setTimeout(() => {
          state.flashTimer = null;
          eventHorizonFlash.classList.add('swelling');
        }, 1100);

        state.cinemaTimer = setTimeout(() => {
          state.cinemaTimer = null;
          state.cinemaVisible = true;
          cinemaFlash.classList.remove('dissolved');
          cinemaOverlay.classList.add('active');
          cinemaOverlay.setAttribute('aria-hidden', 'false');
          showCinemaControlsTemporarily();

          if (cinemaOverlay.requestFullscreen) {
            cinemaOverlay.requestFullscreen().catch(() => {});
          }

          coldOpenVideo.muted = false;
          coldOpenVideo.volume = state.volume;
          coldOpenVideo.currentTime = 0;
          coldOpenVideo.play().catch(() => {});

          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              cinemaFlash.classList.add('dissolved');
            });
          });
        }, 1750);
      }

      function exitColdOpenCinema() {
        clearFinaleTimers();
        if (!state.inFinale && !state.cinemaVisible) return;
        state.inFinale = false;
        state.cinemaVisible = false;

        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }

        coldOpenVideo.pause();
        coldOpenVideo.removeAttribute('src');
        coldOpenVideo.load();

        cinemaOverlay.classList.remove('active', 'controls-visible');
        cinemaOverlay.setAttribute('aria-hidden', 'true');
        cinemaFlash.classList.remove('dissolved');
        dialoguePanel.classList.remove('fading-out');
        scenePlateImg.classList.remove('event-horizon-zoom');
        eventHorizonFlash.classList.remove('swelling');

        state.visitedHubs.clear();
        state.visitedChoices.clear();
        state.pendingWalkNodeId = null;
        openNode(bundle.manifest.dialogueGraph.entryNodeId, { resetZone: true });
      }

      function playTestAudioChime() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) {
          audioStatusEl.textContent = 'AUDIO: NO WEBAUDIO';
          audioStatusEl.className = 'pill warn';
          return;
        }
        if (!testAudioCtx) {
          testAudioCtx = new AudioCtx();
        }
        testAudioCtx
          .resume()
          .then(() => {
            const now = testAudioCtx.currentTime;
            const gain = testAudioCtx.createGain();
            const merger = testAudioCtx.createChannelMerger(2);
            const masterGain = Math.max(0.05, state.volume) * 0.22;

            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.exponentialRampToValueAtTime(masterGain, now + 0.02);
            gain.gain.setValueAtTime(masterGain, now + 0.14);
            gain.gain.exponentialRampToValueAtTime(masterGain * 0.9, now + 0.16);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

            const osc = testAudioCtx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(440, now);
            osc.frequency.setValueAtTime(660, now + 0.16);

            osc.connect(gain);
            gain.connect(merger, 0, 0);
            gain.connect(merger, 0, 1);
            merger.connect(testAudioCtx.destination);

            osc.start(now);
            osc.stop(now + 0.44);
            audioStatusEl.textContent = 'AUDIO: TEST CHIME (2CH)';
            audioStatusEl.className = 'pill';
          })
          .catch(() => {
            audioStatusEl.textContent = 'AUDIO: TEST ERROR';
            audioStatusEl.className = 'pill warn';
          });
      }

      function unlockAndReplayActiveLine() {
        if (!state.needsAudioUnlock) return;
        state.needsAudioUnlock = false;
        state.audioUnlocked = true;
        updateUnlockBanner();
        if (!state.muted && !state.inFinale && state.currentNodeId) {
          renderCurrentLine(false);
        }
      }

      btnUnlockAudio.addEventListener('click', (e) => {
        e.stopPropagation();
        unlockAndReplayActiveLine();
      });

      document.addEventListener('click', (e) => {
        if (!state.needsAudioUnlock) return;
        const target = e.target;
        if (
          target &&
          typeof target.closest === 'function' &&
          target.closest('button:not(#btn-unlock-audio), select, input, a, video')
        ) {
          return;
        }
        unlockAndReplayActiveLine();
      });

      btnArrive.addEventListener('click', () => {
        if (state.pendingWalkNodeId) {
          const targetId = state.pendingWalkNodeId;
          state.pendingWalkNodeId = null;
          openNode(targetId);
        }
      });

      btnReplay.addEventListener('click', () => renderCurrentLine(false));

      btnAutoAdvance.addEventListener('click', () => {
        state.autoAdvance = !state.autoAdvance;
        btnAutoAdvance.textContent = 'Auto-Advance: ' + (state.autoAdvance ? 'ON' : 'OFF');
        btnAutoAdvance.classList.toggle('active', state.autoAdvance);
      });

      btnMute.addEventListener('click', () => {
        state.muted = !state.muted;
        btnMute.textContent = 'Mute: ' + (state.muted ? 'ON' : 'OFF');
        btnMute.classList.toggle('active', state.muted);
        if (state.muted) {
          stopAudio();
          updateUnlockBanner();
          audioStatusEl.textContent = 'AUDIO: MUTED';
          audioStatusEl.className = 'pill warn';
        } else {
          renderCurrentLine(false);
        }
      });

      volumeSlider.addEventListener('input', () => {
        const pct = Math.max(0, Math.min(100, Number(volumeSlider.value) || 0));
        state.volume = pct / 100;
        volumeLabelEl.textContent = pct + '%';
        audioEl.volume = state.volume;
        coldOpenVideo.volume = state.volume;
      });

      btnTestAudio.addEventListener('click', () => {
        playTestAudioChime();
      });

      btnAutoSkip.addEventListener('click', () => {
        state.autoSkipWalks = !state.autoSkipWalks;
        btnAutoSkip.textContent = 'Auto-Skip Walks: ' + (state.autoSkipWalks ? 'ON' : 'OFF');
        btnAutoSkip.classList.toggle('active', state.autoSkipWalks);
      });

      btnRestart.addEventListener('click', () => {
        state.visitedHubs.clear();
        state.visitedChoices.clear();
        state.pendingWalkNodeId = null;
        openNode(bundle.manifest.dialogueGraph.entryNodeId, { resetZone: true });
      });

      beatSelect.addEventListener('change', () => {
        state.pendingWalkNodeId = null;
        openNode(beatSelect.value, { resetZone: true });
      });

      cinemaOverlay.addEventListener('mousemove', () => {
        if (state.cinemaVisible) {
          showCinemaControlsTemporarily();
        }
      });

      btnReplayVideo.addEventListener('click', () => {
        coldOpenVideo.muted = false;
        coldOpenVideo.volume = state.volume;
        coldOpenVideo.currentTime = 0;
        coldOpenVideo.play().catch(() => {});
        showCinemaControlsTemporarily();
      });

      btnCloseVideo.addEventListener('click', () => {
        exitColdOpenCinema();
      });

      document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement && state.cinemaVisible) {
          exitColdOpenCinema();
        }
      });

      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape' && (state.inFinale || state.cinemaVisible)) {
          e.preventDefault();
          exitColdOpenCinema();
          return;
        }
        if (e.code !== 'Space') return;
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'VIDEO') return;
        if (state.awaitingContinue) {
          e.preventDefault();
          advanceLine();
        } else if (state.awaitingFinaleContinue && !state.inFinale) {
          e.preventDefault();
          launchObservationFinale();
        } else if (state.awaitingSingleChoice) {
          e.preventDefault();
          const curNode =
            bundle &&
            bundle.manifest &&
            bundle.manifest.dialogueGraph &&
            bundle.manifest.dialogueGraph.nodes[state.currentNodeId];
          advanceSinglePathNode(curNode);
        }
      });

      fetch('/api/episode')
        .then((res) => res.json())
        .then((data) => {
          bundle = data;
          epTitleEl.textContent = bundle.episodeId.toUpperCase() + ': ' + bundle.manifest.title;
          const banterCount = Array.isArray(bundle.manifest.fieldBanter)
            ? bundle.manifest.fieldBanter.length
            : 0;
          if (banterCount > 0) {
            banterBadgeEl.style.display = 'inline-block';
            banterBadgeEl.textContent = 'Banter: ' + banterCount;
          } else {
            banterBadgeEl.style.display = 'none';
          }
          beatSelect.innerHTML = '';
          for (const node of Object.values(bundle.manifest.dialogueGraph.nodes)) {
            const opt = document.createElement('option');
            opt.value = node.id;
            opt.textContent = node.zoneId.replace('zone_sgc_', '') + ' :: ' + node.id + ' (' + node.kind + ')';
            beatSelect.appendChild(opt);
          }
          openNode(bundle.manifest.dialogueGraph.entryNodeId, { resetZone: true });
        })
        .catch((err) => {
          speakerNameEl.textContent = 'Failed loading episode bundle';
          lineTextEl.textContent = String(err);
        });`;
