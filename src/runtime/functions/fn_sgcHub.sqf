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

    private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
    private _protagonistId = _meta getOrDefault ["protagonistUnitId", "sg2_mercer"];
    private _sgcBase = if (!isNil "SG2_fnc_findSgcBase") then {[] call SG2_fnc_findSgcBase} else {objNull};

    // Real 2-floor SGC Hub present (sga_sgc_base): keep stamped mission.sqm positions and retire legacy greybox.
    if (!isNull _sgcBase) exitWith {
        if (isServer && {!(missionNamespace getVariable ["sg2_sgc_hub_built", false])}) then {
            missionNamespace setVariable ["sg2_sgc_hub_built", true, true];

            private _protagonist = missionNamespace getVariable [_protagonistId, objNull];
            if (!isNull _protagonist) then {
                _protagonist allowDamage false;
            };

            if ("zone_sgc_elevator" in _zones) then {
                {
                    private _unit = missionNamespace getVariable [_x, objNull];
                    if (!isNull _unit && {!isPlayer _unit}) then {
                        _unit setVariable ["sg2_stationed_in_sgc", true, true];
                        _unit disableAI "MOVE";
                        _unit disableAI "PATH";
                        _unit setBehaviour "SAFE";
                        (group _unit) setBehaviour "SAFE";
                        (group _unit) setCombatMode "BLUE";
                        _unit setUnitPos "UP";
                        doStop _unit;
                        if (primaryWeapon _unit != "") then {
                            _unit action ["WeaponOnBack", _unit];
                        };
                    };
                } forEach ["sg2_boone", "sg2_sterling", "sg2_hale"];
            };

            if (!isNil "SG2_fnc_initSgcAmbientCrew") then {
                [] call SG2_fnc_initSgcAmbientCrew;
            };
            if (!isNil "SG2_fnc_initSgcHibernation") then {
                [] spawn SG2_fnc_initSgcHibernation;
            };
        };

        if (hasInterface && {!(missionNamespace getVariable ["sg2_sgc_client_initialized", false])}) then {
            missionNamespace setVariable ["sg2_sgc_client_initialized", true];
            if (!isNil "SG2_fnc_initPlayerMovement") then {
                [] call SG2_fnc_initPlayerMovement;
            };
            if (!isNil "SG2_fnc_initStoryCrewNameplates") then {
                [] call SG2_fnc_initStoryCrewNameplates;
            };
            if (!isNil "SG2_fnc_startSgcAmbience") then {
                [] spawn SG2_fnc_startSgcAmbience;
            };
            if (!isNil "SG2_fnc_initSgcLighting") then {
                [] spawn SG2_fnc_initSgcLighting;
            };
        };

        true
    };

    if (isServer && {!(missionNamespace getVariable ["sg2_sgc_hub_built", false])}) then {
        missionNamespace setVariable ["sg2_sgc_hub_built", true, true];

        private _wallLong = ["Land_CncWall4_F", "Land_CncWall1_F"];
        private _wallShort = ["Land_CncWall1_F", "Land_CncWall4_F"];

        // Fallback greybox layout when sga_sgc_base is absent.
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

SG2_fnc_relocateSg2ToBriefingPodium = {
    if (missionNamespace getVariable ["sg2_relocated_to_briefing_podium", false]) exitWith {false};
    missionNamespace setVariable ["sg2_relocated_to_briefing_podium", true, true];

    private _sgcBase = if (!isNil "SG2_fnc_findSgcBase") then {[] call SG2_fnc_findSgcBase} else {objNull};
    private _podiumSpecs = [
        ["sg2_boone", [-15.85, 11.01, 6.68], [1984.15, 2011.01, 11.68], 90],
        ["sg2_sterling", [-15.85, 11.76, 6.68], [1984.15, 2011.76, 11.68], 90],
        ["sg2_hale", [-15.85, 12.51, 6.68], [1984.15, 2012.51, 11.68], 90]
    ];

    {
        _x params ["_unitId", "_modelOffset", "_fallbackASL", "_dir"];
        private _unit = missionNamespace getVariable [_unitId, objNull];
        if (!isNull _unit && {!isPlayer _unit}) then {
            if ((_unit getVariable ["BIS_fnc_ambientAnim__animset", ""]) != "") then {
                if (!isNil "BIS_fnc_ambientAnim__terminate") then {
                    _unit call BIS_fnc_ambientAnim__terminate;
                };
                _unit switchMove "";
            };

            // On-Base weapon rule: Boone stows his Armory rifle before entering the Level 27 Briefing Room.
            removeAllWeapons _unit;
            _unit setVariable ["sg2_hide_hub_action", true, true];
            _unit setVariable ["sg2_stationed_in_sgc", true, true];

            private _targetASL = if (!isNull _sgcBase) then {
                (getPosASL _sgcBase) vectorAdd (_sgcBase vectorModelToWorld _modelOffset)
            } else {
                _fallbackASL
            };

            _unit disableAI "MOVE";
            _unit disableAI "PATH";
            _unit setBehaviour "SAFE";
            (group _unit) setBehaviour "SAFE";
            (group _unit) setCombatMode "BLUE";
            _unit setUnitPos "UP";
            _unit setDir _dir;
            _unit setPosASL _targetASL;
            _unit setVelocity [0, 0, 0];
            doStop _unit;
        };
    } forEach _podiumSpecs;

    true
};

SG2_fnc_resolveSgcZoneTargetPos = {
    params [["_zoneId", "zone_sgc_briefing", [""]]];

    private _sgcBase = if (!isNil "SG2_fnc_findSgcBase") then {[] call SG2_fnc_findSgcBase} else {objNull};
    private _resolveObjPos = {
        params ["_varNames", "_fallbackPos", ["_zOffset", 1.15, [0]]];
        private _foundPos = _fallbackPos;
        {
            private _obj = missionNamespace getVariable [_x, objNull];
            if (!isNull _obj) exitWith {
                _foundPos = ASLToAGL ((getPosASL _obj) vectorAdd [0, 0, _zOffset]);
            };
        } forEach _varNames;
        _foundPos
    };

    switch (_zoneId) do {
        case "zone_sgc_elevator": {
            private _intercom = missionNamespace getVariable ["sg2_obj_elevator_intercom", objNull];
            if (!isNull _intercom) then {
                [["sg2_obj_elevator_intercom"], [1000, 984, 0], 0.25] call _resolveObjPos
            } else {
                [["sg2_mercer"], [1000, 984, 0], 1.15] call _resolveObjPos
            }
        };
        case "zone_sgc_armory": {
            [["sg2_boone", "sg2_obj_armory_bench"], [1025, 992, 0]] call _resolveObjPos
        };
        case "zone_sgc_controlroom": {
            [["sg2_sterling", "sg2_obj_controlroom_console"], [1000, 976, 0]] call _resolveObjPos
        };
        case "zone_sgc_malpbay": {
            [["sg2_hale", "sg2_obj_malpbay_bench"], [1018, 966, 0]] call _resolveObjPos
        };
        case "zone_sgc_infirmary": {
            [["npc_fraiser", "sg2_obj_infirmary_desk"], [982, 994, 0]] call _resolveObjPos
        };
        case "zone_sgc_briefing": {
            [["npc_hammond", "sg2_obj_conference_table"], [1000, 1003, 0]] call _resolveObjPos
        };
        case "trig_ep00_observation_finale": {
            [["npc_hammond", "sg2_obj_conference_table"], [1000, 1002, 0]] call _resolveObjPos
        };
        case "trig_gate_transit_abydos": {
            if (!isNull _sgcBase) then {
                ASLToAGL ((getPosASL _sgcBase) vectorAdd (_sgcBase vectorModelToWorld [-11.95, -2.5, 1.1]))
            } else {
                [1000, 962, 0]
            }
        };
        default {
            [["npc_hammond", "sg2_obj_conference_table"], [1000, 1003, 0]] call _resolveObjPos
        };
    }
};

SG2_fnc_applySgcHudDestination = {
    params [
        ["_pos", [1000, 1003, 0], [[]]],
        ["_title", "", [""]],
        ["_desc", "", [""]]
    ];

    if (!hasInterface) exitWith {false};

    if ((getMarkerType "sg2_active_objective_marker") == "") then {
        createMarkerLocal ["sg2_active_objective_marker", _pos];
    };
    "sg2_active_objective_marker" setMarkerPosLocal _pos;
    "sg2_active_objective_marker" setMarkerTypeLocal "mil_objective";
    "sg2_active_objective_marker" setMarkerColorLocal "ColorWEST";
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
            ["Answer SGC Intercom Summons", "General Hammond is hailing SG-2 on the Level 28 Elevator intercom."]
        };
        case "zone_sgc_armory": {
            ["Check In at SGC Armory", "Walk to the Level 28 Armory and press [Space] to speak with MCPO Marcus Boone."]
        };
        case "zone_sgc_controlroom": {
            ["Meet Dr. Sterling in Control Room", "Climb to the SGC Control Room deck and press [Space] to speak with Dr. Julian Sterling."]
        };
        case "zone_sgc_malpbay": {
            ["Cross Gate Room to MALP Bay", "Walk down through the 3D Gate Room floor to press [Space] with Capt. Simon Hale in MALP Maintenance."]
        };
        case "zone_sgc_infirmary": {
            ["Report to SGC Infirmary", "Follow the Level 28 corridor to the Infirmary and press [Space] to report to Dr. Janet Fraiser."]
        };
        case "zone_sgc_briefing": {
            ["Report to Level 27 Briefing Room", "Take the stairs up to Level 27 Briefing Room and press [Space] to report to General Hammond."]
        };
        case "trig_ep00_observation_finale": {
            ["Observation Window Finale", "Continue with General Hammond at the Briefing Room Observation Window."]
        };
        case "trig_gate_transit_abydos": {
            ["Step Through the Stargate to Abydos", "Walk up the Embarkation Ramp into the glowing cyan Event Horizon."]
        };
        default {
            ["Report to Level 27 Briefing Room", "Walk to the Briefing Room Conference Table."]
        };
    };

    _targetSpec params ["_title", "_desc"];
    missionNamespace setVariable ["sg2_pending_objective_title", _title];

    private _sgcBase = if (!isNil "SG2_fnc_findSgcBase") then {[] call SG2_fnc_findSgcBase} else {objNull};
    private _finalPos = [_zoneId] call SG2_fnc_resolveSgcZoneTargetPos;
    private _hudPos = _finalPos;
    private _hudTitle = _title;
    private _hudDesc = _desc;

    missionNamespace setVariable ["sg2_breadcrumb_active", false];

    if (!isNull _sgcBase) then {
        if (_zoneId == "zone_sgc_malpbay") then {
            private _crumbASL = (getPosASL _sgcBase) vectorAdd (_sgcBase vectorModelToWorld [-10.35, 2.91, 0.01]);
            missionNamespace setVariable ["sg2_breadcrumb_active", true];
            missionNamespace setVariable ["sg2_breadcrumb_zone_id", "zone_sgc_malpbay"];
            missionNamespace setVariable ["sg2_breadcrumb_asl", _crumbASL];
            _hudPos = ASLToAGL (_crumbASL vectorAdd [0, 0, 1.1]);
            _hudTitle = "Cross Gate Room Floor to MALP Bay";
        } else {
            if (_zoneId == "zone_sgc_briefing" && {!isNull player} && {((getPosASL player) select 2) < 9.5}) then {
                private _crumbASL = (getPosASL _sgcBase) vectorAdd (_sgcBase vectorModelToWorld [-5.35, 5.11, 6.68]);
                missionNamespace setVariable ["sg2_breadcrumb_active", true];
                missionNamespace setVariable ["sg2_breadcrumb_zone_id", "zone_sgc_briefing"];
                missionNamespace setVariable ["sg2_breadcrumb_asl", _crumbASL];
                _hudPos = ASLToAGL (_crumbASL vectorAdd [0, 0, 1.1]);
                _hudTitle = "Take Stairs to Level 27 Briefing Room";
            };
        };
    };

    [_hudPos, _hudTitle, _hudDesc] call SG2_fnc_applySgcHudDestination;
    true
};

