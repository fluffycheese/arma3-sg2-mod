// Stargate SG-2: Gate Transit, Prologue Observation Cold-Open & Season Dossier Commit Handler (ADR-0002 / ADR-0003)

SG2_fnc_clearSgcWalkMode = {
    missionNamespace setVariable ["sg2_in_sgc_walk_mode", false];
    missionNamespace setVariable ["sg2_lshift_jog_held", false];
    if (!isNull player) then {
        player forceWalk false;
    };
    true
};

SG2_fnc_executeGateTransit = {
    params [
        ["_targetPos", [1000, 962, 0], [[]]],
        ["_targetDir", 0, [0]]
    ];

    cutText ["", "BLACK OUT", 0.6];

    if (!isNil "SG2_fnc_applyInteriorClockForPos") then {
        [AGLToASL _targetPos] call SG2_fnc_applyInteriorClockForPos;
    };

    private _destInSgc = false;
    if (!isNil "SG2_fnc_findSgcBase") then {
        private _destBase = [_targetPos, 95, true] call SG2_fnc_findSgcBase;
        if (!isNull _destBase) then {
            _destInSgc = ((ASLToAGL (getPosASL _destBase)) distance2D _targetPos) <= 95;
        };
    };
    if (!_destInSgc) then {
        [] call SG2_fnc_clearSgcWalkMode;
        if (!isNil "SG2_fnc_restoreExteriorRenderState") then {
            [] call SG2_fnc_restoreExteriorRenderState;
        };
    } else {
        missionNamespace setVariable ["sg2_in_sgc_walk_mode", true];
        missionNamespace setVariable ["sg2_lshift_jog_held", false];
        if (!isNull player) then {
            player forceWalk true;
        };
    };

    private _squad = units (group player);
    {
        if (alive _x && {!(_x getVariable ["sg2_incapacitated", false])} && {lifeState _x != "INCAPACITATED"}) then {
            private _offset = [_forEachIndex * 1.5, -(_forEachIndex * 1.5), 0];
            _x setPos (_targetPos vectorAdd _offset);
            _x setDir _targetDir;
        };
    } forEach _squad;

    cutText ["", "BLACK IN", 1.2];
    true
};

SG2_fnc_resolveSgcRampAnchor = {
    private _sgcBase = if (!isNil "SG2_fnc_findSgcBase") then {
        [] call SG2_fnc_findSgcBase
    } else {
        objNull
    };
    if (!isNull _sgcBase) exitWith {
        private _posASL = (getPosASL _sgcBase) vectorAdd (_sgcBase vectorModelToWorld [-11.95, -2.5, 1.1]);
        [ASLToAGL _posASL, getDir _sgcBase]
    };
    [[1000, 970, 0], 0]
};

SG2_fnc_triggerGateDialFx = {
    params [
        ["_gateRef", "sg2_gate_sgc", ["", objNull]],
        ["_mode", "dial", [""]]
    ];
    private _gateObj = if (_gateRef isEqualType objNull) then {
        _gateRef
    } else {
        missionNamespace getVariable [_gateRef, objNull]
    };

    private _fxPosASL = [1000, 961.5, 2.2];
    if (!isNull _gateObj) then {
        _fxPosASL = (getPosASL _gateObj) vectorAdd [0, 0, 2.2];
    } else {
        if (_gateRef isEqualType "" && {getMarkerType _gateRef != ""}) then {
            _fxPosASL = (AGLToASL (getMarkerPos _gateRef)) vectorAdd [0, 0, 2.2];
        } else {
            ([] call SG2_fnc_resolveSgcRampAnchor) params ["_rampPos"];
            _fxPosASL = (AGLToASL _rampPos) vectorAdd [0, 0, 1.8];
        };
    };

    if (hasInterface) then {
        private _isKawoosh = (toLower _mode) == "kawoosh";
        private _soundClass = if (_isKawoosh) then {"SG2_GateKawoosh"} else {"SG2_GateDial"};
        if (isClass (missionConfigFile >> "CfgSounds" >> _soundClass) && {!isNil "playSoundUI"}) then {
            playSoundUI [_soundClass, 0.9, 1.0];
        };
        if (_isKawoosh) then {
            addCamShake [1.5, 1.2, 18];
        };

        // World-space #lightpoint via setPosASL (never attachTo on static House structures).
        [_fxPosASL, _isKawoosh] spawn {
            params ["_posASL", "_kawoosh"];
            private _light = "#lightpoint" createVehicleLocal [0, 0, 0];
            _light setPosASL _posASL;
            if (_kawoosh) then {
                _light setLightColor [0.18, 0.85, 1.0];
                _light setLightAmbient [0.08, 0.38, 0.55];
                _light setLightIntensity 4800;
                _light setLightAttenuation [2.0, 1.0, 0.18, 0.02, 12, 24];
                sleep 1.8;
            } else {
                _light setLightColor [1.0, 0.62, 0.18];
                _light setLightAmbient [0.32, 0.18, 0.05];
                _light setLightIntensity 2600;
                _light setLightAttenuation [1.5, 1.0, 0.25, 0.03, 10, 18];
                sleep 2.2;
            };
            if (!isNull _light) then {
                deleteVehicle _light;
            };
        };
    };

    true
};

