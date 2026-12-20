// Stargate SG-2: Reusable Generalized Large-Interior Performance & Lighting Manager (B-006)
// Supports Two-Zone (Threshold + Sealed Core) structures: SGC Hub, Abydos ruins, Goa'uld bases, Ha'tak interiors.
// Enforces save-safe render/shadow/terrain clamps, daytime setApertureNew HDR lock, floor-aware top-N #lightpoint
// pooling (world-space setPosASL, zero attachTo), one-time allSimpleObjects prop culling, and bidirectional AI hibernation.

SG2_fnc_initInteriorSettings = {
    if (isNil "SG2_INT_perfClampEnabled") then {SG2_INT_perfClampEnabled = true;};
    if (isNil "SG2_INT_maxActiveLights") then {SG2_INT_maxActiveLights = 14;};
    if (isNil "SG2_INT_lightScale") then {SG2_INT_lightScale = 1.00;};

    if (!isNil "CBA_fnc_addSetting" && {!(missionNamespace getVariable ["sg2_int_settings_registered", false])}) then {
        missionNamespace setVariable ["sg2_int_settings_registered", true];

        [
            "SG2_INT_perfClampEnabled",
            "CHECKBOX",
            ["Interior Performance & Draw Clamp", "Clamp terrain/object/shadow draw distance and cull off-floor props inside sealed large interiors"],
            "Stargate SG-2",
            true,
            1,
            {
                if (!hasInterface) exitWith {};
                if !(missionNamespace getVariable ["SG2_INT_perfClampEnabled", true]) then {
                    [] call SG2_fnc_restoreExteriorRenderState;
                    private _zones = missionNamespace getVariable ["SG2_INTERIOR_ZONES", createHashMap];
                    {
                        private _z = _zones get _x;
                        [_z] call SG2_fnc_restoreZoneProps;
                    } forEach (keys _zones);
                };
            }
        ] call CBA_fnc_addSetting;

        [
            "SG2_INT_maxActiveLights",
            "SLIDER",
            ["Max Active Interior Lights", "Maximum simultaneous local dynamic lights active near the player (engine cap is 16)"],
            "Stargate SG-2",
            [4, 16, 14, 0],
            1,
            {}
        ] call CBA_fnc_addSetting;

        [
            "SG2_INT_lightScale",
            "SLIDER",
            ["Interior Light Brightness", "Multiplier applied to dynamic interior light fixtures"],
            "Stargate SG-2",
            [0.40, 2.50, 1.00, 2],
            1,
            {}
        ] call CBA_fnc_addSetting;
    };

    true
};

SG2_fnc_resolveInteriorAnchor = {
    params [["_zone", createHashMap, [createHashMap]]];

    // NOTE: exitWith inside a nested then-block only leaves that block, so resolve into one variable.
    private _anchorObj = _zone getOrDefault ["anchorObject", objNull];

    if (isNull _anchorObj) then {
        private _anchorVar = _zone getOrDefault ["anchorVar", ""];
        if (_anchorVar != "") then {
            _anchorObj = missionNamespace getVariable [_anchorVar, objNull];
        };
    };

    if (isNull _anchorObj) then {
        private _anchorClass = _zone getOrDefault ["anchorClass", ""];
        private _nextScanAt = _zone getOrDefault ["nextAnchorScanAt", -1];
        if (_anchorClass != "" && {diag_tickTime >= _nextScanAt}) then {
            // Static House/Building objects (e.g. sga_sgc_base) are not returned by `entities`.
            private _missionObjs = allMissionObjects _anchorClass;
            if (count _missionObjs > 0) then {
                _anchorObj = _missionObjs select 0;
            };
            if (isNull _anchorObj) then {
                private _ents = entities _anchorClass;
                if (count _ents > 0) then {
                    _anchorObj = _ents select 0;
                };
            };
            if (isNull _anchorObj && {hasInterface} && {!isNull player}) then {
                _anchorObj = nearestObject [player, _anchorClass];
                if (isNull _anchorObj) then {
                    private _near = nearestObjects [player, [_anchorClass], 250];
                    if (count _near > 0) then {
                        _anchorObj = _near select 0;
                    };
                };
            };
            if (isNull _anchorObj) then {
                _zone set ["nextAnchorScanAt", diag_tickTime + 5.0];
                if !(_zone getOrDefault ["loggedAnchorMiss", false]) then {
                    _zone set ["loggedAnchorMiss", true];
                    diag_log format ["[SG2] WARNING: Interior zone %1 failed to resolve anchor (class=%2)", _zone getOrDefault ["id", "?"], _anchorClass];
                };
            };
        };
    };

    private _frame = [objNull, [], [0, 1, 0], [0, 0, 1]];
    if (!isNull _anchorObj) then {
        if (isNull (_zone getOrDefault ["anchorObject", objNull])) then {
            _zone set ["anchorObject", _anchorObj];
            _zone set ["loggedAnchorMiss", false];
            diag_log format ["[SG2] Interior zone %1 anchor resolved (%2)", _zone getOrDefault ["id", "?"], typeOf _anchorObj];
        };
        _frame = [_anchorObj, getPosASL _anchorObj, vectorDir _anchorObj, vectorUp _anchorObj];
    } else {
        private _originASL = _zone getOrDefault ["worldOriginASL", []];
        if (count _originASL == 3) then {
            _frame = [objNull, _originASL, _zone getOrDefault ["worldDir", [0, 1, 0]], _zone getOrDefault ["worldUp", [0, 0, 1]]];
        };
    };

    _frame
};

