// Stargate SG-2: Action-Adventure Combat Feel, Quick Squad Orders & Survivability Runtime (B-007)
// Provides CBA-tunable gunplay/AI sliders, Alt+1..Alt+4 Mass Effect quick orders,
// non-lethal SG-2 field revive / Incapacitated survivability, and SP tactical QoL.

SG2_fnc_initCombatFeelSettings = {
    if (isNil "SG2_CF_loadCoef") then {SG2_CF_loadCoef = 0.25;};
    if (isNil "SG2_CF_aimCoef") then {SG2_CF_aimCoef = 0.25;};
    if (isNil "SG2_CF_recoilCoef") then {SG2_CF_recoilCoef = 0.45;};
    if (isNil "SG2_CF_damageScale") then {SG2_CF_damageScale = 0.50;};
    if (isNil "SG2_CF_maxFieldRevives") then {SG2_CF_maxFieldRevives = 1;};
    if (isNil "SG2_CF_hitFeedback") then {SG2_CF_hitFeedback = true;};
    if (isNil "SG2_CF_autoSave") then {SG2_CF_autoSave = true;};
    if (isNil "SG2_CF_enemySpotDistance") then {SG2_CF_enemySpotDistance = 0.30;};
    if (isNil "SG2_CF_enemyAimAccuracy") then {SG2_CF_enemyAimAccuracy = 0.20;};

    if (!isNil "CBA_fnc_addSetting" && {!(missionNamespace getVariable ["sg2_cf_settings_registered", false])}) then {
        missionNamespace setVariable ["sg2_cf_settings_registered", true];

        [
            "SG2_CF_loadCoef",
            "SLIDER",
            ["Squad Load Coef", "Gear weight impact on stamina drain and weapon sway"],
            "Stargate SG-2",
            [0.05, 1.0, 0.25, 2],
            1,
            {[] call SG2_fnc_applySquadGunplayTuning;}
        ] call CBA_fnc_addSetting;

        [
            "SG2_CF_aimCoef",
            "SLIDER",
            ["Squad Aim Sway Coef", "Weapon breathing and movement sway multiplier"],
            "Stargate SG-2",
            [0.05, 1.0, 0.25, 2],
            1,
            {[] call SG2_fnc_applySquadGunplayTuning;}
        ] call CBA_fnc_addSetting;

        [
            "SG2_CF_recoilCoef",
            "SLIDER",
            ["Squad Recoil Coef", "Weapon recoil multiplier for SG-2"],
            "Stargate SG-2",
            [0.10, 1.0, 0.45, 2],
            1,
            {[] call SG2_fnc_applySquadGunplayTuning;}
        ] call CBA_fnc_addSetting;

        [
            "SG2_CF_damageScale",
            "SLIDER",
            ["Incoming Damage Scale", "Multiplier applied to incoming combat damage on SG-2"],
            "Stargate SG-2",
            [0.20, 1.0, 0.50, 2],
            1,
            {}
        ] call CBA_fnc_addSetting;

        [
            "SG2_CF_maxFieldRevives",
            "SLIDER",
            ["Max Field Revives", "Field revives per AI squadmate before Incapacitated"],
            "Stargate SG-2",
            [0, 3, 1, 0],
            1,
            {}
        ] call CBA_fnc_addSetting;

        [
            "SG2_CF_hitFeedback",
            "CHECKBOX",
            ["Hit & Kill Confirmation", "Subtle audio hitmarker and kill confirmation in singleplayer"],
            "Stargate SG-2",
            true,
            1,
            {}
        ] call CBA_fnc_addSetting;

        [
            "SG2_CF_autoSave",
            "CHECKBOX",
            ["Story Beat Auto-Save", "Enable automatic saveGame checkpoints at Episode story beats"],
            "Stargate SG-2",
            true,
            1,
            {}
        ] call CBA_fnc_addSetting;

        [
            "SG2_CF_enemySpotDistance",
            "SLIDER",
            ["Enemy Spot Distance", "Anti-aimbot enemy AI spotting range skill"],
            "Stargate SG-2",
            [0.10, 0.80, 0.30, 2],
            1,
            {
                {
                    [_x, true] call SG2_fnc_applyEnemyAiProfile;
                } forEach allUnits;
            }
        ] call CBA_fnc_addSetting;

        [
            "SG2_CF_enemyAimAccuracy",
            "SLIDER",
            ["Enemy Aim Accuracy", "Anti-aimbot enemy AI aimingAccuracy skill"],
            "Stargate SG-2",
            [0.05, 0.60, 0.20, 2],
            1,
            {
                {
                    [_x, true] call SG2_fnc_applyEnemyAiProfile;
                } forEach allUnits;
            }
        ] call CBA_fnc_addSetting;
    };

    true
};

