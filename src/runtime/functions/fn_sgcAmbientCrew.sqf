// Stargate SG-2: Living SGC Hub Ambient Crew, Player Movement, Native Patrol & Ambience Runtime
// Drives face/uniform identity setup, BIS_fnc_ambientAnim station tasks, native Waypoint indoor
// patrols, TeamSwitch-safe player movement recovery, and SGC ambient soundscape (SGCA1).

SG2_fnc_applySgcUnitIdentity = {
    params [
        ["_unit", objNull, [objNull]],
        ["_face", "", [""]],
        ["_expectedUniform", "", [""]],
        ["_expectedGoggles", "", [""]],
        ["_displayName", "", [""]],
        ["_firstName", "", [""]],
        ["_lastName", "", [""]],
        ["_rank", "", [""]]
    ];
    if (isNull _unit) exitWith {false};

    if (_expectedUniform != "" && {(uniform _unit) == ""}) then {
        _unit forceAddUniform _expectedUniform;
    };

    if (_expectedGoggles != "" && {toLower (goggles _unit) != toLower _expectedGoggles}) then {
        _unit addGoggles _expectedGoggles;
    };

    if (_face != "") then {
        [_unit, _face] remoteExec ["setFace", 0, _unit];
    };

    if (_displayName != "" && {_firstName != ""} && {_lastName != ""}) then {
        [_unit, [_displayName, _firstName, _lastName]] remoteExec ["setName", 0, _unit];
        _unit setVariable ["sg2_display_name", _displayName, true];
    };

    if (_rank != "") then {
        _unit setRank _rank;
    };

    if !(isPlayer _unit || {_unit in playableUnits} || {_unit in switchableUnits}) then {
        _unit allowDamage false;
        _unit setCaptive true;
        _unit setBehaviour "SAFE";
        (group _unit) setBehaviour "SAFE";
        (group _unit) setCombatMode "BLUE";
        _unit disableAI "AUTOCOMBAT";
        _unit disableAI "AUTOTARGET";
        _unit disableAI "TARGET";
        _unit disableAI "FSM";
        _unit disableAI "SUPPRESSION";
    };

    true
};

SG2_fnc_restorePlayerUnitMovement = {
    params [["_u", objNull, [objNull]]];
    if (isNull _u) exitWith {false};

    if ((_u getVariable ["BIS_fnc_ambientAnim__animset", ""]) != "") then {
        if (!isNil "BIS_fnc_ambientAnim__terminate") then {
            _u call BIS_fnc_ambientAnim__terminate;
        };
        _u switchMove "";
    };

    _u enableAI "ALL";
    _u forceWalk false;
    _u setAnimSpeedCoef 1;
    _u enableStamina false;
    _u enableFatigue false;
    _u allowDamage false;
    _u setDamage 0;
    _u setHitPointDamage ["hitLegs", 0];

    true
};

SG2_fnc_initPlayerMovement = {
    if (!hasInterface) exitWith {false};

    if (!isNull player) then {
        [player] call SG2_fnc_restorePlayerUnitMovement;
    } else {
        [] spawn {
            waitUntil {
                sleep 0.05;
                !isNull player
            };
            [player] call SG2_fnc_restorePlayerUnitMovement;
        };
    };

    {
        private _unit = missionNamespace getVariable [_x, objNull];
        if (!isNull _unit && {local _unit}) then {
            [_unit] call SG2_fnc_restorePlayerUnitMovement;
        };
    } forEach ["sg2_mercer", "sg2_sterling", "sg2_hale", "sg2_boone"];

    if !(missionNamespace getVariable ["sg2_team_switch_eh_added", false]) then {
        missionNamespace setVariable ["sg2_team_switch_eh_added", true];
        addMissionEventHandler ["TeamSwitch", {
            params ["_previousUnit", "_newUnit"];
            if (!isNull _newUnit) then {
                [_newUnit] call SG2_fnc_restorePlayerUnitMovement;
            };
        }];
    };

    true
};

