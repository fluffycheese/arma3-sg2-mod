// Stargate SG-2: 2D Portrait Dialogue Controller (IDD 5200)
// Evaluates Specialist Interjections, Brute-Force Fallbacks, squad attachment, and CfgSounds lines.

SG2_fnc_checkSpecialistConsciousNearby = {
    params [["_unitIds", [], [[], ""]]];
    if (_unitIds isEqualType "") then {
        _unitIds = [_unitIds];
    };
    if (count _unitIds == 0) exitWith {true};

    private _allReady = true;
    {
        private _unit = missionNamespace getVariable [_x, objNull];
        if (
            isNull _unit ||
            {!alive _unit} ||
            {lifeState _unit == "INCAPACITATED"} ||
            {_unit getVariable ["sg2_incapacitated", false]} ||
            {(_unit distance player) > 15}
        ) exitWith {
            _allReady = false;
        };
    } forEach _unitIds;

    _allReady
};

SG2_fnc_attachSquadmates = {
    params [["_unitIds", [], [[]]]];
    private _attachedCount = 0;

    {
        private _unit = missionNamespace getVariable [_x, objNull];
        if (!isNull _unit && {alive _unit} && {!(_unit getVariable ["sg2_incapacitated", false])}) then {
            if (group _unit != group player) then {
                [_unit] joinSilent (group player);
            };
            _unit enableAI "MOVE";
            _unit enableAI "PATH";
            _unit doFollow player;
            _unit setVariable ["sg2_attached_to_squad", true, true];
            _attachedCount = _attachedCount + 1;
        };
    } forEach _unitIds;

    _attachedCount
};

SG2_fnc_evalChoicePredicates = {
    params [["_choice", createHashMap]];

    private _reqFlags = _choice getOrDefault ["requiresFlags", createHashMap];
    private _flagsPass = true;
    {
        private _actual = [_x] call SG2_fnc_getFlag;
        private _expected = _reqFlags get _x;
        if !(_actual isEqualTo _expected) exitWith {
            _flagsPass = false;
        };
    } forEach (keys _reqFlags);

    if (!_flagsPass) exitWith {
        [false, "Requires prior mission state"]
    };

    private _reqUnits = _choice getOrDefault ["requiresConsciousNearby", []];
    if (count _reqUnits > 0) then {
        private _nearby = [_reqUnits] call SG2_fnc_checkSpecialistConsciousNearby;
        if (!_nearby) exitWith {
            [false, format ["Requires %1 conscious within 15m", _reqUnits joinString ", "]]
        };
    };

    [true, ""]
};

SG2_fnc_playLineAudio = {
    params [
        ["_lineId", "", [""]],
        ["_speakerObj", objNull, [objNull]]
    ];
    if (_lineId == "") exitWith {false};

    playSound _lineId;
    missionNamespace setVariable ["sg2_last_played_line_id", _lineId];
    true
};

SG2_fnc_buildTelemetrySummary = {
    private _specialists = missionNamespace getVariable [
        "SG2_EP_SQUAD_ROSTER",
        [
            ["Sterling", "sg2_sterling"],
            ["Hale", "sg2_hale"],
            ["Boone", "sg2_boone"]
        ]
    ];
    private _parts = [];

    {
        _x params ["_label", "_unitId"];
        private _ready = [[_unitId]] call SG2_fnc_checkSpecialistConsciousNearby;
        private _unit = missionNamespace getVariable [_unitId, objNull];
        private _status = "ABSENT";
        private _color = "#9aa89e";

        if (!isNull _unit) then {
            if (!alive _unit || {lifeState _unit == "INCAPACITATED"} || {_unit getVariable ["sg2_incapacitated", false]}) then {
                _status = "INCAPACITATED";
                _color = "#ff7a7a";
            } else {
                if (_ready) then {
                    _status = "READY (NEARBY)";
                    _color = "#7dff9f";
                } else {
                    _status = format ["DIST %1m", round (_unit distance player)];
                    _color = "#ffd27a";
                };
            };
        };

        _parts pushBack format ["<t color='%1'>%2: %3</t>", _color, _label, _status];
    } forEach _specialists;

    format ["SG-2 TELEMETRY: %1", _parts joinString "  |  "]
};

