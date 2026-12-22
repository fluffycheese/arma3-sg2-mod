// Stargate SG-2: Score & Music Director Runtime
// Manages looping ambient/debrief cues, Portrait Dialogue ducking, and UI-time fades
// (diag_tickTime + uiSleep + 0 fadeMusic) so transitions stay smooth while IDD 5200
// pauses simulation (enableSimulation = 0).

SG2_fnc_initMusicDirectorSettings = {
    if (isNil "SG2_MUS_enabled") then {SG2_MUS_enabled = true;};
    if (isNil "SG2_MUS_volumeScale") then {SG2_MUS_volumeScale = 1.0;};

    if (!isNil "CBA_fnc_addSetting" && {!(missionNamespace getVariable ["sg2_mus_settings_registered", false])}) then {
        missionNamespace setVariable ["sg2_mus_settings_registered", true];

        [
            "SG2_MUS_enabled",
            "CHECKBOX",
            ["Episode Score Music", "Enable SG-2 ambient and debrief score cues during missions"],
            "Stargate SG-2",
            true,
            1,
            {[] call SG2_fnc_refreshMusicVolume;}
        ] call CBA_fnc_addSetting;

        [
            "SG2_MUS_volumeScale",
            "SLIDER",
            ["Episode Score Volume Scale", "Multiplier applied to SG-2 ambient and debrief music volume"],
            "Stargate SG-2",
            [0.0, 1.5, 1.0, 2],
            1,
            {[] call SG2_fnc_refreshMusicVolume;}
        ] call CBA_fnc_addSetting;
    };

    true
};

SG2_fnc_computeTargetMusicVolume = {
    if !(missionNamespace getVariable ["SG2_MUS_enabled", true]) exitWith {0};
    private _base = if (missionNamespace getVariable ["sg2_music_ducked", false]) then {0.22} else {0.45};
    private _scale = ((missionNamespace getVariable ["SG2_MUS_volumeScale", 1.0]) max 0) min 1.5;
    (_base * _scale) min 1.0
};

SG2_fnc_fadeMusicTo = {
    params [
        ["_targetVol", 0, [0]],
        ["_durationSec", 0.55, [0]]
    ];
    if (!hasInterface) exitWith {false};

    private _clampedTarget = (_targetVol max 0) min 1.0;
    private _token = (missionNamespace getVariable ["sg2_music_fade_token", 0]) + 1;
    missionNamespace setVariable ["sg2_music_fade_token", _token];

    if (_durationSec <= 0) exitWith {
        0 fadeMusic _clampedTarget;
        missionNamespace setVariable ["sg2_music_current_vol", _clampedTarget];
        true
    };

    private _startVol = missionNamespace getVariable ["sg2_music_current_vol", 0];
    [_startVol, _clampedTarget, _durationSec, _token] spawn {
        params ["_from", "_to", "_dur", "_tok"];
        private _t0 = diag_tickTime;
        while {
            (missionNamespace getVariable ["sg2_music_fade_token", -1]) == _tok &&
            {(diag_tickTime - _t0) < _dur}
        } do {
            private _alpha = ((diag_tickTime - _t0) / _dur) min 1.0;
            private _v = _from + ((_to - _from) * _alpha);
            0 fadeMusic _v;
            missionNamespace setVariable ["sg2_music_current_vol", _v];
            uiSleep 0.04;
        };

        if ((missionNamespace getVariable ["sg2_music_fade_token", -1]) == _tok) then {
            0 fadeMusic _to;
            missionNamespace setVariable ["sg2_music_current_vol", _to];
        };
    };

    true
};