SG2_fnc_interiorLocalToWorldASL = {
    params [
        ["_frame", [], [[]]],
        ["_offset", [0, 0, 0], [[]]]
    ];
    _frame params ["_anchorObj", "_anchorASL", "_dir", "_up"];
    if (count _anchorASL != 3) exitWith {[0, 0, 0]};
    if (!isNull _anchorObj) exitWith {
        _anchorASL vectorAdd (_anchorObj vectorModelToWorld _offset)
    };
    private _aside = _dir vectorCrossProduct _up;
    _anchorASL vectorAdd ((_aside vectorMultiply (_offset select 0)) vectorAdd ((_dir vectorMultiply (_offset select 1)) vectorAdd (_up vectorMultiply (_offset select 2))))
};

SG2_fnc_interiorWorldASLToLocal = {
    params [
        ["_frame", [], [[]]],
        ["_posASL", [0, 0, 0], [[]]]
    ];
    _frame params ["", "_anchorASL", "_dir", "_up"];
    if (count _anchorASL != 3) exitWith {[0, 0, 0]};
    // Exact orthonormal inverse of vectorModelToWorld without boundingCenter offset.
    private _delta = _posASL vectorDiff _anchorASL;
    private _aside = _dir vectorCrossProduct _up;
    [_delta vectorDotProduct _aside, _delta vectorDotProduct _dir, _delta vectorDotProduct _up]
};

SG2_fnc_isLocalPointInBox = {
    params [
        ["_pt", [0, 0, 0], [[]]],
        ["_box", [], [[]]]
    ];
    if (count _box < 6) exitWith {false};
    _pt params ["_x", "_y", "_z"];
    _box params ["_minX", "_minY", "_minZ", "_maxX", "_maxY", "_maxZ"];
    (_x >= _minX) && {_x <= _maxX} && {_y >= _minY} && {_y <= _maxY} && {_z >= _minZ} && {_z <= _maxZ}
};

SG2_fnc_isPairInSameCoupledVolume = {
    params [
        ["_ptA", [0, 0, 0], [[]]],
        ["_ptB", [0, 0, 0], [[]]],
        ["_volumes", [], [[]]]
    ];
    private _matched = false;
    {
        if (([_ptA, _x] call SG2_fnc_isLocalPointInBox) && {[_ptB, _x] call SG2_fnc_isLocalPointInBox}) exitWith {
            _matched = true;
        };
    } forEach _volumes;
    _matched
};

SG2_fnc_captureExteriorBaseline = {
    if (!hasInterface) exitWith {false};
    if (missionNamespace getVariable ["sg2_int_baseline_captured", false]) exitWith {true};
    if (missionNamespace getVariable ["sg2_int_clamp_active", false]) exitWith {true};

    missionNamespace setVariable ["sg2_int_saved_view_dist", viewDistance];
    missionNamespace setVariable ["sg2_int_saved_obj_view_dist", getObjectViewDistance];
    missionNamespace setVariable ["sg2_int_saved_terrain_grid", getTerrainGrid];
    missionNamespace setVariable ["sg2_int_baseline_captured", true];
    true
};

