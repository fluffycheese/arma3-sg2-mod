// Stargate SG-2: Engagement Posture, Garrison Alert, Yielded State, and Incapacitated Handlers

SG2_fnc_setZonePosture = {
    params [
        ["_zoneId", "", [""]],
        ["_posture", "First Contact", [""]]
    ];
    if (_zoneId == "") exitWith {false};

    private _validPostures = ["First Contact", "Covert", "Hostile"];
    if !(_posture in _validPostures) exitWith {
        diag_log format ["[SG2] Invalid Engagement Posture '%1' for zone %2", _posture, _zoneId];
        false
    };

    missionNamespace setVariable [format ["sg2_zone_posture_%1", _zoneId], _posture];

    private _combatMode = switch (_posture) do {
        case "First Contact": {"BLUE"};
        case "Covert": {"YELLOW"};
        case "Hostile": {"RED"};
        default {"BLUE"};
    };
    private _behaviour = switch (_posture) do {
        case "First Contact": {"SAFE"};
        case "Covert": {"AWARE"};
        case "Hostile": {"COMBAT"};
        default {"AWARE"};
    };

    {
        if ((_x getVariable ["sg2_zone_id", ""]) == _zoneId) then {
            private _grp = group _x;
            _grp setCombatMode _combatMode;
            _grp setBehaviour _behaviour;
        };
    } forEach allUnits;

    true
};

SG2_fnc_triggerGarrisonAlert = {
    params [["_zoneId", "", [""]]];
    if (_zoneId == "") exitWith {false};

    [_zoneId, "Hostile"] call SG2_fnc_setZonePosture;
    missionNamespace setVariable [format ["sg2_garrison_alert_%1", _zoneId], true];

    if (!isNil "CBA_fnc_localEvent") then {
        ["SG2_GarrisonAlert", [_zoneId]] call CBA_fnc_localEvent;
    };

    true
};

SG2_fnc_registerYieldedLeader = {
    params [
        ["_npc", objNull, [objNull]],
        ["_dialogueNodeId", "", [""]],
        ["_escortGroup", grpNull, [grpNull, []]]
    ];
    if (isNull _npc) exitWith {false};

    _npc setVariable ["sg2_yield_dialogue_node", _dialogueNodeId, true];

    private _escorts = if (_escortGroup isEqualType grpNull) then {
        if (isNull _escortGroup) then {[]} else {(units _escortGroup) - [_npc]}
    } else {
        _escortGroup - [_npc]
    };
    _npc setVariable ["sg2_yield_escorts", _escorts, false];

    if !(_npc getVariable ["sg2_yield_damage_eh_attached", false]) then {
        _npc setVariable ["sg2_yield_damage_eh_attached", true, false];
        _npc addEventHandler ["HandleDamage", {
            params ["_target", "_selection", "_damage"];
            if (_target getVariable ["sg2_yielded", false]) exitWith {0};
            private _projected = (damage _target) max _damage;
            if (_projected >= 0.70) exitWith {
                if !(_target getVariable ["sg2_yielded", false]) then {
                    [_target, _target getVariable ["sg2_yield_dialogue_node", ""]] call SG2_fnc_enterYieldedState;
                };
                0.70
            };
            _damage
        }];
    };

    {
        if (!isNull _x && {!(_x getVariable ["sg2_yield_escort_eh_attached", false])}) then {
            _x setVariable ["sg2_yield_escort_eh_attached", true, false];
            _x setVariable ["sg2_yield_leader_ref", _npc, false];
            _x addEventHandler ["Killed", {
                params ["_killed"];
                private _leader = _killed getVariable ["sg2_yield_leader_ref", objNull];
                if (isNull _leader || {!alive _leader} || {_leader getVariable ["sg2_yielded", false]}) exitWith {};
                private _allEscorts = _leader getVariable ["sg2_yield_escorts", []];
                private _remaining = _allEscorts select {!isNull _x && {alive _x}};
                if (count _remaining == 0) then {
                    [_leader, _leader getVariable ["sg2_yield_dialogue_node", ""]] call SG2_fnc_enterYieldedState;
                };
            }];
        };
    } forEach _escorts;

    true
};

