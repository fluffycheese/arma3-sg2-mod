// Stargate SG-2: Staged Episode State & Season Dossier Persistence (ADR-0003)
// Transient flags stage in missionNamespace (sg2_staged_<flagId>) and flush to
// profileNamespace (sg2_dossier_season1) only at Episode Debrief or outbound Gate Transit.

SG2_fnc_initStagedState = {
    private _flags = missionNamespace getVariable ["SG2_EP_WORLD_STATE_FLAGS", createHashMap];
    private _flagIds = keys _flags;

    {
        private _flagId = _x;
        private _spec = _flags get _flagId;
        private _defaultVal = _spec getOrDefault ["defaultValue", false];
        missionNamespace setVariable [format ["sg2_staged_%1", _flagId], _defaultVal];
    } forEach _flagIds;

    missionNamespace setVariable ["sg2_staged_flag_ids", _flagIds];
    missionNamespace setVariable ["sg2_gate_transit_fired", false];
    missionNamespace setVariable ["sg2_ready_for_observation_finale", false];
    true
};

// Compatibility alias referenced in Episode 0 wiring spec.
SG2_fnc_initStagedFlags = SG2_fnc_initStagedState;

SG2_fnc_getFlag = {
    params [["_flagId", "", [""]]];
    if (_flagId == "") exitWith {false};

    private _stagedVar = format ["sg2_staged_%1", _flagId];
    private _stagedVal = missionNamespace getVariable _stagedVar;
    if (!isNil "_stagedVal") exitWith {_stagedVal};

    private _dossier = profileNamespace getVariable ["sg2_dossier_season1", createHashMap];
    if (_dossier isEqualType createHashMap && {_flagId in _dossier}) exitWith {
        _dossier get _flagId
    };

    private _flags = missionNamespace getVariable ["SG2_EP_WORLD_STATE_FLAGS", createHashMap];
    if (_flagId in _flags) exitWith {
        (_flags get _flagId) getOrDefault ["defaultValue", false]
    };

    false
};

SG2_fnc_stageFlag = {
    params [
        ["_flagId", "", [""]],
        ["_value", false]
    ];
    if (_flagId == "") exitWith {false};

    private _stagedVar = format ["sg2_staged_%1", _flagId];
    missionNamespace setVariable [_stagedVar, _value];

    private _flagIds = missionNamespace getVariable ["sg2_staged_flag_ids", []];
    if !(_flagId in _flagIds) then {
        _flagIds pushBack _flagId;
        missionNamespace setVariable ["sg2_staged_flag_ids", _flagIds];
    };

    true
};

SG2_fnc_commitSeasonDossier = {
    params [["_commitReason", "", [""]]];

    private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
    private _episodeId = _meta getOrDefault ["episodeId", "ep00"];
    private _expectedTrigger = _meta getOrDefault ["commitTrigger", "episode_debrief"];

    if (_commitReason == "") then {
        _commitReason = _expectedTrigger;
    };

    private _allowedReasons = [_expectedTrigger, "recap_selector"];
    if !(_commitReason in _allowedReasons) exitWith {
        diag_log format [
            "[SG2] Blocked premature Season Dossier commit (%1; expected %2 for %3)",
            _commitReason,
            _expectedTrigger,
            _episodeId
        ];
        false
    };

    private _dossier = profileNamespace getVariable ["sg2_dossier_season1", createHashMap];
    if !(_dossier isEqualType createHashMap) then {
        _dossier = createHashMap;
    };

    private _flagIds = missionNamespace getVariable ["sg2_staged_flag_ids", []];
    {
        private _flagId = _x;
        private _val = [_flagId] call SG2_fnc_getFlag;
        _dossier set [_flagId, _val];
    } forEach _flagIds;

    _dossier set [format ["%1_committed", _episodeId], true];
    _dossier set ["last_committed_episode", _episodeId];
    _dossier set ["last_commit_trigger", _commitReason];

    profileNamespace setVariable ["sg2_dossier_season1", _dossier];
    saveProfileNamespace;

    diag_log format [
        "[SG2] Committed %1 staged flag(s) to profileNamespace sg2_dossier_season1 (%2)",
        count _flagIds,
        _commitReason
    ];

    true
};