SG2_fnc_applyInteriorRenderClamp = {
    params [["_zone", createHashMap, [createHashMap]]];
    if (!hasInterface) exitWith {false};

    [] call SG2_fnc_captureExteriorBaseline;

    private _perfOn = missionNamespace getVariable ["SG2_INT_perfClampEnabled", true];
    if (_perfOn) then {
        private _savedVd = missionNamespace getVariable ["sg2_int_saved_view_dist", 1600];
        private _savedOvd = missionNamespace getVariable ["sg2_int_saved_obj_view_dist", [1600, 100]];
        private _savedObjDist = _savedOvd select 0;
        private _savedShadowDist = _savedOvd select 1;

        private _targetVd = ((_zone getOrDefault ["viewDistance", 200]) max 200) min (if (_savedVd > 0) then {_savedVd} else {200});
        private _targetObj = (_zone getOrDefault ["objectViewDistance", 100]) min (if (_savedObjDist > 0) then {_savedObjDist} else {100});
        private _targetShadow = (_zone getOrDefault ["shadowDistance", 28]) min (if (_savedShadowDist > 0) then {_savedShadowDist} else {28});
        private _targetGrid = _zone getOrDefault ["terrainGrid", 50];

        private _curOvd = getObjectViewDistance;
        if (!(missionNamespace getVariable ["sg2_int_clamp_active", false]) || {abs (viewDistance - _targetVd) > 1}) then {
            setViewDistance _targetVd;
        };
        if (
            !(missionNamespace getVariable ["sg2_int_clamp_active", false]) ||
            {abs ((_curOvd select 0) - _targetObj) > 1} ||
            {abs ((_curOvd select 1) - _targetShadow) > 1}
        ) then {
            setObjectViewDistance [_targetObj, _targetShadow];
        };
        if (!(missionNamespace getVariable ["sg2_int_clamp_active", false]) || {abs (getTerrainGrid - _targetGrid) > 0.1}) then {
            setTerrainGrid _targetGrid;
        };
        missionNamespace setVariable ["sg2_int_clamp_active", true];
    } else {
        if (missionNamespace getVariable ["sg2_int_clamp_active", false]) then {
            [] call SG2_fnc_restoreExteriorRenderState;
        };
    };

    private _lightingEnabled = missionNamespace getVariable ["SG2_SGC_LIGHTING_ENABLED", true];
    // Opt-in only: a zone must declare a calibrated "dayAperture" [min, std, max, lum]; no default look change.
    private _dayAperture = _zone getOrDefault ["dayAperture", []];
    private _wantDayAperture = _lightingEnabled && {(count _dayAperture) == 4} && {(sunOrMoon > 0.25)};
    private _apertureLocked = missionNamespace getVariable ["sg2_int_aperture_locked", false];
    if (_wantDayAperture) then {
        if (!_apertureLocked) then {
            setApertureNew _dayAperture;
            missionNamespace setVariable ["sg2_int_aperture_locked", true];
        };
    } else {
        if (_apertureLocked) then {
            setApertureNew [-1];
            missionNamespace setVariable ["sg2_int_aperture_locked", false];
        };
    };

    missionNamespace setVariable ["sg2_int_active_sealed_zone", _zone getOrDefault ["id", ""]];
    true
};

SG2_fnc_captureExteriorDate = {
    if (missionNamespace getVariable ["sg2_int_exterior_date_captured", false]) exitWith {true};
    missionNamespace setVariable ["sg2_int_exterior_date", +date];
    missionNamespace setVariable ["sg2_int_exterior_date_captured", true];
    true
};

SG2_fnc_applyInteriorClock = {
    params [["_zone", createHashMap, [createHashMap]]];
    if (!isServer) exitWith {false};

    private _interiorHour = _zone getOrDefault ["interiorHour", -1];
    if (_interiorHour < 0) exitWith {false};

    [] call SG2_fnc_captureExteriorDate;

    // Snapshot current exterior date when transitioning from un-overridden time so elapsed off-world time is preserved.
    if !(missionNamespace getVariable ["sg2_int_clock_overridden", false]) then {
        missionNamespace setVariable ["sg2_int_exterior_date", +date];
    };

    private _ext = missionNamespace getVariable ["sg2_int_exterior_date", +date];
    private _interiorMinute = _zone getOrDefault ["interiorMinute", 0];
    private _targetDate = [_ext select 0, _ext select 1, _ext select 2, _interiorHour, _interiorMinute];
    if ((date select 3) != _interiorHour || {(date select 4) != _interiorMinute}) then {
        setDate _targetDate;
        diag_log format ["[SG2] Interior zone %1 clock set to %2:%3", _zone getOrDefault ["id", "?"], _interiorHour, _interiorMinute];
    };

    missionNamespace setVariable ["sg2_int_clock_overridden", true];
    missionNamespace setVariable ["sg2_int_clock_zone_id", _zone getOrDefault ["id", ""]];
    true
};

SG2_fnc_restoreExteriorClock = {
    if (!isServer) exitWith {false};
    if !(missionNamespace getVariable ["sg2_int_clock_overridden", false]) exitWith {false};

    private _extDate = missionNamespace getVariable ["sg2_int_exterior_date", []];
    if (count _extDate == 5) then {
        setDate _extDate;
        diag_log "[SG2] Restored exterior episode clock";
    };

    missionNamespace setVariable ["sg2_int_clock_overridden", false];
    missionNamespace setVariable ["sg2_int_clock_zone_id", ""];
    true
};

SG2_fnc_applyInteriorClockForPos = {
    params [["_posASL", [], [[]]]];
    if (count _posASL != 3) exitWith {false};

    private _zones = missionNamespace getVariable ["SG2_INTERIOR_ZONES", createHashMap];
    private _matched = false;
    {
        private _zone = _zones get _x;
        if ((_zone getOrDefault ["interiorHour", -1]) < 0) then {continue};

        private _frame = [_zone] call SG2_fnc_resolveInteriorAnchor;
        if (count (_frame select 1) != 3) then {continue};

        private _localPos = [_frame, _posASL] call SG2_fnc_interiorWorldASLToLocal;
        private _inSealed = [_localPos, _zone getOrDefault ["sealedBounds", []]] call SG2_fnc_isLocalPointInBox;
        private _inThresh = [_localPos, _zone getOrDefault ["thresholdBounds", []]] call SG2_fnc_isLocalPointInBox;
        if (_inSealed || {_inThresh}) exitWith {
            [_zone] call SG2_fnc_applyInteriorClock;
            _matched = true;
        };
    } forEach (keys _zones);

    if (!_matched) then {
        [] call SG2_fnc_restoreExteriorClock;
    };
    _matched
};