SG2_fnc_startOffworldReturnDial = {
    params [
        ["_holdoutSec", 6.5, [0]],
        ["_gateRef", "sg2_gate_offworld", ["", objNull]]
    ];
    if (missionNamespace getVariable ["sg2_return_gate_ready", false]) exitWith {true};
    if (missionNamespace getVariable ["sg2_return_dial_active", false]) exitWith {false};

    private _duration = (_holdoutSec max 5) min 8;
    missionNamespace setVariable ["sg2_return_dial_active", true];

    [_gateRef, "dial"] call SG2_fnc_triggerGateDialFx;
    if (hasInterface) then {
        titleText [
            format ["Dialing Earth... Hold the Gate for %1s and transmit SG-2 GDO!", _duration],
            "PLAIN DOWN",
            0.5
        ];
        hintSilent "Return Dial Active: Hold position until SGC confirms SG-2 GDO.";
    };

    [_duration, _gateRef] spawn {
        params ["_holdSec", "_gateTarget"];
        private _deadline = diag_tickTime + _holdSec;
        private _survived = true;

        while {diag_tickTime < _deadline} do {
            if (!isNull player && {!alive player}) exitWith {
                _survived = false;
            };
            sleep 0.25;
        };

        missionNamespace setVariable ["sg2_return_dial_active", false];
        if (!_survived) exitWith {false};

        [_gateTarget, "kawoosh"] call SG2_fnc_triggerGateDialFx;
        missionNamespace setVariable ["sg2_gdo_confirmed", true];
        missionNamespace setVariable ["sg2_return_gate_ready", true];

        private _confirmLine = "SGC Control: SG-2 GDO confirmed. Iris is open. Step through the Event Horizon!";
        private _played = false;
        if (!isNil "SG2_fnc_playFieldBanter") then {
            private _banterEntry = createHashMapFromArray [
                ["id", "gdo_confirmed"],
                ["lines", [
                    createHashMapFromArray [
                        ["speakerName", "SGC Control"],
                        ["text", _confirmLine]
                    ]
                ]]
            ];
            _played = [_banterEntry] call SG2_fnc_playFieldBanter;
        };
        if (!_played && {hasInterface}) then {
            titleText [_confirmLine, "PLAIN DOWN", 0.6];
            hintSilent "Return Gate open! Step into the Event Horizon to return to SGC.";
        };
        true
    };

    true
};