SG2_fnc_renderRecapQuestion = {
    disableSerialization;
    private _display = findDisplay 5300;
    if (isNull _display) exitWith {false};

    private _recap = missionNamespace getVariable ["SG2_EP_RECAP_SELECTOR", createHashMap];
    private _questions = _recap getOrDefault ["questions", []];
    private _qIndex = uiNamespace getVariable ["sg2_recap_question_index", 0];

    if (_qIndex >= count _questions) exitWith {
        (_display displayCtrl 5301) ctrlSetStructuredText parseText (
            format [
                "<t size='1.1' color='#b6f7c8'>%1</t>",
                _recap getOrDefault ["title", "Recap Selector Ready"]
            ]
        );
        (_display displayCtrl 5302) ctrlSetStructuredText parseText
            "<t color='#d8f5e0'>All archive questions configured. Press Confirm to commit the Season Dossier.</t>";
        for "_i" from 0 to 5 do {
            private _ctrl = _display displayCtrl (5310 + _i);
            _ctrl ctrlShow false;
            _ctrl ctrlEnable false;
        };
        (_display displayCtrl 5320) ctrlEnable true;
        true
    };

    private _question = _questions select _qIndex;
    private _prompt = _question getOrDefault ["prompt", ""];
    private _options = _question getOrDefault ["options", []];
    private _summaryLines = [];

    (_display displayCtrl 5301) ctrlSetStructuredText parseText (
        format [
            "<t size='1.05' color='#9ce8ff'>Question %1 / %2:</t><br/><t color='#e6fff0'>%3</t>",
            _qIndex + 1,
            count _questions,
            _prompt
        ]
    );

    for "_i" from 0 to 5 do {
        private _ctrl = _display displayCtrl (5310 + _i);
        if (_i < count _options) then {
            private _opt = _options select _i;
            private _label = _opt getOrDefault ["label", "Option"];
            _ctrl ctrlSetText format ["[%1] %2", _i + 1, _label];
            _ctrl ctrlShow true;
            _ctrl ctrlEnable true;
            _summaryLines pushBack format [
                "- %1: %2",
                _label,
                _opt getOrDefault ["summary", ""]
            ];
        } else {
            _ctrl ctrlShow false;
            _ctrl ctrlEnable false;
        };
    };

    (_display displayCtrl 5320) ctrlEnable false;
    uiNamespace setVariable ["sg2_recap_active_options", _options];
    (_display displayCtrl 5302) ctrlSetStructuredText parseText (_summaryLines joinString "<br/>");
    true
};

SG2_fnc_onRecapSelectorKeyDown = {
    params ["_displayOrCtrl", "_dikCode", "_shift", "_ctrl", "_alt"];
    disableSerialization;

    if (_dikCode == 1) exitWith {false};

    private _isAdvanceKey = _dikCode in [28, 57, 156];
    private _isNumberKey = _dikCode >= 2 && {_dikCode <= 7};
    if (!_isAdvanceKey && {!_isNumberKey}) exitWith {false};

    if ((diag_tickTime - (uiNamespace getVariable ["sg2_recap_opened_at", -10])) < 0.22) exitWith {true};

    private _display = findDisplay 5300;
    if (isNull _display) exitWith {false};

    if (_isNumberKey) exitWith {
        private _optIdx = _dikCode - 2;
        private _btn = _display displayCtrl (5310 + _optIdx);
        if (!isNull _btn && {ctrlShown _btn} && {ctrlEnabled _btn}) then {
            [_optIdx] call SG2_fnc_selectRecapOption;
        };
        true
    };

    if (_isAdvanceKey) exitWith {
        private _confirmBtn = _display displayCtrl 5320;
        if (!isNull _confirmBtn && {ctrlShown _confirmBtn} && {ctrlEnabled _confirmBtn}) then {
            [] call SG2_fnc_confirmRecapSelector;
        };
        true
    };

    false
};

SG2_fnc_onRecapSelectorLoad = {
    params [["_display", displayNull, [displayNull]]];
    disableSerialization;

    uiNamespace setVariable ["sg2_recap_opened_at", diag_tickTime];
    if (!isNil "SG2_fnc_setDialogueCeasefire") then {
        [true] call SG2_fnc_setDialogueCeasefire;
    };
    if (!isNull _display) then {
        _display displayAddEventHandler ["KeyDown", {_this call SG2_fnc_onRecapSelectorKeyDown}];
    };
    true
};

SG2_fnc_onRecapSelectorUnload = {
    if (!isNil "SG2_fnc_setDialogueCeasefire" && {isNull (findDisplay 5200)}) then {
        [false] call SG2_fnc_setDialogueCeasefire;
    };
    true
};

SG2_fnc_openRecapSelector = {
    disableSerialization;
    private _recap = missionNamespace getVariable ["SG2_EP_RECAP_SELECTOR", createHashMap];
    private _defaults = missionNamespace getVariable ["SG2_EP_RECAP_DEFAULTS", createHashMap];

    {
        [_x, _defaults get _x] call SG2_fnc_stageFlag;
    } forEach (keys _defaults);

    uiNamespace setVariable ["sg2_recap_question_index", 0];
    if (isNull (findDisplay 5300)) then {
        createDialog "SG2_RecapSelector";
    };
    [] call SG2_fnc_renderRecapQuestion;
    true
};

SG2_fnc_selectRecapOption = {
    params [["_optionIndex", 0, [0]]];
    private _options = uiNamespace getVariable ["sg2_recap_active_options", []];
    if (_optionIndex < 0 || {_optionIndex >= count _options}) exitWith {false};

    private _opt = _options select _optionIndex;
    private _setFlags = _opt getOrDefault ["setFlags", createHashMap];
    {
        [_x, _setFlags get _x] call SG2_fnc_stageFlag;
    } forEach (keys _setFlags);

    private _nextIdx = (uiNamespace getVariable ["sg2_recap_question_index", 0]) + 1;
    uiNamespace setVariable ["sg2_recap_question_index", _nextIdx];
    [] call SG2_fnc_renderRecapQuestion;
    true
};

SG2_fnc_confirmRecapSelector = {
    ["recap_selector"] call SG2_fnc_commitSeasonDossier;
    if (!isNull (findDisplay 5300)) then {
        closeDialog 0;
    };
    true
};