SG2_fnc_openDialogueNode = {
    params [["_nodeId", "", [""]]];
    disableSerialization;

    private _nodes = missionNamespace getVariable ["SG2_EP_DIALOGUE_NODES", createHashMap];
    if !(_nodeId in _nodes) exitWith {
        diag_log format ["[SG2] Unknown dialogue node: %1", _nodeId];
        false
    };

    private _node = _nodes get _nodeId;
    missionNamespace setVariable ["sg2_active_dialogue_node_id", _nodeId];

    private _nodeZoneId = _node getOrDefault ["zoneId", ""];
    private _nodeTriggerId = _node getOrDefault ["triggerId", ""];
    private _nodeIsTerminal = _node getOrDefault ["isTerminal", false];
    if (!_nodeIsTerminal && {_nodeZoneId != ""} && {_nodeTriggerId != "trig_gate_transit_abydos"}) then {
        missionNamespace setVariable [format ["sg2_last_node_%1", _nodeZoneId], _nodeId];
    };

    private _posture = _node getOrDefault ["engagementPosture", ""];
    if (_posture != "") then {
        [_node getOrDefault ["zoneId", ""], _posture] call SG2_fnc_setZonePosture;
    };

    if (isNull (findDisplay 5200)) then {
        createDialog "SG2_PortraitDialogue";
    };

    private _display = findDisplay 5200;
    if (isNull _display) exitWith {false};

    private _voiceProfiles = missionNamespace getVariable ["SG2_EP_VOICE_PROFILES", createHashMap];
    private _speakerId = _node getOrDefault ["speaker", ""];
    private _vp = _voiceProfiles getOrDefault [_speakerId, createHashMap];
    private _speakerTitle = _vp getOrDefault ["characterName", _speakerId];
    private _portraitId = _node getOrDefault ["portraitId", "portrait_mercer"];

    (_display displayCtrl 5201) ctrlSetText format ["portraits\%1.jpg", _portraitId];
    (_display displayCtrl 5202) ctrlSetText format ["%1  [%2]", _speakerTitle, _speakerId];

    private _lines = _node getOrDefault ["lines", []];
    private _bodyParagraphs = [];
    {
        private _lineSpeaker = _x getOrDefault ["speakerName", _speakerTitle];
        private _lineText = _x getOrDefault ["text", ""];
        private _lineId = _x getOrDefault ["id", ""];
        _bodyParagraphs pushBack format [
            "<t color='#8ce8a5'>%1:</t> <t color='#e8fff0'>%2</t>",
            _lineSpeaker,
            _lineText
        ];
        if (_forEachIndex == 0 && {_lineId != ""}) then {
            [_lineId, player] call SG2_fnc_playLineAudio;
        };
    } forEach _lines;

    (_display displayCtrl 5203) ctrlSetStructuredText parseText (_bodyParagraphs joinString "<br/><br/>");
    (_display displayCtrl 5204) ctrlSetStructuredText parseText ([] call SG2_fnc_buildTelemetrySummary);

    private _choices = _node getOrDefault ["choices", []];
    private _isTerminal = _node getOrDefault ["isTerminal", false];
    private _commitsDossier = _node getOrDefault ["commitsSeasonDossier", false];

    if (_isTerminal) then {
        if (_commitsDossier) then {
            private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
            [_meta getOrDefault ["commitTrigger", "episode_debrief"]] call SG2_fnc_commitSeasonDossier;
        };
        _choices = [
            createHashMapFromArray [
                ["id", "sg2_close_terminal"],
                ["label", "[Continue] Close Comm Overlay"],
                ["nextNodeId", ""],
                ["fallback", true]
            ]
        ];
    };

    uiNamespace setVariable ["sg2_active_choices", _choices];

    for "_i" from 0 to 5 do {
        private _ctrl = _display displayCtrl (5210 + _i);
        if (_i < count _choices) then {
            private _choice = _choices select _i;
            ([_choice] call SG2_fnc_evalChoicePredicates) params ["_enabled", "_reason"];
            private _label = _choice getOrDefault ["label", "Continue"];
            if (!_enabled && {_reason != ""}) then {
                _label = format ["%1 (%2)", _label, _reason];
            };
            _ctrl ctrlSetText _label;
            _ctrl ctrlShow true;
            _ctrl ctrlEnable _enabled;
        } else {
            _ctrl ctrlShow false;
            _ctrl ctrlEnable false;
        };
    };

    true
};

