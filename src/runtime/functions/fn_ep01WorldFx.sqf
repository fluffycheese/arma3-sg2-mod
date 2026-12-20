// Stargate SG-2: Episode 1 World FX, Sandstorm Modifier, Quarry Rockfall & Slot-4 Swap

SG2_fnc_ep01ResolveAnchorPos = {
    params [["_anchor", objNull, ["", objNull, []]]];
    if (_anchor isEqualType []) exitWith {
        if (count _anchor >= 2) then {_anchor} else {[]}
    };
    if (_anchor isEqualType objNull) exitWith {
        if (!isNull _anchor) then {getPosATL _anchor} else {[]}
    };
    if (_anchor isEqualType "" && {_anchor != ""}) exitWith {
        private _obj = missionNamespace getVariable [_anchor, objNull];
        if (!isNull _obj) then {
            getPosATL _obj
        } else {
            private _mPos = getMarkerPos _anchor;
            if ((_mPos select 0) != 0 || {(_mPos select 1) != 0}) then {_mPos} else {[]}
        }
    };
    []
};

SG2_fnc_setSandstormActive = {
    params [
        ["_enable", true, [true]],
        ["_transitionSec", 3, [0]]
    ];

    if (_enable) exitWith {
        private _alreadyActive = missionNamespace getVariable ["sg2_sandstorm_active", false];
        if (!_alreadyActive) then {
            missionNamespace setVariable ["sg2_sandstorm_saved_fog", fogParams];
            missionNamespace setVariable ["sg2_sandstorm_saved_wind", wind];
            missionNamespace setVariable [
                "sg2_sandstorm_saved_spot_setting",
                missionNamespace getVariable ["SG2_CF_enemySpotDistance", 0.30]
            ];
            private _savedSpots = [];
            {
                if (
                    !isNull _x &&
                    {alive _x} &&
                    {!isPlayer _x} &&
                    {!(_x in units group player)} &&
                    {(_x getVariable ["sg2_is_hostile", false]) || {[side group _x, west] call BIS_fnc_sideIsEnemy}}
                ) then {
                    _savedSpots pushBack [_x, _x skill "spotDistance"];
                    if (local _x) then {
                        _x setSkill ["spotDistance", 0.08];
                    };
                };
            } forEach allUnits;
            missionNamespace setVariable ["sg2_sandstorm_saved_unit_spots", _savedSpots];
        };

        missionNamespace setVariable ["SG2_CF_enemySpotDistance", 0.08];
        missionNamespace setVariable ["sg2_sandstorm_active", true];

        // Zero altitude decay so Great Dunes (165m-410m ASL) holds a uniform ~90-110m wall of dust.
        _transitionSec setFog [0.92, 0.0, 0];
        setWind [18, 9, true];

        if (hasInterface) then {
            private _pp = missionNamespace getVariable ["sg2_sandstorm_pp", -1];
            if (_pp < 0) then {
                _pp = ppEffectCreate ["ColorCorrections", 1555];
                missionNamespace setVariable ["sg2_sandstorm_pp", _pp];
            };
            _pp ppEffectEnable true;
            _pp ppEffectAdjust [
                0.98,
                0.90,
                0.04,
                [0.24, 0.14, 0.03, 0.34],
                [1.10, 0.90, 0.64, 0.78],
                [0.299, 0.587, 0.114, 0.0]
            ];
            _pp ppEffectCommit (_transitionSec max 0.5);

            private _grain = missionNamespace getVariable ["sg2_sandstorm_grain", -1];
            if (_grain < 0) then {
                _grain = ppEffectCreate ["FilmGrain", 2005];
                missionNamespace setVariable ["sg2_sandstorm_grain", _grain];
            };
            _grain ppEffectEnable true;
            _grain ppEffectAdjust [0.06, 1.4, 1.8, 0.35, 1.0, false];
            _grain ppEffectCommit (_transitionSec max 0.5);

            private _oldEmitter = missionNamespace getVariable ["sg2_sandstorm_emitter", objNull];
            if (!isNull _oldEmitter) then {
                deleteVehicle _oldEmitter;
            };
            private _oldNearEmitter = missionNamespace getVariable ["sg2_sandstorm_emitter_near", objNull];
            if (!isNull _oldNearEmitter) then {
                deleteVehicle _oldNearEmitter;
            };
            if (!isNull player) then {
                private _emitter = "#particlesource" createVehicleLocal (getPosATL player);
                _emitter setParticleCircle [20, [5.0, 1.8, 0.0]];
                _emitter setParticleRandom [1.5, [12.0, 12.0, 2.5], [4.5, 2.0, 0.5], 0, 0.5, [0, 0, 0, 0.08], 0, 0];
                _emitter setParticleParams [
                    ["\A3\data_f\ParticleEffects\Universal\Universal", 16, 12, 8, 0],
                    "",
                    "Billboard",
                    1,
                    3.6,
                    [0, 0, 1.0],
                    [14.0, 5.0, 0.3],
                    0,
                    1.275,
                    1.0,
                    0.05,
                    [6.0, 12.0, 18.0],
                    [
                        [0.78, 0.62, 0.40, 0.0],
                        [0.76, 0.58, 0.36, 0.38],
                        [0.70, 0.54, 0.34, 0.0]
                    ],
                    [0.08],
                    1,
                    0,
                    "",
                    "",
                    _emitter
                ];
                _emitter setDropInterval 0.05;
                _emitter attachTo [player, [0, 8.0, 1.5]];
                missionNamespace setVariable ["sg2_sandstorm_emitter", _emitter];

                private _nearEmitter = "#particlesource" createVehicleLocal (getPosATL player);
                _nearEmitter setParticleCircle [7, [3.0, 1.2, 0.0]];
                _nearEmitter setParticleRandom [0.8, [4.0, 4.0, 1.2], [4.0, 1.8, 0.4], 0, 0.4, [0, 0, 0, 0.06], 0, 0];
                _nearEmitter setParticleParams [
                    ["\A3\data_f\ParticleEffects\Universal\Universal", 16, 12, 8, 0],
                    "",
                    "Billboard",
                    1,
                    1.8,
                    [0, 0, 0.8],
                    [16.0, 6.0, -0.2],
                    0,
                    1.275,
                    1.0,
                    0.04,
                    [1.5, 3.0, 4.5],
                    [
                        [0.80, 0.64, 0.42, 0.0],
                        [0.78, 0.60, 0.38, 0.26],
                        [0.72, 0.56, 0.36, 0.0]
                    ],
                    [0.08],
                    1,
                    0,
                    "",
                    "",
                    _nearEmitter
                ];
                _nearEmitter setDropInterval 0.04;
                _nearEmitter attachTo [player, [0, 3.5, 1.0]];
                missionNamespace setVariable ["sg2_sandstorm_emitter_near", _nearEmitter];
            };

            private _oldWind = missionNamespace getVariable ["sg2_sandstorm_wind_handle", -1];
            if (!isNil "_oldWind" && {_oldWind isEqualType 0} && {_oldWind >= 0}) then {
                stopSound _oldWind;
            };
            missionNamespace setVariable ["sg2_sandstorm_wind_handle", -1];
            if (isClass (missionConfigFile >> "CfgSounds" >> "sg2_fx_sandstorm_wind")) then {
                private _windHandle = playSoundUI ["sg2_fx_sandstorm_wind"];
                if (!isNil "_windHandle" && {_windHandle isEqualType 0}) then {
                    missionNamespace setVariable ["sg2_sandstorm_wind_handle", _windHandle];
                };
            };
        };

        true
    };

    if !(missionNamespace getVariable ["sg2_sandstorm_active", false]) exitWith {false};

    private _savedFog = missionNamespace getVariable ["sg2_sandstorm_saved_fog", [0.0, 0.0, 0.0]];
    _transitionSec setFog _savedFog;
    private _sw = missionNamespace getVariable ["sg2_sandstorm_saved_wind", [0, 0, true]];
    if (count _sw >= 2) then {
        setWind [_sw select 0, _sw select 1, true];
    };

    if (hasInterface) then {
        private _pp = missionNamespace getVariable ["sg2_sandstorm_pp", -1];
        if (_pp >= 0) then {
            _pp ppEffectEnable false;
            ppEffectDestroy _pp;
            missionNamespace setVariable ["sg2_sandstorm_pp", -1];
        };

        private _grain = missionNamespace getVariable ["sg2_sandstorm_grain", -1];
        if (_grain >= 0) then {
            _grain ppEffectEnable false;
            ppEffectDestroy _grain;
            missionNamespace setVariable ["sg2_sandstorm_grain", -1];
        };

        private _emitter = missionNamespace getVariable ["sg2_sandstorm_emitter", objNull];
        if (!isNull _emitter) then {
            deleteVehicle _emitter;
            missionNamespace setVariable ["sg2_sandstorm_emitter", objNull];
        };

        private _nearEmitter = missionNamespace getVariable ["sg2_sandstorm_emitter_near", objNull];
        if (!isNull _nearEmitter) then {
            deleteVehicle _nearEmitter;
            missionNamespace setVariable ["sg2_sandstorm_emitter_near", objNull];
        };

        private _windHandle = missionNamespace getVariable ["sg2_sandstorm_wind_handle", -1];
        if (!isNil "_windHandle" && {_windHandle isEqualType 0} && {_windHandle >= 0}) then {
            stopSound _windHandle;
        };
        missionNamespace setVariable ["sg2_sandstorm_wind_handle", -1];
    };

    private _savedSpotSetting = missionNamespace getVariable ["sg2_sandstorm_saved_spot_setting", 0.30];
    missionNamespace setVariable ["SG2_CF_enemySpotDistance", _savedSpotSetting];

    {
        _x params ["_unit", "_prevSpot"];
        if (!isNull _unit && {alive _unit} && {local _unit}) then {
            _unit setSkill ["spotDistance", _prevSpot];
        };
    } forEach (missionNamespace getVariable ["sg2_sandstorm_saved_unit_spots", []]);

    missionNamespace setVariable ["sg2_sandstorm_saved_unit_spots", []];
    missionNamespace setVariable ["sg2_sandstorm_active", false];
    true
};

