/**
 * Client JS slice 1: DOM bindings, state, timers, dual-pane stage rendering, and choice buttons.
 */

export const SIMULATOR_SCRIPT_STAGE_JS = `      const stageWrapper = document.getElementById('stage-wrapper');
      const epTitleEl = document.getElementById('ep-title');
      const beatSelect = document.getElementById('beat-select');
      const btnReplay = document.getElementById('btn-replay');
      const btnAutoAdvance = document.getElementById('btn-autoadvance');
      const btnMute = document.getElementById('btn-mute');
      const volumeSlider = document.getElementById('volume-slider');
      const volumeLabelEl = document.getElementById('volume-label');
      const btnTestAudio = document.getElementById('btn-test-audio');
      const btnAutoSkip = document.getElementById('btn-autoskip');
      const btnRestart = document.getElementById('btn-restart');
      const audioStatusEl = document.getElementById('audio-status');
      const banterBadgeEl = document.getElementById('banter-badge');
      const nodeInspectorEl = document.getElementById('node-inspector');

      const paneLeft = document.getElementById('pane-left');
      const leftBackdrop = document.getElementById('left-backdrop');
      const leftPortrait = document.getElementById('left-portrait');
      const leftTag = document.getElementById('left-tag');

      const paneRight = document.getElementById('pane-right');
      const rightBackdrop = document.getElementById('right-backdrop');
      const rightPortrait = document.getElementById('right-portrait');
      const rightTag = document.getElementById('right-tag');

      const scenePlateImg = document.getElementById('scene-plate-img');
      const eventHorizonFlash = document.getElementById('event-horizon-flash');
      const walkKicker = document.getElementById('walk-kicker');
      const walkTitle = document.getElementById('walk-title');
      const walkDesc = document.getElementById('walk-desc');
      const btnArrive = document.getElementById('btn-arrive');

      const cinemaOverlay = document.getElementById('cinema-overlay');
      const cinemaFlash = document.getElementById('cinema-flash');
      const coldOpenVideo = document.getElementById('cold-open-video');
      const btnReplayVideo = document.getElementById('btn-replay-video');
      const btnCloseVideo = document.getElementById('btn-close-video');

      const dialoguePanel = document.getElementById('dialogue-panel');
      const btnUnlockAudio = document.getElementById('btn-unlock-audio');
      const speakerNameEl = document.getElementById('speaker-name');
      const lineCounterEl = document.getElementById('line-counter');
      const pacingBadgeEl = document.getElementById('pacing-badge');
      const povBadgeEl = document.getElementById('pov-badge');
      const effectBadgeEl = document.getElementById('effect-badge');
      const lineTextEl = document.getElementById('line-text');
      const toneNoteEl = document.getElementById('tone-note');
      const choicesListEl = document.getElementById('choices-list');
      const audioEl = document.getElementById('voice-audio');

      let bundle = null;
      let testAudioCtx = null;
      const state = {
        currentNodeId: null,
        lineIndex: 0,
        activeZoneId: null,
        leftSlot: null,
        rightSlot: null,
        autoAdvance: true,
        muted: false,
        volume: 1.0,
        autoSkipWalks: false,
        visitedHubs: new Set(),
        visitedChoices: new Set(),
        pendingWalkNodeId: null,
        advanceTimer: null,
        flashTimer: null,
        cinemaTimer: null,
        controlsHideTimer: null,
        awaitingContinue: false,
        awaitingFinaleContinue: false,
        awaitingSingleChoice: false,
        playSeq: 0,
        needsAudioUnlock: false,
        audioUnlocked: false,
        inFinale: false,
        cinemaVisible: false,
      };

      const ZONE_LABELS = {
        zone_sgc_elevator: 'Level 28 Elevator Landing',
        zone_sgc_armory: 'SGC Armory (East Wing)',
        zone_sgc_controlroom: 'SGC Control Room',
        zone_sgc_malpbay: 'MALP Maintenance Bay',
        zone_sgc_infirmary: 'SGC Infirmary (West Wing)',
        zone_sgc_briefing: 'SGC Briefing Room',
      };

      function clearTimers() {
        if (state.advanceTimer !== null) {
          clearTimeout(state.advanceTimer);
          state.advanceTimer = null;
        }
      }

      function clearFinaleTimers() {
        if (state.flashTimer !== null) {
          clearTimeout(state.flashTimer);
          state.flashTimer = null;
        }
        if (state.cinemaTimer !== null) {
          clearTimeout(state.cinemaTimer);
          state.cinemaTimer = null;
        }
        if (state.controlsHideTimer !== null) {
          clearTimeout(state.controlsHideTimer);
          state.controlsHideTimer = null;
        }
      }

      function updateUnlockBanner() {
        const show = Boolean(state.needsAudioUnlock && !state.muted && !state.inFinale);
        btnUnlockAudio.style.display = show ? 'block' : 'none';
      }

      function stopAudio() {
        state.playSeq += 1;
        clearTimers();
        audioEl.onended = null;
        audioEl.onerror = null;
        audioEl.ontimeupdate = null;
        audioEl.onplaying = null;
        audioEl.pause();
      }

      function isWidescreenBackdrop(bgId) {
        return Boolean(bgId && (bgId.startsWith('backdrop_scene_') || bgId.startsWith('backdrop_wide_')));
      }

      function resolveBackdropUrl(bgId) {
        if (!bgId || !bundle) return '';
        return bundle.vaultUrls[bgId] || '';
      }

      function resolvePortraitUrl(portraitId) {
        if (!portraitId || !bundle) return '';
        return bundle.vaultUrls[portraitId] || '';
      }

      function applyPane(paneEl, bgEl, portEl, tagEl, slot, isActiveSpeaker) {
        if (!slot) {
          paneEl.classList.add('empty');
          paneEl.classList.remove('active-speaker', 'dimmed');
          bgEl.removeAttribute('src');
          portEl.removeAttribute('src');
          tagEl.textContent = '';
          return;
        }
        paneEl.classList.remove('empty');
        paneEl.classList.toggle('active-speaker', isActiveSpeaker);
        paneEl.classList.toggle('dimmed', !isActiveSpeaker);

        const bgUrl = resolveBackdropUrl(slot.backdropId);
        if (bgUrl) {
          bgEl.src = bgUrl;
          bgEl.style.display = 'block';
        } else {
          bgEl.removeAttribute('src');
          bgEl.style.display = 'none';
        }
        bgEl.classList.toggle('flipped', Boolean(slot.backdropFlip));

        const portUrl = resolvePortraitUrl(slot.portraitId);
        if (portUrl) {
          portEl.src = portUrl;
          portEl.style.display = 'block';
        } else {
          portEl.removeAttribute('src');
          portEl.style.display = 'none';
        }
        tagEl.textContent = slot.label || slot.portraitId;
      }

      function updateStageForLine(node, line) {
        const effBg = line.backdropId || node.backdropId || '';
        const effFlip =
          line.backdropFlip !== undefined
            ? Boolean(line.backdropFlip)
            : line.backdropId && line.backdropId !== node.backdropId
              ? false
              : Boolean(node.backdropFlip);

        if (isWidescreenBackdrop(effBg)) {
          stageWrapper.classList.add('scene-mode');
          stageWrapper.classList.remove('walk-mode');
          scenePlateImg.classList.remove('event-horizon-zoom');
          eventHorizonFlash.classList.remove('swelling');
          scenePlateImg.src = resolveBackdropUrl(effBg);
          return;
        }

        stageWrapper.classList.remove('scene-mode', 'walk-mode');
        scenePlateImg.classList.remove('event-horizon-zoom');
        eventHorizonFlash.classList.remove('swelling');

        const gaze = bundle.gazeMap[node.portraitId] || 'left';
        const preferredSide = gaze === 'right' ? 'left' : 'right';
        let activeSide = preferredSide;

        if (state.leftSlot && state.leftSlot.portraitId === node.portraitId) {
          activeSide = 'left';
        } else if (state.rightSlot && state.rightSlot.portraitId === node.portraitId) {
          activeSide = 'right';
        } else if (preferredSide === 'left' && !state.leftSlot) {
          activeSide = 'left';
        } else if (preferredSide === 'right' && !state.rightSlot) {
          activeSide = 'right';
        } else if (preferredSide === 'right' && !state.leftSlot) {
          activeSide = 'left';
        } else if (preferredSide === 'left' && !state.rightSlot) {
          activeSide = 'right';
        }

        const vp = bundle.manifest.voiceProfiles[node.speaker];
        const shortLabel = (vp && vp.characterName) || line.speakerName || node.portraitId;
        const newSlot = {
          portraitId: node.portraitId,
          backdropId: effBg,
          backdropFlip: effFlip,
          label: shortLabel,
        };

        if (activeSide === 'left') {
          state.leftSlot = newSlot;
        } else {
          state.rightSlot = newSlot;
        }

        applyPane(paneLeft, leftBackdrop, leftPortrait, leftTag, state.leftSlot, activeSide === 'left');
        applyPane(paneRight, rightBackdrop, rightPortrait, rightTag, state.rightSlot, activeSide === 'right');
      }

      function isSinglePathNode(node) {
        if (!node) return false;
        if (
          node.kind === 'inquiry_hub' ||
          node.kind === 'player_lanes' ||
          node.kind === 'specialist_bottleneck'
        ) {
          return false;
        }
        if (node.kind === 'terminal' || node.isTerminal) return true;
        return Array.isArray(node.choices) && node.choices.length === 1;
      }

      function renderChoices(node) {
        choicesListEl.innerHTML = '';
        const isLast = state.lineIndex >= node.lines.length - 1;
        state.awaitingContinue = !isLast;
        state.awaitingFinaleContinue = false;
        state.awaitingSingleChoice = false;

        if (!isLast) {
          const btn = document.createElement('button');
          btn.className = 'choice-btn';
          btn.innerHTML = '<span class="choice-tag">SPACE</span><span>Skip</span>';
          btn.addEventListener('click', () => advanceLine());
          choicesListEl.appendChild(btn);
          return;
        }

        if (node.kind === 'terminal' || node.isTerminal) {
          const btn = document.createElement('button');
          btn.className = 'choice-btn';
          const isColdOpen = bundle.manifest.commitTrigger === 'prologue_cold_open';
          state.awaitingFinaleContinue = isColdOpen;
          state.awaitingSingleChoice = !isColdOpen;
          if (isColdOpen) {
            btn.textContent = 'Continue';
          } else {
            btn.innerHTML = '<span class="choice-tag">END</span><span>Close Dialogue</span>';
          }
          btn.addEventListener('click', () => {
            stopAudio();
            if (isColdOpen) {
              launchObservationFinale();
            } else {
              openNode(bundle.manifest.dialogueGraph.entryNodeId, { resetZone: true });
            }
          });
          choicesListEl.appendChild(btn);
          return;
        }

        if (isSinglePathNode(node)) {
          state.awaitingSingleChoice = true;
          const btn = document.createElement('button');
          btn.className = 'choice-btn';
          btn.innerHTML = '<span class="choice-tag">SPACE</span><span>Skip</span>';
          btn.addEventListener('click', () => {
            stopAudio();
            selectChoice(node, node.choices[0]);
          });
          choicesListEl.appendChild(btn);
          return;
        }

        for (const choice of node.choices || []) {
          const btn = document.createElement('button');
          btn.className = 'choice-btn';

          if (node.kind === 'inquiry_hub' && state.visitedChoices.has(choice.id)) {
            const revTag = document.createElement('span');
            revTag.className = 'choice-tag reviewed';
            revTag.textContent = 'Reviewed';
            btn.appendChild(revTag);
          }

          if (choice.lane) {
            const laneTag = document.createElement('span');
            laneTag.className = 'choice-tag';
            laneTag.textContent = choice.lane;
            btn.appendChild(laneTag);
          }

          const labelSpan = document.createElement('span');
          labelSpan.textContent = choice.label;
          btn.appendChild(labelSpan);

          btn.addEventListener('click', () => selectChoice(node, choice));
          choicesListEl.appendChild(btn);
        }
      }`;
