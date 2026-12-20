/**
 * Client JS slice 2: voice playback state machine, line rendering, node navigation, and walk transitions.
 */

export const SIMULATOR_SCRIPT_PLAYBACK_JS = `      function playLineAudio(soundUrl, fallbackOggUrl, knownDurationSec, isLast) {
        const seq = ++state.playSeq;
        let attemptSeq = 0;
        let triedFallback = false;
        let currentUrl = soundUrl;

        const formatPlayingLabel = () => {
          const cur = Number.isFinite(audioEl.currentTime) ? audioEl.currentTime : 0;
          const rawDur =
            Number.isFinite(audioEl.duration) && audioEl.duration > 0
              ? audioEl.duration
              : knownDurationSec > 0
                ? knownDurationSec
                : 0;
          const durStr = rawDur > 0 ? rawDur.toFixed(1) + 's' : '?s';
          return 'AUDIO: PLAYING (' + cur.toFixed(1) + 's / ' + durStr + ')';
        };

        const tryFallbackOrError = (statusLabel) => {
          if (!triedFallback && fallbackOggUrl && currentUrl !== fallbackOggUrl) {
            triedFallback = true;
            startPlayback(fallbackOggUrl);
            return;
          }
          audioStatusEl.textContent = statusLabel;
          audioStatusEl.className = 'pill warn';
        };

        const startPlayback = (url) => {
          if (seq !== state.playSeq) return;
          const attempt = ++attemptSeq;
          currentUrl = url;

          audioStatusEl.textContent = 'AUDIO: LOADING...';
          audioStatusEl.className = 'pill';

          audioEl.muted = false;
          audioEl.volume = state.volume;
          audioEl.src = url;

          audioEl.onplaying = () => {
            if (seq !== state.playSeq || attempt !== attemptSeq) return;
            state.needsAudioUnlock = false;
            state.audioUnlocked = true;
            updateUnlockBanner();
            audioStatusEl.textContent = formatPlayingLabel();
            audioStatusEl.className = 'pill';
          };

          audioEl.ontimeupdate = () => {
            if (seq !== state.playSeq || attempt !== attemptSeq) return;
            if (!audioEl.paused) {
              audioStatusEl.textContent = formatPlayingLabel();
              audioStatusEl.className = 'pill';
            }
          };

          audioEl.onended = () => {
            if (seq !== state.playSeq || attempt !== attemptSeq) return;
            audioStatusEl.textContent = 'AUDIO: COMPLETE';
            audioStatusEl.className = 'pill';
            if (!state.autoAdvance) return;
            if (!isLast) {
              state.advanceTimer = setTimeout(() => {
                if (seq === state.playSeq) {
                  advanceLine();
                }
              }, 300);
              return;
            }
            const curNode =
              bundle &&
              bundle.manifest &&
              bundle.manifest.dialogueGraph &&
              bundle.manifest.dialogueGraph.nodes[state.currentNodeId];
            if (isSinglePathNode(curNode)) {
              const nextChoice = curNode.choices && curNode.choices[0];
              const nextNode =
                nextChoice &&
                bundle.manifest.dialogueGraph.nodes[nextChoice.nextNodeId];
              const isClosingOrWalk =
                Boolean(curNode.isTerminal || curNode.kind === 'terminal') ||
                Boolean(nextNode && nextNode.zoneId !== curNode.zoneId);
              const delayMs = isClosingOrWalk ? 450 : 300;
              state.advanceTimer = setTimeout(() => {
                if (seq === state.playSeq) {
                  advanceSinglePathNode(curNode);
                }
              }, delayMs);
            }
          };

          audioEl.onerror = () => {
            if (seq !== state.playSeq || attempt !== attemptSeq) return;
            tryFallbackOrError('AUDIO: ERROR');
          };

          const playPromise = audioEl.play();
          if (playPromise && typeof playPromise.then === 'function') {
            playPromise
              .then(() => {
                if (seq !== state.playSeq || attempt !== attemptSeq) return;
                state.needsAudioUnlock = false;
                state.audioUnlocked = true;
                updateUnlockBanner();
              })
              .catch((err) => {
                if (seq !== state.playSeq || attempt !== attemptSeq) return;
                const msg = err && err.message ? String(err.message) : '';
                if (
                  err &&
                  (err.name === 'NotAllowedError' || /notallowed|user didn't interact|gesture/i.test(msg))
                ) {
                  state.needsAudioUnlock = true;
                  updateUnlockBanner();
                  audioStatusEl.textContent = 'AUDIO: CLICK TO UNLOCK';
                  audioStatusEl.className = 'pill warn';
                  return;
                }
                tryFallbackOrError('AUDIO: ERROR');
              });
          }
        };

        startPlayback(soundUrl);
      }

      function renderCurrentLine(suppressAudio) {
        clearTimers();
        const node = bundle.manifest.dialogueGraph.nodes[state.currentNodeId];
        if (!node) return;

        const lines = node.lines || [];
        if (state.lineIndex < 0) state.lineIndex = 0;
        if (state.lineIndex >= lines.length) state.lineIndex = lines.length - 1;

        const line = lines[state.lineIndex];
        updateStageForLine(node, line);

        speakerNameEl.textContent = line.speakerName + ' [' + line.voiceProfile + ']';
        lineCounterEl.textContent = 'Line ' + (state.lineIndex + 1) + '/' + lines.length;
        pacingBadgeEl.textContent = line.pacingMode || 'standard_banter';
        if (node.povUnitId) {
          povBadgeEl.style.display = 'inline-block';
          povBadgeEl.textContent = 'POV: ' + node.povUnitId;
        } else {
          povBadgeEl.style.display = 'none';
        }
        if (line.audioEffect && line.audioEffect !== 'none') {
          effectBadgeEl.style.display = 'inline-block';
          effectBadgeEl.textContent = line.audioEffect;
        } else {
          effectBadgeEl.style.display = 'none';
        }

        lineTextEl.textContent = line.text;
        toneNoteEl.textContent = 'Tone: ' + line.toneInstruction;
        nodeInspectorEl.textContent = node.zoneId + ' · ' + node.id + ' (' + node.kind + ')';
        beatSelect.value = node.id;

        renderChoices(node);

        const soundUrl = bundle.soundFiles[line.id];
        const fallbackOggUrl = bundle.fallbackOggFiles ? bundle.fallbackOggFiles[line.id] : null;
        const knownDur = bundle.lineDurations ? (bundle.lineDurations[line.id] || 0) : 0;
        const isLast = state.lineIndex >= lines.length - 1;
        stopAudio();

        if (suppressAudio) {
          state.needsAudioUnlock = false;
          updateUnlockBanner();
          audioStatusEl.textContent = 'AUDIO: QUIET HUB RETURN';
          audioStatusEl.className = 'pill';
          return;
        }

        if (!soundUrl) {
          state.needsAudioUnlock = false;
          updateUnlockBanner();
          audioStatusEl.textContent = 'AUDIO: TEXT-ONLY STUB';
          audioStatusEl.className = 'pill warn';
          return;
        }

        if (state.muted) {
          updateUnlockBanner();
          audioStatusEl.textContent = 'AUDIO: MUTED';
          audioStatusEl.className = 'pill warn';
          return;
        }

        playLineAudio(soundUrl, fallbackOggUrl, knownDur, isLast);
      }

      function advanceLine() {
        const node = bundle.manifest.dialogueGraph.nodes[state.currentNodeId];
        if (!node) return;
        stopAudio();
        if (state.lineIndex < node.lines.length - 1) {
          state.lineIndex += 1;
          renderCurrentLine(false);
        } else {
          renderCurrentLine(true);
        }
      }

      function openNode(nodeId, opts = {}) {
        const node = bundle.manifest.dialogueGraph.nodes[nodeId];
        if (!node) return;

        clearFinaleTimers();
        state.inFinale = false;
        state.cinemaVisible = false;
        dialoguePanel.classList.remove('fading-out');
        scenePlateImg.classList.remove('event-horizon-zoom');
        eventHorizonFlash.classList.remove('swelling');
        cinemaOverlay.classList.remove('active', 'controls-visible');
        cinemaOverlay.setAttribute('aria-hidden', 'true');
        cinemaFlash.classList.remove('dissolved');

        stopAudio();
        coldOpenVideo.pause();
        stageWrapper.classList.remove('walk-mode');

        if (opts.resetZone || node.zoneId !== state.activeZoneId) {
          state.activeZoneId = node.zoneId;
          state.leftSlot = null;
          state.rightSlot = null;
          const def = bundle.defaultListenerBackdrops[node.zoneId];
          if (def && def.portraitId && def.portraitId !== node.portraitId) {
            const defGaze = bundle.gazeMap[def.portraitId] || 'left';
            const defVp = Object.values(bundle.manifest.voiceProfiles).find(
              (v) => v.unitId === bundle.manifest.protagonistUnitId,
            );
            const defSlot = {
              portraitId: def.portraitId,
              backdropId: def.backdropId,
              backdropFlip: def.backdropFlip,
              label: (defVp && defVp.characterName) || 'Maj. Callum Mercer',
            };
            if (defGaze === 'right') {
              state.leftSlot = defSlot;
            } else {
              state.rightSlot = defSlot;
            }
          }
        }

        state.currentNodeId = nodeId;
        const isQuietHubReturn = node.kind === 'inquiry_hub' && state.visitedHubs.has(nodeId);
        if (node.kind === 'inquiry_hub') {
          state.visitedHubs.add(nodeId);
        }

        if (isQuietHubReturn) {
          state.lineIndex = Math.max(0, (node.lines || []).length - 1);
          renderCurrentLine(true);
        } else {
          state.lineIndex = 0;
          renderCurrentLine(false);
        }
      }

      function advanceSinglePathNode(node) {
        if (!node) return;
        stopAudio();
        if (node.kind === 'terminal' || node.isTerminal) {
          const isColdOpen =
            bundle &&
            bundle.manifest &&
            bundle.manifest.commitTrigger === 'prologue_cold_open';
          if (isColdOpen) {
            launchObservationFinale();
          } else {
            openNode(bundle.manifest.dialogueGraph.entryNodeId, { resetZone: true });
          }
          return;
        }
        if (node.choices && node.choices.length === 1) {
          selectChoice(node, node.choices[0]);
        }
      }

      function selectChoice(currentNode, choice) {
        if (currentNode.kind === 'inquiry_hub') {
          state.visitedChoices.add(choice.id);
        }
        const nextNode = bundle.manifest.dialogueGraph.nodes[choice.nextNodeId];
        if (!nextNode) return;

        if (nextNode.zoneId !== currentNode.zoneId && !state.autoSkipWalks) {
          stopAudio();
          state.awaitingContinue = false;
          state.awaitingFinaleContinue = false;
          state.awaitingSingleChoice = false;
          state.pendingWalkNodeId = nextNode.id;
          const fromLabel = ZONE_LABELS[currentNode.zoneId] || currentNode.zoneId;
          const toLabel = ZONE_LABELS[nextNode.zoneId] || nextNode.zoneId;
          const isGateRoomWalk =
            currentNode.zoneId === 'zone_sgc_controlroom' && nextNode.zoneId === 'zone_sgc_malpbay';

          walkKicker.textContent = isGateRoomWalk
            ? '3D GATE ROOM FLOOR TRAVERSAL'
            : '3D SGC HUB TRAVERSAL';
          walkTitle.textContent = fromLabel + ' -> ' + toLabel;
          walkDesc.textContent = isGateRoomWalk
            ? 'Descend from the Control Room and cross the 3D Stargate Gate Room floor beneath the iris and embarkation ramp toward the MALP Maintenance Bay.'
            : 'Closing 2D Portrait Dialogue to walk through the 3D Cheyenne Mountain SGC corridor to ' + toLabel + '.';

          stageWrapper.classList.remove('scene-mode');
          stageWrapper.classList.add('walk-mode');
          choicesListEl.innerHTML = '';
          return;
        }

        openNode(nextNode.id);
      }`;