SG2_fnc_applySquadGunplayTuning = {
    private _loadCoef = missionNamespace getVariable ["SG2_CF_loadCoef", 0.25];
    private _aimCoef = missionNamespace getVariable ["SG2_CF_aimCoef", 0.25];
    private _recoilCoef = missionNamespace getVariable ["SG2_CF_recoilCoef", 0.45];

    private _units = [];
    if (!isNull player) then {
        _units pushBackUnique player;
        {
            _units pushBackUnique _x;
        } forEach (units group player);
    };

    {
        if (!isNull _x && {alive _x} && {local _x}) then {
            _x setUnitTrait ["loadCoef", _loadCoef];
            _x setCustomAimCoef _aimCoef;
            _x setUnitRecoilCoefficient _recoilCoef;
            _x enableStamina true;
        };
    } forEach _units;

    true
};

SG2_fnc_applyEnemyAiProfile = {
    params [
        ["_unit", objNull, [objNull]],
        ["_force", false, [true]]
    ];
    if (isNull _unit || {!alive _unit} || {!(_unit isKindOf "CAManBase")}) exitWith {false};
    if (isPlayer _unit || {_unit in playableUnits} || {_unit in (units group player)}) exitWith {false};

    private _grp = group _unit;
    if (isNull _grp) exitWith {false};
    if !([side _grp, west] call BIS_fnc_sideIsEnemy) exitWith {false};
    if (!_force && {_unit getVariable ["sg2_ai_profile_applied", false]}) exitWith {false};

    private _archetype = toLower (_unit getVariable ["sg2_ai_archetype", "standard"]);
    private _spotDist = missionNamespace getVariable ["SG2_CF_enemySpotDistance", 0.30];
    private _spotTime = 0.25;
    private _aimAcc = missionNamespace getVariable ["SG2_CF_enemyAimAccuracy", 0.20];
    // Lower aimingShake in Arma 3 produces wider, more cinematic bursts around cover.
    private _aimShake = 0.30;
    private _aimSpeed = 0.30;
    private _reloadSpeed = 0.45;
    private _courage = 0.65;

    switch (_archetype) do {
        case "heavy": {
            _aimShake = 0.25;
            _reloadSpeed = 0.40;
            _courage = 0.85;
        };
        case "elite": {
            _aimAcc = (_aimAcc + 0.08) min 1.0;
            _spotTime = 0.32;
            _aimSpeed = 0.38;
            _courage = 0.85;
        };
    };

    if (local _unit) then {
        _unit setSkill ["spotDistance", _spotDist];
        _unit setSkill ["spotTime", _spotTime];
        _unit setSkill ["aimingAccuracy", _aimAcc];
        _unit setSkill ["aimingShake", _aimShake];
        _unit setSkill ["aimingSpeed", _aimSpeed];
        _unit setSkill ["reloadSpeed", _reloadSpeed];
        _unit setSkill ["courage", _courage];
    };

    _unit setVariable ["sg2_ai_profile_applied", true, false];
    _unit setVariable ["sg2_is_hostile", true, false];

    private _leaderClasses = [
        "sga_jaffa_red_leader",
        "sga_jaffa_leader",
        "sga_jaffa_gold_leader",
        "sga_jaffa_black_leader"
    ];
    if (toLower (typeOf _unit) in _leaderClasses || {_unit getVariable ["sg2_patrol_leader", false]}) then {
        [_unit] call SG2_fnc_registerPatrolLeader;
    };

    if !(_unit getVariable ["sg2_hit_feedback_attached", false]) then {
        _unit setVariable ["sg2_hit_feedback_attached", true, false];
        _unit addEventHandler ["Hit", {
            params ["_target", "_source", "_damage", "_instigator"];
            if (
                hasInterface &&
                {missionNamespace getVariable ["SG2_CF_hitFeedback", true]} &&
                {!isNull player} &&
                {_instigator == player || {_source == player}}
            ) then {
                private _now = diag_tickTime;
                private _lastTick = missionNamespace getVariable ["sg2_cf_last_hit_tick", -1];
                if (_now - _lastTick > 0.12) then {
                    missionNamespace setVariable ["sg2_cf_last_hit_tick", _now];
                    playSound "ClickSoft";
                };
            };
        }];
    };

    true
};

