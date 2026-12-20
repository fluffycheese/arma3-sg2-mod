// Stargate SG-2: Non-Blocking Field Banter Runtime (RscTitles IDD 5600)
// Plays voiced or text-only overland/combat comms strips without halting player control.

SG2_fnc_evalBanterConditions = {
    params [["_entry", createHashMap, [createHashMap]]];
    if (count _entry == 0) exitWith {[false, "empty_entry"]};

    private _banterId = _entry getOrDefault ["id", ""];
    private _playOnce = _entry getOrDefault ["playOnce", false];
    if (
        _playOnce &&
        {_banterId != ""} &&
        {_banterId in (missionNamespace getVariable ["sg2_banter_played_ids", []])}
    ) exitWith {[false, "already_played"]};

    private _cooldownSec = _entry getOrDefault ["cooldownSeconds", 0];
    private _onCooldown = false;
    if (_cooldownSec > 0 && {_banterId != ""}) then {
        private _lastMap = missionNamespace getVariable ["sg2_banter_last_played_at", createHashMap];
        private _lastAt = _lastMap getOrDefault [_banterId, -999999];
        _onCooldown = ((diag_tickTime - _lastAt) < _cooldownSec);
    };
    if (_onCooldown) exitWith {[false, "on_cooldown"]};

    private _reqFlags = _entry getOrDefault ["requiresFlags", createHashMap];
    private _reqOk = true;
    if (_reqFlags isEqualType createHashMap && {count _reqFlags > 0}) then {
        {
            private _expected = _reqFlags get _x;
            private _actual = if (!isNil "SG2_fnc_getFlag") then {[_x] call SG2_fnc_getFlag} else {false};
            if !(_actual isEqualTo _expected) exitWith {
                _reqOk = false;
            };
        } forEach (keys _reqFlags);
    };
    if (!_reqOk) exitWith {[false, "requires_flags"]};

    private _forbidden = _entry getOrDefault ["forbiddenFlags", []];
    private _forbOk = true;
    if (_forbidden isEqualType []) then {
        {
            private _actual = if (!isNil "SG2_fnc_getFlag") then {[_x] call SG2_fnc_getFlag} else {false};
            if (_actual isEqualTo true) exitWith {
                _forbOk = false;
            };
        } forEach _forbidden;
    } else {
        if (_forbidden isEqualType createHashMap) then {
            {
                private _badVal = _forbidden get _x;
                private _actual = if (!isNil "SG2_fnc_getFlag") then {[_x] call SG2_fnc_getFlag} else {false};
                if (_actual isEqualTo _badVal) exitWith {
                    _forbOk = false;
                };
            } forEach (keys _forbidden);
        };
    };
    if (!_forbOk) exitWith {[false, "forbidden_flags"]};

    private _reqConscious = _entry getOrDefault ["requiresConscious", []];
    if (_reqConscious isEqualType "") then {
        _reqConscious = if (_reqConscious == "") then {[]} else {[_reqConscious]};
    };
    private _allConscious = true;
    if (_reqConscious isEqualType [] && {count _reqConscious > 0}) then {
        {
            private _unit = missionNamespace getVariable [_x, objNull];
            if (
                isNull _unit ||
                {!alive _unit} ||
                {lifeState _unit == "INCAPACITATED"} ||
                {_unit getVariable ["sg2_incapacitated", false]}
            ) exitWith {
                _allConscious = false;
            };
        } forEach _reqConscious;
    };
    if (!_allConscious) exitWith {[false, "conscious_check_failed"]};

    [true, ""]
};

SG2_fnc_stopFieldBanter = {
    params [["_immediate", false, [true]]];

    private _nextToken = (missionNamespace getVariable ["sg2_field_banter_token", 0]) + 1;
    missionNamespace setVariable ["sg2_field_banter_token", _nextToken];

    private _handle = missionNamespace getVariable ["sg2_field_banter_sound_handle", -1];
    if (!isNil "_handle" && {_handle isEqualType 0} && {_handle >= 0}) then {
        stopSound _handle;
    };
    missionNamespace setVariable ["sg2_field_banter_sound_handle", -1];
    missionNamespace setVariable ["sg2_field_banter_queue", []];
    missionNamespace setVariable ["sg2_field_banter_active", false];
    missionNamespace setVariable ["sg2_field_banter_active_id", ""];

    if (hasInterface) then {
        if (_immediate) then {
            "SG2_FieldBanter" cutText ["", "PLAIN"];
        } else {
            "SG2_FieldBanter" cutFadeOut 0.3;
        };
    };
    uiNamespace setVariable ["sg2_field_banter_display", displayNull];
    true
};