SG2_fnc_triggerQuarryRockfall = {
    params [
        ["_rockIds", [], [[]]],
        ["_fxAnchor", objNull, ["", objNull, []]]
    ];

    private _firstPos = [];
    {
        private _rockObj = if (_x isEqualType "") then {
            missionNamespace getVariable [_x, objNull]
        } else {
            _x
        };
        if (!isNull _rockObj) then {
            _rockObj hideObjectGlobal false;
            if (count _firstPos == 0) then {
                _firstPos = getPosATL _rockObj;
            };
        };
    } forEach _rockIds;

    private _burstPos = [_fxAnchor] call SG2_fnc_ep01ResolveAnchorPos;
    if (count _burstPos == 0) then {
        _burstPos = _firstPos;
    };
    if (count _burstPos == 0 && {!isNull player}) then {
        _burstPos = getPosATL player;
    };

    if (hasInterface) then {
        addCamShake [4, 2.2, 18];

        if (isClass (missionConfigFile >> "CfgSounds" >> "sg2_fx_quarry_rockfall")) then {
            playSoundUI ["sg2_fx_quarry_rockfall"];
        };

        if (count _burstPos >= 2) then {
            private _emitter = "#particlesource" createVehicleLocal _burstPos;
            _emitter setParticleCircle [3.5, [1.5, 1.5, 0.2]];
            _emitter setParticleRandom [0.8, [2.5, 2.5, 1.0], [1.2, 1.2, 1.4], 0, 0.5, [0, 0, 0, 0.08], 0, 0];
            _emitter setParticleParams [
                ["\A3\data_f\ParticleEffects\Universal\Universal", 16, 12, 8, 0],
                "",
                "Billboard",
                1,
                3.8,
                [0, 0, 0.6],
                [0.4, 0.4, 2.2],
                0,
                1.275,
                1.0,
                0.08,
                [2.5, 5.8, 9.0],
                [
                    [0.68, 0.56, 0.40, 0.55],
                    [0.72, 0.60, 0.44, 0.30],
                    [0.66, 0.54, 0.38, 0.0]
                ],
                [0.08],
                1,
                0,
                "",
                "",
                _emitter
            ];
            _emitter setDropInterval 0.04;
            [_emitter] spawn {
                params ["_src"];
                sleep 4.5;
                if (!isNull _src) then {
                    deleteVehicle _src;
                };
            };
        };
    };

    missionNamespace setVariable ["sg2_quarry_rockfall_triggered", true, true];
    true
};