SG2_fnc_transitionInterior = {
    params [
        ["_targetPosASL", [], [[]]],
        ["_targetDir", -1, [0]],
        ["_fadeOutSec", 0.4, [0]],
        ["_fadeInSec", 0.6, [0]],
        ["_caption", "", [""]]
    ];

    if (hasInterface) then {
        cutText [_caption, "BLACK OUT", _fadeOutSec];
    };
    if (count _targetPosASL == 3) then {
        [_targetPosASL] call SG2_fnc_applyInteriorClockForPos;
        if (!isNull player) then {
            player setPosASL _targetPosASL;
            if (_targetDir >= 0) then {
                player setDir _targetDir;
            };
        };
    };
    if (hasInterface) then {
        cutText ["", "BLACK IN", _fadeInSec];
    };
    true
};

SG2_fnc_restoreExteriorRenderState = {
    if (!hasInterface) exitWith {false};

    if (missionNamespace getVariable ["sg2_int_aperture_locked", false]) then {
        setApertureNew [-1];
        missionNamespace setVariable ["sg2_int_aperture_locked", false];
    };

    if (missionNamespace getVariable ["sg2_int_baseline_captured", false]) then {
        if (missionNamespace getVariable ["sg2_int_clamp_active", false]) then {
            private _savedVd = missionNamespace getVariable ["sg2_int_saved_view_dist", -1];
            private _savedOvd = missionNamespace getVariable ["sg2_int_saved_obj_view_dist", [1600, 100]];
            private _savedTg = missionNamespace getVariable ["sg2_int_saved_terrain_grid", 12.5];

            if (_savedVd > 0) then {
                setViewDistance _savedVd;
            } else {
                setViewDistance -1;
            };
            setObjectViewDistance _savedOvd;
            setTerrainGrid _savedTg;
        };
    };

    missionNamespace setVariable ["sg2_int_clamp_active", false];
    missionNamespace setVariable ["sg2_int_active_sealed_zone", ""];
    true
};

SG2_fnc_teardownZoneLights = {
    params [
        ["_zone", createHashMap, [createHashMap]],
        ["_disablePp", true, [true]]
    ];

    private _activeLights = _zone getOrDefault ["activeLights", createHashMap];
    if (count _activeLights > 0) then {
        {
            private _l = _activeLights get _x;
            if (!isNull _l) then {
                deleteVehicle _l;
            };
        } forEach (keys _activeLights);
        _zone set ["activeLights", createHashMap];
    };
    _zone set ["lastMult", -1];

    if (_disablePp) then {
        private _pp = _zone getOrDefault ["ppHandle", -1];
        if (_pp >= 0 && {_zone getOrDefault ["ppEnabled", false]}) then {
            _pp ppEffectEnable false;
            _pp ppEffectCommit 0.25;
            _zone set ["ppEnabled", false];
        };
    };

    true
};