SG2_fnc_triggerLeaderCommandDisruption = {
    params [
        ["_leader", objNull, [objNull]],
        ["_groupOrUnits", grpNull, [grpNull, []]]
    ];
    if (!isNull _leader && {_leader getVariable ["sg2_leader_disruption_fired", false]}) exitWith {false};
    if (!isNull _leader) then {
        _leader setVariable ["sg2_leader_disruption_fired", true, false];
    };

    private _targets = if (_groupOrUnits isEqualType grpNull) then {
        private _grp = _groupOrUnits;
        if (isNull _grp && {!isNull _leader}) then {
            _grp = group _leader;
        };
        if (isNull _grp) then {[]} else {units _grp}
    } else {
        _groupOrUnits
    };

    private _survivors = _targets select {
        !isNull _x &&
        {alive _x} &&
        {_x != _leader} &&
        {!isPlayer _x} &&
        {!(_x getVariable ["sg2_yielded", false])}
    };

    {
        if (local _x) then {
            _x setSuppression 0.85;
            private _curAcc = _x skill "aimingAccuracy";
            _x setSkill ["aimingAccuracy", (_curAcc * 0.60) max 0.05];
            _x setSkill ["courage", 0.15];
            private _curShake = _x skill "aimingShake";
            _x setSkill ["aimingShake", (_curShake + 0.25) min 1.0];
            _x allowFleeing 0.45;
        };
        _x setVariable ["sg2_command_disrupted", true, false];
    } forEach _survivors;

    if (!isNil "CBA_fnc_localEvent") then {
        ["SG2_LeaderDown", [_leader, _survivors]] call CBA_fnc_localEvent;
    };

    true
};

SG2_fnc_registerPatrolLeader = {
    params [["_unit", objNull, [objNull]]];
    if (isNull _unit) exitWith {false};

    _unit setVariable ["sg2_patrol_leader", true, true];
    if !(_unit getVariable ["sg2_patrol_leader_eh_attached", false]) then {
        _unit setVariable ["sg2_patrol_leader_eh_attached", true, false];
        _unit addEventHandler ["Killed", {
            params ["_killed"];
            [_killed, group _killed] call SG2_fnc_triggerLeaderCommandDisruption;
        }];
    };

    true
};

SG2_fnc_getConsciousSquadmates = {
    if (isNull player) exitWith {[]};
    (units group player - [player]) select {
        !isNull _x &&
        {alive _x} &&
        {lifeState _x != "INCAPACITATED"} &&
        {!(_x getVariable ["sg2_incapacitated", false])} &&
        {!(_x getVariable ["sg2_downed_revivable", false])}
    }
};

SG2_fnc_getAimWorldPos = {
    params [["_maxDist", 150, [0]]];
    if (!hasInterface || {isNull player}) exitWith {[0, 0, 0]};

    private _camPos = AGLToASL (positionCameraToWorld [0, 0, 0]);
    private _camFar = AGLToASL (positionCameraToWorld [0, 0, _maxDist]);
    private _hits = lineIntersectsSurfaces [_camPos, _camFar, player, objNull, true, 1, "GEOM", "NONE"];
    private _pos = if (count _hits > 0) then {
        ASLToAGL ((_hits select 0) select 0)
    } else {
        screenToWorld [0.5, 0.5]
    };

    if (count _pos < 2) then {
        _pos = player getPos [25, getDir player];
    };
    if ((player distance2D _pos) > _maxDist) then {
        _pos = player getPos [_maxDist, player getDir _pos];
    };
    if ((player distance2D _pos) < 1.5) then {
        _pos = player getPos [12, getDir player];
    };

    _pos
};