SG2_fnc_finishObservationFinalePostDialog = {
    if (!isNull (findDisplay 5200)) then {
        closeDialog 0;
    };

    cutText ["", "WHITE OUT", 0.45];
    uiSleep 0.45;
    cutText ["", "WHITE IN", 0.35];

    private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
    private _commitTrigger = _meta getOrDefault ["commitTrigger", "prologue_cold_open"];
    private _flagsMap = missionNamespace getVariable ["SG2_EP_WORLD_STATE_FLAGS", createHashMap];
    private _nodeId = missionNamespace getVariable ["sg2_active_dialogue_node_id", ""];
    private _nodes = missionNamespace getVariable ["SG2_EP_DIALOGUE_NODES", createHashMap];
    private _activeNode = _nodes getOrDefault [_nodeId, createHashMap];
    private _commitsNode = _activeNode getOrDefault ["commitsSeasonDossier", false];

    if ((count _flagsMap > 0 || {_commitsNode}) && {!isNil "SG2_fnc_commitSeasonDossier"}) then {
        [_commitTrigger] call SG2_fnc_commitSeasonDossier;
    };

    private _relVideo = "video\intro_s01_sterling.ogv";
    private _coreVideo = "\sg2_main_menu\video\intro_s01_sterling.ogv";
    private _resolvedVideo = if (fileExists _coreVideo) then {
        _coreVideo
    } else {
        if (!isNil {getMissionPath _relVideo} && {fileExists (getMissionPath _relVideo)}) then {
            getMissionPath _relVideo
        } else {
            _relVideo
        }
    };
    if (hasInterface && {fileExists _resolvedVideo || {fileExists _relVideo}} && {!isNil "BIS_fnc_playVideo"}) then {
        if (
            !isNil "SG2_fnc_stopMusicCue" &&
            {(missionNamespace getVariable ["sg2_music_active_class", ""]) != ""}
        ) then {
            [0] call SG2_fnc_stopMusicCue;
        };
        private _videoScript = [_resolvedVideo] spawn BIS_fnc_playVideo;
        if (!isNil "_videoScript" && {_videoScript isEqualType scriptNull}) then {
            waitUntil {
                sleep 0.2;
                scriptDone _videoScript
            };
        };
    };

    if (!isNil "SG2_fnc_restoreExteriorRenderState") then {
        [] call SG2_fnc_restoreExteriorRenderState;
    };

    if (!isNil "BIS_fnc_endMission") then {
        "END1" call BIS_fnc_endMission;
    };
    true
};

SG2_fnc_onObservationFinale = {
    disableSerialization;

    private _nodes = missionNamespace getVariable ["SG2_EP_DIALOGUE_NODES", createHashMap];
    if (count _nodes > 0 && {!(missionNamespace getVariable ["sg2_ready_for_observation_finale", false])}) exitWith {false};
    if (missionNamespace getVariable ["sg2_observation_finale_fired", false]) exitWith {false};
    missionNamespace setVariable ["sg2_observation_finale_fired", true];

    if (!isNil "SG2_fnc_stopLineAudio") then {
        [] call SG2_fnc_stopLineAudio;
    };
    if (!isNil "SG2_fnc_stopMusicCue") then {
        [1.25] call SG2_fnc_stopMusicCue;
    };
    uiNamespace setVariable ["sg2_auto_advance_at", -1];

    private _display = findDisplay 5200;
    if (!isNull _display) then {
        {
            private _ctrl = _display displayCtrl _x;
            _ctrl ctrlShow false;
            _ctrl ctrlEnable false;
        } forEach [5201, 5202, 5203, 5204, 5205, 5206, 5207, 5210, 5211, 5212, 5213, 5214, 5215];

        private _sceneCtrl = _display displayCtrl 5208;
        if (!isNull _sceneCtrl) then {
            _sceneCtrl ctrlShow true;
            (ctrlPosition _sceneCtrl) params ["_x0", "_y0", "_w0", "_h0"];
            private _scale = 6.0;
            private _anchorU = 0.5065;
            private _anchorV = 0.3756;
            private _newW = _w0 * _scale;
            private _newH = _h0 * _scale;
            private _newX = _x0 + (_w0 * _anchorU) - (_newW * _anchorU);
            private _newY = _y0 + (_h0 * _anchorV) - (_newH * _anchorV);
            _sceneCtrl ctrlSetPosition [_newX, _newY, _newW, _newH];
            _sceneCtrl ctrlCommit 1.65;
        };

        missionNamespace setVariable ["sg2_obs_zoom_end_at", diag_tickTime + 1.25];
        private _oldEh = missionNamespace getVariable ["sg2_obs_finale_eh", -1];
        if (_oldEh >= 0) then {
            removeMissionEventHandler ["EachFrame", _oldEh];
        };
        private _ehId = addMissionEventHandler ["EachFrame", {
            if (isNull (findDisplay 5200) || {diag_tickTime >= (missionNamespace getVariable ["sg2_obs_zoom_end_at", 0])}) then {
                private _thisEh = missionNamespace getVariable ["sg2_obs_finale_eh", -1];
                if (_thisEh >= 0) then {
                    removeMissionEventHandler ["EachFrame", _thisEh];
                    missionNamespace setVariable ["sg2_obs_finale_eh", -1];
                };
                if (!isNull (findDisplay 5200)) then {
                    closeDialog 0;
                };
                [] spawn SG2_fnc_finishObservationFinalePostDialog;
            };
        }];
        missionNamespace setVariable ["sg2_obs_finale_eh", _ehId];
    } else {
        [] spawn SG2_fnc_finishObservationFinalePostDialog;
    };

    true
};