SG2_fnc_swapSlot4SterlingToTalia = {
    params [
        ["_sterlingAnchor", "sg2_sterling_dhd_anchor", ["", objNull, []]],
        ["_taliaSpawnAnchor", objNull, ["", objNull, []]]
    ];
    if (missionNamespace getVariable ["sg2_slot4_swapped_to_talia", false]) exitWith {true};

    private _sterling = missionNamespace getVariable ["sg2_sterling", objNull];
    private _talia = missionNamespace getVariable ["sg2_talia", objNull];

    // Detach Sterling from player squad and stage him at the DHD vignette anchor.
    if (!isNull _sterling) then {
        private _stageGrp = createGroup [west, true];
        [_sterling] joinSilent _stageGrp;
        _sterling setVariable ["sg2_attached_to_squad", false, true];
        doStop _sterling;

        private _anchorPos = [_sterlingAnchor] call SG2_fnc_ep01ResolveAnchorPos;
        if (count _anchorPos >= 2) then {
            _sterling setPosATL _anchorPos;
        };
    };

    // Attach Talia to Slot 4 with a borrowed M9 sidearm and defensive stay-close stance.
    if (!isNull _talia && {alive _talia}) then {
        private _taliaPos = [_taliaSpawnAnchor] call SG2_fnc_ep01ResolveAnchorPos;
        if (count _taliaPos >= 2) then {
            _talia setPosATL _taliaPos;
        };

        if (!isNull player) then {
            [_talia] joinSilent (group player);
            _talia doFollow player;
        };

        _talia enableAI "MOVE";
        _talia enableAI "PATH";
        _talia setCombatMode "YELLOW";
        _talia setVariable ["sg2_attached_to_squad", true, true];

        private _m9Class = if (isClass (configFile >> "CfgWeapons" >> "CUP_hgun_M9")) then {
            "CUP_hgun_M9"
        } else {
            "hgun_P07_F"
        };
        private _magClass = if (_m9Class == "CUP_hgun_M9") then {
            "CUP_15Rnd_9x19_M9"
        } else {
            "16Rnd_9x21_Mag"
        };

        _talia addMagazines [_magClass, 4];
        _talia addWeapon _m9Class;
        _talia selectWeapon _m9Class;

        if (!isNil "SG2_fnc_attachCombatSurvivability") then {
            [_talia] call SG2_fnc_attachCombatSurvivability;
        };
    };

    // Update SG2_EP_SQUAD_ROSTER so Slot 4 telemetry switches from Sterling to Talia.
    private _roster = +(missionNamespace getVariable ["SG2_EP_SQUAD_ROSTER", []]);
    private _replaced = false;
    private _hasTalia = false;
    {
        _x params ["_label", "_unitId"];
        if (_unitId == "sg2_talia") then {
            _hasTalia = true;
        };
        if (_unitId == "sg2_sterling" || {_label == "Sterling"}) then {
            _roster set [_forEachIndex, ["Talia", "sg2_talia"]];
            _replaced = true;
            _hasTalia = true;
        };
    } forEach _roster;
    if (!_replaced && {!_hasTalia}) then {
        _roster pushBack ["Talia", "sg2_talia"];
    };
    missionNamespace setVariable ["SG2_EP_SQUAD_ROSTER", _roster];

    missionNamespace setVariable ["sg2_slot4_swapped_to_talia", true, true];
    true
};

SG2_fnc_anchorPropToSurface = {
    params [
        ["_obj", objNull, [objNull]],
        ["_alignToNormal", false, [true]],
        ["_sinkMeters", 0.0, [0]]
    ];
    if (isNull _obj) exitWith {false};

    private _pos = getPosASL _obj;
    private _terrainZ = getTerrainHeightASL _pos;
    private _bb = boundingBoxReal _obj;
    private _minY = (_bb select 0) select 2;
    private _targetZ = _terrainZ - _minY - _sinkMeters;

    _obj setPosASL [_pos select 0, _pos select 1, _targetZ];
    if (_alignToNormal) then {
        _obj setVectorUp (surfaceNormal _pos);
    };
    true
};