SG2_fnc_ensureOrderMarkerDraw3D = {
    if (!hasInterface) exitWith {false};
    if (missionNamespace getVariable ["sg2_cf_draw3d_eh_added", false]) exitWith {true};

    missionNamespace setVariable ["sg2_cf_draw3d_eh_added", true];
    addMissionEventHandler ["Draw3D", {
        private _marker = missionNamespace getVariable ["SG2_CF_ORDER_MARKER", []];
        if (count _marker >= 3) then {
            _marker params ["_pos", "_label", "_expire"];
            if (diag_tickTime <= _expire) then {
                private _drawPos = [_pos select 0, _pos select 1, ((_pos select 2) max 0) + 1.2];
                drawIcon3D [
                    "\a3\ui_f\data\igui\cfg\simpletasks\types\move_ca.paa",
                    [0.45, 0.92, 1.0, 0.92],
                    _drawPos,
                    0.7,
                    0.7,
                    0,
                    _label,
                    2,
                    0.032,
                    "PuristaSemibold"
                ];
            } else {
                missionNamespace setVariable ["SG2_CF_ORDER_MARKER", []];
            };
        };
    }];

    true
};

SG2_fnc_orderSquadMoveCover = {
    if (isNull player || {!alive player}) exitWith {false};

    private _targetPos = [150] call SG2_fnc_getAimWorldPos;
    private _mates = [] call SG2_fnc_getConsciousSquadmates;
    private _dir = player getDir _targetPos;
    private _offsets = [[-2.2, 0], [2.2, 0], [0, -2.5], [-4.0, -1.5], [4.0, -1.5]];

    {
        private _off = _offsets select (_forEachIndex min (count _offsets - 1));
        private _dx = _off select 0;
        private _dy = _off select 1;
        private _slotPos = [
            (_targetPos select 0) + (_dx * cos _dir) + (_dy * sin _dir),
            (_targetPos select 1) - (_dx * sin _dir) + (_dy * cos _dir),
            _targetPos select 2
        ];
        _x enableAI "MOVE";
        _x enableAI "PATH";
        _x setUnitPos "MIDDLE";
        _x doMove _slotPos;
    } forEach _mates;

    missionNamespace setVariable ["SG2_CF_ORDER_MARKER", [_targetPos, "COVER", diag_tickTime + 5]];
    [] call SG2_fnc_ensureOrderMarkerDraw3D;

    if (hasInterface) then {
        hintSilent "SG-2: Moving to cover.";
    };
    if (!isNil "CBA_fnc_localEvent") then {
        ["SG2_SquadOrder", ["move_cover"]] call CBA_fnc_localEvent;
    };

    true
};

SG2_fnc_orderSquadFocusTarget = {
    if (isNull player || {!alive player}) exitWith {false};

    private _target = cursorTarget;
    if (
        isNull _target ||
        {!alive _target} ||
        {!(_target isKindOf "AllVehicles")} ||
        {_target in (units group player)} ||
        {!([side group _target, west] call BIS_fnc_sideIsEnemy)}
    ) then {
        _target = cursorObject;
    };

    if (
        isNull _target ||
        {!alive _target} ||
        {!(_target isKindOf "AllVehicles")} ||
        {_target in (units group player)} ||
        {!([side group _target, west] call BIS_fnc_sideIsEnemy)}
    ) then {
        private _aimPos = [250] call SG2_fnc_getAimWorldPos;
        private _bestDist = 15.01;
        _target = objNull;
        {
            if (
                alive _x &&
                {!(_x in (units group player))} &&
                {[side group _x, west] call BIS_fnc_sideIsEnemy}
            ) then {
                private _d = _x distance _aimPos;
                if (_d < _bestDist) then {
                    _bestDist = _d;
                    _target = _x;
                };
            };
        } forEach allUnits;
    };

    if (isNull _target) exitWith {
        if (hasInterface) then {
            hintSilent "SG-2: No hostile target near crosshair.";
        };
        false
    };

    if (missionNamespace getVariable ["sg2_stealth_hold_fire", false]) then {
        missionNamespace setVariable ["sg2_stealth_hold_fire", false, true];
        (group player) setCombatMode "YELLOW";
        (group player) setBehaviour "COMBAT";
    };

    (group player) reveal [_target, 4];
    private _mates = [] call SG2_fnc_getConsciousSquadmates;
    {
        _x setUnitPos "AUTO";
        _x reveal [_target, 4];
        _x doTarget _target;
        _x doFire _target;
    } forEach _mates;

    if (hasInterface) then {
        hintSilent "SG-2: Focusing fire on target!";
    };
    if (!isNil "CBA_fnc_localEvent") then {
        ["SG2_SquadOrder", ["focus_target"]] call CBA_fnc_localEvent;
    };

    true
};

