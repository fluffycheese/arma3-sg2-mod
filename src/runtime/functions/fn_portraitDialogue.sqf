// Stargate SG-2: Gaze-Aware Dual-Pane 2D Portrait Dialogue Controller (IDD 5200)
// Evaluates Specialist Interjections, Brute-Force Fallbacks, Dual-Pane gaze slotting,
// sequential playSoundUI/stopSound stepping, UI-time auto-advance, ceasefire guard, and hotkeys.

SG2_fnc_setDialogueCeasefire = {
    params [["_enable", true, [true]]];

    if (_enable) exitWith {
        if (missionNamespace getVariable ["sg2_ceasefire_active", false]) exitWith {true};

        private _candidates = [];
        if (!isNull player) then {
            _candidates pushBackUnique player;
            {
                _candidates pushBackUnique _x;
            } forEach (units (group player));
        };

        private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
        private _protagonistId = _meta getOrDefault ["protagonistUnitId", "sg2_mercer"];
        private _protagonist = missionNamespace getVariable [_protagonistId, objNull];
        if (!isNull _protagonist) then {
            _candidates pushBackUnique _protagonist;
        };

        {
            _x params ["", "_unitId"];
            private _u = missionNamespace getVariable [_unitId, objNull];
            if (!isNull _u) then {
                _candidates pushBackUnique _u;
            };
        } forEach (missionNamespace getVariable ["SG2_EP_SQUAD_ROSTER", []]);

        private _saved = [];
        {
            if (!isNull _x) then {
                _saved pushBack [_x, isDamageAllowed _x, captive _x];
                _x allowDamage false;
                _x setCaptive true;
            };
        } forEach _candidates;

        missionNamespace setVariable ["sg2_ceasefire_saved_units", _saved];
        missionNamespace setVariable ["sg2_ceasefire_active", true];
        true
    };

    if !(missionNamespace getVariable ["sg2_ceasefire_active", false]) exitWith {false};
    missionNamespace setVariable ["sg2_ceasefire_active", false];

    {
        _x params ["_u", "_wasDamageAllowed", "_wasCaptive"];
        if (!isNull _u) then {
            if (_u getVariable ["sg2_incapacitated", false] || {lifeState _u == "INCAPACITATED"}) then {
                _u allowDamage false;
                _u setCaptive true;
            } else {
                _u allowDamage _wasDamageAllowed;
                _u setCaptive _wasCaptive;
            };
        };
    } forEach (missionNamespace getVariable ["sg2_ceasefire_saved_units", []]);

    missionNamespace setVariable ["sg2_ceasefire_saved_units", []];
    true
};

SG2_fnc_onPortraitDialogueEachFrame = {
    if (isNull (findDisplay 5200)) exitWith {false};

    private _dueAt = uiNamespace getVariable ["sg2_auto_advance_at", -1];
    if (_dueAt > 0 && {diag_tickTime >= _dueAt}) exitWith {
        private _mode = uiNamespace getVariable ["sg2_auto_advance_mode", "line"];
        uiNamespace setVariable ["sg2_auto_advance_at", -1];
        uiNamespace setVariable ["sg2_auto_advance_mode", ""];
        if (
            (missionNamespace getVariable ["sg2_active_dialogue_node_id", ""]) == (uiNamespace getVariable ["sg2_auto_advance_node", ""]) &&
            {(uiNamespace getVariable ["sg2_active_line_index", -1]) == (uiNamespace getVariable ["sg2_auto_advance_line", -1])} &&
            {(missionNamespace getVariable ["sg2_dialogue_line_token", -1]) == (uiNamespace getVariable ["sg2_auto_advance_token", -1])}
        ) then {
            if (_mode == "choice0") then {
                [0] call SG2_fnc_selectDialogueChoice;
            } else {
                [] call SG2_fnc_advanceDialogueLine;
            };
        };
        true
    };

    false
};

