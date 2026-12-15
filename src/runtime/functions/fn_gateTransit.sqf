// Stargate SG-2: Gate Transit, Prologue Observation Cold-Open & Season Dossier Commit Handler (ADR-0002 / ADR-0003)

SG2_fnc_executeGateTransit = {
    params [
        ["_targetPos", [1000, 962, 0], [[]]],
        ["_targetDir", 0, [0]]
    ];

    cutText ["", "BLACK OUT", 0.6];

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

SG2_fnc_onObservationFinale = {
    if (missionNamespace getVariable ["sg2_observation_finale_fired", false]) exitWith {false};
    missionNamespace setVariable ["sg2_observation_finale_fired", true];

    private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
    private _commitTrigger = _meta getOrDefault ["commitTrigger", "prologue_cold_open"];

    if (!isNil "SG2_fnc_commitSeasonDossier") then {
        [_commitTrigger] call SG2_fnc_commitSeasonDossier;
    };

    [] spawn {
        if (!isNil "SG2_fnc_stopLineAudio") then {
            [] call SG2_fnc_stopLineAudio;
        };
        if (!isNull (findDisplay 5200)) then {
            closeDialog 0;
        };

        if (hasInterface && {fileExists "video\intro_s01_sterling.ogv"} && {!isNil "BIS_fnc_playVideo"}) then {
            private _videoScript = ["video\intro_s01_sterling.ogv"] call BIS_fnc_playVideo;
            if (!isNil "_videoScript" && {_videoScript isEqualType scriptNull}) then {
                waitUntil {
                    sleep 0.2;
                    scriptDone _videoScript
                };
            };
        };

        if (!isNil "BIS_fnc_endMission") then {
            "END1" call BIS_fnc_endMission;
        };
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
