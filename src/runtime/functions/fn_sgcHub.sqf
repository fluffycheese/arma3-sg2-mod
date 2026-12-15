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

        // Ensure protagonist spawns at Level 28 Elevator landing (zone_sgc_elevator) or Briefing entry.
        private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
        private _protagonistId = _meta getOrDefault ["protagonistUnitId", "sg2_mercer"];
        private _protagonist = missionNamespace getVariable [_protagonistId, objNull];
        if (!isNull _protagonist && {"zone_sgc_elevator" in _zones}) then {
            _protagonist setPosATL [1000, 984, 0];
            _protagonist setDir 0;
        };

        // Anchor SGC NPCs and squadmates cleanly at their ep00 hub stations.
        private _stationSpecs = [
            ["npc_hammond", [1000, 1004, 0], 180, true],
            ["sg2_boone", [1025, 993.5, 0], 180, false],
            ["sg2_sterling", [1000, 976, 0], 0, false],
            ["sg2_hale", [1018, 966, 0], 270, false],
            ["npc_fraiser", [980.8, 994, 0], 90, true]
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
        // Briefing Room (zone_sgc_briefing, [1000, 1003, 0])
        // --------------------------------------------------------------------
        [_wallLong, [995.0, 998, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1005.0, 998, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [995.0, 1008, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1000.0, 1008, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1005.0, 1008, 0], 0] call SG2_fnc_spawnHubProp;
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
        // Central Corridor & Elevator Landing (zone_sgc_elevator, [1000, 984, 0])
        // --------------------------------------------------------------------
        [_wallLong, [991.5, 996.5, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [991.5, 988.5, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1009.0, 996.5, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1014.5, 996.5, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1009.0, 988.5, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1014.5, 988.5, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [996.5, 984.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [1003.5, 984.5, 0], 90] call SG2_fnc_spawnHubProp;
        [["Land_PortableLight_double_F"], [997.5, 990.0, 0], 45] call SG2_fnc_spawnHubProp;

        // --------------------------------------------------------------------
        // Infirmary (zone_sgc_infirmary, [982, 994, 0])
        // --------------------------------------------------------------------
        [_wallShort, [988, 989.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallShort, [988, 998.0, 0], 90] call SG2_fnc_spawnHubProp;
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
        // Armory (zone_sgc_armory, [1025, 992, 0])
        // --------------------------------------------------------------------
        [_wallShort, [1018, 987.8, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallShort, [1018, 996.5, 0], 90] call SG2_fnc_spawnHubProp;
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
        // Control Room, 3D Gate Room & MALP Bay (zone_sgc_controlroom / zone_sgc_malpbay)
        // --------------------------------------------------------------------
        [_wallLong, [993, 980, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1007, 980, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [990, 977, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [990, 971.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [990, 966, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [990, 960.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [1010, 977, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [1010, 960.5, 0], 90] call SG2_fnc_spawnHubProp;
        [_wallLong, [992.5, 956, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [997.5, 956, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1002.5, 956, 0], 0] call SG2_fnc_spawnHubProp;
        [_wallLong, [1007.5, 956, 0], 0] call SG2_fnc_spawnHubProp;

        [["Land_VR_CoverObject_01_standHigh_F", "Land_CampingTable_F"], [1000, 976, 0], 0, "sg2_obj_controlroom_console"] call SG2_fnc_spawnHubProp;
        [["Land_CampingTable_F"], [1018, 966, 0], 90, "sg2_obj_malpbay_bench"] call SG2_fnc_spawnHubProp;
        [["Land_RampConcrete_F"], [1000, 966.5, -0.75], 180] call SG2_fnc_spawnHubProp;
        [["Land_PortableLight_double_F"], [995.5, 965.5, 0], 135] call SG2_fnc_spawnHubProp;
        [["Land_PortableLight_double_F"], [1004.5, 965.5, 0], 225] call SG2_fnc_spawnHubProp;
        [["Land_PowerGenerator_F"], [992.5, 960, 0], 90] call SG2_fnc_spawnHubProp;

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
        [[1000, 984, 2.8], [0.80, 0.90, 1.0], [0.22, 0.26, 0.30], 0.7] call SG2_fnc_spawnHubLight;
        [[1025, 992, 2.8], [1.0, 0.86, 0.68], [0.28, 0.22, 0.16], 0.9] call SG2_fnc_spawnHubLight;
        [[1000, 976, 2.8], [0.75, 0.92, 1.0], [0.20, 0.28, 0.34], 0.9] call SG2_fnc_spawnHubLight;
        [[1018, 966, 2.8], [1.0, 0.88, 0.70], [0.26, 0.22, 0.16], 0.9] call SG2_fnc_spawnHubLight;
        [[982, 994, 2.8], [0.82, 0.98, 1.0], [0.24, 0.32, 0.34], 0.9] call SG2_fnc_spawnHubLight;
        [[1000, 962.5, 2.6], [0.15, 0.82, 1.0], [0.06, 0.35, 0.50], 1.8] call SG2_fnc_spawnHubLight;
    };

    true
};

SG2_fnc_setSgcObjectiveWaypoint = {
    params [
        ["_zoneId", "zone_sgc_elevator", [""]],
        ["_nodeId", "", [""]]
    ];

    missionNamespace setVariable ["sg2_pending_zone_id", _zoneId];
    if (_nodeId != "") then {
        missionNamespace setVariable ["sg2_pending_node_id", _nodeId];
    };

    private _targetSpec = switch (_zoneId) do {
        case "zone_sgc_elevator": {
            [[1000, 984, 0], "Answer SGC Intercom Summons", "General Hammond is hailing SG-2 on the Level 28 Elevator intercom."]
        };
        case "zone_sgc_armory": {
            [[1025, 992, 0], "Check In at SGC Armory", "Walk east down the SGC corridor to meet MCPO Marcus Boone in the Armory."]
        };
        case "zone_sgc_controlroom": {
            [[1000, 976, 0], "Meet Dr. Sterling in Control Room", "Walk south to the SGC Control Room overlooking the Stargate."]
        };
        case "zone_sgc_malpbay": {
            [[1018, 966, 0], "Cross Gate Room to MALP Bay", "Walk across the 3D Gate Room floor to meet Capt. Simon Hale in the MALP Maintenance Bay."]
        };
        case "zone_sgc_infirmary": {
            [[982, 994, 0], "Report to SGC Infirmary", "Walk west down the SGC corridor to clear medical with Dr. Janet Fraiser."]
        };
        case "zone_sgc_briefing": {
            [[1000, 1003, 0], "Report to SGC Briefing Room", "Walk north to the Briefing Room Conference Table for General Hammond's mission briefing."]
        };
        case "trig_ep00_observation_finale": {
            [[1000, 1002, 0], "Observation Window Finale", "Step up to the Briefing Room Observation Window with General Hammond."]
        };
        case "trig_gate_transit_abydos": {
            [[1000, 962, 0], "Step Through the Stargate to Abydos", "Walk up the Embarkation Ramp into the glowing cyan Event Horizon."]
        };
        default {
            [[1000, 1003, 0], "Report to SGC Briefing Room", "Walk to the Briefing Room Conference Table."]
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
        ["_defaultNodeId", "ep00_briefing_seminar_open", [""]]
    ];

    if (missionNamespace getVariable [format ["sg2_done_%1", _zoneId], false]) exitWith {
        hintSilent "This SGC station check is already complete. Follow your active HUD waypoint.";
        false
    };

    private _pendingZone = missionNamespace getVariable ["sg2_pending_zone_id", ""];
    if (_pendingZone != "" && {_pendingZone != _zoneId}) exitWith {
        hintSilent "Follow your active SGC HUD waypoint to the next station first.";
        false
    };

    private _pendingNode = missionNamespace getVariable ["sg2_pending_node_id", ""];
    private _savedNodeId = missionNamespace getVariable [format ["sg2_last_node_%1", _zoneId], ""];
    private _nodes = missionNamespace getVariable ["SG2_EP_DIALOGUE_NODES", createHashMap];
    private _targetNodeId = if (_savedNodeId != "" && {_savedNodeId in _nodes}) then {
        _savedNodeId
    } else {
        if (_pendingZone == _zoneId && {_pendingNode != ""} && {_pendingNode in _nodes}) then {
            _pendingNode
        } else {
            _defaultNodeId
        }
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

    private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
    private _entryNodeId = _meta getOrDefault ["entryNodeId", "ep00_elevator_summons"];

    {
        missionNamespace setVariable [format ["sg2_done_%1", _x], false];
    } forEach _zones;
    missionNamespace setVariable ["sg2_observation_finale_fired", false];
    missionNamespace setVariable ["sg2_elevator_opened", false];

    if ("zone_sgc_elevator" in _zones) then {
        ["zone_sgc_elevator", _entryNodeId] call SG2_fnc_setSgcObjectiveWaypoint;
    } else {
        ["zone_sgc_briefing", _entryNodeId] call SG2_fnc_setSgcObjectiveWaypoint;
    };

    if (!hasInterface) exitWith {true};

    [_zones, _entryNodeId] spawn {
        params ["_zones", "_entryNodeId"];
        private _waitLimit = diag_tickTime + 5;
        waitUntil {
            sleep 0.15;
            (!isNull (missionNamespace getVariable ["sg2_obj_conference_table", objNull])) || {diag_tickTime > _waitLimit}
        };

        [missionNamespace getVariable ["sg2_obj_armory_bench", objNull], "Check In with MCPO Boone (Armory)", "zone_sgc_armory", "ep00_armory_boone", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["sg2_boone", objNull], "Speak with MCPO Boone", "zone_sgc_armory", "ep00_armory_boone", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["sg2_obj_controlroom_console", objNull], "Check In with Dr. Sterling (Control Room)", "zone_sgc_controlroom", "ep00_controlroom_sterling", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["sg2_sterling", objNull], "Speak with Dr. Sterling", "zone_sgc_controlroom", "ep00_controlroom_sterling", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["sg2_obj_malpbay_bench", objNull], "Check In with Capt. Hale (MALP Bay)", "zone_sgc_malpbay", "ep00_malpbay_hale", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["sg2_hale", objNull], "Speak with Capt. Hale", "zone_sgc_malpbay", "ep00_malpbay_hale", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["sg2_obj_infirmary_desk", objNull], "Report to Dr. Fraiser (Infirmary)", "zone_sgc_infirmary", "ep00_infirmary_fraiser", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["npc_fraiser", objNull], "Speak with Dr. Fraiser", "zone_sgc_infirmary", "ep00_infirmary_fraiser", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["sg2_obj_conference_table", objNull], "Report for SGC Briefing (Conference Table)", "zone_sgc_briefing", "ep00_briefing_seminar_open", 4.5] call SG2_fnc_attachHubAction;
        [missionNamespace getVariable ["npc_hammond", objNull], "Report to General Hammond", "zone_sgc_briefing", "ep00_briefing_seminar_open", 4.5] call SG2_fnc_attachHubAction;

        // Auto-open Elevator PA summons at spawn when ep00 starts at zone_sgc_elevator.
        if ("zone_sgc_elevator" in _zones && {!(missionNamespace getVariable ["sg2_elevator_opened", false])}) then {
            missionNamespace setVariable ["sg2_elevator_opened", true];
            sleep 0.25;
            [_entryNodeId] call SG2_fnc_openDialogueNode;
        };

        private _stationCheckpoints = [
            ["zone_sgc_armory", [1025, 992, 0], "ep00_armory_boone"],
            ["zone_sgc_controlroom", [1000, 976, 0], "ep00_controlroom_sterling"],
            ["zone_sgc_malpbay", [1018, 966, 0], "ep00_malpbay_hale"],
            ["zone_sgc_infirmary", [982, 994, 0], "ep00_infirmary_fraiser"],
            ["zone_sgc_briefing", [1000, 1003, 0], "ep00_briefing_seminar_open"]
        ];
        private _insideZone = createHashMap;

        while {
            alive player &&
            {!(missionNamespace getVariable ["sg2_gate_transit_fired", false])} &&
            {!(missionNamespace getVariable ["sg2_observation_finale_fired", false])}
        } do {
            sleep 0.35;

            if (isNull (findDisplay 5200) && {isNull (findDisplay 5300)}) then {
                private _pendingZone = missionNamespace getVariable ["sg2_pending_zone_id", ""];
                private _pendingNode = missionNamespace getVariable ["sg2_pending_node_id", ""];

                {
                    _x params ["_zId", "_zPos", "_defaultEntry"];
                    private _dist = player distance2D _zPos;
                    private _wasInside = _insideZone getOrDefault [_zId, false];
                    if (_dist <= 4.2) then {
                        if (
                            !_wasInside &&
                            {_pendingZone == _zId} &&
                            {!(missionNamespace getVariable [format ["sg2_done_%1", _zId], false])}
                        ) then {
                            _insideZone set [_zId, true];
                            private _openId = if (_pendingNode != "") then {_pendingNode} else {_defaultEntry};
                            [_openId] call SG2_fnc_openDialogueNode;
                        };
                    } else {
                        if (_dist > 6.0) then {
                            _insideZone set [_zId, false];
                        };
                    };
                } forEach _stationCheckpoints;
            };
        };
    };

    true
};