SG2_fnc_orderSquadRegroup = {
    if (isNull player || {!alive player}) exitWith {false};

    private _mates = [] call SG2_fnc_getConsciousSquadmates;
    {
        _x enableAI "MOVE";
        _x enableAI "PATH";
        _x setUnitPos "AUTO";
        if ((_x distance player) > 80) then {
            private _catchupPos = player getPos [5 + (_forEachIndex * 1.5), (getDir player) + 170 + (_forEachIndex * 15)];
            _x setPos _catchupPos;
        };
        _x doFollow player;
    } forEach _mates;

    missionNamespace setVariable ["SG2_CF_ORDER_MARKER", []];

    if (hasInterface) then {
        hintSilent "SG-2: Regrouping on Mercer.";
    };
    if (!isNil "CBA_fnc_localEvent") then {
        ["SG2_SquadOrder", ["regroup"]] call CBA_fnc_localEvent;
    };

    true
};

SG2_fnc_toggleSquadStealthHoldFire = {
    if (isNull player || {!alive player}) exitWith {false};

    private _nextState = !(missionNamespace getVariable ["sg2_stealth_hold_fire", false]);
    missionNamespace setVariable ["sg2_stealth_hold_fire", _nextState, true];

    private _mates = [] call SG2_fnc_getConsciousSquadmates;
    if (_nextState) then {
        (group player) setCombatMode "BLUE";
        (group player) setBehaviour "STEALTH";
        {
            _x setUnitPos "MIDDLE";
            _x doFollow player;
        } forEach _mates;
        if (hasInterface) then {
            hintSilent "SG-2: STEALTH - HOLD FIRE (Do Not Fire on Sight)";
        };
    } else {
        (group player) setCombatMode "YELLOW";
        (group player) setBehaviour "AWARE";
        {
            _x setUnitPos "AUTO";
        } forEach _mates;
        if (hasInterface) then {
            hintSilent "SG-2: WEAPONS FREE (Engage Hostiles)";
        };
    };

    if (!isNil "CBA_fnc_localEvent") then {
        private _orderName = if (_nextState) then {"stealth_hold_fire"} else {"weapons_free"};
        ["SG2_SquadOrder", [_orderName]] call CBA_fnc_localEvent;
    };

    true
};

SG2_fnc_registerSquadKeybinds = {
    if (!hasInterface || {isNil "CBA_fnc_addKeybind"}) exitWith {false};
    if (missionNamespace getVariable ["sg2_cf_keybinds_registered", false]) exitWith {true};

    missionNamespace setVariable ["sg2_cf_keybinds_registered", true];

    [
        "Stargate SG-2",
        "sg2_order_move_cover",
        ["Move / Take Cover Here", "Command alive SG-2 squadmates to move to cover at crosshair (Alt+1)"],
        {[] call SG2_fnc_orderSquadMoveCover; true},
        {},
        [0x02, [false, false, true]]
    ] call CBA_fnc_addKeybind;

    [
        "Stargate SG-2",
        "sg2_order_focus_target",
        ["Focus Target", "Order SG-2 squadmates to focus fire on crosshair target (Alt+2)"],
        {[] call SG2_fnc_orderSquadFocusTarget; true},
        {},
        [0x03, [false, false, true]]
    ] call CBA_fnc_addKeybind;

    [
        "Stargate SG-2",
        "sg2_order_regroup",
        ["Regroup on Me", "Recall SG-2 squadmates to form up on Mercer (Alt+3)"],
        {[] call SG2_fnc_orderSquadRegroup; true},
        {},
        [0x04, [false, false, true]]
    ] call CBA_fnc_addKeybind;

    [
        "Stargate SG-2",
        "sg2_order_stealth_hold_fire",
        ["Toggle Stealth / Hold Fire", "Toggle SG-2 between Stealth Hold Fire and Weapons Free (Alt+4)"],
        {[] call SG2_fnc_toggleSquadStealthHoldFire; true},
        {},
        [0x05, [false, false, true]]
    ] call CBA_fnc_addKeybind;

    true
};

