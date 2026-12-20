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
        _unit setDamage 0;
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

SG2_fnc_isUnitInsideSgcHub = {
    params [["_u", objNull, [objNull]]];
    if (isNull _u) exitWith {false};

    private _sgcBase = [_u, 180, true] call SG2_fnc_findSgcBase;
    if (!isNull _sgcBase) exitWith {
        (_u distance _sgcBase) <= 95
    };

    private _entities = missionNamespace getVariable ["SG2_EP_SPATIAL_ENTITIES", createHashMap];
    private _zones = _entities getOrDefault ["zones", []];
    ("zone_sgc_briefing" in _zones) && {!(missionNamespace getVariable ["sg2_gate_transit_fired", false])}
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

    if (!isPlayer _u && {_u getVariable ["sg2_stationed_in_sgc", false]}) exitWith {
        _u allowDamage false;
        _u setDamage 0;
        _u setHitPointDamage ["hitLegs", 0];
        _u disableAI "MOVE";
        _u disableAI "PATH";
        _u disableAI "AUTOCOMBAT";
        _u disableAI "TARGET";
        _u disableAI "AUTOTARGET";
        _u setBehaviour "SAFE";
        (group _u) setBehaviour "SAFE";
        (group _u) setCombatMode "BLUE";
        _u setUnitPos "UP";
        doStop _u;
        if (primaryWeapon _u != "") then {
            _u action ["WeaponOnBack", _u];
        };
        true
    };

    _u enableAI "ALL";
    _u setAnimSpeedCoef 1;
    _u enableStamina false;
    _u enableFatigue false;
    _u allowDamage false;
    _u setDamage 0;
    _u setHitPointDamage ["hitLegs", 0];

    private _insideSgc = [_u] call SG2_fnc_isUnitInsideSgcHub;
    if (isPlayer _u || {_u == player}) then {
        missionNamespace setVariable ["sg2_in_sgc_walk_mode", _insideSgc];
        if (_insideSgc && {!(missionNamespace getVariable ["sg2_lshift_jog_held", false])}) then {
            _u forceWalk true;
        } else {
            _u forceWalk false;
        };
    } else {
        _u forceWalk false;
    };

    true
};

SG2_fnc_initSgcWalkModeHandler = {
    if (!hasInterface) exitWith {false};
    if (missionNamespace getVariable ["sg2_walk_key_eh_added", false]) exitWith {false};
    missionNamespace setVariable ["sg2_walk_key_eh_added", true];

    waitUntil {
        sleep 0.05;
        !isNull (findDisplay 46) && {!isNull player}
    };

    private _disp = findDisplay 46;
    if (isNull _disp) exitWith {
        missionNamespace setVariable ["sg2_walk_key_eh_added", false];
        false
    };

    _disp displayAddEventHandler ["KeyDown", {
        params ["_displayOrCtrl", "_dikCode", "_shift", "_ctrl", "_alt"];
        if (
            _dikCode == 42 &&
            {missionNamespace getVariable ["sg2_in_sgc_walk_mode", false]} &&
            {!isNull player}
        ) then {
            missionNamespace setVariable ["sg2_lshift_jog_held", true];
            player forceWalk false;
        };
        false
    }];

    _disp displayAddEventHandler ["KeyUp", {
        params ["_displayOrCtrl", "_dikCode", "_shift", "_ctrl", "_alt"];
        if (
            _dikCode == 42 &&
            {missionNamespace getVariable ["sg2_in_sgc_walk_mode", false]} &&
            {!isNull player}
        ) then {
            missionNamespace setVariable ["sg2_lshift_jog_held", false];
            player forceWalk true;
        };
        false
    }];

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
                _newUnit setVariable ["sg2_stationed_in_sgc", false, true];
                [_newUnit] call SG2_fnc_restorePlayerUnitMovement;
            };
        }];
    };

    [] spawn SG2_fnc_initSgcWalkModeHandler;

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

SG2_fnc_hasFloorSupport = {
    params [
        ["_posASL", [], [[]]],
        ["_ignoreObj", objNull, [objNull]]
    ];
    if (count _posASL != 3) exitWith {false};

    private _x = _posASL select 0;
    private _y = _posASL select 1;
    private _z = _posASL select 2;
    if (abs (_z - (getTerrainHeightASL [_x, _y])) <= 0.35) exitWith {true};

    private _hits = lineIntersectsSurfaces [
        [_x, _y, _z + 0.6],
        [_x, _y, _z - 0.6],
        _ignoreObj,
        objNull,
        true,
        1,
        "ROADWAY",
        "GEOM"
    ];
    (count _hits) > 0
};

