// Stargate SG-2: 3D SGC Hub Facility Builder, Waypoints, and Zone Proximity Triggers (ep00)

SG2_fnc_resolveVehicleClass = {
    params [["_candidates", [], [[]]]];
    private _resolved = "";
    {
        if (_x != "" && {isClass (configFile >> "CfgVehicles" >> _x)}) exitWith {
            _resolved = _x;
        };
    } forEach _candidates;
    _resolved
};

SG2_fnc_spawnHubProp = {
    params [
        ["_candidates", [], [[]]],
        ["_pos", [0, 0, 0], [[]]],
        ["_dir", 0, [0]],
        ["_varName", "", [""]],
        ["_texture", "", [""]],
        ["_enableSim", false, [true]]
    ];

    private _cls = [_candidates] call SG2_fnc_resolveVehicleClass;
    if (_cls == "") exitWith {objNull};

    private _obj = createVehicle [_cls, _pos, [], 0, "CAN_COLLIDE"];
    if (isNull _obj) exitWith {objNull};

    _obj setDir _dir;
    _obj setPosATL _pos;
    _obj allowDamage false;

    if (!_enableSim) then {
        _obj enableSimulationGlobal false;
    };
    if (_texture != "") then {
        _obj setObjectTextureGlobal [0, _texture];
    };
    if (_varName != "") then {
        missionNamespace setVariable [_varName, _obj, true];
    };

    _obj
};

SG2_fnc_spawnHubLight = {
    params [
        ["_pos", [0, 0, 2.6], [[]]],
        ["_color", [1.0, 0.9, 0.75], [[]]],
        ["_ambient", [0.25, 0.22, 0.18], [[]]],
        ["_brightness", 0.9, [0]]
    ];

    if (!hasInterface) exitWith {objNull};

    private _light = "#lightpoint" createVehicleLocal _pos;
    if (isNull _light) exitWith {objNull};

    _light setPosATL _pos;
    _light setLightColor _color;
    _light setLightAmbient _ambient;
    _light setLightBrightness _brightness;
    _light setLightUseFlare false;
    _light setLightDayLight true;

    _light
};