SG2_fnc_aiRevivePlayer = {
    params [["_patient", player, [objNull]]];
    if (isNull _patient || {!alive _patient}) exitWith {false};

    if (hasInterface) then {
        hintSilent "SG-2: Mercer is down! Squadmate inbound for field revive...";
    };

    private _deadline = diag_tickTime + 15;
    private _rescuer = objNull;

    while {
        !isNull _patient &&
        {alive _patient} &&
        {_patient getVariable ["sg2_downed_revivable", false]}
    } do {
        private _conscious = (units group _patient - [_patient]) select {
            !isNull _x &&
            {alive _x} &&
            {lifeState _x != "INCAPACITATED"} &&
            {!(_x getVariable ["sg2_incapacitated", false])} &&
            {!(_x getVariable ["sg2_downed_revivable", false])}
        };

        if (count _conscious == 0) exitWith {
            _patient setVariable ["sg2_downed_revivable", false, true];
            _patient setCaptive false;
            _patient setDamage 1;
        };

        if (isNull _rescuer || {!(_rescuer in _conscious)}) then {
            private _sorted = [_conscious, [], {_x distance _patient}, "ASCEND"] call BIS_fnc_sortBy;
            _rescuer = _sorted select 0;
            _rescuer enableAI "MOVE";
            _rescuer enableAI "PATH";
            _rescuer setUnitPos "MIDDLE";
            _rescuer doMove (getPosATL _patient);
        } else {
            if ((_rescuer distance _patient) > 3.5 && {diag_tickTime < _deadline}) then {
                _rescuer doMove (getPosATL _patient);
            };
        };

        if ((_rescuer distance _patient) <= 3.5 || {diag_tickTime >= _deadline}) exitWith {
            if ((_rescuer distance _patient) > 4.0) then {
                private _assistPos = _patient getPos [1.5, _patient getDir _rescuer];
                _rescuer setPos _assistPos;
            };
            _rescuer playMoveNow "AinvPknlMstpSnonWnonDnon_medic_1";
            sleep 1.6;
            if (!isNull _patient && {alive _patient}) then {
                _patient setDamage 0.25;
                _patient setVariable ["sg2_downed_revivable", false, true];
                _patient setUnconscious false;
                _patient setCaptive false;
                _rescuer setUnitPos "AUTO";
                _rescuer doFollow _patient;
                if (hasInterface) then {
                    hintSilent format ["SG-2: %1 got you back on your feet.", name _rescuer];
                };
            };
        };

        sleep 0.5;
    };

    true
};