SG2_fnc_stopMusicCue = {
    params [["_fadeOutSec", 1.0, [0]]];
    if (!hasInterface) exitWith {false};

    private _switchTok = (missionNamespace getVariable ["sg2_music_switch_token", 0]) + 1;
    missionNamespace setVariable ["sg2_music_switch_token", _switchTok];
    private _fadeTok = (missionNamespace getVariable ["sg2_music_fade_token", 0]) + 1;
    missionNamespace setVariable ["sg2_music_fade_token", _fadeTok];

    missionNamespace setVariable ["sg2_music_loop_enabled", false];
    missionNamespace setVariable ["sg2_music_fading_out", true];

    if (_fadeOutSec <= 0) exitWith {
        0 fadeMusic 0;
        playMusic "";
        missionNamespace setVariable ["sg2_music_active_class", ""];
        missionNamespace setVariable ["sg2_music_fading_out", false];
        missionNamespace setVariable ["sg2_music_current_vol", 0];
        true
    };

    private _startVol = missionNamespace getVariable ["sg2_music_current_vol", 0];
    [_startVol, _fadeOutSec, _switchTok, _fadeTok] spawn {
        params ["_from", "_dur", "_swTok", "_fdTok"];
        private _t0 = diag_tickTime;
        while {
            (missionNamespace getVariable ["sg2_music_switch_token", -1]) == _swTok &&
            {(missionNamespace getVariable ["sg2_music_fade_token", -1]) == _fdTok} &&
            {(diag_tickTime - _t0) < _dur}
        } do {
            private _alpha = ((diag_tickTime - _t0) / _dur) min 1.0;
            private _v = _from * (1.0 - _alpha);
            0 fadeMusic _v;
            missionNamespace setVariable ["sg2_music_current_vol", _v];
            uiSleep 0.04;
        };

        if (
            (missionNamespace getVariable ["sg2_music_switch_token", -1]) == _swTok &&
            {(missionNamespace getVariable ["sg2_music_fade_token", -1]) == _fdTok}
        ) then {
            0 fadeMusic 0;
            playMusic "";
            missionNamespace setVariable ["sg2_music_active_class", ""];
            missionNamespace setVariable ["sg2_music_fading_out", false];
            missionNamespace setVariable ["sg2_music_current_vol", 0];
        };
    };

    true
};

SG2_fnc_refreshMusicVolume = {
    if (!hasInterface) exitWith {false};

    if !(missionNamespace getVariable ["SG2_MUS_enabled", true]) exitWith {
        if ((missionNamespace getVariable ["sg2_music_active_class", ""]) != "") then {
            [0.4] call SG2_fnc_stopMusicCue;
        };
        true
    };

    if (
        (missionNamespace getVariable ["sg2_music_active_class", ""]) != "" &&
        {!(missionNamespace getVariable ["sg2_music_fading_out", false])}
    ) then {
        [[] call SG2_fnc_computeTargetMusicVolume, 0.25] call SG2_fnc_fadeMusicTo;
    };
    true
};

SG2_fnc_setMusicDucked = {
    params [
        ["_ducked", false, [true]],
        ["_durationSec", 0.55, [0]]
    ];
    missionNamespace setVariable ["sg2_music_ducked", _ducked];
    if (!hasInterface) exitWith {false};

    if (
        (missionNamespace getVariable ["sg2_music_active_class", ""]) != "" &&
        {!(missionNamespace getVariable ["sg2_music_fading_out", false])}
    ) then {
        [[] call SG2_fnc_computeTargetMusicVolume, _durationSec] call SG2_fnc_fadeMusicTo;
    };
    true
};