SG2_fnc_openZoneDialogueFallback = {
    params [
        ["_zoneId", "zone_sgc_briefing", [""]],
        ["_defaultNodeId", "ep00_briefing_seminar_open", [""]]
    ];

    if (!isNull (findDisplay 5200) || {!isNull (findDisplay 5300)}) exitWith {true};
    if ((diag_tickTime - (missionNamespace getVariable ["sg2_last_hub_interact_at", -10])) < 0.25) exitWith {true};
    missionNamespace setVariable ["sg2_last_hub_interact_at", diag_tickTime];

    if (missionNamespace getVariable [format ["sg2_done_%1", _zoneId], false]) exitWith {
        hintSilent "This SGC station check-in is complete. Follow your active HUD waypoint.";
        false
    };

    private _pendingZone = missionNamespace getVariable ["sg2_pending_zone_id", ""];
    if (_pendingZone != "" && {_pendingZone != _zoneId}) exitWith {
        private _activeTitle = missionNamespace getVariable ["sg2_pending_objective_title", "your active HUD waypoint"];
        hintSilent format ["Active SGC objective: %1. Complete that stop first.", _activeTitle];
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

SG2_fnc_evalHubTargetScore = {
    params [
        ["_caller", objNull, [objNull]],
        ["_spec", [], [[]]]
    ];

    if (isNull _caller || {!alive _caller} || {!isNull (findDisplay 5200)} || {!isNull (findDisplay 5300)}) exitWith {-1};
    _spec params [
        ["_varNames", [], [[]]],
        ["_title", "", [""]],
        ["_zoneId", "", [""]],
        ["_entryNodeId", "", [""]],
        ["_maxDist", 4.0, [0]],
        ["_elevatorOnly", false, [true]]
    ];

    if (_elevatorOnly && {missionNamespace getVariable ["sg2_done_zone_sgc_elevator", false]}) exitWith {-1};

    private _callerASL = getPosASL _caller;
    private _hasTarget = false;
    private _targetASL = [0, 0, 0];

    {
        private _obj = missionNamespace getVariable [_x, objNull];
        if (!isNull _obj && {!(_obj getVariable ["sg2_hide_hub_action", false])}) exitWith {
            _hasTarget = true;
            _targetASL = getPosASL _obj;
        };
    } forEach _varNames;

    if (!_hasTarget && {_zoneId == "zone_sgc_elevator"} && {(getMarkerType "zone_sgc_elevator") != ""}) then {
        private _mPos = getMarkerPos "zone_sgc_elevator";
        _hasTarget = true;
        _targetASL = [_mPos select 0, _mPos select 1, _callerASL select 2];
    };

    if (!_hasTarget) exitWith {-1};
    if (abs ((_callerASL select 2) - (_targetASL select 2)) > 2.2) exitWith {-1};

    private _dist2D = _callerASL distance2D _targetASL;
    if (_dist2D > _maxDist) exitWith {-1};

    private _cam = getCameraViewDirection _caller;
    private _cam2D = [_cam select 0, _cam select 1, 0];
    _cam2D = if ((vectorMagnitude _cam2D) > 0.001) then {
        vectorNormalized _cam2D
    } else {
        [sin (getDir _caller), cos (getDir _caller), 0]
    };

    private _delta2D = [(_targetASL select 0) - (_callerASL select 0), (_targetASL select 1) - (_callerASL select 1), 0];
    private _dot = if ((vectorMagnitude _delta2D) > 0.05) then {
        _cam2D vectorDotProduct (vectorNormalized _delta2D)
    } else {
        1
    };

    if (_dist2D > 2.2 && {_dot < 0.34}) exitWith {-1};

    (10 - _dist2D) + (_dot * 2) + (if ((missionNamespace getVariable ["sg2_pending_zone_id", ""]) == _zoneId) then {5} else {0})
};

SG2_fnc_findBestHubActionIndex = {
    params [
        ["_caller", objNull, [objNull]],
        ["_forceRefresh", false, [false]]
    ];
    if (isNull _caller || {!alive _caller}) exitWith {-1};

    private _cachedAt = missionNamespace getVariable ["sg2_cached_best_hub_at", -10];
    private _cachedCaller = missionNamespace getVariable ["sg2_cached_best_hub_caller", objNull];
    if (
        !_forceRefresh &&
        {_caller == _cachedCaller} &&
        {(diag_tickTime - _cachedAt) < 0.12} &&
        {isNull (findDisplay 5200)} &&
        {isNull (findDisplay 5300)}
    ) exitWith {
        missionNamespace getVariable ["sg2_cached_best_hub_idx", -1]
    };

    private _specs = missionNamespace getVariable ["SG2_HUB_ACTION_SPECS", []];
    private _bestIdx = -1;
    private _bestScore = 0;

    {
        private _score = [_caller, _x] call SG2_fnc_evalHubTargetScore;
        if (_score > _bestScore) then {
            _bestScore = _score;
            _bestIdx = _forEachIndex;
        };
    } forEach _specs;

    missionNamespace setVariable ["sg2_cached_best_hub_caller", _caller];
    missionNamespace setVariable ["sg2_cached_best_hub_idx", _bestIdx];
    missionNamespace setVariable ["sg2_cached_best_hub_at", diag_tickTime];
    _bestIdx
};

SG2_fnc_isHubActionVisible = {
    params [
        ["_caller", objNull, [objNull]],
        ["_specIndex", -1, [0]]
    ];
    ([_caller] call SG2_fnc_findBestHubActionIndex) == _specIndex
};

SG2_fnc_bindHubActionsToPlayer = {
    params [["_unit", objNull, [objNull]]];
    if (isNull _unit || {_unit getVariable ["sg2_hub_player_actions_bound", false]}) exitWith {false};
    _unit setVariable ["sg2_hub_player_actions_bound", true];

    private _specs = missionNamespace getVariable ["SG2_HUB_ACTION_SPECS", []];
    {
        _x params ["", "_title", "_zoneId", "_nodeId"];
        private _actId = _unit addAction [
            _title,
            {
                params ["_target", "_caller", "_actionId", "_args"];
                _args call SG2_fnc_openZoneDialogueFallback;
            },
            [_zoneId, _nodeId],
            100,
            true,
            true,
            "",
            format ["[_this, %1] call SG2_fnc_isHubActionVisible", _forEachIndex]
        ];
        _unit setUserActionText [
            _actId,
            _title,
            "<img size='2.0' color='#8ce8a5' image='\A3\Ui_f\data\IGUI\Cfg\Actions\talk_ca.paa'/>",
            format ["<t font='RobotoCondensedBold' size='1.05' color='#e8fff0'>%1 [Space]</t>", _title]
        ];
    } forEach _specs;

    true
};

SG2_fnc_initHubSpaceKeyHandler = {
    if (!hasInterface) exitWith {false};
    private _disp = findDisplay 46;
    if (isNull _disp) exitWith {false};
    if (_disp getVariable ["sg2_hub_space_eh_added", false]) exitWith {true};
    _disp setVariable ["sg2_hub_space_eh_added", true];

    _disp displayAddEventHandler ["KeyDown", {
        params ["_displayOrCtrl", "_dikCode", "_shift", "_ctrl", "_alt"];
        if (
            _dikCode == 57 &&
            {!dialog} &&
            {isNull (findDisplay 5200)} &&
            {isNull (findDisplay 5300)} &&
            {!isNull player}
        ) then {
            private _bestIdx = [player, true] call SG2_fnc_findBestHubActionIndex;
            if (_bestIdx >= 0) exitWith {
                private _specs = missionNamespace getVariable ["SG2_HUB_ACTION_SPECS", []];
                if (_bestIdx < count _specs) then {
                    (_specs select _bestIdx) params ["", "", "_zoneId", "_nodeId"];
                    [_zoneId, _nodeId] call SG2_fnc_openZoneDialogueFallback;
                };
                true
            };
        };
        false
    }];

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
    missionNamespace setVariable ["sg2_relocated_to_briefing_podium", false];
    missionNamespace setVariable ["sg2_breadcrumb_active", false];

    {
        private _u = missionNamespace getVariable [_x, objNull];
        if (!isNull _u) then {
            _u setVariable ["sg2_hide_hub_action", false];
        };
    } forEach ["sg2_boone", "sg2_sterling", "sg2_hale"];

    missionNamespace setVariable [
        "SG2_HUB_ACTION_SPECS",
        [
            [["sg2_obj_elevator_intercom"], "Answer General Hammond (PA)", "zone_sgc_elevator", _entryNodeId, 4.2, true],
            [["sg2_boone", "sg2_obj_armory_bench"], "Speak with Master Chief Boone", "zone_sgc_armory", "ep00_armory_boone", 4.0, false],
            [["sg2_sterling", "sg2_obj_controlroom_console"], "Speak with Dr. Sterling", "zone_sgc_controlroom", "ep00_controlroom_sterling", 4.0, false],
            [["sg2_hale", "sg2_obj_malpbay_bench"], "Speak with Capt. Hale", "zone_sgc_malpbay", "ep00_malpbay_hale", 4.0, false],
            [["npc_fraiser", "sg2_obj_infirmary_desk"], "Report to Dr. Fraiser", "zone_sgc_infirmary", "ep00_infirmary_fraiser", 4.0, false],
            [["npc_hammond", "sg2_obj_conference_table"], "Report to General Hammond", "zone_sgc_briefing", "ep00_briefing_seminar_open", 4.8, false]
        ]
    ];

    if ("zone_sgc_elevator" in _zones) then {
        ["zone_sgc_elevator", _entryNodeId] call SG2_fnc_setSgcObjectiveWaypoint;
    } else {
        ["zone_sgc_briefing", _entryNodeId] call SG2_fnc_setSgcObjectiveWaypoint;
    };

    if (!hasInterface) exitWith {true};

    [_zones, _entryNodeId] spawn {
        params ["_zones", "_entryNodeId"];
        private _sgcBase = if (!isNil "SG2_fnc_findSgcBase") then {[] call SG2_fnc_findSgcBase} else {objNull};
        private _waitLimit = diag_tickTime + 15.0;
        waitUntil {
            sleep 0.1;
            (!isNull player && {!isNull (findDisplay 46)} && {(!isNull _sgcBase) || {!isNull (missionNamespace getVariable ["sg2_obj_conference_table", objNull])}}) || {diag_tickTime > _waitLimit}
        };

        if (!isNull player) then {
            [player] call SG2_fnc_bindHubActionsToPlayer;
        };
        [] call SG2_fnc_initHubSpaceKeyHandler;

        // Hold Elevator PA summons until Opening Credits finish or are skipped
        waitUntil {
            sleep 0.1;
            !(missionNamespace getVariable ["sg2_opening_credits_active", false])
        };

        // Auto-open incoming Elevator PA summons once display 46 is ready when ep00 starts at zone_sgc_elevator.
        if ("zone_sgc_elevator" in _zones && {!(missionNamespace getVariable ["sg2_elevator_opened", false])}) then {
            sleep 0.25;
            private _attempts = 0;
            while {
                _attempts < 5 &&
                {isNull (findDisplay 5200)} &&
                {!(missionNamespace getVariable ["sg2_elevator_opened", false])}
            } do {
                [_entryNodeId] call SG2_fnc_openDialogueNode;
                _attempts = _attempts + 1;
                if (!isNull (findDisplay 5200)) exitWith {
                    missionNamespace setVariable ["sg2_elevator_opened", true];
                };
                sleep 0.2;
            };
        };

        // Pass-through HUD breadcrumb watcher for multi-floor crossings (zero click/stop, zero auto-pop on NPCs).
        while {
            alive player &&
            {!(missionNamespace getVariable ["sg2_gate_transit_fired", false])} &&
            {!(missionNamespace getVariable ["sg2_observation_finale_fired", false])}
        } do {
            sleep 0.25;

            if (!isNull player) then {
                [player] call SG2_fnc_bindHubActionsToPlayer;
            };
            [] call SG2_fnc_initHubSpaceKeyHandler;

            if (missionNamespace getVariable ["sg2_breadcrumb_active", false]) then {
                private _bZone = missionNamespace getVariable ["sg2_breadcrumb_zone_id", ""];
                private _bASL = missionNamespace getVariable ["sg2_breadcrumb_asl", [0, 0, 0]];
                private _pASL = getPosASL player;
                private _reachedCrumb = ((_pASL distance2D _bASL) <= 3.6 && {abs ((_pASL select 2) - (_bASL select 2)) <= 2.2});

                if (_bZone == "zone_sgc_briefing" && {(_pASL select 2) >= 10.2}) then {
                    _reachedCrumb = true;
                };
                if (_bZone == "zone_sgc_malpbay") then {
                    private _hale = missionNamespace getVariable ["sg2_hale", objNull];
                    if (!isNull _hale && {(_pASL distance2D (getPosASL _hale)) <= 5.0} && {abs ((_pASL select 2) - ((getPosASL _hale) select 2)) <= 2.0}) then {
                        _reachedCrumb = true;
                    };
                };

                if (_reachedCrumb) then {
                    missionNamespace setVariable ["sg2_breadcrumb_active", false];
                    private _finalPos = [_bZone] call SG2_fnc_resolveSgcZoneTargetPos;
                    private _finalTitle = missionNamespace getVariable ["sg2_pending_objective_title", _bZone];
                    if ((getMarkerType "sg2_active_objective_marker") != "") then {
                        "sg2_active_objective_marker" setMarkerPosLocal _finalPos;
                        "sg2_active_objective_marker" setMarkerTextLocal _finalTitle;
                    };
                    if (!isNil "BIS_fnc_taskExists" && {!isNil "BIS_fnc_taskSetDestination"} && {["sg2_task_active_objective"] call BIS_fnc_taskExists}) then {
                        ["sg2_task_active_objective", _finalPos] call BIS_fnc_taskSetDestination;
                    };
                };
            };
        };
    };

    true
};