SG2_fnc_attachCombatSurvivability = {
    params [["_unit", objNull, [objNull]]];
    if (isNull _unit) exitWith {-1};
    if (_unit getVariable ["sg2_damage_handler_attached", false]) exitWith {-1};

    _unit setVariable ["sg2_damage_handler_attached", true, false];
    _unit addEventHandler ["HandleDamage", {
        params [
            "_target",
            "_selection",
            "_damage",
            "_source",
            "_projectile",
            "_hitIndex",
            "_instigator"
        ];

        if (
            (_target getVariable ["sg2_incapacitated", false]) ||
            {_target getVariable ["sg2_downed_revivable", false]}
        ) exitWith {0};

        private _prevDmg = if (_selection == "" || {_hitIndex < 0}) then {
            damage _target
        } else {
            _target getHitIndex _hitIndex
        };

        // Clamp accidental AI-squadmate friendly fire so existing damage is unchanged.
        if (
            !isNull _source &&
            {_source in units group _target} &&
            {_source != player} &&
            {_source != _target}
        ) exitWith {_prevDmg};

        private _delta = (_damage - _prevDmg) max 0;
        private _scale = missionNamespace getVariable ["SG2_CF_damageScale", 0.50];
        private _scaledDamage = _prevDmg + (_delta * _scale);
        private _projected = (damage _target) max _scaledDamage;

        if (_projected >= 0.88) exitWith {
            if (_target == player) then {
                private _consciousMates = (units group player - [player]) select {
                    !isNull _x &&
                    {alive _x} &&
                    {lifeState _x != "INCAPACITATED"} &&
                    {!(_x getVariable ["sg2_incapacitated", false])} &&
                    {!(_x getVariable ["sg2_downed_revivable", false])}
                };

                if (count _consciousMates > 0) then {
                    if !(_target getVariable ["sg2_downed_revivable", false]) then {
                        _target setVariable ["sg2_downed_revivable", true, true];
                        _target setUnconscious true;
                        _target setCaptive true;
                        [_target] spawn SG2_fnc_aiRevivePlayer;
                    };
                    0.80
                } else {
                    1.0
                };
            } else {
                private _revivesUsed = _target getVariable ["sg2_field_revives_used", 0];
                private _maxRevives = missionNamespace getVariable ["SG2_CF_maxFieldRevives", 1];

                if (_revivesUsed < _maxRevives) then {
                    if !(_target getVariable ["sg2_downed_revivable", false]) then {
                        _target setVariable ["sg2_downed_revivable", true, true];
                        _target setUnconscious true;
                        _target setCaptive true;
                        if (hasInterface) then {
                            hintSilent format ["SG-2: %1 is DOWN! Hold Space to revive.", name _target];
                            private _actionId = [
                                _target,
                                format ["Revive %1", name _target],
                                "\a3\ui_f\data\IGUI\Cfg\holdactions\holdAction_reviveMedic_ca.paa",
                                "\a3\ui_f\data\IGUI\Cfg\holdactions\holdAction_reviveMedic_ca.paa",
                                "_this distance _target < 3.5 && {alive _target} && {_target getVariable ['sg2_downed_revivable', false]}",
                                "_caller distance _target < 3.5 && {alive _target} && {_target getVariable ['sg2_downed_revivable', false]}",
                                {},
                                {},
                                {
                                    params ["_unit", "_caller", "_aid"];
                                    _unit setDamage 0.25;
                                    private _used = _unit getVariable ["sg2_field_revives_used", 0];
                                    _unit setVariable ["sg2_field_revives_used", _used + 1, true];
                                    _unit setVariable ["sg2_downed_revivable", false, true];
                                    _unit setUnconscious false;
                                    _unit setCaptive false;
                                    _unit enableAI "MOVE";
                                    _unit enableAI "PATH";
                                    _unit doFollow player;
                                    [_unit, _aid] call BIS_fnc_holdActionRemove;
                                    if (hasInterface) then {
                                        hintSilent format ["SG-2: %1 patched up and back in the fight.", name _unit];
                                    };
                                },
                                {},
                                [],
                                2.5,
                                10,
                                true,
                                false
                            ] call BIS_fnc_holdActionAdd;
                            _target setVariable ["sg2_revive_action_id", _actionId];
                        };
                    };
                    0.80
                } else {
                    if !(_target getVariable ["sg2_incapacitated", false]) then {
                        _target setVariable ["sg2_incapacitated", true, true];
                        _target setVariable ["sg2_downed_revivable", false, true];
                        _target setUnconscious true;
                        _target setCaptive true;
                        _target allowDamage false;
                        private _msg = format [
                            "SG-2: %1 is INCAPACITATED for the rest of this Episode.",
                            name _target
                        ];
                        if (hasInterface) then {
                            hintSilent _msg;
                            systemChat _msg;
                        };
                    };
                    0.80
                };
            };
        };

        _scaledDamage
    }];

    0
};

