// Stargate SG-2: Living SGC Hub Ambient Crew & Waypoint-Driven Indoor Patrol Runtime
// Drives face/identity setup, BIS_fnc_ambientAnim station tasks, and Roadway-locked indoor patrols
// inside sga_sgc_base (which provides Roadway + Geometry LODs without a Paths LOD).

SG2_fnc_applySgcUnitIdentity = {
    params [
        ["_unit", objNull, [objNull]],
        ["_face", "", [""]]
    ];
    if (isNull _unit) exitWith {false};

    if (_face != "") then {
        [_unit, _face] remoteExec ["setFace", 0, _unit];
    };

    if !(isPlayer _unit) then {
        _unit allowDamage false;
        _unit setCaptive true;
        _unit setBehaviour "CARELESS";
        _unit disableAI "AUTOTARGET";
        _unit disableAI "TARGET";
        _unit disableAI "FSM";
        _unit disableAI "SUPPRESSION";
    };

    true
};

SG2_fnc_startStationTask = {
    params [
        ["_unit", objNull, [objNull]],
        ["_animSet", "STAND_U1", [""]]
    ];
    if (isNull _unit || {!alive _unit} || {isPlayer _unit}) exitWith {false};

    private _allowedAnims = [
        "STAND",
        "STAND_U1",
        "STAND_U2",
        "WATCH",
        "WATCH1",
        "WATCH2",
        "BRIEFING",
        "SIT_AT_TABLE",
        "SIT",
        "SIT_LOW",
        "SIT_HIGH",
        "PRONE_INJURED"
    ];
    private _resolvedAnim = toUpper _animSet;
    if !(_resolvedAnim in _allowedAnims) then {
        _resolvedAnim = "STAND_U1";
    };

    _unit disableAI "MOVE";
    _unit disableAI "PATH";
    _unit disableAI "FSM";
    _unit setBehaviour "CARELESS";
    doStop _unit;

    // BIS_fnc_ambientAnim applies negative Z attach offsets (-0.5 / -0.9) for SIT sets
    // unless a supported Land_CampingChair_V2_F / Box_NATO_Wps_F snappoint is within 2m.
    if (_resolvedAnim in ["SIT_AT_TABLE", "SIT"]) then {
        private _hasVanillaChair = false;
        {
            private _nearObj = nearestObject [_unit, _x];
            if (!isNull _nearObj && {(_nearObj distance2D _unit) < 2.0}) exitWith {
                _hasVanillaChair = true;
            };
        } forEach ["Land_CampingChair_V2_F", "Land_ChairPlastic_F", "Land_ChairWood_F"];

        if (!_hasVanillaChair) then {
            private _hasOfficeChair = false;
            {
                private _nearObj = nearestObject [_unit, _x];
                if (!isNull _nearObj && {(_nearObj distance2D _unit) < 2.0}) exitWith {
                    _hasOfficeChair = true;
                };
            } forEach ["Land_OfficeChair_01_F", "Land_CampingChair_V2_white_F", "Land_Bench_05_F"];

            if (_hasOfficeChair) then {
                _unit setPosASL ((getPosASL _unit) vectorAdd [0, 0, 0.50]);
            } else {
                _resolvedAnim = "STAND_U1";
            };
        };
    };

    if (_resolvedAnim == "SIT_HIGH") then {
        private _nearCrate = nearestObject [_unit, "Box_NATO_Wps_F"];
        if (isNull _nearCrate || {(_nearCrate distance2D _unit) >= 1.8}) then {
            _resolvedAnim = "SIT_LOW";
        };
    };

    if (!isNil "BIS_fnc_ambientAnim") then {
        [_unit, _resolvedAnim, "ASIS"] call BIS_fnc_ambientAnim;
    };

    if ((_unit getVariable ["BIS_fnc_ambientAnim__animset", ""]) == "") then {
        _unit disableAI "MOVE";
        _unit disableAI "PATH";
        doStop _unit;
    };

    _unit setVariable ["sg2_station_task", _resolvedAnim, true];
    true
};

SG2_fnc_extractPatrolWaypoints = {
    params [["_unit", objNull, [objNull]]];
    if (isNull _unit) exitWith {[]};

    private _grp = group _unit;
    private _rawWps = waypoints _grp;
    private _startASL = getPosASL _unit;
    private _floorZ = _startASL select 2;

    private _nonCycle = [];
    {
        if ((waypointType _x) != "CYCLE") then {
            private _wpAgl = waypointPosition _x;
            private _wpAsl = AGLToASL _wpAgl;
            private _wpZ = _wpAsl select 2;
            private _safeZ = if (abs (_wpZ - _floorZ) <= 0.5) then {_wpZ} else {_floorZ};
            _nonCycle pushBack [_wpAsl select 0, _wpAsl select 1, _safeZ];
        };
    } forEach _rawWps;

    // Eden prepends an implicit WP 0 at the unit spawn position; ignore it when >= 2 placed points exist.
    if (count _nonCycle >= 3) then {
        private _firstPt = _nonCycle select 0;
        if ((_firstPt distance2D _startASL) < 0.6) then {
            _nonCycle deleteAt 0;
        };
    };

    private _deduped = [];
    {
        if (count _deduped == 0 || {((_deduped select ((count _deduped) - 1)) distance2D _x) > 0.2}) then {
            _deduped pushBack _x;
        };
    } forEach _nonCycle;

    _deduped
};