SG2_fnc_updateZoneLightingPool = {
    params [
        ["_zone", createHashMap, [createHashMap]],
        ["_frame", [], [[]]],
        ["_inThreshold", false, [true]],
        ["_inSealed", false, [true]]
    ];
    if (!hasInterface || {isNull player}) exitWith {false};

    private _lightingEnabled = missionNamespace getVariable ["SG2_SGC_LIGHTING_ENABLED", true];
    if (!_lightingEnabled || {!(_inThreshold || {_inSealed})}) exitWith {
        [_zone, true] call SG2_fnc_teardownZoneLights;
        false
    };

    private _fixtures = _zone getOrDefault ["fixtures", []];
    private _activeLights = _zone getOrDefault ["activeLights", createHashMap];
    private _scale = ((missionNamespace getVariable ["SG2_SGC_LIGHT_SCALE", 1.0]) max 0.1) * ((missionNamespace getVariable ["SG2_INT_lightScale", 1.0]) max 0.1);
    private _isDay = (sunOrMoon > 0.25);
    private _mult = (if (_isDay) then {1.8} else {1.0}) * _scale;
    private _maxLights = (round (missionNamespace getVariable ["SG2_INT_maxActiveLights", 14])) max 1;
    private _atriumIds = _zone getOrDefault ["atriumLightIds", []];
    private _playerASL = getPosASL player;
    private _playerRefASL = _playerASL vectorAdd [0, 0, 1.5];

    private _candidates = [];
    {
        _x params ["_id", "_offset", "_col", "_amb", "_baseIntensity", "_atten", "_activeRange"];
        private _posASL = [_frame, _offset] call SG2_fnc_interiorLocalToWorldASL;
        private _dist3D = _playerASL distance _posASL;
        private _deltaZ = abs ((_playerRefASL select 2) - (_posASL select 2));
        private _isActive = _id in _activeLights;
        private _isAtrium = _id in _atriumIds;
        private _floorPenalty = if (_deltaZ > 3.8 && {!_isAtrium}) then {14.0} else {0.0};
        private _hysteresisBonus = if (_isActive) then {2.5} else {0.0};
        private _effectiveRange = _activeRange + (if (_isActive) then {3.0} else {0.0});
        private _scoreDist = _dist3D + _floorPenalty - _hysteresisBonus;

        if (_dist3D <= _effectiveRange && {_scoreDist <= (_effectiveRange + 2.0)}) then {
            _candidates pushBack [_scoreDist, _id, _posASL, _col, _amb, _baseIntensity, _atten];
        };
    } forEach _fixtures;

    _candidates sort true;

    private _winnerIds = createHashMap;
    private _selectedCount = (count _candidates) min _maxLights;
    for "_i" from 0 to (_selectedCount - 1) do {
        private _entry = _candidates select _i;
        _winnerIds set [_entry select 1, _entry];
    };

    {
        if !(_x in _winnerIds) then {
            private _oldLight = _activeLights get _x;
            if (!isNull _oldLight) then {
                deleteVehicle _oldLight;
            };
            _activeLights deleteAt _x;
        };
    } forEach (keys _activeLights);

    _frame params ["_anchorObj", "_baseASL", "_baseDir", "_baseUp"];
    private _lastBaseASL = _zone getOrDefault ["lastBaseASL", [0, 0, 0]];
    private _lastBaseDir = _zone getOrDefault ["lastBaseDir", [0, 1, 0]];
    private _lastBaseUp = _zone getOrDefault ["lastBaseUp", [0, 0, 1]];
    private _baseMoved = (_baseASL isNotEqualTo _lastBaseASL) || {_baseDir isNotEqualTo _lastBaseDir} || {_baseUp isNotEqualTo _lastBaseUp};
    private _multChanged = (_mult isNotEqualTo (_zone getOrDefault ["lastMult", -1]));

    {
        private _entry = _winnerIds get _x;
        _entry params ["", "_id", "_posASL", "_col", "_amb", "_baseIntensity", "_atten"];
        private _l = _activeLights getOrDefault [_id, objNull];

        if (isNull _l) then {
            _l = "#lightpoint" createVehicleLocal [0, 0, 0];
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
            if (_baseMoved) then {
                _l setPosASL _posASL;
            };
            if (_multChanged) then {
                _l setLightIntensity (_baseIntensity * _mult);
            };
        };
    } forEach (keys _winnerIds);

    _zone set ["activeLights", _activeLights];
    if (count _activeLights > 0 && {!(_zone getOrDefault ["loggedLights", false])}) then {
        _zone set ["loggedLights", true];
        diag_log format ["[SG2] Interior zone %1 lighting live: %2 active lights (cap %3)", _zone getOrDefault ["id", "?"], count _activeLights, _maxLights];
    };
    _zone set ["lastMult", _mult];
    _zone set ["lastBaseASL", _baseASL];
    _zone set ["lastBaseDir", _baseDir];
    _zone set ["lastBaseUp", _baseUp];

    if (_inSealed) then {
        private _pp = _zone getOrDefault ["ppHandle", -1];
        if (_pp < 0) then {
            _pp = ppEffectCreate ["ColorCorrections", 1505];
            _zone set ["ppHandle", _pp];
            _zone set ["ppEnabled", false];
        };
        private _ppEnabled = _zone getOrDefault ["ppEnabled", false];
        private _lastPpDay = _zone getOrDefault ["lastPpDay", false];
        if (_pp >= 0 && {!_ppEnabled || {_isDay isNotEqualTo _lastPpDay}}) then {
            _pp ppEffectEnable true;
            if (_isDay) then {
                _pp ppEffectAdjust [0.72, 1.08, -0.02, [0, 0.01, 0.02, 0.06], [0.90, 0.94, 1.0, 0.94], [0.299, 0.587, 0.114, 0]];
            } else {
                _pp ppEffectAdjust [1.0, 1.02, 0.0, [0, 0, 0, 0], [0.98, 0.99, 1.02, 0.99], [0.299, 0.587, 0.114, 0]];
            };
            _pp ppEffectCommit 0.5;
            _zone set ["ppEnabled", true];
            _zone set ["lastPpDay", _isDay];
        };
    } else {
        private _pp = _zone getOrDefault ["ppHandle", -1];
        if (_pp >= 0 && {_zone getOrDefault ["ppEnabled", false]}) then {
            _pp ppEffectEnable false;
            _pp ppEffectCommit 0.25;
            _zone set ["ppEnabled", false];
        };
    };

    true
};