SG2_fnc_onGateTransit = {
    if (missionNamespace getVariable ["sg2_gate_transit_fired", false]) exitWith {false};

    private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
    private _episodeId = _meta getOrDefault ["episodeId", "ep00"];
    private _commitTrigger = _meta getOrDefault ["commitTrigger", "outbound_gate_transit"];

    if (_commitTrigger == "prologue_cold_open") exitWith {
        [] call SG2_fnc_onObservationFinale
    };

    if (_commitTrigger == "outbound_gate_transit") then {
        if !(missionNamespace getVariable ["sg2_ready_for_gate_transit", false]) exitWith {
            if (hasInterface) then {
                hintSilent "Complete your SGC Briefing and Ramp Readiness check before stepping through the Stargate.";
            };
            false
        };

        missionNamespace setVariable ["sg2_gate_transit_fired", true];
        [] call SG2_fnc_clearSgcWalkMode;

        private _nodes = missionNamespace getVariable ["SG2_EP_DIALOGUE_NODES", createHashMap];
        private _terminalNodeId = format ["%1_gate_transit_commit", _episodeId];
        private _openedDialog = false;

        if (_terminalNodeId in _nodes) then {
            _openedDialog = [_terminalNodeId] call SG2_fnc_openDialogueNode;
        } else {
            ["outbound_gate_transit"] call SG2_fnc_commitSeasonDossier;
        };

        [_openedDialog] spawn {
            params [["_hadDialog", false, [true]]];
            if (_hadDialog && {hasInterface}) then {
                private _deadline = diag_tickTime + 8;
                waitUntil {
                    sleep 0.2;
                    (isNull (findDisplay 5200)) || {diag_tickTime > _deadline}
                };
                if (!isNull (findDisplay 5200)) then {
                    closeDialog 0;
                };
            };

            cutText ["Stepping through the Event Horizon to Abydos...", "BLACK OUT", 1.2];
            sleep 1.4;
            if (!isNil "SG2_fnc_restoreExteriorRenderState") then {
                [] call SG2_fnc_restoreExteriorRenderState;
            };
            if (!isNil "BIS_fnc_endMission") then {
                ["END1", true, true] call BIS_fnc_endMission;
            };
        };
        true
    } else {
        if (missionNamespace getVariable ["sg2_gate_transit_in_progress", false]) exitWith {false};

        private _playerInSgc = false;
        if (!isNil "SG2_fnc_isUnitInsideSgcHub" && {!isNull player}) then {
            _playerInSgc = [player] call SG2_fnc_isUnitInsideSgcHub;
        } else {
            private _sgcBase = if (!isNil "SG2_fnc_findSgcBase") then {
                [] call SG2_fnc_findSgcBase
            } else {
                objNull
            };
            if (!isNull _sgcBase && {!isNull player}) then {
                _playerInSgc = ((ASLToAGL (getPosASL _sgcBase)) distance2D (getPosASL player)) <= 95;
            } else {
                if (!isNull player) then {
                    _playerInSgc = (player distance2D [1000, 970, 0]) <= 95;
                };
            };
        };

        if (_playerInSgc) then {
            // Outbound transit (SGC Hub -> off-world): warn on kit mismatch, dial FX, transit, apply camo, auto-save.
            // Does NOT commit Season Dossier yet (commits at Episode Debrief per ADR-0003).
            missionNamespace setVariable ["sg2_gate_transit_in_progress", true];
            if (!isNil "SG2_fnc_checkRampKitMismatch") then {
                [] call SG2_fnc_checkRampKitMismatch;
            };

            ["sg2_gate_sgc", "kawoosh"] call SG2_fnc_triggerGateDialFx;

            private _offworldPos = [2500, 2500, 0];
            private _offworldDir = 0;
            private _offworldGate = missionNamespace getVariable ["sg2_gate_offworld", objNull];
            if (!isNull _offworldGate) then {
                _offworldDir = getDir _offworldGate;
                _offworldPos = (ASLToAGL (getPosASL _offworldGate)) vectorAdd [sin _offworldDir * 3.5, cos _offworldDir * 3.5, 0];
            } else {
                if (getMarkerType "sg2_gate_offworld" != "") then {
                    _offworldPos = getMarkerPos "sg2_gate_offworld";
                    _offworldDir = markerDir "sg2_gate_offworld";
                } else {
                    diag_log "[SG2] Warning: sg2_gate_offworld object/marker missing; using fallback [2500,2500,0].";
                };
            };

            [_offworldPos, _offworldDir] call SG2_fnc_executeGateTransit;
            [] call SG2_fnc_clearSgcWalkMode;
            if (!isNil "SG2_fnc_restoreExteriorRenderState") then {
                [] call SG2_fnc_restoreExteriorRenderState;
            };
            if (!isNil "SG2_fnc_applyBiomeCamo") then {
                [] call SG2_fnc_applyBiomeCamo;
            };

            missionNamespace setVariable ["sg2_return_gate_ready", false];
            missionNamespace setVariable ["sg2_player_offworld", true];
            missionNamespace setVariable ["sg2_outbound_transit_completed", true];
            missionNamespace setVariable ["sg2_gate_transit_in_progress", false];

            if (!isNil "SG2_fnc_storyBeatAutoSave") then {
                ["outbound_offworld_arrival"] call SG2_fnc_storyBeatAutoSave;
            };
            true
        } else {
            // Return transit (off-world -> SGC Hub Gate Room ramp) requires GDO confirmation.
            if !(missionNamespace getVariable ["sg2_return_gate_ready", false]) exitWith {
                if (hasInterface) then {
                    hintSilent "Dial Earth and transmit SG-2 GDO to open the return Gate first.";
                };
                false
            };

            missionNamespace setVariable ["sg2_gate_transit_fired", true];
            missionNamespace setVariable ["sg2_gate_transit_in_progress", true];
            ["sg2_gate_offworld", "kawoosh"] call SG2_fnc_triggerGateDialFx;

            ([] call SG2_fnc_resolveSgcRampAnchor) params ["_rampPos", "_rampDir"];
            [_rampPos, _rampDir] call SG2_fnc_executeGateTransit;

            missionNamespace setVariable ["sg2_player_offworld", false];
            missionNamespace setVariable ["sg2_in_sgc_walk_mode", true];
            missionNamespace setVariable ["sg2_lshift_jog_held", false];
            if (!isNull player) then {
                player forceWalk true;
            };
            missionNamespace setVariable ["sg2_gate_transit_in_progress", false];

            // Hand off to Episode Debrief; staged flags commit only when debrief completes (ADR-0003).
            missionNamespace setVariable ["sg2_ready_for_episode_debrief", true];
            if (hasInterface) then {
                hintSilent "Welcome back to SGC, SG-2. Report for Episode Debrief.";
            };
            true
        };
    };
};
