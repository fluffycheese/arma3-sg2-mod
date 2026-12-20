// Stargate SG-2: Dynamic Per-Episode 1997 TV Opening Credits Runtime (B-008)
// Plays shared clean textless intro_s01_*.ogv masters inside IDD 5400 with
// Cinzel SVG->DXT5 .paa credit cards faded via ctrlSetFade/ctrlCommit.

SG2_fnc_initOpeningCreditsSettings = {
    if (isNil "SG2_OC_autoPlayMode") then {SG2_OC_autoPlayMode = "always";};

    if (!isNil "CBA_fnc_addSetting" && {!(missionNamespace getVariable ["sg2_oc_settings_registered", false])}) then {
        missionNamespace setVariable ["sg2_oc_settings_registered", true];

        [
            "SG2_OC_autoPlayMode",
            "LIST",
            ["Auto-Play Opening Credits", "Controls whether the Opening Credits sequence plays when starting an Episode"],
            "Stargate SG-2",
            [["always", "first_time", "never"], ["Always Play", "First Time Per Episode", "Skip Automatically"], 0],
            0,
            {}
        ] call CBA_fnc_addSetting;
    };
    true
};

SG2_fnc_resolveOpeningCreditsVideo = {
    params [["_primaryVideo", "", [""]], ["_fallbackVideo", "", [""]]];
    if (_primaryVideo != "" && {fileExists _primaryVideo}) exitWith {_primaryVideo};
    if (_fallbackVideo != "") then {
        private _missionPath = getMissionPath _fallbackVideo;
        if (!isNil "_missionPath" && {_missionPath != ""} && {fileExists _missionPath}) exitWith {_missionPath};
        if (fileExists _fallbackVideo) exitWith {_fallbackVideo};
    };
    ""
};

SG2_fnc_resolveOpeningCreditsCard = {
    params [["_primaryPaa", "", [""]], ["_fallbackPaa", "", [""]]];
    if (_primaryPaa != "" && {fileExists _primaryPaa}) exitWith {_primaryPaa};
    if (_fallbackPaa != "") then {
        private _missionPath = getMissionPath _fallbackPaa;
        if (!isNil "_missionPath" && {_missionPath != ""} && {fileExists _missionPath}) exitWith {_missionPath};
        if (fileExists _fallbackPaa) exitWith {_fallbackPaa};
    };
    ""
};

SG2_fnc_shouldPlayOpeningCredits = {
    if (!hasInterface) exitWith {false};
    if (missionNamespace getVariable ["sg2_opening_credits_played", false]) exitWith {false};

    private _spec = missionNamespace getVariable ["SG2_EP_OPENING_CREDITS", createHashMap];
    if (count _spec == 0) exitWith {false};

    private _mode = missionNamespace getVariable ["SG2_OC_autoPlayMode", "always"];
    if (_mode == "never") exitWith {false};

    if (_mode == "first_time") then {
        private _epId = _spec getOrDefault ["episodeId", ""];
        private _seen = profileNamespace getVariable ["sg2_seen_opening_credits", createHashMap];
        if (_epId != "" && {_seen isEqualType createHashMap} && {_seen getOrDefault [_epId, false]}) exitWith {
            false
        };
        true
    } else {
        true
    };
};

SG2_fnc_positionCreditCard = {
    disableSerialization;
    params [
        ["_ctrl", controlNull, [controlNull]],
        ["_slotKind", "standard", [""]],
        ["_stageX", 0, [0]],
        ["_stageY", 0, [0]],
        ["_stageW", 1, [0]],
        ["_stageH", 1, [0]]
    ];
    if (isNull _ctrl) exitWith {};

    private _pw = pixelW;
    private _ph = pixelH;
    private _w = 0;
    private _h = 0;
    private _x = _stageX;
    private _y = _stageY;

    switch (_slotKind) do {
        case "title": {
            _w = 0.68 * _stageW;
            private _wPx = _w / _pw;
            _h = (_wPx / 4) * _ph;
            _x = _stageX + ((_stageW - _w) / 2);
            _y = _stageY + (0.91 * _stageH) - _h;
        };
        case "bust_margin": {
            _w = 0.29 * _stageW;
            private _wPx = _w / _pw;
            _h = (_wPx / 2) * _ph;
            _x = _stageX + (0.055 * _stageW);
            _y = _stageY + (0.88 * _stageH) - _h;
        };
        default {
            _w = 0.48 * _stageW;
            private _wPx = _w / _pw;
            _h = (_wPx / 4) * _ph;
            _x = _stageX + (0.065 * _stageW);
            _y = _stageY + (0.89 * _stageH) - _h;
        };
    };

    _ctrl ctrlSetPosition [_x, _y, _w, _h];
    _ctrl ctrlCommit 0;
};