SG2_fnc_onPortraitDialogueKeyDown = {
    params ["_displayOrCtrl", "_dikCode", "_shift", "_ctrl", "_alt"];
    disableSerialization;

    // Allow DIK_ESCAPE (1) to close IDD 5200 natively and trigger onUnload suspend cleanup.
    if (_dikCode == 1) exitWith {false};

    private _isAdvanceKey = _dikCode in [28, 57, 156];
    private _isNumberKey = _dikCode >= 2 && {_dikCode <= 7};
    if (!_isAdvanceKey && {!_isNumberKey}) exitWith {false};

    if ((diag_tickTime - (uiNamespace getVariable ["sg2_dialogue_opened_at", -10])) < 0.22) exitWith {true};

    private _display = findDisplay 5200;
    if (isNull _display) exitWith {false};

    if (uiNamespace getVariable ["sg2_awaiting_line_continue", false]) exitWith {
        if (_isAdvanceKey || {_dikCode == 2}) then {
            [] call SG2_fnc_advanceDialogueLine;
        };
        true
    };

    if (_isNumberKey) exitWith {
        private _choiceIdx = _dikCode - 2;
        private _btn = _display displayCtrl (5210 + _choiceIdx);
        if (!isNull _btn && {ctrlShown _btn} && {ctrlEnabled _btn}) then {
            [_choiceIdx] call SG2_fnc_selectDialogueChoice;
        };
        true
    };

    if (_isAdvanceKey) exitWith {
        private _choices = uiNamespace getVariable ["sg2_active_choices", []];
        private _btn0 = _display displayCtrl 5210;
        if (count _choices == 1 && {!isNull _btn0} && {ctrlShown _btn0} && {ctrlEnabled _btn0}) then {
            [0] call SG2_fnc_selectDialogueChoice;
        };
        true
    };

    false
};

SG2_fnc_onPortraitDialogueLoad = {
    params [["_display", displayNull, [displayNull]]];
    disableSerialization;

    uiNamespace setVariable ["sg2_dialogue_opened_at", diag_tickTime];
    uiNamespace setVariable ["sg2_auto_advance_at", -1];
    uiNamespace setVariable ["sg2_auto_advance_mode", ""];
    [true] call SG2_fnc_setDialogueCeasefire;

    if (!isNull _display) then {
        _display displayAddEventHandler ["KeyDown", {_this call SG2_fnc_onPortraitDialogueKeyDown}];
    };

    private _oldEh = missionNamespace getVariable ["sg2_dialogue_eachframe_eh", -1];
    if (_oldEh >= 0) then {
        removeMissionEventHandler ["EachFrame", _oldEh];
    };
    private _ehId = addMissionEventHandler ["EachFrame", {[] call SG2_fnc_onPortraitDialogueEachFrame;}];
    missionNamespace setVariable ["sg2_dialogue_eachframe_eh", _ehId];
    true
};

SG2_fnc_onPortraitDialogueUnload = {
    uiNamespace setVariable ["sg2_auto_advance_at", -1];
    uiNamespace setVariable ["sg2_auto_advance_mode", ""];
    uiNamespace setVariable ["sg2_awaiting_line_continue", false];

    private _ehId = missionNamespace getVariable ["sg2_dialogue_eachframe_eh", -1];
    if (_ehId >= 0) then {
        removeMissionEventHandler ["EachFrame", _ehId];
        missionNamespace setVariable ["sg2_dialogue_eachframe_eh", -1];
    };

    [] call SG2_fnc_stopLineAudio;
    if (isNull (findDisplay 5300)) then {
        [false] call SG2_fnc_setDialogueCeasefire;
    };
    if (missionNamespace getVariable ["sg2_in_sgc_walk_mode", false] && {!isNull player}) then {
        missionNamespace setVariable ["sg2_lshift_jog_held", false];
        player forceWalk true;
    };
    true
};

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
    private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
    if ((_meta getOrDefault ["commitTrigger", ""]) == "prologue_cold_open") exitWith {0};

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

SG2_fnc_stopLineAudio = {
    private _handle = missionNamespace getVariable ["sg2_active_sound_handle", -1];
    if (!isNil "_handle" && {_handle isEqualType 0} && {_handle >= 0}) then {
        stopSound _handle;
    };
    missionNamespace setVariable ["sg2_active_sound_handle", -1];
    true
};

SG2_fnc_playLineAudio = {
    params [
        ["_lineId", "", [""]],
        ["_speakerObj", objNull, [objNull]]
    ];
    [] call SG2_fnc_stopLineAudio;
    uiNamespace setVariable ["sg2_auto_advance_at", -1];
    uiNamespace setVariable ["sg2_auto_advance_mode", ""];
    if (_lineId == "") exitWith {false};

    private _handle = playSoundUI _lineId;
    if (!isNil "_handle" && {_handle isEqualType 0}) then {
        missionNamespace setVariable ["sg2_active_sound_handle", _handle];
    };
    missionNamespace setVariable ["sg2_last_played_line_id", _lineId];
    true
};