SG2_fnc_buildSgcHubFacility = {
    private _entities = missionNamespace getVariable ["SG2_EP_SPATIAL_ENTITIES", createHashMap];
    private _zones = _entities getOrDefault ["zones", []];
    if !("zone_sgc_briefing" in _zones) exitWith {false};

    if (isServer && {!(missionNamespace getVariable ["sg2_sgc_hub_built", false])}) then {
        missionNamespace setVariable ["sg2_sgc_hub_built", true, true];

        private _wallLong = ["Land_CncWall4_F", "Land_CncWall1_F"];
        private _wallShort = ["Land_CncWall1_F", "Land_CncWall4_F"];

        // Ensure protagonist spawns in the central corridor facing north toward Briefing Room doorway.
        private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
        private _protagonistId = _meta getOrDefault ["protagonistUnitId", "sg2_mercer"];
        private _protagonist = missionNamespace getVariable [_protagonistId, objNull];
        if (!isNull _protagonist && {(_protagonist distance2D [1000, 1002.5, 0]) < 6.0}) then {
            _protagonist setPosATL [1000, 992, 0];
            _protagonist setDir 0;
        };

        // Anchor SGC NPCs and unattached squadmates cleanly at their hub stations.
        private _stationSpecs = [
            ["npc_hammond", [1000, 1004, 0], 180, true],
            ["sg2_sterling", [1002.5, 1002.5, 0], 270, false],
            ["npc_fraiser", [980.8, 994, 0], 90, true],
            ["sg2_hale", [1024, 993.5, 0], 180, false],
            ["sg2_boone", [1026, 993.5, 0], 180, false]
        ];
        {
            _x params ["_unitVar", "_unitPos", "_unitDir", "_invuln"];
            private _unit = missionNamespace getVariable [_unitVar, objNull];
            if (!isNull _unit) then {
                _unit setPosATL _unitPos;
                _unit setDir _unitDir;
                _unit disableAI "MOVE";
                _unit disableAI "PATH";
                _unit setUnitPos "UP";
                doStop _unit;
                if (_invuln) then {
                    _unit allowDamage false;
                };
            };
        } forEach _stationSpecs;

        // --------------------------------------------------------------------
        // Stop 1: Briefing Room (zone_sgc_briefing, [1000, 1003, 0])
        // --------------------------------------------------------------------
        // South doorway open across X = 997.5..1002.5
        [_wallLong, [995.0, 998, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1005.0, 998, 0], 0] call SG2_fnc_spawnHubProp;
        // North wall
        [_wallLong, [995.0, 1008, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1000.0, 1008, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1005.0, 1008, 0], 0] call SG2_fnc_spawnHubProp;
        // West and East walls
        [_wallLong, [993, 1000.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [993, 1005.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [1007, 1000.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [1007, 1005.5, 0], 90] call SG2_fnc_spawnHubProp;

        [["Land_CampingTable_F"], [1000, 1002.5, 0], 0, "sg2_obj_conference_table"] call SG2_fnc_spawnHubProp;
        [["Land_CampingChair_V2_F"], [998.6, 1002.5, 0], 90] call SG2_fnc_spawnHubProp;
        [["Land_CampingChair_V2_F"], [1001.4, 1002.5, 0], 270] call SG2_fnc_spawnHubProp;
        [["Land_CampingChair_V2_F"], [1000, 1001.2, 0], 0] call SG2_fnc_spawnHubProp;
        [["Land_CampingChair_V2_F"], [999.0, 1003.8, 0], 180] call SG2_fnc_spawnHubProp;
        [["Land_MapBoard_F", "MapBoard_altis_F", "MapBoard_stratis_F"], [1000, 1006, 0], 180] call SG2_fnc_spawnHubProp;
        [["Land_PortableLight_double_F"], [994.5, 1006.5, 0], 135] call SG2_fnc_spawnHubProp;

        // --------------------------------------------------------------------
        // Central Corridor Hub ([1000, 992, 0]) Connecting All SGC Wings
        // --------------------------------------------------------------------
        // West wing corridor toward Infirmary (X = 988)
        [_wallLong, [991.5, 996.5, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [991.5, 988.5, 0], 0] call SG2_fnc_spawnHubProp;
        // East wing corridor toward Armory (X = 1018)
        [_wallLong, [1009.0, 996.5, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1014.5, 996.5, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1009.0, 988.5, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1014.5, 988.5, 0], 0] call SG2_fnc_spawnHubProp;
        // South corridor toward Gate Room (Y = 980)
        [_wallLong, [996.5, 984.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [1003.5, 984.5, 0], 90] call SG2_fnc_spawnHubProp;
        [["Land_PortableLight_double_F"], [997.5, 990.0, 0], 45] call SG2_fnc_spawnHubProp;

        // --------------------------------------------------------------------
        // Stop 2A: Infirmary (zone_sgc_infirmary, [982, 994, 0])
        // --------------------------------------------------------------------
        // East doorway open across Y = 990.5..997
        [_wallShort, [988, 989.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallShort, [988, 998.0, 0], 90] call SG2_fnc_spawnHubProp;
        // West, North, South walls
        [_wallLong, [976, 991.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [976, 996.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [978.5, 999, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [983.5, 999, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallShort, [987.0, 999, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [978.5, 989, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [983.5, 989, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallShort, [987.0, 989, 0], 0] call SG2_fnc_spawnHubProp;

        [["Land_CampingTable_F"], [982, 994, 0], 90, "sg2_obj_infirmary_desk"] call SG2_fnc_spawnHubProp;
        [["Land_Stretcher_01_F", "Land_Sleeping_bag_blue_F", "Land_Sleeping_bag_F"], [979.5, 996, 0], 0] call SG2_fnc_spawnHubProp;
        [["Box_NATO_Support_F"], [978.5, 991.5, 0], 45] call SG2_fnc_spawnHubProp;

        // --------------------------------------------------------------------
        // Stop 2B: Armory (zone_sgc_armory, [1025, 992, 0])
        // --------------------------------------------------------------------
        // West doorway open across Y = 989..995.5
        [_wallShort, [1018, 987.8, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallShort, [1018, 996.5, 0], 90] call SG2_fnc_spawnHubProp;
        // East, North, South walls
        [_wallLong, [1031, 989.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [1031, 994.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [1020.5, 997, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1025.5, 997, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1029.5, 997, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1020.5, 987, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1025.5, 987, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1029.5, 987, 0], 0] call SG2_fnc_spawnHubProp;

        [["Land_CampingTable_F"], [1025, 992, 0], 0, "sg2_obj_armory_bench"] call SG2_fnc_spawnHubProp;
        [["Box_NATO_Ammo_F"], [1028.5, 994.5, 0], 270] call SG2_fnc_spawnHubProp;
        [["Box_NATO_Ammo_F"], [1028.5, 989.5, 0], 270] call SG2_fnc_spawnHubProp;
        [["Box_NATO_Support_F"], [1022.5, 995.5, 0], 180] call SG2_fnc_spawnHubProp;
        [["Land_PowerGenerator_F"], [1029.5, 992, 0], 270] call SG2_fnc_spawnHubProp;

        // --------------------------------------------------------------------
        // Stop 3: Gate Room & Embarkation Ramp (zone_sgc_gateroom)
        // --------------------------------------------------------------------
        // North wall leaving X = 996..1004 corridor open
        [_wallLong, [993, 980, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1007, 980, 0], 0] call SG2_fnc_spawnHubProp;
        // West, East, and South walls
        [_wallLong, [990, 977, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [990, 971.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [990, 966, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [990, 960.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [1010, 977, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [1010, 971.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [1010, 966, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [1010, 960.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [992.5, 956, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [997.5, 956, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1002.5, 956, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1007.5, 956, 0], 0] call SG2_fnc_spawnHubProp;

        [["Land_VR_CoverObject_01_standHigh_F", "Land_CampingTable_F"], [996.2, 970, 0], 90, "sg2_obj_gateroom_console"] call SG2_fnc_spawnHubProp;
        [["Land_RampConcrete_F"], [1000, 966.5, -0.75], 180] call SG2_fnc_spawnHubProp;
        [["Land_PortableLight_double_F"], [995.5, 965.5, 0], 135] call SG2_fnc_spawnHubProp;
        [["Land_PortableLight_double_F"], [1004.5, 965.5, 0], 225] call SG2_fnc_spawnHubProp;
        [["Land_PowerGenerator_F"], [992.5, 960, 0], 90] call SG2_fnc_spawnHubProp;

        // Optional Stargate Workshop asset check; otherwise build 3D ring arch and glowing Event Horizon.
        private _workshopGate = [["SGA_Stargate", "SGC_Stargate", "sg_stargate", "Land_Stargate_F"]] call SG2_fnc_resolveVehicleClass;
        if (_workshopGate != "") then {
            [[_workshopGate], [1000, 961.5, 0], 0] call SG2_fnc_spawnHubProp;
        } else {
            private _naquadahTex = "#(rgb,8,8,3)color(0.16,0.19,0.23,1)";
            private _chevronTex = "#(rgb,8,8,3)color(1.0,0.52,0.10,1)";
            private _horizonTex = "#(argb,8,8,3)color(0.15,0.82,1.0,0.88)";

            for "_i" from 0 to 15 do {
                private _angle = _i * 22.5;
                private _rx = 1000 + 3.2 * (cos _angle);
                private _rz = 3.0 + 3.2 * (sin _angle);
                if (_rz >= 0.5) then {
                    [["Sign_Sphere100cm_F"], [_rx, 961.5, _rz], 0, "", _naquadahTex] call SG2_fnc_spawnHubProp;
                };
            };

            {
                private _cx = 1000 + 3.5 * (cos _x);
                private _cz = 3.0 + 3.5 * (sin _x);
                [["Sign_Sphere25cm_F", "Sign_Sphere100cm_F"], [_cx, 961.6, _cz], 0, "", _chevronTex] call SG2_fnc_spawnHubProp;
            } forEach [15, 45, 75, 90, 105, 135, 165];

            // Glowing cyan Event Horizon puddle inside the ring (non-colliding helper spheres)
            {
                [["Sign_Sphere100cm_F"], _x, 0, "", _horizonTex] call SG2_fnc_spawnHubProp;
            } forEach [
                [1000, 961.5, 2.2],
                [998.8, 961.5, 2.2],
                [1001.2, 961.5, 2.2],
                [1000, 961.5, 3.4],
                [1000, 961.5, 1.0]
            ];
        };
    };

    if (hasInterface && {!(missionNamespace getVariable ["sg2_sgc_lights_built", false])}) then {
        missionNamespace setVariable ["sg2_sgc_lights_built", true];
        [[1000, 1003, 2.8], [1.0, 0.88, 0.72], [0.30, 0.25, 0.18], 0.9] call SG2_fnc_spawnHubLight;
        [[1000, 992, 2.8], [0.80, 0.90, 1.0], [0.22, 0.26, 0.30], 0.7] call SG2_fnc_spawnHubLight;
        [[982, 994, 2.8], [0.82, 0.98, 1.0], [0.24, 0.32, 0.34], 0.9] call SG2_fnc_spawnHubLight;
        [[1025, 992, 2.8], [1.0, 0.86, 0.68], [0.28, 0.22, 0.16], 0.9] call SG2_fnc_spawnHubLight;
        [[1000, 962.5, 2.6], [0.15, 0.82, 1.0], [0.06, 0.35, 0.50], 1.8] call SG2_fnc_spawnHubLight;
    };

    true
};

SG2_fnc_setSgcObjectiveWaypoint = {
    params [
        ["_zoneId", "zone_sgc_briefing", [""]],
        ["_nodeId", "", [""]]
    ];

    missionNamespace setVariable ["sg2_pending_zone_id", _zoneId];
    if (_nodeId != "") then {
        missionNamespace setVariable ["sg2_pending_node_id", _nodeId];
    };

    private _targetSpec = switch (_zoneId) do {
        case "zone_sgc_briefing": {
            [[1000, 1002.5, 0], "Report to SGC Briefing Room", "Walk north to the Briefing Room Conference Table to meet General Hammond and Dr. Sterling."]
        };
        case "zone_sgc_infirmary": {
            [[982, 994, 0], "Report to SGC Infirmary", "Walk west down the SGC corridor to clear medical with Dr. Janet Fraiser."]
        };
        case "zone_sgc_armory": {
            [[1025, 992, 0], "Rally SG-2 in the Armory", "Walk east down the SGC corridor to link up with Captain Hale and Master Chief Boone."]
        };
        case "zone_sgc_gateroom": {
            [[1000, 970, 0], "Form Up on Gate Room Ramp", "Walk south to the Gate Room Embarkation Ramp for final pre-transit readiness."]
        };
        case "trig_gate_transit_abydos": {
            [[1000, 962, 0], "Step Through the Stargate to Abydos", "Walk up the Embarkation Ramp into the glowing cyan Event Horizon."]
        };
        default {
            [[1000, 1002.5, 0], "Report to SGC Briefing Room", "Walk to the Briefing Room Conference Table."]
        };
    };

    _targetSpec params ["_pos", "_title", "_desc"];

    if (hasInterface) then {
        if ((getMarkerType "sg2_active_objective_marker") == "") then {
            createMarkerLocal ["sg2_active_objective_marker", _pos];
        };
        "sg2_active_objective_marker" setMarkerPosLocal _pos;
        "sg2_active_objective_marker" setMarkerTypeLocal "mil_objective";
        "sg2_active_objective_marker" setMarkerColorLocal "ColorCyan";
        "sg2_active_objective_marker" setMarkerTextLocal _title;

        if (!isNil "BIS_fnc_taskCreate" && {!isNil "BIS_fnc_taskExists"}) then {
            if !(["sg2_task_active_objective"] call BIS_fnc_taskExists) then {
                [player, "sg2_task_active_objective", [_desc, _title, ""], _pos, "ASSIGNED", 1, true, "meet"] call BIS_fnc_taskCreate;
            } else {
                ["sg2_task_active_objective", _pos] call BIS_fnc_taskSetDestination;
                ["sg2_task_active_objective", [_desc, _title, ""]] call BIS_fnc_taskSetDescription;
                ["sg2_task_active_objective", "ASSIGNED", true] call BIS_fnc_taskSetState;
            };
        };

        hintSilent format ["SGC OBJECTIVE: %1\n%2", _title, _desc];
    };

    true
};

SG2_fnc_openZoneDialogueFallback = {
    params [
        ["_zoneId", "zone_sgc_briefing", [""]],
        ["_defaultNodeId", "ep00_briefing_orders", [""]]
    ];

    if (_zoneId != "zone_sgc_briefing" && {!(missionNamespace getVariable ["sg2_briefing_done", false])}) exitWith {
        hintSilent "Complete your SGC Briefing with General Hammond first.";
        false
    };

    private _doneVar = switch (_zoneId) do {
        case "zone_sgc_briefing": {"sg2_briefing_done"};
        case "zone_sgc_infirmary": {"sg2_infirmary_done"};
        case "zone_sgc_armory": {"sg2_armory_done"};
        case "zone_sgc_gateroom": {"sg2_gateroom_done"};
        default {""};
    };

    if (_doneVar != "" && {missionNamespace getVariable [_doneVar, false]}) exitWith {
        hintSilent "This SGC station check is already complete. Follow your active HUD waypoint.";
        false
    };

    private _savedNodeId = missionNamespace getVariable [format ["sg2_last_node_%1", _zoneId], ""];
    private _nodes = missionNamespace getVariable ["SG2_EP_DIALOGUE_NODES", createHashMap];
    private _targetNodeId = if (_savedNodeId != "" && {_savedNodeId in _nodes}) then {
        _savedNodeId
    } else {
        _defaultNodeId
    };

    [_targetNodeId] call SG2_fnc_openDialogueNode
};

SG2_fnc_attachHubAction = {
    params [
        ["_obj", objNull, [objNull]],
        ["_title", "", [""]],
        ["_zoneId", "", [""]],
        ["_entryNodeId", "", [""]],
        ["_dist", 4.5, [0]]
    ];
    if (isNull _obj) exitWith {false};
    if (_obj getVariable ["sg2_hub_action_attached", false]) exitWith {false};
    _obj setVariable ["sg2_hub_action_attached", true];

    _obj addAction [
        _title,
        {
            params ["_target", "_caller", "_actionId", "_args"];
            _args call SG2_fnc_openZoneDialogueFallback;
        },
        [_zoneId, _entryNodeId],
        1.5,
        true,
        true,
        "",
        format ["_this distance _target < %1", _dist]
    ];
    true
};

SG2_fnc_initSgcZoneTriggers = {
    private _entities = missionNamespace getVariable ["SG2_EP_SPATIAL_ENTITIES", createHashMap];
    private _zones = _entities getOrDefault ["zones", []];
    if !("zone_sgc_briefing" in _zones) exitWith {false};

    missionNamespace setVariable ["sg2_briefing_started", false];
    missionNamespace setVariable ["sg2_briefing_done", false];
    missionNamespace setVariable ["sg2_infirmary_done", false];
    missionNamespace setVariable ["sg2_armory_done", false];
    missionNamespace setVariable ["sg2_gateroom_done", false];
    missionNamespace setVariable ["sg2_ready_for_gate_transit", false];

    ["zone_sgc_briefing", "ep00_briefing_orders"] call SG2_fnc_setSgcObjectiveWaypoint;

    if (!hasInterface) exitWith {true};

    [] spawn {
        private _waitLimit = diag_tickTime + 5;
        waitUntil {
            sleep 0.1;
            (!isNull (missionNamespace getVariable ["sg2_obj_conference_table", objNull])) || {diag_tickTime > _waitLimit}
        };

        [missionNamespace getVariable ["sg2_obj_conference_table", objNull], "Open SGC Briefing (Conference Table)", "zone_sgc_briefing", "ep00_briefing_orders", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["npc_hammond", objNull], "Report for SGC Briefing", "zone_sgc_briefing", "ep00_briefing_orders", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["sg2_obj_infirmary_desk", objNull], "Report to Dr. Fraiser (Infirmary)", "zone_sgc_infirmary", "ep00_infirmary_arrival", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["npc_fraiser", objNull], "Speak with Dr. Fraiser", "zone_sgc_infirmary", "ep00_infirmary_arrival", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["sg2_obj_armory_bench", objNull], "Rally SG-2 at Armory Workbench", "zone_sgc_armory", "ep00_armory_arrival", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["sg2_hale", objNull], "Speak with Captain Hale", "zone_sgc_armory", "ep00_armory_arrival", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["sg2_obj_gateroom_console", objNull], "Conduct Gate Room Ramp Check", "zone_sgc_gateroom", "ep00_gateroom_arrival", 5.5] call SG2_fnc_attachHubAction;

        private _inInfirmaryZone = false;
        private _inArmoryZone = false;
        private _inGateroomZone = false;

        while {alive player && {!(missionNamespace getVariable ["sg2_gate_transit_fired", false])}} do {
            sleep 0.35;

            if (isNull (findDisplay 5200) && {isNull (findDisplay 5300)}) then {
                // Stop 1: Conference Table [1000, 1002.5, 0]
                if (!(missionNamespace getVariable ["sg2_briefing_started", false]) && {(player distance2D [1000, 1002.5, 0]) <= 4.2}) then {
                    missionNamespace setVariable ["sg2_briefing_started", true];
                    ["ep00_briefing_orders"] call SG2_fnc_openDialogueNode;
                } else {
                    // Stop 2A: Infirmary Desk [982, 994, 0]
                    private _distInfirmary = player distance2D [982, 994, 0];
                    if (_distInfirmary <= 4.2) then {
                        if (
                            (missionNamespace getVariable ["sg2_briefing_done", false]) &&
                            {!(missionNamespace getVariable ["sg2_infirmary_done", false])} &&
                            {!_inInfirmaryZone}
                        ) then {
                            _inInfirmaryZone = true;
                            ["ep00_infirmary_arrival"] call SG2_fnc_openDialogueNode;
                        };
                    } else {
                        if (_distInfirmary > 6.0) then {
                            _inInfirmaryZone = false;
                        };
                    };

                    // Stop 2B: Armory Workbench [1025, 992, 0]
                    private _distArmory = player distance2D [1025, 992, 0];
                    if (_distArmory <= 4.2) then {
                        if (
                            (missionNamespace getVariable ["sg2_briefing_done", false]) &&
                            {!(missionNamespace getVariable ["sg2_armory_done", false])} &&
                            {!_inArmoryZone}
                        ) then {
                            _inArmoryZone = true;
                            ["ep00_armory_arrival"] call SG2_fnc_openDialogueNode;
                        };
                    } else {
                        if (_distArmory > 6.0) then {
                            _inArmoryZone = false;
                        };
                    };

                    // Stop 3: Gate Room Ramp [1000, 970, 0]
                    private _distGateroom = player distance2D [1000, 970, 0];
                    if (_distGateroom <= 4.2) then {
                        if (
                            (missionNamespace getVariable ["sg2_briefing_done", false]) &&
                            {!(missionNamespace getVariable ["sg2_gateroom_done", false])} &&
                            {!_inGateroomZone}
                        ) then {
                            _inGateroomZone = true;
                            ["ep00_gateroom_arrival"] call SG2_fnc_openDialogueNode;
                        };
                    } else {
                        if (_distGateroom > 6.0) then {
                            _inGateroomZone = false;
                        };
                    };

                    // Outbound Gate Transit fallback if trig_gate_transit_abydos fired early while guarded
                    if (
                        (missionNamespace getVariable ["sg2_ready_for_gate_transit", false]) &&
                        {!(missionNamespace getVariable ["sg2_gate_transit_fired", false])} &&
                        {(player distance2D [1000, 962, 0]) <= 3.0}
                    ) then {
                        [] call SG2_fnc_onGateTransit;
                    };
                };
            };
        };
    };

    true
};