SG2_fnc_initSquadQol = {
    if (missionNamespace getVariable ["sg2_cf_qol_initialized", false]) exitWith {true};
    missionNamespace setVariable ["sg2_cf_qol_initialized", true];

    if (!isNull player) then {
        {
            private _mate = _x;
            if (!(_mate getVariable ["sg2_cf_reloaded_eh", false])) then {
                _mate setVariable ["sg2_cf_reloaded_eh", true, false];
                _mate addEventHandler ["Reloaded", {
                    params ["_unit", "_weapon", "_muzzle", "_newMagazine", "_oldMagazine"];
                    if (count _oldMagazine > 0) then {
                        private _magClass = _oldMagazine select 0;
                        if (_magClass != "") then {
                            private _spareCount = {_x == _magClass} count (magazines _unit);
                            if (_spareCount < 2) then {
                                _unit addMagazine _magClass;
                            };
                        };
                    };
                }];
            };
        } forEach (units group player - [player]);
    };

    [] spawn {
        while {true} do {
            sleep 12;
            if (!isNull player && {alive player} && {behaviour player != "COMBAT"}) then {
                private _mates = ([] call SG2_fnc_getConsciousSquadmates) select {
                    behaviour _x != "COMBAT" &&
                    {(_x distance player) > 120}
                };
                {
                    private _catchupPos = player getPos [6, (getDir player) + 170 + (_forEachIndex * 15)];
                    _x setPos _catchupPos;
                    _x doFollow player;
                } forEach _mates;
            };
        };
    };

    if !(missionNamespace getVariable ["sg2_cf_mission_ehs_added", false]) then {
        missionNamespace setVariable ["sg2_cf_mission_ehs_added", true];

        addMissionEventHandler ["EntityKilled", {
            params ["_killed", "_killer", "_instigator"];
            if (
                hasInterface &&
                {missionNamespace getVariable ["SG2_CF_hitFeedback", true]} &&
                {!isNull _killed} &&
                {_killed isKindOf "CAManBase"} &&
                {!isNull player} &&
                {_killed != player} &&
                {_instigator == player || {isNull _instigator && {_killer == player}}} &&
                {(_killed getVariable ["sg2_is_hostile", false]) || {[side group _killed, west] call BIS_fnc_sideIsEnemy}}
            ) then {
                playSound "ClickSoft";
                systemChat format ["SG-2: Target neutralized (%1).", name _killed];
            };
        }];

        addMissionEventHandler ["EntityCreated", {
            params ["_entity"];
            if (!isNull _entity && {_entity isKindOf "CAManBase"}) then {
                [_entity] spawn {
                    params ["_unit"];
                    sleep 0.05;
                    if (!isNull _unit && {alive _unit}) then {
                        [_unit] call SG2_fnc_applyEnemyAiProfile;
                    };
                };
            };
        }];

        addMissionEventHandler ["TeamSwitch", {
            params ["_previousUnit", "_newUnit"];
            if (!isNull _newUnit) then {
                [] call SG2_fnc_applySquadGunplayTuning;
                [_newUnit] call SG2_fnc_attachCombatSurvivability;
            };
        }];
    };

    true
};

SG2_fnc_triggerCheckpointSave = {
    params [["_reason", "", [""]]];
    if (
        !(missionNamespace getVariable ["SG2_CF_autoSave", true]) ||
        {isMultiplayer} ||
        {isNull player} ||
        {!alive player}
    ) exitWith {false};

    if (_reason != "") then {
        diag_log format ["[SG2] Checkpoint saveGame triggered (%1)", _reason];
    };
    saveGame;
    true
};

SG2_fnc_initCombatFeel = {
    if (missionNamespace getVariable ["sg2_cf_initialized", false]) exitWith {true};
    missionNamespace setVariable ["sg2_cf_initialized", true];

    [] call SG2_fnc_initCombatFeelSettings;
    [] call SG2_fnc_applySquadGunplayTuning;

    {
        [_x] call SG2_fnc_applyEnemyAiProfile;
    } forEach allUnits;

    if (!isNull player) then {
        {
            [_x] call SG2_fnc_attachCombatSurvivability;
        } forEach (units group player);
    };

    [] call SG2_fnc_registerSquadKeybinds;
    [] call SG2_fnc_initSquadQol;

    true
};