SG2_fnc_indexZoneProps = {
    params [
        ["_zone", createHashMap, [createHashMap]],
        ["_frame", [], [[]]]
    ];
    if (_zone getOrDefault ["propsIndexed", false]) exitWith {true};
    _frame params ["_anchorObj", "_anchorASL"];
    if (count _anchorASL != 3) exitWith {false};

    private _radius = _zone getOrDefault ["indexRadius", 95];
    private _threshBox = _zone getOrDefault ["thresholdBounds", []];
    private _sealedBox = _zone getOrDefault ["sealedBounds", []];
    private _exemptClasses = _zone getOrDefault ["exemptPropClasses", []];

    private _simpleList = allSimpleObjects [];
    private _nearNormal = (nearestObjects [ASLToAGL _anchorASL, ["All"], _radius, true]) select {!isSimpleObject _x};
    private _allCandidates = _simpleList + _nearNormal;

    private _indexed = [];
    {
        private _obj = _x;
        if (isNull _obj) then {continue};
        if (!isNull _anchorObj && {_obj == _anchorObj}) then {continue};
        if (_obj isKindOf "CAManBase" || {_obj isKindOf "Logic"} || {_obj isKindOf "EmptyDetector"}) then {continue};

        private _cls = typeOf _obj;
        if (_cls in _exemptClasses) then {continue};

        private _vName = vehicleVarName _obj;
        if (_vName != "" && {((_vName select [0, 4]) in ["sg2_", "npc_"])}) then {continue};

        private _localPos = [_frame, getPosASL _obj] call SG2_fnc_interiorWorldASLToLocal;
        private _inBox = ([_localPos, _sealedBox] call SG2_fnc_isLocalPointInBox) || {[_localPos, _threshBox] call SG2_fnc_isLocalPointInBox};
        if (_inBox) then {
            _indexed pushBack [_obj, _localPos, false];
        };
    } forEach _allCandidates;

    _zone set ["indexedProps", _indexed];
    _zone set ["propsIndexed", true];
    true
};

SG2_fnc_restoreZoneProps = {
    params [["_zone", createHashMap, [createHashMap]]];
    if (!hasInterface) exitWith {false};
    private _indexed = _zone getOrDefault ["indexedProps", []];
    {
        _x params ["_obj", "", "_isHidden"];
        if (_isHidden) then {
            if (!isNull _obj) then {
                _obj hideObject false;
            };
            _x set [2, false];
        };
    } forEach _indexed;
    true
};

SG2_fnc_updateZonePropCulling = {
    params [
        ["_zone", createHashMap, [createHashMap]],
        ["_frame", [], [[]]],
        ["_playerLocal", [0, 0, 0], [[]]],
        ["_inSealed", false, [true]]
    ];
    if (!hasInterface) exitWith {false};

    [_zone, _frame] call SG2_fnc_indexZoneProps;

    private _perfOn = missionNamespace getVariable ["SG2_INT_perfClampEnabled", true];
    if (!_perfOn || {!_inSealed}) exitWith {
        [_zone] call SG2_fnc_restoreZoneProps;
        true
    };

    private _coupled = _zone getOrDefault ["coupledVolumes", []];
    private _showDist = _zone getOrDefault ["propShowDist", 20.0];
    private _hideDist = _zone getOrDefault ["propHideDist", 24.0];
    private _indexed = _zone getOrDefault ["indexedProps", []];
    private _px = _playerLocal select 0;
    private _py = _playerLocal select 1;
    private _pz = _playerLocal select 2;

    {
        _x params ["_obj", "_objLocal", "_isHidden"];
        if (isNull _obj) then {continue};

        private _sameCoupled = [_playerLocal, _objLocal, _coupled] call SG2_fnc_isPairInSameCoupledVolume;
        if (_sameCoupled) then {
            if (_isHidden) then {
                _obj hideObject false;
                _x set [2, false];
            };
            continue;
        };

        private _dx = _px - (_objLocal select 0);
        private _dy = _py - (_objLocal select 1);
        private _dz = abs (_pz - (_objLocal select 2));
        private _effDist = (sqrt ((_dx * _dx) + (_dy * _dy))) + (if (_dz > 3.2) then {_dz * 4.5} else {0});

        if (_isHidden) then {
            if (_effDist <= _showDist) then {
                _obj hideObject false;
                _x set [2, false];
            };
        } else {
            if (_effDist >= _hideDist) then {
                _obj hideObject true;
                _x set [2, true];
            };
        };
    } forEach _indexed;

    true
};