SG2_fnc_runIndoorPatrol = {
    params [["_unit", objNull, [objNull]]];
    if (isNull _unit || {isPlayer _unit} || {!alive _unit}) exitWith {false};

    waitUntil {
        sleep 0.1;
        time > 0
    };
    if (isNull _unit || {!alive _unit}) exitWith {false};

    private _points = [_unit] call SG2_fnc_extractPatrolWaypoints;
    if (count _points < 2) exitWith {
        [_unit, "STAND"] call SG2_fnc_startStationTask;
        false
    };

    _unit disableAI "PATH";
    _unit disableAI "MOVE";
    _unit disableAI "FSM";
    _unit setBehaviour "CARELESS";

    private _initialDir = getDir _unit;
    private _hasPrimary = (primaryWeapon _unit) != "";
    private _walkAnim = if (_hasPrimary) then {"AmovPercMwlkSlowWrflDf"} else {"AmovPercMwlkSnonWnonDf"};
    private _idleAnim = if (_hasPrimary) then {"AmovPercMstpSlowWrflDnon"} else {"AmovPercMstpSnonWnonDnon"};
    private _speed = 1.20;

    private _applyMoveAnim = {
        params ["_u", "_anim"];
        if (toLower (animationState _u) != toLower _anim) then {
            _u switchMove _anim;
            if (isMultiplayer) then {
                [_u, _anim] remoteExec ["switchMove", 0];
            };
        };
    };

    while {alive _unit} do {
        {
            if !(alive _unit) exitWith {};
            private _target = _x;
            private _wpIdx = _forEachIndex;
            private _lastTick = diag_tickTime;
            private _arrived = false;

            while {alive _unit && {!_arrived}} do {
                private _now = diag_tickTime;
                private _dt = ((_now - _lastTick) min 0.12) max 0.01;
                _lastTick = _now;

                private _curr = getPosASL _unit;
                private _dx = (_target select 0) - (_curr select 0);
                private _dy = (_target select 1) - (_curr select 1);
                private _dist2D = sqrt (_dx * _dx + _dy * _dy);
                private _step = _speed * _dt;

                if (_dist2D <= _step || {_dist2D <= 0.08}) then {
                    _unit setPosASL _target;
                    _arrived = true;
                } else {
                    private _targetDir = ((_dx atan2 _dy) + 360) mod 360;
                    private _currDir = getDir _unit;
                    private _diff = ((_targetDir - _currDir + 540) mod 360) - 180;
                    private _newDir = ((_currDir + (_diff * ((_dt * 6.0) min 1))) + 360) mod 360;

                    _unit setDir _newDir;
                    _unit setPosASL [
                        (_curr select 0) + (_dx / _dist2D) * _step,
                        (_curr select 1) + (_dy / _dist2D) * _step,
                        _target select 2
                    ];
                    [_unit, _walkAnim] call _applyMoveAnim;
                    sleep 0.05;
                };
            };

            if !(alive _unit) exitWith {};

            if (_wpIdx == 0) then {
                _unit setDir _initialDir;
            };
            [_unit, _idleAnim] call _applyMoveAnim;

            private _pauseUntil = diag_tickTime + 3 + (random 3);
            while {alive _unit && {diag_tickTime < _pauseUntil}} do {
                sleep 0.25;
            };
        } forEach _points;
    };

    true
};

SG2_fnc_initSgcAmbientCrew = {
    if (!isServer) exitWith {false};

    private _tasks = missionNamespace getVariable ["SG2_SGC_CREW_TASKS", createHashMap];
    private _initialized = 0;

    {
        private _unit = _x;
        private _varName = vehicleVarName _unit;
        if (_varName == "") then {continue};

        private _prefix = _varName select [0, 4];
        if !(_prefix in ["sgc_", "npc_", "sg2_"]) then {continue};
        if (_unit getVariable ["sg2_ambient_initialized", false]) then {continue};
        if (isPlayer _unit) then {continue};

        _unit setVariable ["sg2_ambient_initialized", true, true];

        private _cfg = _tasks getOrDefault [_varName, ["staff", "STAND_U1", "", false]];
        _cfg params [
            ["_role", "staff", [""]],
            ["_taskAnim", "STAND_U1", [""]],
            ["_faceClass", "", [""]],
            ["_isPatrol", false, [false]]
        ];

        [_unit, _faceClass] call SG2_fnc_applySgcUnitIdentity;
        _unit setVariable ["sg2_crew_role", _role, true];

        private _nonCycleWps = (waypoints (group _unit)) select {(waypointType _x) != "CYCLE"};
        if (_isPatrol || {count _nonCycleWps >= 2}) then {
            [_unit] spawn SG2_fnc_runIndoorPatrol;
        } else {
            [_unit, _taskAnim] call SG2_fnc_startStationTask;
        };

        _initialized = _initialized + 1;
    } forEach allUnits;

    missionNamespace setVariable ["sg2_ambient_crew_count", _initialized, true];
    true
};
