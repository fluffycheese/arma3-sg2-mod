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

SG2_fnc_enterYieldedState = {
    params [
        ["_npc", objNull, [objNull]],
        ["_dialogueNodeId", "", [""]]
    ];
    if (isNull _npc) exitWith {false};

    _npc setCaptive true;
    _npc allowDamage false;
    _npc disableAI "AUTOTARGET";
    _npc disableAI "TARGET";
    _npc setUnitPos "MIDDLE";
    _npc setVariable ["sg2_yielded", true, true];

    if (_dialogueNodeId != "") then {
        [_dialogueNodeId] call SG2_fnc_openDialogueNode;
    };

    true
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
