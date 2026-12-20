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

    private _destInSgc = !isNil "SG2_fnc_findSgcBase" && {
        !isNull ([_targetPos, 95, false] call SG2_fnc_findSgcBase)
    };
    if (!_destInSgc) then {
        [] call SG2_fnc_clearSgcWalkMode;
        if (!isNil "SG2_fnc_restoreExteriorRenderState") then {
            [] call SG2_fnc_restoreExteriorRenderState;
        };
    };

    private _squad = units (group player);
    {
        if (alive _x && {!(_x getVariable ["sg2_incapacitated", false])}) then {
            private _offset = [_forEachIndex * 1.5, -(_forEachIndex * 1.5), 0];
            _x setPos (_targetPos vectorAdd _offset);
            _x setDir _targetDir;
        };
    } forEach _squad;

    cutText ["", "BLACK IN", 1.2];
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
        missionNamespace setVariable ["sg2_gate_transit_fired", true];
        // Off-world return transit places SG-2 back on the SGC Hub Gate Room ramp for Episode Debrief.
        [[1000, 970, 0], 0] call SG2_fnc_executeGateTransit;
        true
    };
};