SG2_fnc_enterYieldedState = {
    params [
        ["_npc", objNull, [objNull]],
        ["_dialogueNodeId", "", [""]],
        ["_autoOpen", false, [true]]
    ];
    if (isNull _npc) exitWith {false};

    if (_dialogueNodeId != "") then {
        _npc setVariable ["sg2_yield_dialogue_node", _dialogueNodeId, true];
    };

    if !(_npc getVariable ["sg2_yielded", false]) then {
        private _primary = primaryWeapon _npc;
        private _handgun = handgunWeapon _npc;
        if (_primary != "" || {_handgun != ""}) then {
            private _holder = createVehicle ["GroundWeaponHolder", getPosATL _npc, [], 0, "CAN_COLLIDE"];
            if (_primary != "") then {
                _holder addWeaponCargoGlobal [_primary, 1];
            };
            if (_handgun != "") then {
                _holder addWeaponCargoGlobal [_handgun, 1];
            };
        };
        removeAllWeapons _npc;

        doStop _npc;
        _npc setCaptive true;
        _npc allowDamage false;
        _npc disableAI "AUTOTARGET";
        _npc disableAI "TARGET";
        _npc disableAI "MOVE";
        _npc setUnitPos "MIDDLE";
        _npc switchMove "AmovPercMstpSsurWnonDnon";
        _npc setVariable ["sg2_yielded", true, true];

        if (!isNil "SG2_fnc_triggerLeaderCommandDisruption") then {
            private _escorts = _npc getVariable ["sg2_yield_escorts", []];
            if (count _escorts > 0) then {
                [_npc, _escorts] call SG2_fnc_triggerLeaderCommandDisruption;
            } else {
                [_npc, group _npc] call SG2_fnc_triggerLeaderCommandDisruption;
            };
        };
    };

    private _resolvedNodeId = _npc getVariable ["sg2_yield_dialogue_node", _dialogueNodeId];
    if (_autoOpen && {_resolvedNodeId != ""}) exitWith {
        [_resolvedNodeId] call SG2_fnc_openDialogueNode;
        true
    };

    if (_resolvedNodeId != "" && {!(_npc getVariable ["sg2_yield_action_added", false])}) then {
        private _actionId = _npc addAction [
            "Interrogate Yielded Leader",
            {
                params ["_target"];
                private _nodeId = _target getVariable ["sg2_yield_dialogue_node", ""];
                if (_nodeId != "") then {
                    [_nodeId] call SG2_fnc_openDialogueNode;
                };
            },
            nil,
            1.5,
            true,
            true,
            "",
            "alive _target && {_target getVariable ['sg2_yielded', false]} && {!(_target getVariable ['sg2_yield_resolved', false])}",
            4
        ];
        _npc setVariable ["sg2_yield_action_id", _actionId, false];
        _npc setVariable ["sg2_yield_action_added", true, false];
    };

    true
};

SG2_fnc_resolveYieldedLeader = {
    params [
        ["_npc", objNull, [objNull]],
        ["_outcome", "spare", [""]]
    ];
    if (isNull _npc) exitWith {false};

    private _actionId = _npc getVariable ["sg2_yield_action_id", -1];
    if (_actionId >= 0) then {
        _npc removeAction _actionId;
        _npc setVariable ["sg2_yield_action_id", -1, false];
    };

    private _norm = toLower _outcome;
    switch (_norm) do {
        case "spare": {
            _npc setVariable ["sg2_yield_resolved", true, true];
            _npc setVariable ["sg2_yield_outcome", "spare", true];
            _npc setCaptive true;
            _npc allowDamage false;
            _npc disableAI "AUTOTARGET";
            _npc disableAI "TARGET";
            _npc disableAI "MOVE";
            _npc setUnitPos "MIDDLE";
            _npc switchMove "AmovPercMstpSsurWnonDnon";
            true
        };
        case "execute": {
            _npc setVariable ["sg2_yield_resolved", true, true];
            _npc setVariable ["sg2_yield_outcome", "execute", true];
            _npc setCaptive false;
            _npc allowDamage true;
            _npc setDamage 1;
            true
        };
        default {
            diag_log format ["[SG2] Invalid yielded leader outcome '%1'", _outcome];
            false
        };
    }
};

SG2_fnc_handleSquadmateDamage = {
    params [["_unit", objNull, [objNull]]];
    if (isNull _unit) exitWith {-1};
    if (!isNil "SG2_fnc_attachCombatSurvivability") exitWith {
        [_unit] call SG2_fnc_attachCombatSurvivability
    };
    if (_unit getVariable ["sg2_damage_handler_attached", false]) exitWith {-1};

    _unit setVariable ["sg2_damage_handler_attached", true, false];
    _unit addEventHandler ["HandleDamage", {
        params ["_target", "_selection", "_damage"];
        private _projected = (damage _target) max _damage;
        if (_projected >= 0.90) then {
            _target setVariable ["sg2_incapacitated", true, true];
            _target setCaptive true;
            _target setUnconscious true;
            0.85
        } else {
            _damage
        };
    }];

    0
};