SG2_fnc_updateZoneUnitHibernation = {
    params [
        ["_zone", createHashMap, [createHashMap]],
        ["_frame", [], [[]]]
    ];
    if (!isServer) exitWith {false};
    _frame params ["", "_anchorASL"];
    if (count _anchorASL != 3) exitWith {false};

    private _players = if (isMultiplayer) then {allPlayers} else {[player] select {!isNull _x}};
    if (count _players == 0) exitWith {false};

    private _threshBox = _zone getOrDefault ["thresholdBounds", []];
    private _sealedBox = _zone getOrDefault ["sealedBounds", []];
    private _coupled = _zone getOrDefault ["coupledVolumes", []];
    private _prefixes = _zone getOrDefault ["interiorUnitPrefixes", ["sgc_"]];
    private _perfOn = missionNamespace getVariable ["SG2_INT_perfClampEnabled", true];
    private _hibEnabled = missionNamespace getVariable ["SG2_SGC_HIBERNATION_ENABLED", true];
    private _extWakeRadius = _zone getOrDefault ["exteriorWakeRadius", 120];
    private _zoneId = _zone getOrDefault ["id", ""];

    private _playerLocals = [];
    private _anyInZone = false;
    private _sealedCount = 0;
    {
        private _pLoc = [_frame, getPosASL _x] call SG2_fnc_interiorWorldASLToLocal;
        _playerLocals pushBack _pLoc;
        private _inSealed = [_pLoc, _sealedBox] call SG2_fnc_isLocalPointInBox;
        private _inThresh = [_pLoc, _threshBox] call SG2_fnc_isLocalPointInBox;
        if (_inSealed) then {
            _sealedCount = _sealedCount + 1;
        };
        if (_inSealed || {_inThresh}) then {
            _anyInZone = true;
        };
    } forEach _players;

    private _allInSealed = (_sealedCount == count _players);
    private _interiorGlobalHiber = _hibEnabled && {!_anyInZone};
    if (_zoneId == "sgc_hub") then {
        if ((missionNamespace getVariable ["sg2_sgc_hibernated", false]) isNotEqualTo _interiorGlobalHiber) then {
            missionNamespace setVariable ["sg2_sgc_hibernated", _interiorGlobalHiber, true];
        };
    };

    private _wakeUnitDist = _zone getOrDefault ["unitWakeDist", 22.0];
    private _sleepUnitDist = _zone getOrDefault ["unitSleepDist", 26.0];
    private _perRoomHiber = _zone getOrDefault ["perRoomUnitHibernation", false];
    private _hibExt = _zone getOrDefault ["hibernatedExteriorUnits", []];

    if (_hibEnabled) then {
        {
            private _u = _x;
            if (isNull _u || {isPlayer _u} || {_u in playableUnits} || {_u in switchableUnits}) then {continue};

            private _var = vehicleVarName _u;
            private _prefix = if ((count _var) >= 4) then {_var select [0, 4]} else {""};
            private _isInteriorUnit = (_prefix != "") && {_prefix in _prefixes};

            if (_isInteriorUnit) then {
                private _curHiber = _u getVariable ["sg2_int_unit_hibernated", false];
                private _wantHiber = false;

                if (_interiorGlobalHiber) then {
                    _wantHiber = true;
                } else {
                    if (_perfOn && {_perRoomHiber}) then {
                        private _uLoc = [_frame, getPosASL _u] call SG2_fnc_interiorWorldASLToLocal;
                        private _nearPlayer = false;
                        private _checkRadius = if (_curHiber) then {_wakeUnitDist} else {_sleepUnitDist};

                        {
                            private _pLoc = _x;
                            if ([_pLoc, _uLoc, _coupled] call SG2_fnc_isPairInSameCoupledVolume) exitWith {
                                _nearPlayer = true;
                            };
                            private _dx = (_pLoc select 0) - (_uLoc select 0);
                            private _dy = (_pLoc select 1) - (_uLoc select 1);
                            private _dz = abs ((_pLoc select 2) - (_uLoc select 2));
                            private _effDist = (sqrt ((_dx * _dx) + (_dy * _dy))) + (if (_dz > 3.2) then {_dz * 4.5} else {0});
                            if (_effDist <= _checkRadius) exitWith {
                                _nearPlayer = true;
                            };
                        } forEach _playerLocals;

                        _wantHiber = !_nearPlayer;
                    };
                };

                if (_wantHiber isNotEqualTo _curHiber) then {
                    _u setVariable ["sg2_int_unit_hibernated", _wantHiber];
                    if (_wantHiber) then {
                        _u setVariable ["sg2_int_hiber_posASL", getPosASL _u];
                        _u enableSimulationGlobal false;
                        _u hideObjectGlobal true;
                    } else {
                        private _savedPos = _u getVariable ["sg2_int_hiber_posASL", []];
                        if (count _savedPos == 3) then {
                            _u setPosASL _savedPos;
                            _u setVelocity [0, 0, 0];
                        };
                        _u hideObjectGlobal false;
                        _u enableSimulationGlobal true;
                    };
                };
            } else {
                if (_prefix in ["sg2_", "npc_"]) then {continue};
                if ((_u distance _anchorASL) > _extWakeRadius) then {
                    private _curExtHiber = _u getVariable ["sg2_ext_unit_hibernated", false];
                    if (_allInSealed && {_perfOn}) then {
                        if (!_curExtHiber) then {
                            _u setVariable ["sg2_ext_unit_hibernated", true];
                            _u enableSimulationGlobal false;
                            _u hideObjectGlobal true;
                            _hibExt pushBack _u;
                        };
                    };
                };
            };
        } forEach allUnits;
    };

    if ((!_allInSealed || {!_perfOn} || {!_hibEnabled}) && {count _hibExt > 0}) then {
        {
            if (!isNull _x) then {
                _x setVariable ["sg2_ext_unit_hibernated", false];
                _x hideObjectGlobal false;
                _x enableSimulationGlobal true;
            };
        } forEach _hibExt;
        _zone set ["hibernatedExteriorUnits", []];
    } else {
        _zone set ["hibernatedExteriorUnits", _hibExt];
    };

    true
};