SG2_fnc_selectDialogueChoice = {
    params [["_choiceIndex", 0, [0]]];
    disableSerialization;

    private _choices = uiNamespace getVariable ["sg2_active_choices", []];
    if (_choiceIndex < 0 || {_choiceIndex >= count _choices}) exitWith {false};

    private _choice = _choices select _choiceIndex;
    ([_choice] call SG2_fnc_evalChoicePredicates) params ["_enabled"];
    if (!_enabled) exitWith {false};

    private _setFlags = _choice getOrDefault ["setFlags", createHashMap];
    {
        [_x, _setFlags get _x] call SG2_fnc_stageFlag;
    } forEach (keys _setFlags);

    private _attachUnits = _choice getOrDefault ["attachSquadmates", []];
    if (count _attachUnits > 0) then {
        [_attachUnits] call SG2_fnc_attachSquadmates;
    };

    private _currentNodeId = missionNamespace getVariable ["sg2_active_dialogue_node_id", ""];
    private _nextNodeId = _choice getOrDefault ["nextNodeId", ""];
    if (_nextNodeId == "") exitWith {
        if (!isNull (findDisplay 5200)) then {
            closeDialog 0;
        };
        true
    };

    private _nodes = missionNamespace getVariable ["SG2_EP_DIALOGUE_NODES", createHashMap];
    private _currentNode = _nodes getOrDefault [_currentNodeId, createHashMap];
    private _nextNode = _nodes getOrDefault [_nextNodeId, createHashMap];
    private _currentZone = _currentNode getOrDefault ["zoneId", ""];
    private _currentTrigger = _currentNode getOrDefault ["triggerId", ""];
    private _nextZone = _nextNode getOrDefault ["zoneId", ""];
    private _nextTrigger = _nextNode getOrDefault ["triggerId", ""];

    // Zone-Boundary Walk Mode (ep00 SGC Hub): transition across rooms on foot.
    if (_currentZone == "zone_sgc_briefing" && {_nextZone != ""} && {_nextZone != "zone_sgc_briefing"}) exitWith {
        missionNamespace setVariable ["sg2_briefing_done", true];
        ["sg2_sterling"] call SG2_fnc_attachSquadmates;
        if (!isNil "SG2_fnc_setSgcObjectiveWaypoint") then {
            [_nextZone, _nextNodeId] call SG2_fnc_setSgcObjectiveWaypoint;
        };
        if (!isNull (findDisplay 5200)) then {
            closeDialog 0;
        };
        private _destLabel = switch (_nextZone) do {
            case "zone_sgc_infirmary": {"the SGC Infirmary (West Wing)"};
            case "zone_sgc_armory": {"the SGC Armory (East Wing)"};
            case "zone_sgc_gateroom": {"the Gate Room Ramp (South Wing)"};
            default {_nextZone};
        };
        if (hasInterface) then {
            hintSilent format ["Dr. Sterling joined SG-2. Walk through the SGC corridor to %1.", _destLabel];
        };
        true
    };

    if (_currentZone in ["zone_sgc_infirmary", "zone_sgc_armory"] && {_nextZone != ""} && {_nextZone != _currentZone}) exitWith {
        if (_currentZone == "zone_sgc_infirmary") then {
            missionNamespace setVariable ["sg2_infirmary_done", true];
        };
        if (_currentZone == "zone_sgc_armory") then {
            missionNamespace setVariable ["sg2_armory_done", true];
        };
        if (!isNil "SG2_fnc_setSgcObjectiveWaypoint") then {
            [_nextZone, _nextNodeId] call SG2_fnc_setSgcObjectiveWaypoint;
        };
        if (!isNull (findDisplay 5200)) then {
            closeDialog 0;
        };
        private _destLabel = switch (_nextZone) do {
            case "zone_sgc_armory": {"the SGC Armory (East Wing)"};
            case "zone_sgc_gateroom": {"the Gate Room Ramp (South Wing)"};
            default {_nextZone};
        };
        if (hasInterface) then {
            hintSilent format ["Follow the SGC corridor to %1.", _destLabel];
        };
        true
    };

    if (_nextTrigger == "trig_gate_transit_abydos" && {_currentTrigger != "trig_gate_transit_abydos"}) exitWith {
        missionNamespace setVariable ["sg2_gateroom_done", true];
        missionNamespace setVariable ["sg2_ready_for_gate_transit", true];
        if (!isNil "SG2_fnc_setSgcObjectiveWaypoint") then {
            ["trig_gate_transit_abydos", _nextNodeId] call SG2_fnc_setSgcObjectiveWaypoint;
        };
        if (!isNull (findDisplay 5200)) then {
            closeDialog 0;
        };
        if (hasInterface) then {
            hintSilent "SG-2 cleared for departure. Walk up the Gate Room ramp into the Stargate Event Horizon.";
        };
        true
    };

    [_nextNodeId] call SG2_fnc_openDialogueNode
};