SG2_fnc_playOpeningCredits = {
    if (!hasInterface) exitWith {false};

    private _spec = missionNamespace getVariable ["SG2_EP_OPENING_CREDITS", createHashMap];
    if (count _spec == 0) exitWith {false};

    private _videoPath = [
        _spec getOrDefault ["videoPath", ""],
        _spec getOrDefault ["fallbackVideoPath", ""]
    ] call SG2_fnc_resolveOpeningCreditsVideo;

    if (_videoPath == "") exitWith {
        missionNamespace setVariable ["sg2_opening_credits_active", false];
        false
    };

    missionNamespace setVariable ["sg2_opening_credits_active", true];
    missionNamespace setVariable ["sg2_opening_credits_played", true];

    cutText ["", "BLACK FADED", 999];
    0 fadeSound 0;
    0 fadeMusic 0;

    [_spec, _videoPath] spawn {
        disableSerialization;
        params ["_spec", "_videoPath"];

        private _waitLimit = diag_tickTime + 15.0;
        waitUntil {
            uiSleep 0.05;
            (!isNull (findDisplay 46) && {!isNull player}) || {diag_tickTime > _waitLimit}
        };

        if (isNull (findDisplay 46)) exitWith {
            missionNamespace setVariable ["sg2_opening_credits_active", false];
            0.5 fadeSound 1;
            0.5 fadeMusic 1;
            cutText ["", "BLACK IN", 0.5];
        };

        uiNamespace setVariable ["sg2_oc_skip_requested", false];
        uiNamespace setVariable ["sg2_oc_video_stopped", false];
        uiNamespace setVariable ["sg2_oc_hint_until", diag_tickTime + 4.5];

        createDialog "SG2_OpeningCreditsDialog";
        private _disp = findDisplay 5400;
        if (isNull _disp) exitWith {
            missionNamespace setVariable ["sg2_opening_credits_active", false];
            0.5 fadeSound 1;
            0.5 fadeMusic 1;
            cutText ["", "BLACK IN", 0.5];
        };

        // Compute exact 16:9 stage fitted inside safeZone
        private _swPx = safeZoneW / pixelW;
        private _shPx = safeZoneH / pixelH;
        private _aspect = 16 / 9;
        private _stageW = safeZoneW;
        private _stageH = safeZoneH;
        private _stageX = safeZoneX;
        private _stageY = safeZoneY;
        if ((_swPx / _shPx) >= _aspect) then {
            _stageH = safeZoneH;
            _stageW = (_shPx * _aspect) * pixelW;
            _stageX = safeZoneX + ((safeZoneW - _stageW) / 2);
        } else {
            _stageW = safeZoneW;
            _stageH = (_swPx / _aspect) * pixelH;
            _stageY = safeZoneY + ((safeZoneH - _stageH) / 2);
        };

        // Create RscVideo inside background VideoGroup (IDC 5410) so credit cards stay on top
        private _videoGrp = _disp displayCtrl 5410;
        private _vid = controlNull;
        if (!isNull _videoGrp) then {
            _vid = _disp ctrlCreate ["RscVideo", 5402, _videoGrp];
            _vid ctrlSetPosition [_stageX - safeZoneX, _stageY - safeZoneY, _stageW, _stageH];
            _vid ctrlSetTextColor [1, 1, 1, 1];
            _vid ctrlCommit 0;
            _vid ctrlEnable false;
            _vid ctrlAddEventHandler ["VideoStopped", {
                uiNamespace setVariable ["sg2_oc_video_stopped", true];
            }];
            _vid ctrlSetText _videoPath;
        };

        // Key & mouse handlers for Space/Esc instant skip + auto-hiding hint
        _disp displayAddEventHandler ["KeyDown", {
            params ["", "_key"];
            if (_key == 57 || {_key == 1}) exitWith {
                uiNamespace setVariable ["sg2_oc_skip_requested", true];
                true
            };
            uiNamespace setVariable ["sg2_oc_hint_until", diag_tickTime + 3.5];
            false
        }];
        _disp displayAddEventHandler ["MouseMoving", {
            uiNamespace setVariable ["sg2_oc_hint_until", diag_tickTime + 3.5];
        }];

        private _cardCtrl = _disp displayCtrl 5403;
        private _titleCtrl = _disp displayCtrl 5404;
        private _hintCtrl = _disp displayCtrl 5405;
        private _curtainCtrl = _disp displayCtrl 5406;

        _cardCtrl ctrlSetFade 1;
        _cardCtrl ctrlCommit 0;
        _titleCtrl ctrlSetFade 1;
        _titleCtrl ctrlCommit 0;
        _curtainCtrl ctrlSetFade 1;
        _curtainCtrl ctrlCommit 0;
        _hintCtrl ctrlSetFade 0;
        _hintCtrl ctrlCommit 0.35;

        private _hintVisible = true;
        private _cues = _spec getOrDefault ["cues", []];
        private _durationSec = _spec getOrDefault ["durationSec", 60.024];

        private _activeStdIdx = -1;
        private _stdFadingOut = false;
        private _activeTitleIdx = -1;
        private _titleFadingOut = false;

        private _startTime = diag_tickTime;
        while {
            !isNull (findDisplay 5400) &&
            {!(uiNamespace getVariable ["sg2_oc_skip_requested", false])} &&
            {!(uiNamespace getVariable ["sg2_oc_video_stopped", false])}
        } do {
            private _t = diag_tickTime - _startTime;
            if (_t >= (_durationSec + 0.4)) exitWith {};

            // Auto-hide skip hint after timeout
            private _wantHint = diag_tickTime < (uiNamespace getVariable ["sg2_oc_hint_until", 0]);
            if (_wantHint && {!_hintVisible}) then {
                _hintVisible = true;
                _hintCtrl ctrlSetFade 0;
                _hintCtrl ctrlCommit 0.25;
            };
            if (!_wantHint && {_hintVisible}) then {
                _hintVisible = false;
                _hintCtrl ctrlSetFade 1;
                _hintCtrl ctrlCommit 0.45;
            };

            // Determine active standard/bust_margin cue and active title cue
            private _nextStdIdx = -1;
            private _nextTitleIdx = -1;
            {
                _x params ["_cStart", "_cEnd", "_cFadeIn", "_cFadeOut", "_cSlot"];
                if (_t >= _cStart && {_t < _cEnd}) then {
                    if (_cSlot == "title") then {
                        _nextTitleIdx = _forEachIndex;
                    } else {
                        _nextStdIdx = _forEachIndex;
                    };
                };
            } forEach _cues;

            // Update standard / bust_margin card (IDC 5403)
            if (_nextStdIdx != _activeStdIdx) then {
                _activeStdIdx = _nextStdIdx;
                _stdFadingOut = false;
                if (_nextStdIdx >= 0) then {
                    (_cues select _nextStdIdx) params ["_cStart", "_cEnd", "_cFadeIn", "_cFadeOut", "_cSlot", "_cPrimary", "_cFallback"];
                    private _paa = [_cPrimary, _cFallback] call SG2_fnc_resolveOpeningCreditsCard;
                    if (_paa != "") then {
                        _cardCtrl ctrlSetFade 1;
                        _cardCtrl ctrlCommit 0;
                        [_cardCtrl, _cSlot, _stageX, _stageY, _stageW, _stageH] call SG2_fnc_positionCreditCard;
                        _cardCtrl ctrlSetText _paa;
                        _cardCtrl ctrlSetFade 0;
                        _cardCtrl ctrlCommit _cFadeIn;
                    } else {
                        _cardCtrl ctrlSetFade 1;
                        _cardCtrl ctrlCommit 0;
                    };
                } else {
                    _cardCtrl ctrlSetFade 1;
                    _cardCtrl ctrlCommit 0.25;
                };
            } else {
                if (_activeStdIdx >= 0 && {!_stdFadingOut}) then {
                    (_cues select _activeStdIdx) params ["_cStart", "_cEnd", "_cFadeIn", "_cFadeOut"];
                    if (_t >= (_cEnd - _cFadeOut)) then {
                        _stdFadingOut = true;
                        _cardCtrl ctrlSetFade 1;
                        _cardCtrl ctrlCommit _cFadeOut;
                    };
                };
            };

            // Update Gate Room Title Slam card (IDC 5404)
            if (_nextTitleIdx != _activeTitleIdx) then {
                _activeTitleIdx = _nextTitleIdx;
                _titleFadingOut = false;
                if (_nextTitleIdx >= 0) then {
                    (_cues select _nextTitleIdx) params ["_cStart", "_cEnd", "_cFadeIn", "_cFadeOut", "_cSlot", "_cPrimary", "_cFallback"];
                    private _paa = [_cPrimary, _cFallback] call SG2_fnc_resolveOpeningCreditsCard;
                    if (_paa != "") then {
                        _titleCtrl ctrlSetFade 1;
                        _titleCtrl ctrlCommit 0;
                        [_titleCtrl, _cSlot, _stageX, _stageY, _stageW, _stageH] call SG2_fnc_positionCreditCard;
                        _titleCtrl ctrlSetText _paa;
                        _titleCtrl ctrlSetFade 0;
                        _titleCtrl ctrlCommit _cFadeIn;
                    } else {
                        _titleCtrl ctrlSetFade 1;
                        _titleCtrl ctrlCommit 0;
                    };
                } else {
                    _titleCtrl ctrlSetFade 1;
                    _titleCtrl ctrlCommit 0.35;
                };
            } else {
                if (_activeTitleIdx >= 0 && {!_titleFadingOut}) then {
                    (_cues select _activeTitleIdx) params ["_cStart", "_cEnd", "_cFadeIn", "_cFadeOut"];
                    if (_t >= (_cEnd - _cFadeOut)) then {
                        _titleFadingOut = true;
                        _titleCtrl ctrlSetFade 1;
                        _titleCtrl ctrlCommit _cFadeOut;
                    };
                };
            };

            uiSleep 0.03;
        };

        // Smooth fade-out curtain when skipped
        if (!isNull (findDisplay 5400) && {uiNamespace getVariable ["sg2_oc_skip_requested", false]}) then {
            _curtainCtrl ctrlSetFade 0;
            _curtainCtrl ctrlCommit 0.35;
            uiSleep 0.38;
        };

        if (!isNull _vid) then {
            _vid ctrlSetText "";
        };

        // Persist "seen" status for First Time Per Episode mode
        private _epId = _spec getOrDefault ["episodeId", ""];
        if (_epId != "") then {
            private _seen = profileNamespace getVariable ["sg2_seen_opening_credits", createHashMap];
            if !(_seen isEqualType createHashMap) then {
                _seen = createHashMap;
            };
            _seen set [_epId, true];
            profileNamespace setVariable ["sg2_seen_opening_credits", _seen];
            saveProfileNamespace;
        };

        if (!isNull (findDisplay 5400)) then {
            closeDialog 0;
        };

        0.6 fadeSound 1;
        0.6 fadeMusic 1;
        missionNamespace setVariable ["sg2_opening_credits_active", false];
        cutText ["", "BLACK IN", 0.7];
    };

    true
};

SG2_fnc_initOpeningCredits = {
    [] call SG2_fnc_initOpeningCreditsSettings;
    if ([] call SG2_fnc_shouldPlayOpeningCredits) then {
        [] call SG2_fnc_playOpeningCredits;
    } else {
        missionNamespace setVariable ["sg2_opening_credits_active", false];
    };
    true
};