SG2_fnc_playMusicCue = {
    params [
        ["_musicClass", "", [""]],
        ["_loop", true, [true]],
        ["_fadeOutSec", 1.2, [0]],
        ["_fadeInSec", 1.6, [0]]
    ];
    if (!hasInterface) exitWith {false};
    if !(missionNamespace getVariable ["SG2_MUS_enabled", true]) exitWith {false};
    if (_musicClass == "") exitWith {false};
    if !(isClass (configFile >> "CfgMusic" >> _musicClass) || {isClass (missionConfigFile >> "CfgMusic" >> _musicClass)}) exitWith {false};

    if (
        _musicClass == (missionNamespace getVariable ["sg2_music_active_class", ""]) &&
        {!(missionNamespace getVariable ["sg2_music_fading_out", false])}
    ) exitWith {
        missionNamespace setVariable ["sg2_music_loop_enabled", _loop];
        [] call SG2_fnc_refreshMusicVolume;
        true
    };

    private _switchTok = (missionNamespace getVariable ["sg2_music_switch_token", 0]) + 1;
    missionNamespace setVariable ["sg2_music_switch_token", _switchTok];

    [_musicClass, _loop, _fadeOutSec, _fadeInSec, _switchTok] spawn {
        params ["_class", "_shouldLoop", "_outSec", "_inSec", "_swTok"];

        private _activeClass = missionNamespace getVariable ["sg2_music_active_class", ""];
        if (_activeClass != "") then {
            missionNamespace setVariable ["sg2_music_fading_out", true];
            missionNamespace setVariable ["sg2_music_loop_enabled", false];
            private _fdTok = (missionNamespace getVariable ["sg2_music_fade_token", 0]) + 1;
            missionNamespace setVariable ["sg2_music_fade_token", _fdTok];
            private _fromVol = missionNamespace getVariable ["sg2_music_current_vol", 0];

            if (_outSec > 0 && {_fromVol > 0}) then {
                private _t0 = diag_tickTime;
                while {
                    (missionNamespace getVariable ["sg2_music_switch_token", -1]) == _swTok &&
                    {(diag_tickTime - _t0) < _outSec}
                } do {
                    private _alpha = ((diag_tickTime - _t0) / _outSec) min 1.0;
                    private _v = _fromVol * (1.0 - _alpha);
                    0 fadeMusic _v;
                    missionNamespace setVariable ["sg2_music_current_vol", _v];
                    uiSleep 0.04;
                };
            };
        };

        if ((missionNamespace getVariable ["sg2_music_switch_token", -1]) != _swTok) exitWith {};
        if !(missionNamespace getVariable ["SG2_MUS_enabled", true]) exitWith {
            missionNamespace setVariable ["sg2_music_active_class", ""];
            missionNamespace setVariable ["sg2_music_fading_out", false];
            missionNamespace setVariable ["sg2_music_current_vol", 0];
        };

        missionNamespace setVariable ["sg2_music_active_class", _class];
        missionNamespace setVariable ["sg2_music_loop_enabled", _shouldLoop];
        missionNamespace setVariable ["sg2_music_fading_out", false];
        missionNamespace setVariable ["sg2_music_current_vol", 0];

        private _inFdTok = (missionNamespace getVariable ["sg2_music_fade_token", 0]) + 1;
        missionNamespace setVariable ["sg2_music_fade_token", _inFdTok];

        0 fadeMusic 0;
        playMusic _class;

        if (_inSec <= 0) exitWith {
            private _tgt = [] call SG2_fnc_computeTargetMusicVolume;
            0 fadeMusic _tgt;
            missionNamespace setVariable ["sg2_music_current_vol", _tgt];
        };

        private _t1 = diag_tickTime;
        while {
            (missionNamespace getVariable ["sg2_music_switch_token", -1]) == _swTok &&
            {(missionNamespace getVariable ["sg2_music_fade_token", -1]) == _inFdTok} &&
            {(diag_tickTime - _t1) < _inSec}
        } do {
            private _alpha = ((diag_tickTime - _t1) / _inSec) min 1.0;
            private _tgtNow = [] call SG2_fnc_computeTargetMusicVolume;
            private _v = _tgtNow * _alpha;
            0 fadeMusic _v;
            missionNamespace setVariable ["sg2_music_current_vol", _v];
            uiSleep 0.04;
        };

        if (
            (missionNamespace getVariable ["sg2_music_switch_token", -1]) == _swTok &&
            {(missionNamespace getVariable ["sg2_music_fade_token", -1]) == _inFdTok}
        ) then {
            private _tgtEnd = [] call SG2_fnc_computeTargetMusicVolume;
            0 fadeMusic _tgtEnd;
            missionNamespace setVariable ["sg2_music_current_vol", _tgtEnd];
        };
    };

    true
};

SG2_fnc_initMusicDirector = {
    [] call SG2_fnc_initMusicDirectorSettings;

    missionNamespace setVariable ["sg2_music_active_class", ""];
    missionNamespace setVariable ["sg2_music_loop_enabled", false];
    missionNamespace setVariable ["sg2_music_ducked", false];
    missionNamespace setVariable ["sg2_music_current_vol", 0];
    missionNamespace setVariable ["sg2_music_fading_out", false];
    missionNamespace setVariable ["sg2_music_fade_token", 0];
    missionNamespace setVariable ["sg2_music_switch_token", 0];

    if (!hasInterface) exitWith {true};

    private _oldEh = missionNamespace getVariable ["sg2_music_stop_eh", -1];
    if (_oldEh >= 0) then {
        removeMusicEventHandler ["MusicStop", _oldEh];
    };

    playMusic "";
    0 fadeMusic 0;

    private _ehId = addMusicEventHandler ["MusicStop", {
        params [["_stoppedClass", "", [""]]];
        if (
            (missionNamespace getVariable ["sg2_music_loop_enabled", false]) &&
            {!(missionNamespace getVariable ["sg2_music_fading_out", false])} &&
            {missionNamespace getVariable ["SG2_MUS_enabled", true]} &&
            {_stoppedClass != ""} &&
            {_stoppedClass == (missionNamespace getVariable ["sg2_music_active_class", ""])}
        ) then {
            private _vol = [] call SG2_fnc_computeTargetMusicVolume;
            0 fadeMusic _vol;
            missionNamespace setVariable ["sg2_music_current_vol", _vol];
            playMusic _stoppedClass;
        };
    }];
    missionNamespace setVariable ["sg2_music_stop_eh", _ehId];
    true
};