SG2_fnc_buildTelemetrySummary = {
    private _specialists = missionNamespace getVariable [
        "SG2_EP_SQUAD_ROSTER",
        [
            ["Boone", "sg2_boone"],
            ["Sterling", "sg2_sterling"],
            ["Hale", "sg2_hale"]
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

SG2_fnc_renderDialogueLine = {
    params [
        ["_lineIndex", 0, [0]],
        ["_suppressAudio", false, [true]]
    ];
    disableSerialization;

    private _display = findDisplay 5200;
    if (isNull _display) exitWith {false};

    private _nodeId = missionNamespace getVariable ["sg2_active_dialogue_node_id", ""];
    private _nodes = missionNamespace getVariable ["SG2_EP_DIALOGUE_NODES", createHashMap];
    if !(_nodeId in _nodes) exitWith {false};

    private _node = _nodes get _nodeId;
    private _lines = _node getOrDefault ["lines", []];
    private _lineCount = count _lines;
    if (_lineCount == 0) exitWith {false};

    if (_lineIndex < 0) then {_lineIndex = 0;};
    if (_lineIndex >= _lineCount) then {_lineIndex = _lineCount - 1;};

    private _lineToken = (missionNamespace getVariable ["sg2_dialogue_line_token", 0]) + 1;
    missionNamespace setVariable ["sg2_dialogue_line_token", _lineToken];
    uiNamespace setVariable ["sg2_active_line_index", _lineIndex];

    private _line = _lines select _lineIndex;
    private _voiceProfiles = missionNamespace getVariable ["SG2_EP_VOICE_PROFILES", createHashMap];
    private _speakerId = _node getOrDefault ["speaker", ""];
    private _vp = _voiceProfiles getOrDefault [_speakerId, createHashMap];
    private _speakerTitle = _vp getOrDefault ["characterName", _speakerId];
    private _portraitId = _node getOrDefault ["portraitId", "portrait_mercer"];

    private _lineId = _line getOrDefault ["id", ""];
    private _lineSpeaker = _line getOrDefault ["speakerName", _speakerTitle];
    private _lineVoiceProfile = _line getOrDefault ["voiceProfile", _speakerId];
    private _lineText = _line getOrDefault ["text", ""];
    private _durationSec = _line getOrDefault ["durationSec", 0];
    private _compositeTexId = _line getOrDefault ["compositeTexId", _portraitId];
    private _isScenePlate = _line getOrDefault ["isScenePlate", false];

    if (_isScenePlate) then {
        (_display displayCtrl 5201) ctrlShow false;
        (_display displayCtrl 5205) ctrlShow false;
        (_display displayCtrl 5206) ctrlShow false;
        (_display displayCtrl 5207) ctrlShow false;
        (_display displayCtrl 5208) ctrlSetText format ["portraits\%1.jpg", _compositeTexId];
        (_display displayCtrl 5208) ctrlShow true;
    } else {
        (_display displayCtrl 5208) ctrlShow false;

        private _gazeMap = missionNamespace getVariable ["SG2_EP_PORTRAIT_GAZE", createHashMap];
        private _gaze = _gazeMap getOrDefault [_portraitId, "left"];
        private _preferredSide = if (_gaze == "right") then {"left"} else {"right"};

        private _leftChar = missionNamespace getVariable ["sg2_active_left_char", ""];
        private _rightChar = missionNamespace getVariable ["sg2_active_right_char", ""];
        private _activeSide = _preferredSide;

        if (_leftChar == _portraitId) then {
            _activeSide = "left";
        } else {
            if (_rightChar == _portraitId) then {
                _activeSide = "right";
            } else {
                if (_preferredSide == "left" && {_leftChar == ""}) then {
                    _activeSide = "left";
                } else {
                    if (_preferredSide == "right" && {_rightChar == ""}) then {
                        _activeSide = "right";
                    } else {
                        if (_preferredSide == "right" && {_leftChar == ""}) then {
                            _activeSide = "left";
                        } else {
                            if (_preferredSide == "left" && {_rightChar == ""}) then {
                                _activeSide = "right";
                            } else {
                                _activeSide = _preferredSide;
                            };
                        };
                    };
                };
            };
        };

        if (_activeSide == "left") then {
            missionNamespace setVariable ["sg2_active_left_char", _portraitId];
            missionNamespace setVariable ["sg2_active_left_tile", _compositeTexId];
        } else {
            missionNamespace setVariable ["sg2_active_right_char", _portraitId];
            missionNamespace setVariable ["sg2_active_right_tile", _compositeTexId];
        };

        private _leftTile = missionNamespace getVariable ["sg2_active_left_tile", ""];
        private _rightTile = missionNamespace getVariable ["sg2_active_right_tile", ""];

        if (_leftTile != "") then {
            (_display displayCtrl 5201) ctrlSetText format ["portraits\%1.jpg", _leftTile];
            (_display displayCtrl 5201) ctrlShow true;
            (_display displayCtrl 5206) ctrlShow (_activeSide != "left");
        } else {
            (_display displayCtrl 5201) ctrlShow false;
            (_display displayCtrl 5206) ctrlShow false;
        };

        if (_rightTile != "") then {
            (_display displayCtrl 5205) ctrlSetText format ["portraits\%1.jpg", _rightTile];
            (_display displayCtrl 5205) ctrlShow true;
            (_display displayCtrl 5207) ctrlShow (_activeSide != "right");
        } else {
            (_display displayCtrl 5205) ctrlShow false;
            (_display displayCtrl 5207) ctrlShow false;
        };
    };

    (_display displayCtrl 5202) ctrlSetText format [
        "%1  [%2]  (%3/%4)",
        _lineSpeaker,
        _lineVoiceProfile,
        _lineIndex + 1,
        _lineCount
    ];
    (_display displayCtrl 5203) ctrlSetStructuredText parseText format [
        "<t color='#8ce8a5'>%1:</t> <t color='#e8fff0'>%2</t>",
        _lineSpeaker,
        _lineText
    ];
    (_display displayCtrl 5204) ctrlSetStructuredText parseText ([] call SG2_fnc_buildTelemetrySummary);

    if (!_suppressAudio && {_lineId != ""}) then {
        [_lineId, player] call SG2_fnc_playLineAudio;
    } else {
        [] call SG2_fnc_stopLineAudio;
    };

    private _isLastLine = (_lineIndex >= (_lineCount - 1));
    if (!_isLastLine) then {
        uiNamespace setVariable ["sg2_awaiting_line_continue", true];
        private _skipLabel = if (!_suppressAudio && {_durationSec > 0}) then {"[Space] Skip"} else {"[Space] Continue"};
        private _continueBtn = _display displayCtrl 5210;
        _continueBtn ctrlSetText _skipLabel;
        _continueBtn ctrlShow true;
        _continueBtn ctrlEnable true;

        for "_i" from 1 to 5 do {
            private _ctrl = _display displayCtrl (5210 + _i);
            _ctrl ctrlShow false;
            _ctrl ctrlEnable false;
        };

        if (!_suppressAudio && {_durationSec > 0}) then {
            uiNamespace setVariable ["sg2_auto_advance_mode", "line"];
            uiNamespace setVariable ["sg2_auto_advance_node", _nodeId];
            uiNamespace setVariable ["sg2_auto_advance_line", _lineIndex];
            uiNamespace setVariable ["sg2_auto_advance_token", _lineToken];
            uiNamespace setVariable ["sg2_auto_advance_at", diag_tickTime + _durationSec + 0.30];
        } else {
            uiNamespace setVariable ["sg2_auto_advance_mode", ""];
            uiNamespace setVariable ["sg2_auto_advance_at", -1];
        };
        exitWith {true};
    };

    uiNamespace setVariable ["sg2_auto_advance_at", -1];
    uiNamespace setVariable ["sg2_auto_advance_mode", ""];
    uiNamespace setVariable ["sg2_awaiting_line_continue", false];

    private _choices = _node getOrDefault ["choices", []];
    private _isTerminal = _node getOrDefault ["isTerminal", false];
    private _commitsDossier = _node getOrDefault ["commitsSeasonDossier", false];
    private _nodeKind = _node getOrDefault ["kind", "narrative"];
    private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
    private _commitTrigger = _meta getOrDefault ["commitTrigger", "episode_debrief"];

    if (_isTerminal) then {
        if (_commitsDossier) then {
            [_commitTrigger] call SG2_fnc_commitSeasonDossier;
        };
        private _terminalLabel = if (_commitTrigger == "prologue_cold_open") then {
            "Continue"
        } else {
            "Close Comm Overlay"
        };
        _choices = [
            createHashMapFromArray [
                ["id", "sg2_close_terminal"],
                ["label", _terminalLabel],
                ["nextNodeId", ""],
                ["fallback", true]
            ]
        ];
    };

    uiNamespace setVariable ["sg2_active_choices", _choices];

    private _isMultiChoiceKind = _nodeKind in ["inquiry_hub", "player_lanes", "specialist_bottleneck"];
    private _singleChoiceEnabled = false;
    if (!_isMultiChoiceKind && {count _choices == 1}) then {
        ([_choices select 0] call SG2_fnc_evalChoicePredicates) params ["_c0Enabled"];
        _singleChoiceEnabled = _c0Enabled;
    };

    if (_singleChoiceEnabled) exitWith {
        private _skipLabel = if (!_suppressAudio && {_durationSec > 0}) then {"[Space] Skip"} else {"[Space] Continue"};
        private _continueBtn = _display displayCtrl 5210;
        _continueBtn ctrlSetText _skipLabel;
        _continueBtn ctrlShow true;
        _continueBtn ctrlEnable true;

        for "_i" from 1 to 5 do {
            private _ctrl = _display displayCtrl (5210 + _i);
            _ctrl ctrlShow false;
            _ctrl ctrlEnable false;
        };

        if (!_suppressAudio && {_durationSec > 0}) then {
            private _nextNodeId = (_choices select 0) getOrDefault ["nextNodeId", ""];
            private _nextZone = if (_nextNodeId != "" && {_nextNodeId in _nodes}) then {
                (_nodes get _nextNodeId) getOrDefault ["zoneId", ""]
            } else {
                ""
            };
            private _nodeZone = _node getOrDefault ["zoneId", ""];
            private _isClosingOrWalk = (_nextNodeId == "") || {_nextZone != "" && {_nodeZone != ""} && {_nextZone != _nodeZone}};
            private _pauseSec = if (_isClosingOrWalk) then {0.45} else {0.30};

            uiNamespace setVariable ["sg2_auto_advance_mode", "choice0"];
            uiNamespace setVariable ["sg2_auto_advance_node", _nodeId];
            uiNamespace setVariable ["sg2_auto_advance_line", _lineIndex];
            uiNamespace setVariable ["sg2_auto_advance_token", _lineToken];
            uiNamespace setVariable ["sg2_auto_advance_at", diag_tickTime + _durationSec + _pauseSec];
        };

        true
    };

    private _visitedChoices = missionNamespace getVariable ["sg2_visited_choices", []];

    for "_i" from 0 to 5 do {
        private _ctrl = _display displayCtrl (5210 + _i);
        if (_i < count _choices) then {
            private _choice = _choices select _i;
            ([_choice] call SG2_fnc_evalChoicePredicates) params ["_enabled", "_reason"];
            private _choiceId = _choice getOrDefault ["id", ""];
            private _label = _choice getOrDefault ["label", "Continue"];
            if (_nodeKind == "inquiry_hub" && {_choiceId in _visitedChoices}) then {
                _label = format ["[Reviewed] %1", _label];
            };
            if (!_enabled && {_reason != ""}) then {
                _label = format ["%1 (%2)", _label, _reason];
            };
            _ctrl ctrlSetText format ["[%1] %2", _i + 1, _label];
            _ctrl ctrlShow true;
            _ctrl ctrlEnable _enabled;
        } else {
            _ctrl ctrlShow false;
            _ctrl ctrlEnable false;
        };
    };

    true
};

SG2_fnc_advanceDialogueLine = {
    disableSerialization;
    private _nodeId = missionNamespace getVariable ["sg2_active_dialogue_node_id", ""];
    private _nodes = missionNamespace getVariable ["SG2_EP_DIALOGUE_NODES", createHashMap];
    if !(_nodeId in _nodes) exitWith {false};

    private _node = _nodes get _nodeId;
    private _lines = _node getOrDefault ["lines", []];
    private _currentIndex = uiNamespace getVariable ["sg2_active_line_index", 0];
    private _nextIndex = _currentIndex + 1;

    [] call SG2_fnc_stopLineAudio;
    uiNamespace setVariable ["sg2_auto_advance_at", -1];
    uiNamespace setVariable ["sg2_auto_advance_mode", ""];

    if (_nextIndex < count _lines) then {
        [_nextIndex, false] call SG2_fnc_renderDialogueLine
    } else {
        [(count _lines) - 1, true] call SG2_fnc_renderDialogueLine
    }
};

SG2_fnc_openDialogueNode = {
    params [["_nodeId", "", [""]]];
    disableSerialization;

    private _nodes = missionNamespace getVariable ["SG2_EP_DIALOGUE_NODES", createHashMap];
    if !(_nodeId in _nodes) exitWith {
        diag_log format ["[SG2] Unknown dialogue node: %1", _nodeId];
        false
    };

    [] call SG2_fnc_stopLineAudio;
    uiNamespace setVariable ["sg2_auto_advance_at", -1];
    uiNamespace setVariable ["sg2_auto_advance_mode", ""];

    private _node = _nodes get _nodeId;
    private _prevZoneId = missionNamespace getVariable ["sg2_active_pane_zone_id", ""];
    private _nodeZoneId = _node getOrDefault ["zoneId", ""];
    private _nodeTriggerId = _node getOrDefault ["triggerId", ""];
    private _nodeIsTerminal = _node getOrDefault ["isTerminal", false];
    private _nodeKind = _node getOrDefault ["kind", "narrative"];
    private _nodePortraitId = _node getOrDefault ["portraitId", "portrait_mercer"];

    missionNamespace setVariable ["sg2_active_dialogue_node_id", _nodeId];
    if (!_nodeIsTerminal && {_nodeZoneId != ""} && {_nodeTriggerId != "trig_gate_transit_abydos"}) then {
        missionNamespace setVariable [format ["sg2_last_node_%1", _nodeZoneId], _nodeId];
    };

    private _posture = _node getOrDefault ["engagementPosture", ""];
    if (_posture != "") then {
        [_nodeZoneId, _posture] call SG2_fnc_setZonePosture;
    };

    // Reset and seed Dual-Pane partner state on zone transitions so the silent listener pane populates immediately.
    if (_nodeZoneId != _prevZoneId) then {
        missionNamespace setVariable ["sg2_active_pane_zone_id", _nodeZoneId];
        missionNamespace setVariable ["sg2_active_left_char", ""];
        missionNamespace setVariable ["sg2_active_left_tile", ""];
        missionNamespace setVariable ["sg2_active_right_char", ""];
        missionNamespace setVariable ["sg2_active_right_tile", ""];

        private _defaultTiles = missionNamespace getVariable ["SG2_EP_DEFAULT_LISTENER_TILES", createHashMap];
        if (_nodeZoneId in _defaultTiles) then {
            (_defaultTiles get _nodeZoneId) params ["_defPortraitId", "_defBgId", "_defFlip", "_defCompTex"];
            if (_defPortraitId != "" && {_defPortraitId != _nodePortraitId}) then {
                private _gazeMap = missionNamespace getVariable ["SG2_EP_PORTRAIT_GAZE", createHashMap];
                private _defGaze = _gazeMap getOrDefault [_defPortraitId, "left"];
                if (_defGaze == "right") then {
                    missionNamespace setVariable ["sg2_active_left_char", _defPortraitId];
                    missionNamespace setVariable ["sg2_active_left_tile", _defCompTex];
                } else {
                    missionNamespace setVariable ["sg2_active_right_char", _defPortraitId];
                    missionNamespace setVariable ["sg2_active_right_tile", _defCompTex];
                };
            };
        };
    };

    if (isNull (findDisplay 5200)) then {
        createDialog "SG2_PortraitDialogue";
    };

    private _display = findDisplay 5200;
    if (isNull _display) exitWith {false};

    private _visitedHubs = missionNamespace getVariable ["sg2_visited_hubs", []];
    private _isQuietHubReturn = (_nodeKind == "inquiry_hub" && {_nodeId in _visitedHubs});
    if (_nodeKind == "inquiry_hub" && {!_isQuietHubReturn}) then {
        _visitedHubs pushBack _nodeId;
        missionNamespace setVariable ["sg2_visited_hubs", _visitedHubs];
    };

    private _lines = _node getOrDefault ["lines", []];
    if (_isQuietHubReturn) then {
        [(count _lines) - 1, true] call SG2_fnc_renderDialogueLine
    } else {
        [0, false] call SG2_fnc_renderDialogueLine
    }
};

SG2_fnc_selectDialogueChoice = {
    params [["_choiceIndex", 0, [0]]];
    disableSerialization;

    if (uiNamespace getVariable ["sg2_awaiting_line_continue", false]) exitWith {
        if (_choiceIndex == 0) then {
            [] call SG2_fnc_advanceDialogueLine
        } else {
            false
        }
    };

    private _choices = uiNamespace getVariable ["sg2_active_choices", []];
    if (_choiceIndex < 0 || {_choiceIndex >= count _choices}) exitWith {false};

    private _choice = _choices select _choiceIndex;
    ([_choice] call SG2_fnc_evalChoicePredicates) params ["_enabled"];
    if (!_enabled) exitWith {false};

    uiNamespace setVariable ["sg2_auto_advance_at", -1];
    uiNamespace setVariable ["sg2_auto_advance_mode", ""];
    [] call SG2_fnc_stopLineAudio;

    private _setFlags = _choice getOrDefault ["setFlags", createHashMap];
    {
        [_x, _setFlags get _x] call SG2_fnc_stageFlag;
    } forEach (keys _setFlags);

    private _attachUnits = _choice getOrDefault ["attachSquadmates", []];
    if (count _attachUnits > 0) then {
        [_attachUnits] call SG2_fnc_attachSquadmates;
    };

    private _currentNodeId = missionNamespace getVariable ["sg2_active_dialogue_node_id", ""];
    private _nodes = missionNamespace getVariable ["SG2_EP_DIALOGUE_NODES", createHashMap];
    private _currentNode = _nodes getOrDefault [_currentNodeId, createHashMap];
    private _currentKind = _currentNode getOrDefault ["kind", ""];

    if (_currentKind == "inquiry_hub") then {
        private _choiceId = _choice getOrDefault ["id", ""];
        private _visitedChoices = missionNamespace getVariable ["sg2_visited_choices", []];
        if (_choiceId != "" && {!(_choiceId in _visitedChoices)}) then {
            _visitedChoices pushBack _choiceId;
            missionNamespace setVariable ["sg2_visited_choices", _visitedChoices];
        };
    };

    private _nextNodeId = _choice getOrDefault ["nextNodeId", ""];
    if (_nextNodeId == "") exitWith {
        private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
        if ((_meta getOrDefault ["commitTrigger", ""]) == "prologue_cold_open" && {!isNil "SG2_fnc_onObservationFinale"}) then {
            missionNamespace setVariable ["sg2_ready_for_observation_finale", true];
            [] call SG2_fnc_onObservationFinale;
        } else {
            if (!isNull (findDisplay 5200)) then {
                closeDialog 0;
            };
        };
        true
    };

    private _nextNode = _nodes getOrDefault [_nextNodeId, createHashMap];
    private _currentZone = _currentNode getOrDefault ["zoneId", ""];
    private _currentTrigger = _currentNode getOrDefault ["triggerId", ""];
    private _nextZone = _nextNode getOrDefault ["zoneId", ""];
    private _nextTrigger = _nextNode getOrDefault ["triggerId", ""];

    // Generalized Cross-Zone Walk Mode: closing 2D Portrait Dialogue when crossing room boundaries.
    if (_nextZone != "" && {_currentZone != ""} && {_nextZone != _currentZone}) exitWith {
        missionNamespace setVariable [format ["sg2_done_%1", _currentZone], true];
        if (_nextZone == "zone_sgc_briefing" && {!isNil "SG2_fnc_relocateSg2ToBriefingPodium"}) then {
            [] call SG2_fnc_relocateSg2ToBriefingPodium;
        };
        if (!isNil "SG2_fnc_setSgcObjectiveWaypoint") then {
            [_nextZone, _nextNodeId] call SG2_fnc_setSgcObjectiveWaypoint;
        };
        if (!isNull (findDisplay 5200)) then {
            closeDialog 0;
        };
        private _destLabel = switch (_nextZone) do {
            case "zone_sgc_armory": {"the Level 28 SGC Armory"};
            case "zone_sgc_controlroom": {"the SGC Control Room"};
            case "zone_sgc_malpbay": {"the MALP Maintenance Bay across the 3D Gate Room floor"};
            case "zone_sgc_infirmary": {"the Level 28 SGC Infirmary"};
            case "zone_sgc_briefing": {"the Level 27 SGC Briefing Room"};
            case "zone_sgc_elevator": {"the Level 28 Elevator landing"};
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