SG2_fnc_startInteriorManager = {
    if (missionNamespace getVariable ["sg2_interior_manager_running", false]) exitWith {true};
    missionNamespace setVariable ["sg2_interior_manager_running", true];

    [] call SG2_fnc_initInteriorSettings;

    if (hasInterface && {!(missionNamespace getVariable ["sg2_int_lifecycle_eh_added", false])}) then {
        missionNamespace setVariable ["sg2_int_lifecycle_eh_added", true];
        addMissionEventHandler ["Ended", {
            [] call SG2_fnc_restoreExteriorRenderState;
            if (isServer) then {
                [] call SG2_fnc_restoreExteriorClock;
            };
        }];
        addMissionEventHandler ["Loaded", {
            missionNamespace setVariable ["sg2_int_clamp_active", false];
            missionNamespace setVariable ["sg2_int_aperture_locked", false];
        }];
    };

    [] spawn {
        waitUntil {
            sleep 0.1;
            time > 0 && {(!hasInterface) || {!isNull player}}
        };

        if (isServer) then {
            [] call SG2_fnc_captureExteriorDate;
        };
        if (hasInterface) then {
            [] call SG2_fnc_captureExteriorBaseline;
        };

        private _unitTick = 0;
        while {(!hasInterface) || {alive player} || {time > 0}} do {
            private _zones = missionNamespace getVariable ["SG2_INTERIOR_ZONES", createHashMap];
            private _sealedZoneSpec = createHashMap;

            {
                private _zone = _zones get _x;
                private _frame = [_zone] call SG2_fnc_resolveInteriorAnchor;
                private _anchorASL = _frame select 1;
                if (count _anchorASL != 3) then {continue};

                if (hasInterface && {!isNull player}) then {
                    private _pLocal = [_frame, getPosASL player] call SG2_fnc_interiorWorldASLToLocal;
                    private _inSealed = [_pLocal, _zone getOrDefault ["sealedBounds", []]] call SG2_fnc_isLocalPointInBox;
                    private _inThreshold = [_pLocal, _zone getOrDefault ["thresholdBounds", []]] call SG2_fnc_isLocalPointInBox;

                    private _interiorHour = _zone getOrDefault ["interiorHour", -1];
                    if !(_zone getOrDefault ["startupClockChecked", false]) then {
                        _zone set ["startupClockChecked", true];
                        if (isServer && {_inSealed} && {_interiorHour >= 0}) then {
                            [_zone] call SG2_fnc_applyInteriorClock;
                        };
                    } else {
                        if (isServer && {_interiorHour >= 0} && {(_zone getOrDefault ["clockMode", "transition_only"]) == "sealed_auto"}) then {
                            if (_inSealed) then {
                                if !(missionNamespace getVariable ["sg2_int_clock_overridden", false]) then {
                                    [_zone] call SG2_fnc_applyInteriorClock;
                                };
                            } else {
                                if (!_inThreshold && {(missionNamespace getVariable ["sg2_int_clock_zone_id", ""]) == (_zone getOrDefault ["id", ""])}) then {
                                    [] call SG2_fnc_restoreExteriorClock;
                                };
                            };
                        };
                    };

                    if (_inSealed) then {
                        _sealedZoneSpec = _zone;
                    };

                    [_zone, _frame, _inThreshold, _inSealed] call SG2_fnc_updateZoneLightingPool;
                    [_zone, _frame, _pLocal, _inSealed] call SG2_fnc_updateZonePropCulling;
                };

                if (isServer && {(_unitTick mod 2) == 0}) then {
                    [_zone, _frame] call SG2_fnc_updateZoneUnitHibernation;
                };
            } forEach (keys _zones);

            if (hasInterface && {!isNull player}) then {
                if (count _sealedZoneSpec > 0) then {
                    [_sealedZoneSpec] call SG2_fnc_applyInteriorRenderClamp;
                } else {
                    if ((missionNamespace getVariable ["sg2_int_clamp_active", false]) || {missionNamespace getVariable ["sg2_int_aperture_locked", false]}) then {
                        [] call SG2_fnc_restoreExteriorRenderState;
                    };
                };
            };

            _unitTick = _unitTick + 1;
            sleep 0.5;
        };

        if (hasInterface) then {
            [] call SG2_fnc_restoreExteriorRenderState;
        };
        missionNamespace setVariable ["sg2_interior_manager_running", false];
    };

    true
};

SG2_fnc_registerInteriorZone = {
    params [["_spec", createHashMap, [createHashMap]]];

    private _id = _spec getOrDefault ["id", ""];
    if (_id == "") exitWith {false};

    private _zones = missionNamespace getVariable ["SG2_INTERIOR_ZONES", createHashMap];
    if (_id in _zones) exitWith {
        [] call SG2_fnc_startInteriorManager;
        true
    };

    _spec set ["activeLights", createHashMap];
    _spec set ["hibernatedExteriorUnits", []];
    _spec set ["indexedProps", []];
    _spec set ["propsIndexed", false];
    _spec set ["ppHandle", -1];
    _spec set ["ppEnabled", false];
    _spec set ["lastMult", -1];

    _zones set [_id, _spec];
    missionNamespace setVariable ["SG2_INTERIOR_ZONES", _zones];

    [] call SG2_fnc_startInteriorManager;
    true
};
