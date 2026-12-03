// Stargate SG-2: Gate Transit & Outbound Season Dossier Commit Handler (ADR-0002 / ADR-0003)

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

SG2_fnc_onGateTransit = {
    if (missionNamespace getVariable ["sg2_gate_transit_fired", false]) exitWith {false};
    missionNamespace setVariable ["sg2_gate_transit_fired", true];

    private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
    private _episodeId = _meta getOrDefault ["episodeId", "ep00"];
    private _commitTrigger = _meta getOrDefault ["commitTrigger", "outbound_gate_transit"];

    if (_commitTrigger == "outbound_gate_transit") then {
        private _nodes = missionNamespace getVariable ["SG2_EP_DIALOGUE_NODES", createHashMap];
        private _terminalNodeId = format ["%1_gate_transit_commit", _episodeId];

        if (_terminalNodeId in _nodes) then {
            [_terminalNodeId] call SG2_fnc_openDialogueNode;
        } else {
            ["outbound_gate_transit"] call SG2_fnc_commitSeasonDossier;
        };

        cutText ["Stepping through the Event Horizon to Abydos...", "BLACK IN", 1.5];
        if (!isNil "BIS_fnc_endMission") then {
            ["END1", true, true] call BIS_fnc_endMission;
        };
        true
    } else {
        // Off-world return transit places SG-2 back on the SGC Hub Gate Room ramp for Episode Debrief.
        [[1000, 970, 0], 0] call SG2_fnc_executeGateTransit;
        true
    };
};