SG2_fnc_playFieldBanter = {
    params [
        ["_banterInput", "", ["", createHashMap]],
        ["_fromQueue", false, [true]],
        ["_fallbackDepth", 0, [0]]
    ];
    if (!hasInterface) exitWith {false};

    // Never talk over Portrait Dialogue, Recap Selector, or Opening Credits.
    if (!isNull (findDisplay 5200) || {!isNull (findDisplay 5300)} || {!isNull (findDisplay 5400)}) exitWith {
        false
    };

    private _entry = createHashMap;
    if (_banterInput isEqualType "") then {
        if (_banterInput == "") exitWith {false};
        private _bank = missionNamespace getVariable ["SG2_EP_FIELD_BANTER", createHashMap];
        if !(_banterInput in _bank) exitWith {
            diag_log format ["[SG2] Unknown Field Banter id: %1", _banterInput];
            false
        };
        _entry = _bank get _banterInput;
    } else {
        _entry = _banterInput;
    };

    if (count _entry == 0) exitWith {false};

    private _banterId = _entry getOrDefault ["id", ""];
    if (_banterId == "" && {_banterInput isEqualType ""}) then {
        _banterId = _banterInput;
        _entry set ["id", _banterId];
    };

    ([_entry] call SG2_fnc_evalBanterConditions) params ["_canPlay", "_reason"];
    if (!_canPlay) exitWith {
        private _fallbackId = _entry getOrDefault ["fallbackBanterId", ""];
        if (_reason == "conscious_check_failed" && {_fallbackId != ""} && {_fallbackDepth < 2}) then {
            [_fallbackId, _fromQueue, _fallbackDepth + 1] call SG2_fnc_playFieldBanter
        } else {
            false
        }
    };

    private _lines = _entry getOrDefault ["lines", []];
    if (count _lines == 0) exitWith {false};

    // Support at most 1 queued follow-up banter while another strip is active.
    if (!_fromQueue && {missionNamespace getVariable ["sg2_field_banter_active", false]}) exitWith {
        private _queue = +(missionNamespace getVariable ["sg2_field_banter_queue", []]);
        if (count _queue >= 1) exitWith {false};
        _queue pushBack _entry;
        missionNamespace setVariable ["sg2_field_banter_queue", _queue];
        true
    };

    if (_banterId != "") then {
        if (_entry getOrDefault ["playOnce", false]) then {
            private _played = +(missionNamespace getVariable ["sg2_banter_played_ids", []]);
            if !(_banterId in _played) then {
                _played pushBack _banterId;
                missionNamespace setVariable ["sg2_banter_played_ids", _played];
            };
        };
        private _lastMap = missionNamespace getVariable ["sg2_banter_last_played_at", createHashMap];
        _lastMap set [_banterId, diag_tickTime];
        missionNamespace setVariable ["sg2_banter_last_played_at", _lastMap];
    };

    private _token = (missionNamespace getVariable ["sg2_field_banter_token", 0]) + 1;
    missionNamespace setVariable ["sg2_field_banter_token", _token];
    missionNamespace setVariable ["sg2_field_banter_active", true];
    missionNamespace setVariable ["sg2_field_banter_active_id", _banterId];

    "SG2_FieldBanter" cutRsc ["SG2_RscFieldBanter", "PLAIN"];

    [_lines, _token] spawn {
        params ["_banterLines", "_runToken"];
        disableSerialization;

        private _waitDeadline = diag_tickTime + 0.5;
        private _display = uiNamespace getVariable ["sg2_field_banter_display", displayNull];
        while {isNull _display && {diag_tickTime < _waitDeadline}} do {
            if ((missionNamespace getVariable ["sg2_field_banter_token", -1]) != _runToken) exitWith {};
            uiSleep 0.03;
            _display = uiNamespace getVariable ["sg2_field_banter_display", displayNull];
        };

        private _aborted = false;
        {
            if (
                (missionNamespace getVariable ["sg2_field_banter_token", -1]) != _runToken ||
                {!(missionNamespace getVariable ["sg2_field_banter_active", false])} ||
                {!isNull (findDisplay 5200)}
            ) exitWith {
                _aborted = true;
            };

            private _line = _x;
            private _lineId = _line getOrDefault ["id", ""];
            private _speaker = _line getOrDefault ["speakerName", _line getOrDefault ["speaker", "SG-2"]];
            private _text = _line getOrDefault ["text", ""];
            private _portraitId = _line getOrDefault ["compositeTexId", _line getOrDefault ["portraitId", ""]];
            private _durationSec = _line getOrDefault ["durationSec", 0];

            if (_durationSec <= 0) then {
                private _wordCount = count (_text splitString " ");
                _durationSec = (2.0 max (0.8 + (_wordCount * 0.34))) min 9.0;
            };

            _display = uiNamespace getVariable ["sg2_field_banter_display", displayNull];
            if (!isNull _display) then {
                private _portraitCtrl = _display displayCtrl 5602;
                if (!isNull _portraitCtrl) then {
                    if (_portraitId != "") then {
                        _portraitCtrl ctrlSetText format ["portraits\%1.jpg", _portraitId];
                    } else {
                        _portraitCtrl ctrlSetText "#(argb,8,8,3)color(0.08,0.16,0.12,1)";
                    };
                };

                private _headerCtrl = _display displayCtrl 5603;
                if (!isNull _headerCtrl) then {
                    _headerCtrl ctrlSetText toUpper _speaker;
                };

                private _bodyCtrl = _display displayCtrl 5604;
                if (!isNull _bodyCtrl) then {
                    _bodyCtrl ctrlSetStructuredText parseText format ["<t color='#e8fff0'>%1</t>", _text];
                };
            };

            private _oldHandle = missionNamespace getVariable ["sg2_field_banter_sound_handle", -1];
            if (!isNil "_oldHandle" && {_oldHandle isEqualType 0} && {_oldHandle >= 0}) then {
                stopSound _oldHandle;
            };
            missionNamespace setVariable ["sg2_field_banter_sound_handle", -1];

            if (_lineId != "") then {
                private _newHandle = playSoundUI [_lineId];
                if (!isNil "_newHandle" && {_newHandle isEqualType 0}) then {
                    missionNamespace setVariable ["sg2_field_banter_sound_handle", _newHandle];
                };
            };

            private _lineEndAt = diag_tickTime + _durationSec + 0.35;
            while {diag_tickTime < _lineEndAt} do {
                if (
                    (missionNamespace getVariable ["sg2_field_banter_token", -1]) != _runToken ||
                    {!(missionNamespace getVariable ["sg2_field_banter_active", false])} ||
                    {!isNull (findDisplay 5200)}
                ) exitWith {
                    _aborted = true;
                };
                uiSleep 0.1;
            };
            if (_aborted) exitWith {};
        } forEach _banterLines;

        if ((missionNamespace getVariable ["sg2_field_banter_token", -1]) != _runToken) exitWith {};

        private _activeHandle = missionNamespace getVariable ["sg2_field_banter_sound_handle", -1];
        if (!isNil "_activeHandle" && {_activeHandle isEqualType 0} && {_activeHandle >= 0}) then {
            stopSound _activeHandle;
        };
        missionNamespace setVariable ["sg2_field_banter_sound_handle", -1];
        missionNamespace setVariable ["sg2_field_banter_active", false];
        missionNamespace setVariable ["sg2_field_banter_active_id", ""];

        if (_aborted) exitWith {
            if (!isNull (findDisplay 5200)) then {
                "SG2_FieldBanter" cutText ["", "PLAIN"];
            } else {
                "SG2_FieldBanter" cutFadeOut 0.3;
            };
            uiNamespace setVariable ["sg2_field_banter_display", displayNull];
        };

        private _queue = +(missionNamespace getVariable ["sg2_field_banter_queue", []]);
        if (count _queue > 0 && {isNull (findDisplay 5200)}) then {
            private _nextEntry = _queue deleteAt 0;
            missionNamespace setVariable ["sg2_field_banter_queue", _queue];
            [_nextEntry, true] call SG2_fnc_playFieldBanter;
        } else {
            "SG2_FieldBanter" cutFadeOut 0.3;
            uiNamespace setVariable ["sg2_field_banter_display", displayNull];
        };
    };

    true
};