SG2_fnc_startStationTask = {
    params [
        ["_unit", objNull, [objNull]],
        ["_animSet", "STAND_U1", [""]]
    ];
    if (isNull _unit || {!alive _unit} || {isPlayer _unit} || {_unit in playableUnits} || {_unit in switchableUnits}) exitWith {false};

    private _allowedAnims = [
        "STAND",
        "STAND_IA",
        "STAND_U1",
        "STAND_U2",
        "STAND_U3",
        "GUARD",
        "LISTEN_BRIEFING",
        "BRIEFING",
        "SIT_AT_TABLE",
        "SIT",
        "SIT_LOW",
        "SIT_HIGH",
        "PRONE_INJURED"
    ];
    private _resolvedAnim = toUpper _animSet;
    if (_resolvedAnim in ["WATCH", "WATCH1", "WATCH2"]) then {
        _resolvedAnim = if (primaryWeapon _unit != "") then {"STAND_IA"} else {"GUARD"};
    } else {
        if !(_resolvedAnim in _allowedAnims) then {
            _resolvedAnim = "STAND_U1";
        };
    };
    if (_resolvedAnim == "STAND" && {primaryWeapon _unit != ""}) then {
        _resolvedAnim = "STAND_IA";
    };

    _unit disableAI "MOVE";
    _unit disableAI "PATH";
    _unit disableAI "FSM";
    _unit setBehaviour "SAFE";
    doStop _unit;

    // Only run SIT_AT_TABLE / SIT when directly at a supported chair (< 1.2m);
    // otherwise fall back cleanly to STAND_U1 at exact floor Z without altering elevation.
    if (_resolvedAnim in ["SIT_AT_TABLE", "SIT"]) then {
        private _hasVanillaChair = false;
        {
            private _nearObj = nearestObject [_unit, _x];
            if (!isNull _nearObj && {(_nearObj distance2D _unit) < 1.2}) exitWith {
                _hasVanillaChair = true;
            };
        } forEach ["Land_CampingChair_V2_F", "Land_ChairPlastic_F", "Land_ChairWood_F"];

        if (!_hasVanillaChair) then {
            _resolvedAnim = "STAND_U1";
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

SG2_fnc_runIndoorPatrol = {
    params [["_unit", objNull, [objNull]]];
    if (isNull _unit || {isPlayer _unit} || {_unit in playableUnits} || {_unit in switchableUnits} || {!alive _unit}) exitWith {false};

    waitUntil {
        sleep 0.2;
        time > 0
    };
    if (isNull _unit || {!alive _unit}) exitWith {false};

    private _grp = group _unit;
    private _allWps = waypoints _grp;
    private _nonCycleWps = _allWps select {(waypointType _x) != "CYCLE"};
    if (count _nonCycleWps < 2) exitWith {
        [_unit, (if (primaryWeapon _unit != "") then {"STAND_IA"} else {"STAND_U1"})] call SG2_fnc_startStationTask;
        false
    };

    // Enable native Arma 3 walking locomotion and disable combat distractions
    _unit enableAI "MOVE";
    _unit enableAI "PATH";
    _unit enableAI "ANIM";
    _unit enableAI "FSM";
    _unit disableAI "AUTOCOMBAT";
    _unit disableAI "TARGET";
    _unit disableAI "AUTOTARGET";
    _unit disableAI "SUPPRESSION";

    _unit forceWalk true;
    _unit setUnitPos "UP";
    _unit setBehaviour "SAFE";
    _unit setSpeedMode "LIMITED";

    _grp setBehaviour "SAFE";
    _grp setSpeedMode "LIMITED";
    _grp setCombatMode "BLUE";
    _grp setFormation "COLUMN";

    {
        if ((waypointType _x) != "CYCLE") then {
            _x setWaypointSpeed "LIMITED";
            _x setWaypointBehaviour "SAFE";
            _x setWaypointCombatMode "BLUE";
        };
    } forEach _allWps;

    private _floorAslZ = (getPosASL _unit) select 2;
    private _lastPosASL = getPosASL _unit;
    private _stuckSeconds = 0;

    // Lightweight non-invasive supervisor: rescues floor drops or genuine mid-corridor stalls only
    while {alive _unit} do {
        sleep 2.0;
        if !(alive _unit) exitWith {};

        private _currASL = getPosASL _unit;
        private _wpIdx = currentWaypoint _grp;
        private _wpRef = [_grp, _wpIdx];
        private _wpPosASL = AGLToASL (waypointPosition _wpRef);
        private _distToWp = _currASL distance2D _wpPosASL;

        if ((_currASL select 2) < (_floorAslZ - 1.5)) then {
            private _dx = (_wpPosASL select 0) - (_currASL select 0);
            private _dy = (_wpPosASL select 1) - (_currASL select 1);
            private _dist2D = sqrt (_dx * _dx + _dy * _dy);
            if (_dist2D > 0.25) then {
                private _step = _dist2D min 1.0;
                _unit setPosASL [
                    (_currASL select 0) + (_dx / _dist2D) * _step,
                    (_currASL select 1) + (_dy / _dist2D) * _step,
                    _floorAslZ
                ];
            } else {
                _unit setPosASL [_currASL select 0, _currASL select 1, _floorAslZ];
            };
            _lastPosASL = getPosASL _unit;
            _stuckSeconds = 0;
            continue;
        };

        private _moved2D = _currASL distance2D _lastPosASL;
        if (_moved2D < 0.15 && {_distToWp > 2.5}) then {
            _stuckSeconds = _stuckSeconds + 2.0;
        } else {
            _stuckSeconds = 0;
            _lastPosASL = _currASL;
        };

        if (_stuckSeconds > 16) then {
            private _wpsNow = waypoints _grp;
            private _nextIdx = _wpIdx + 1;
            if (_nextIdx >= count _wpsNow || {(waypointType [_grp, _nextIdx]) == "CYCLE"}) then {
                _nextIdx = if (count _wpsNow > 2) then {1} else {0};
            };
            _grp setCurrentWaypoint [_grp, _nextIdx];

            private _nextWpASL = AGLToASL (waypointPosition [_grp, _nextIdx]);
            private _ndx = (_nextWpASL select 0) - (_currASL select 0);
            private _ndy = (_nextWpASL select 1) - (_currASL select 1);
            private _ndist = sqrt (_ndx * _ndx + _ndy * _ndy);
            if (_ndist > 0.25) then {
                private _nstep = _ndist min 0.75;
                _unit setPosASL [
                    (_currASL select 0) + (_ndx / _ndist) * _nstep,
                    (_currASL select 1) + (_ndy / _ndist) * _nstep,
                    _floorAslZ
                ];
            };

            _stuckSeconds = 0;
            _lastPosASL = getPosASL _unit;
        };
    };

    true
};

SG2_fnc_startSgcAmbience = {
    if (!hasInterface) exitWith {false};
    if !(missionNamespace getVariable ["SG2_SGC_AMBIENCE_ENABLED", true]) exitWith {false};
    if (missionNamespace getVariable ["sg2_sgc_ambience_started", false]) exitWith {false};
    if !(isClass (configFile >> "CfgSounds" >> "SGCA1")) exitWith {false};

    missionNamespace setVariable ["sg2_sgc_ambience_started", true];

    waitUntil {
        sleep 0.1;
        !isNull player && {time > 0}
    };
    if !(missionNamespace getVariable ["SG2_SGC_AMBIENCE_ENABLED", true]) exitWith {
        missionNamespace setVariable ["sg2_sgc_ambience_started", false];
        false
    };

    private _sgcBase = nearestObject [player, "sga_sgc_base"];
    if (isNull _sgcBase) then {
        private _nearBases = nearestObjects [player, ["sga_sgc_base"], 120];
        if (count _nearBases > 0) then {
            _sgcBase = _nearBases select 0;
        };
    };

    private _speakerAsl = if (!isNull _sgcBase) then {
        _sgcBase modelToWorldWorld [-12, 1.5, 9]
    } else {
        getPosASL player
    };

    private _speaker = "Land_HelipadEmpty_F" createVehicleLocal [0, 0, 0];
    if (isNull _speaker) exitWith {
        missionNamespace setVariable ["sg2_sgc_ambience_started", false];
        false
    };
    _speaker setPosASL _speakerAsl;

    while {(missionNamespace getVariable ["SG2_SGC_AMBIENCE_ENABLED", true]) && {!isNull _speaker}} do {
        if ((player distance _speaker) < 110) then {
            _speaker say3D ["SGCA1", 125, 1];
            private _waitUntilTime = diag_tickTime + 760;
            while {
                (missionNamespace getVariable ["SG2_SGC_AMBIENCE_ENABLED", true]) &&
                {!isNull _speaker} &&
                {diag_tickTime < _waitUntilTime} &&
                {(player distance _speaker) < 125}
            } do {
                sleep 2.0;
            };
            if ((player distance _speaker) >= 125 && {!isNull _speaker}) then {
                deleteVehicle _speaker;
                _speaker = "Land_HelipadEmpty_F" createVehicleLocal [0, 0, 0];
                if (!isNull _speaker) then {
                    _speaker setPosASL _speakerAsl;
                };
            };
        } else {
            sleep 2.0;
        };
    };

    if (!isNull _speaker) then {
        deleteVehicle _speaker;
    };
    missionNamespace setVariable ["sg2_sgc_ambience_started", false];
    true
};

SG2_fnc_initStoryCrewNameplates = {
    if (!hasInterface) exitWith {false};
    if !(missionNamespace getVariable ["SG2_NAMEPLATES_ENABLED", true]) exitWith {false};
    if (missionNamespace getVariable ["sg2_nameplates_eh_added", false]) exitWith {false};

    missionNamespace setVariable ["sg2_nameplates_eh_added", true];
    addMissionEventHandler ["Draw3D", {
        if (!hasInterface || {isNull player}) exitWith {};
        if !(missionNamespace getVariable ["SG2_NAMEPLATES_ENABLED", true]) exitWith {};

        private _playerEye = eyePos player;
        private _camDir = getCameraViewDirection player;

        {
            private _u = missionNamespace getVariable [_x, objNull];
            if (isNull _u || {!alive _u} || {_u == player}) then {continue};

            private _dist = player distance _u;
            if (_dist > 10) then {continue};

            private _isCursor = (cursorObject == _u);
            if (!_isCursor) then {
                if (_dist >= 7) then {continue};
                private _unitEye = eyePos _u;
                private _dirToUnit = vectorNormalized (_unitEye vectorDiff _playerEye);
                if ((_camDir vectorDotProduct _dirToUnit) <= 0.93) then {continue};
                if (([_u, "VIEW", player] checkVisibility [_playerEye, _unitEye]) <= 0.25) then {continue};
            };

            private _dName = _u getVariable ["sg2_display_name", name _u];
            private _role = _u getVariable ["sg2_crew_role", ""];
            private _label = if (_role != "") then {format ["%1 - %2", _dName, _role]} else {_dName};
            private _alpha = if (_isCursor) then {0.95} else {0.82 * (1 - ((_dist - 2) max 0) / 8)};
            private _pos = (_u modelToWorldVisual (_u selectionPosition "head")) vectorAdd [0, 0, 0.34];

            drawIcon3D ["", [0.88, 0.95, 1, _alpha], _pos, 0, 0, 0, _label, 2, 0.032, "PuristaMedium"];
        } forEach ["sg2_mercer", "npc_hammond", "npc_fraiser", "sg2_sterling", "sg2_hale", "sg2_boone"];
    }];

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

        _unit setVariable ["sg2_ambient_initialized", true, true];

        private _cfg = _tasks getOrDefault [_varName, ["staff", "STAND_U1", "", false, "", "", "", "", "", ""]];
        _cfg params [
            ["_role", "staff", [""]],
            ["_taskAnim", "STAND_U1", [""]],
            ["_faceClass", "", [""]],
            ["_isPatrol", false, [false]],
            ["_expectedUniform", "", [""]],
            ["_expectedGoggles", "", [""]],
            ["_displayName", "", [""]],
            ["_firstName", "", [""]],
            ["_lastName", "", [""]],
            ["_rank", "", [""]]
        ];

        [_unit, _faceClass, _expectedUniform, _expectedGoggles, _displayName, _firstName, _lastName, _rank] call SG2_fnc_applySgcUnitIdentity;
        _unit setVariable ["sg2_crew_role", _role, true];

        if (isPlayer _unit || {_unit in playableUnits} || {_unit in switchableUnits}) then {
            _unit allowDamage false;
            _unit setDamage 0;
            [_unit, _faceClass, _expectedUniform, _expectedGoggles, _displayName, _firstName, _lastName, _rank] spawn {
                params ["_u", "_f", "_uni", "_gog", "_dName", "_fName", "_lName", "_rnk"];
                waitUntil {
                    sleep 0.1;
                    time > 0.1
                };
                if (!isNull _u) then {
                    [_u, _f, _uni, _gog, _dName, _fName, _lName, _rnk] call SG2_fnc_applySgcUnitIdentity;
                };
            };
            _initialized = _initialized + 1;
            continue;
        };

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