SG2_fnc_validateIndoorPatrolRoute = {
    params [
        ["_unit", objNull, [objNull]],
        ["_nonCycleWps", [], [[]]]
    ];
    if (isNull _unit || {count _nonCycleWps < 2}) exitWith {false};

    private _startASL = getPosASL _unit;
    private _floorAslZ = _startASL select 2;
    private _terrainZ = getTerrainHeightASL _startASL;
    // Option A guardrail: never run native AI Move waypoints on elevated floors inside custom House buildings.
    if (_floorAslZ > (_terrainZ + 0.5)) exitWith {
        diag_log format ["[SG2] WARNING: Demoted elevated indoor patrol %1 to stationary (z=%2m terrain=%3m)", vehicleVarName _unit, _floorAslZ toFixed 2, _terrainZ toFixed 2];
        false
    };

    private _wpCount = count _nonCycleWps;
    private _valid = true;
    for "_i" from 0 to (_wpCount - 1) do {
        private _wpA = AGLToASL (waypointPosition (_nonCycleWps select _i));
        private _wpB = AGLToASL (waypointPosition (_nonCycleWps select ((_i + 1) mod _wpCount)));
        private _pA = [_wpA select 0, _wpA select 1, _floorAslZ];
        private _pB = [_wpB select 0, _wpB select 1, _floorAslZ];
        private _segDist = _pA distance2D _pB;
        private _steps = (ceil (_segDist / 1.5)) max 1;

        private _floorOk = true;
        for "_s" from 0 to _steps do {
            private _t = _s / _steps;
            private _sampleASL = [
                (_pA select 0) + ((_pB select 0) - (_pA select 0)) * _t,
                (_pA select 1) + ((_pB select 1) - (_pA select 1)) * _t,
                _floorAslZ
            ];
            if !([_sampleASL, _unit] call SG2_fnc_hasFloorSupport) exitWith {
                _floorOk = false;
            };
        };
        if (!_floorOk) exitWith {
            diag_log format ["[SG2] WARNING: Demoted unsupported indoor patrol %1 (missing floor on leg %2)", vehicleVarName _unit, _i];
            _valid = false;
        };

        if (_segDist > 0.25) then {
            private _wallHits = (lineIntersectsSurfaces [
                _pA vectorAdd [0, 0, 1.1],
                _pB vectorAdd [0, 0, 1.1],
                _unit,
                objNull,
                true,
                4,
                "GEOM",
                "VIEW"
            ]) select {!((_x select 2) isKindOf "CAManBase")};
            if (count _wallHits > 0) exitWith {
                diag_log format ["[SG2] WARNING: Demoted obstructed indoor patrol %1 (wall/glass on leg %2)", vehicleVarName _unit, _i];
                _valid = false;
            };
        };
    };

    _valid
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

    if !([_unit, _nonCycleWps] call SG2_fnc_validateIndoorPatrolRoute) exitWith {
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

    private _homeSafeASL = getPosASL _unit;
    private _lastSafeASL = _homeSafeASL;
    private _floorAslZ = _homeSafeASL select 2;
    private _lastPosASL = _homeSafeASL;
    private _stuckSeconds = 0;
    private _fallCount = 0;

    // Lightweight non-invasive supervisor: rescues floor drops to verified safe spot and halts on repeat drop.
    while {alive _unit} do {
        sleep 2.0;
        if !(alive _unit) exitWith {};
        if ((missionNamespace getVariable ["sg2_sgc_hibernated", false]) || {!(simulationEnabled _unit)}) then {
            _stuckSeconds = 0;
            _lastPosASL = getPosASL _unit;
            continue;
        };

        private _currASL = getPosASL _unit;
        private _wpIdx = currentWaypoint _grp;
        private _wpPosASL = AGLToASL (waypointPosition [_grp, _wpIdx]);
        private _distToWp = _currASL distance2D _wpPosASL;

        if (abs ((_currASL select 2) - _floorAslZ) <= 0.8 && {[_currASL, _unit] call SG2_fnc_hasFloorSupport}) then {
            _lastSafeASL = _currASL;
        };

        if ((_currASL select 2) < (_floorAslZ - 1.0)) then {
            _fallCount = _fallCount + 1;
            if (_fallCount >= 2) exitWith {
                _unit setPosASL _homeSafeASL;
                _unit setVelocity [0, 0, 0];
                [_unit, (if (primaryWeapon _unit != "") then {"STAND_IA"} else {"STAND_U1"})] call SG2_fnc_startStationTask;
                diag_log format ["[SG2] WARNING: Halted indoor patrol %1 after repeated floor drop", vehicleVarName _unit];
            };
            _unit setPosASL _lastSafeASL;
            _unit setVelocity [0, 0, 0];
            _lastPosASL = _lastSafeASL;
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

SG2_fnc_findSgcBase = {
    params [
        ["_anchor", [2000, 2000, 5], [[], objNull]],
        ["_radius", 5000, [0]],
        ["_preferNearest", false, [false]]
    ];
    private _base = objNull;
    private _anchorValid = !(_anchor isEqualType objNull) || {!isNull _anchor};

    if (_preferNearest && {_anchor isEqualType objNull} && {!isNull _anchor}) then {
        _base = nearestObject [_anchor, "sga_sgc_base"];
    };
    if (isNull _base && {_preferNearest} && {_anchorValid}) then {
        private _near = nearestObjects [_anchor, ["sga_sgc_base"], _radius];
        if (count _near > 0) then {
            _base = _near select 0;
        };
    };
    if (isNull _base) then {
        private _missionObjs = allMissionObjects "sga_sgc_base";
        if (count _missionObjs > 0) then {
            _base = _missionObjs select 0;
        };
    };
    if (isNull _base) then {
        private _ents = entities "sga_sgc_base";
        if (count _ents > 0) then {
            _base = _ents select 0;
        };
    };
    if (isNull _base && {!_preferNearest} && {_anchorValid}) then {
        private _near = nearestObjects [_anchor, ["sga_sgc_base"], _radius];
        if (count _near > 0) then {
            _base = _near select 0;
        };
    };
    _base
};

SG2_fnc_getSgcLightingFixtures = {
    [
        ["briefing_west", [-14.4, 13.0, 9.3], [1.0, 0.98, 0.94], [0.44, 0.44, 0.46], 3600, [1.5, 1.0, 0.32, 0.04, 8, 14], 20],
        ["briefing_east", [-10.4, 13.0, 9.3], [1.0, 0.98, 0.94], [0.44, 0.44, 0.46], 3600, [1.5, 1.0, 0.32, 0.04, 8, 14], 20],
        ["gateroom_stargate", [-11.95, -8.29, 4.6], [0.85, 0.92, 1.0], [0.24, 0.28, 0.34], 4800, [2.0, 1.0, 0.24, 0.03, 10, 18], 28],
        ["gateroom_center", [-11.95, -0.29, 4.6], [0.82, 0.90, 0.98], [0.22, 0.26, 0.31], 3400, [2.0, 1.0, 0.28, 0.035, 10, 17], 28],
        ["gateroom_north", [-11.95, 6.11, 3.0], [0.78, 0.86, 0.96], [0.20, 0.23, 0.28], 2400, [1.5, 1.0, 0.35, 0.04, 8, 14], 26],
        ["infirmary_north", [15.15, 7.41, 2.8], [0.93, 0.98, 1.0], [0.45, 0.48, 0.52], 3800, [1.5, 1.0, 0.30, 0.04, 8, 14], 20],
        ["infirmary_south", [15.15, -0.59, 2.8], [0.93, 0.98, 1.0], [0.45, 0.48, 0.52], 3800, [1.5, 1.0, 0.30, 0.04, 8, 14], 20],
        ["control_room", [-12.35, 13.41, 3.7], [0.62, 0.78, 1.0], [0.18, 0.24, 0.32], 2000, [1.5, 1.0, 0.40, 0.05, 7, 13], 22],
        ["hammond_office", [-4.25, 10.91, 9.2], [1.0, 0.91, 0.78], [0.30, 0.27, 0.22], 2600, [1.5, 1.0, 0.38, 0.05, 6, 11], 18],
        ["armory", [-1.65, 9.11, 2.8], [0.96, 0.94, 0.88], [0.30, 0.29, 0.27], 2800, [1.5, 1.0, 0.35, 0.045, 7, 13], 20],
        ["mess_south", [1.35, -12.89, 2.8], [1.0, 0.91, 0.78], [0.30, 0.27, 0.22], 2600, [1.5, 1.0, 0.36, 0.045, 7, 13], 20],
        ["mess_north", [1.35, -5.89, 2.8], [1.0, 0.91, 0.78], [0.30, 0.27, 0.22], 2600, [1.5, 1.0, 0.36, 0.045, 7, 13], 20],
        ["malp_bay", [-2.35, 1.11, 2.8], [0.95, 0.93, 0.86], [0.24, 0.23, 0.22], 2300, [1.5, 1.0, 0.38, 0.05, 7, 12], 18],
        ["observation_room", [13.95, -10.59, 2.8], [0.90, 0.96, 1.0], [0.32, 0.35, 0.38], 2800, [1.5, 1.0, 0.35, 0.045, 7, 13], 20],
        ["science_lab", [6.95, 6.21, 9.2], [0.92, 0.97, 1.0], [0.38, 0.41, 0.44], 3300, [1.5, 1.0, 0.34, 0.045, 7, 13], 20],
        ["archeology_office", [14.35, 6.21, 9.2], [1.0, 0.92, 0.80], [0.32, 0.29, 0.25], 2800, [1.5, 1.0, 0.36, 0.045, 7, 12], 18],
        ["interrogation_room", [14.65, -12.09, 9.1], [0.94, 0.96, 0.90], [0.14, 0.15, 0.16], 2100, [1.2, 1.0, 0.48, 0.06, 6, 10], 16],
        ["cargo_area", [-1.55, 1.91, 9.2], [0.92, 0.93, 0.90], [0.24, 0.24, 0.24], 2300, [1.5, 1.0, 0.38, 0.05, 7, 12], 18],
        ["gym", [4.15, -7.59, 9.2], [0.94, 0.96, 0.98], [0.26, 0.28, 0.30], 2400, [1.5, 1.0, 0.38, 0.05, 7, 12], 18],
        ["quarters", [15.15, 18.41, 9.2], [1.0, 0.90, 0.76], [0.24, 0.22, 0.19], 2200, [1.5, 1.0, 0.40, 0.05, 6, 11], 16],
        ["corridor_l28_west", [-2.35, 15.41, 2.7], [0.80, 0.86, 0.94], [0.18, 0.20, 0.23], 1450, [1.5, 1.0, 0.42, 0.055, 7, 13], 18],
        ["corridor_l28_east", [6.65, 15.41, 2.7], [0.80, 0.86, 0.94], [0.18, 0.20, 0.23], 1450, [1.5, 1.0, 0.42, 0.055, 7, 13], 18],
        ["corridor_l28_med", [9.65, 2.41, 2.7], [0.82, 0.88, 0.95], [0.18, 0.20, 0.23], 1450, [1.5, 1.0, 0.42, 0.055, 7, 13], 18],
        ["corridor_l27_west", [-13.35, 5.11, 9.2], [0.80, 0.86, 0.94], [0.18, 0.20, 0.23], 1450, [1.5, 1.0, 0.42, 0.055, 7, 13], 18],
        ["corridor_l27_mid", [-4.35, 5.11, 9.2], [0.80, 0.86, 0.94], [0.18, 0.20, 0.23], 1450, [1.5, 1.0, 0.42, 0.055, 7, 13], 18],
        ["corridor_l27_east", [8.65, -2.09, 9.2], [0.80, 0.86, 0.94], [0.18, 0.20, 0.23], 1450, [1.5, 1.0, 0.42, 0.055, 7, 13], 18]
    ]
};

SG2_fnc_buildSgcInteriorZoneSpec = {
    createHashMapFromArray [
        ["id", "sgc_hub"],
        ["anchorClass", "sga_sgc_base"],
        ["thresholdBounds", [-30, -28, -4, 34, 95, 18]],
        ["sealedBounds", [-26, -24, -3, 32, 95, 16]],
        ["coupledVolumes", [[-20.0, -13.5, -1.5, -2.0, 19.5, 10.8]]],
        ["atriumLightIds", ["gateroom_stargate", "gateroom_center", "gateroom_north", "control_room"]],
        ["exemptPropClasses", ["sga_sgc_base", "SGC_no_rain", "SGC_xtra_wl", "sga_ironstairs", "Land_ConcreteWall_01_l_4m_F", "DrainageDeck_01_F", "sga_gate_orbital", "sga_sgc_gate_computer", "Land_BackAlley_01_l_gate_F", "Land_HelipadEmpty_F", "#lightpoint"]],
        ["interiorUnitPrefixes", ["sgc_"]],
        ["indexRadius", 105],
        ["viewDistance", 200],
        ["objectViewDistance", 100],
        ["shadowDistance", 28],
        ["terrainGrid", 50],
        ["interiorHour", 22],
        ["clockMode", "transition_only"],
        ["exteriorWakeRadius", 120],
        ["fixtures", [] call SG2_fnc_getSgcLightingFixtures]
    ]
};

SG2_fnc_initSgcLighting = {
    if (!hasInterface) exitWith {false};
    if !(missionNamespace getVariable ["SG2_SGC_LIGHTING_ENABLED", true]) exitWith {false};
    if (missionNamespace getVariable ["sg2_sgc_lighting_started", false]) exitWith {false};

    if (!isNil "SG2_fnc_registerInteriorZone") exitWith {
        missionNamespace setVariable ["sg2_sgc_lighting_started", true];
        [[] call SG2_fnc_buildSgcInteriorZoneSpec] call SG2_fnc_registerInteriorZone;
        true
    };

    missionNamespace setVariable ["sg2_sgc_lighting_started", true];

    waitUntil {
        sleep 0.1;
        !(missionNamespace getVariable ["SG2_SGC_LIGHTING_ENABLED", true]) || {!isNull player && {time > 0}}
    };
    if !(missionNamespace getVariable ["SG2_SGC_LIGHTING_ENABLED", true]) exitWith {
        missionNamespace setVariable ["sg2_sgc_lighting_started", false];
        false
    };

    private _sgcBase = [player, 180, true] call SG2_fnc_findSgcBase;
    while {isNull _sgcBase && {missionNamespace getVariable ["SG2_SGC_LIGHTING_ENABLED", true]}} do {
        sleep 5.0;
        _sgcBase = [player, 180, true] call SG2_fnc_findSgcBase;
    };
    if (isNull _sgcBase || {!(missionNamespace getVariable ["SG2_SGC_LIGHTING_ENABLED", true])}) exitWith {
        missionNamespace setVariable ["sg2_sgc_lighting_started", false];
        false
    };

    private _fixtures = [] call SG2_fnc_getSgcLightingFixtures;

    private _activeLights = createHashMap;
    private _pp = -1;
    private _ppEnabled = false;
    private _lastMult = -1;
    private _lastPpDay = false;
    private _lastBaseASL = [0, 0, 0];
    private _lastBaseDir = [0, 1, 0];
    private _lastBaseUp = [0, 0, 1];

    while {!isNull _sgcBase && {alive player || {time > 0}}} do {
        if ((missionNamespace getVariable ["SG2_SGC_LIGHTING_ENABLED", true]) && {!isNull player} && {(player distance _sgcBase) <= 65}) then {
            private _scale = (missionNamespace getVariable ["SG2_SGC_LIGHT_SCALE", 1.0]) max 0.1;
            private _isDay = (sunOrMoon > 0.25);
            private _mult = (if (_isDay) then {1.8} else {1.0}) * _scale;
            private _multChanged = (_mult isNotEqualTo _lastMult);
            private _baseASL = getPosASL _sgcBase;
            private _baseDir = vectorDir _sgcBase;
            private _baseUp = vectorUp _sgcBase;
            private _baseMoved = (_baseASL isNotEqualTo _lastBaseASL) || {_baseDir isNotEqualTo _lastBaseDir} || {_baseUp isNotEqualTo _lastBaseUp};
            private _playerASL = getPosASL player;

            {
                _x params ["_id", "_offset", "_col", "_amb", "_baseIntensity", "_atten", "_activeRange"];
                private _posASL = _baseASL vectorAdd (_sgcBase vectorModelToWorld _offset);
                private _dist = _playerASL distance _posASL;
                private _hasLight = _id in _activeLights;

                if (_dist <= _activeRange && {!_hasLight}) then {
                    private _l = "#lightpoint" createVehicleLocal [0, 0, 0];
                    if (!isNull _l) then {
                        _l setPosASL _posASL;
                        _l setLightUseFlare false;
                        _l setLightDayLight true;
                        _l setLightColor _col;
                        _l setLightAmbient _amb;
                        _l setLightAttenuation _atten;
                        _l setLightIntensity (_baseIntensity * _mult);
                        _activeLights set [_id, _l];
                    };
                } else {
                    if (_hasLight) then {
                        private _l = _activeLights get _id;
                        if (_dist > (_activeRange + 4) || {isNull _l}) then {
                            if (!isNull _l) then {
                                deleteVehicle _l;
                            };
                            _activeLights deleteAt _id;
                        } else {
                            if (_baseMoved) then {
                                _l setPosASL _posASL;
                            };
                            if (_multChanged) then {
                                _l setLightIntensity (_baseIntensity * _mult);
                            };
                        };
                    };
                };
            } forEach _fixtures;

            _lastMult = _mult;
            _lastBaseASL = _baseASL;
            _lastBaseDir = _baseDir;
            _lastBaseUp = _baseUp;

            if (_pp < 0) then {
                _pp = ppEffectCreate ["ColorCorrections", 1505];
                _ppEnabled = false;
            };
            if (_pp >= 0 && {!_ppEnabled || {_isDay isNotEqualTo _lastPpDay}}) then {
                _pp ppEffectEnable true;
                if (_isDay) then {
                    _pp ppEffectAdjust [0.72, 1.08, -0.02, [0, 0.01, 0.02, 0.06], [0.90, 0.94, 1.0, 0.94], [0.299, 0.587, 0.114, 0]];
                } else {
                    _pp ppEffectAdjust [1.0, 1.02, 0.0, [0, 0, 0, 0], [0.98, 0.99, 1.02, 0.99], [0.299, 0.587, 0.114, 0]];
                };
                _pp ppEffectCommit 0.5;
                _ppEnabled = true;
                _lastPpDay = _isDay;
            };
        } else {
            if (count _activeLights > 0) then {
                {
                    private _l = _activeLights get _x;
                    if (!isNull _l) then {
                        deleteVehicle _l;
                    };
                } forEach (keys _activeLights);
                _activeLights = createHashMap;
            };
            _lastMult = -1;
            if (_pp >= 0 && {_ppEnabled}) then {
                _pp ppEffectEnable false;
                _pp ppEffectCommit 0.25;
                _ppEnabled = false;
            };
        };

        sleep 0.5;
    };

    {
        private _l = _activeLights get _x;
        if (!isNull _l) then {
            deleteVehicle _l;
        };
    } forEach (keys _activeLights);
    _activeLights = createHashMap;

    if (_pp >= 0) then {
        _pp ppEffectEnable false;
        ppEffectDestroy _pp;
    };

    missionNamespace setVariable ["sg2_sgc_lighting_started", false];
    true
};

SG2_fnc_initSgcHibernation = {
    if (!isServer) exitWith {false};
    if !(missionNamespace getVariable ["SG2_SGC_HIBERNATION_ENABLED", true]) exitWith {false};
    if (missionNamespace getVariable ["sg2_sgc_hibernation_started", false]) exitWith {false};

    if (!isNil "SG2_fnc_registerInteriorZone") exitWith {
        missionNamespace setVariable ["sg2_sgc_hibernation_started", true];
        [[] call SG2_fnc_buildSgcInteriorZoneSpec] call SG2_fnc_registerInteriorZone;
        true
    };

    missionNamespace setVariable ["sg2_sgc_hibernation_started", true];

    waitUntil {
        sleep 0.25;
        time > 1
    };

    private _sgcBase = [[2000, 2000, 5], 5000, false] call SG2_fnc_findSgcBase;
    while {isNull _sgcBase} do {
        sleep 3.0;
        _sgcBase = [[2000, 2000, 5], 5000, false] call SG2_fnc_findSgcBase;
    };

    while {true} do {
        sleep 3.0;
        if (isNull _sgcBase) then {
            _sgcBase = [[2000, 2000, 5], 5000, false] call SG2_fnc_findSgcBase;
            if (isNull _sgcBase) then {continue};
        };

        private _players = if (isMultiplayer) then {allPlayers} else {[player] select {!isNull _x}};
        private _anyNear = ({(_x distance _sgcBase) <= 120} count _players) > 0;
        private _shouldHibernate = (missionNamespace getVariable ["SG2_SGC_HIBERNATION_ENABLED", true]) && {!_anyNear} && {(count _players) > 0};
        private _isHibernated = missionNamespace getVariable ["sg2_sgc_hibernated", false];

        if (_shouldHibernate isNotEqualTo _isHibernated) then {
            missionNamespace setVariable ["sg2_sgc_hibernated", _shouldHibernate, true];
            {
                private _u = _x;
                private _var = vehicleVarName _u;
                if (_var != "" && {(_var select [0, 4]) == "sgc_"} && {!(isPlayer _u || {_u in playableUnits} || {_u in switchableUnits})}) then {
                    if (_shouldHibernate) then {
                        _u enableSimulationGlobal false;
                        _u hideObjectGlobal true;
                    } else {
                        _u hideObjectGlobal false;
                        _u enableSimulationGlobal true;
                    };
                };
            } forEach allUnits;
        };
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
