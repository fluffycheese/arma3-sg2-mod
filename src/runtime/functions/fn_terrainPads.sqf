// Stargate SG-2: Declarative Terrain Pads (setTerrainHeight) & Live Placement Auditor
// Shared by mission runtime, savegame Loaded EH, and @SG2_Core Eden 3DEN Tools.

SG2_fnc_applyTerrainPads = {
    params [
        ["_pads", missionNamespace getVariable ["SG2_TERRAIN_PADS", []], [[]]]
    ];

    if (count _pads == 0) exitWith { 0 };

    private _cellSize = (getTerrainInfo select 2) max 1;
    private _backup = missionNamespace getVariable ["sg2_terrain_pads_raw_backup", createHashMap];
    private _edits = [];
    private _padEdits = createHashMap;

    {
        _x params [
            ["_padId", "", [""]],
            ["_center", [], [[]]],
            ["_flatRadius", 10, [0]],
            ["_blendRadius", 16, [0]],
            ["_targetAsl", 0, [0]]
        ];

        if (count _center < 2) then {
            diag_log format ["[SG2_TERRAIN] Skipping malformed pad %1", _padId];
        } else {
            private _cx = _center select 0;
            private _cz = _center select 1;
            private _outerR = _flatRadius + _blendRadius;

            private _minGx = floor ((_cx - _outerR) / _cellSize);
            private _maxGx = ceil ((_cx + _outerR) / _cellSize);
            private _minGz = floor ((_cz - _outerR) / _cellSize);
            private _maxGz = ceil ((_cz + _outerR) / _cellSize);

            for "_gz" from _minGz to _maxGz do {
                for "_gx" from _minGx to _maxGx do {
                    private _vx = _gx * _cellSize;
                    private _vz = _gz * _cellSize;
                    private _d = [_vx, _vz] distance2D [_cx, _cz];
                    if (_d <= _outerR) then {
                        private _key = format ["%1_%2", _gx, _gz];
                        if !(_key in _backup) then {
                            private _origH = getTerrainHeightASL [_vx, _vz];
                            _backup set [_key, [_vx, _vz, _origH]];
                        };

                        private _curH = if (_key in _padEdits) then {
                            (_padEdits get _key) select 2
                        } else {
                            (_backup get _key) select 2
                        };

                        private _newH = _targetAsl;
                        if (_d > _flatRadius) then {
                            private _t = (_d - _flatRadius) / (_blendRadius max 0.001);
                            // SQF cos expects degrees (0..180 for cosine feathering).
                            private _w = 0.5 * (1 + cos (_t * 180));
                            _newH = _curH + (_targetAsl - _curH) * _w;
                        };
                        _padEdits set [_key, [_vx, _vz, _newH]];
                    };
                };
            };
        };
    } forEach _pads;

    {
        _edits pushBack _y;
    } forEach _padEdits;

    missionNamespace setVariable ["sg2_terrain_pads_raw_backup", _backup];
    if (count _edits > 0) then {
        // adjustObjects=false keeps pre-seated mission objects at exact authored world Y.
        setTerrainHeight [_edits, false];
        missionNamespace setVariable ["sg2_terrain_pads_applied", true];
        diag_log format [
            "[SG2_TERRAIN] Applied %1 terrain pad(s) (%2 grid vertices modified).",
            count _pads,
            count _edits
        ];
    };

    count _edits
};

SG2_fnc_resetTerrainPads = {
    private _backup = missionNamespace getVariable ["sg2_terrain_pads_raw_backup", createHashMap];
    if (count _backup == 0) exitWith {
        systemChat "[SG-2] No modified terrain pad backup to restore.";
        0
    };

    private _restore = [];
    {
        _restore pushBack _y;
    } forEach _backup;

    setTerrainHeight [_restore, false];
    missionNamespace setVariable ["sg2_terrain_pads_applied", false];
    diag_log format ["[SG2_TERRAIN] Restored %1 raw terrain vertices.", count _restore];
    systemChat format ["[SG-2] Restored %1 raw terrain vertices.", count _restore];
    count _restore
};

SG2_fnc_registerTerrainPadSaveHandler = {
    if (missionNamespace getVariable ["sg2_terrain_pads_loaded_eh_registered", false]) exitWith { true };
    missionNamespace setVariable ["sg2_terrain_pads_loaded_eh_registered", true];
    addMissionEventHandler ["Loaded", {
        if (!isNil "SG2_TERRAIN_PADS") then {
            [SG2_TERRAIN_PADS] call SG2_fnc_applyTerrainPads;
        };
    }];
    true
};

SG2_fnc_auditPlacement = {
    params [
        ["_excludeBoxCenter", [], [[]]],
        ["_excludeBoxRadius", 65, [0]]
    ];

    if (count _excludeBoxCenter < 2) then {
        private _sgcBases = allMissionObjects "sga_sgc_base";
        if (count _sgcBases > 0) then {
            _excludeBoxCenter = getPosWorld (_sgcBases select 0);
        };
    };

    private _checked = 0;
    private _floating = 0;
    private _buried = 0;

    {
        private _obj = _x;
        private _isCandidate =
            !isNull _obj &&
            {!(_obj isKindOf "Man")} &&
            {!(_obj isKindOf "Logic")} &&
            {!(_obj isKindOf "Helper_Base_F")} &&
            {typeOf _obj != ""} &&
            {typeOf _obj != "#particlesource"} &&
            {
                (_obj isKindOf "Building") ||
                {_obj isKindOf "Static"} ||
                {_obj isKindOf "Thing"} ||
                {_obj isKindOf "AllVehicles"}
            };

        if (_isCandidate) then {
            private _posW = getPosWorld _obj;
            private _inExcluded = (count _excludeBoxCenter >= 2) && {
                ([_posW select 0, _posW select 1] distance2D [_excludeBoxCenter select 0, _excludeBoxCenter select 1]) <= _excludeBoxRadius
            };
            private _atlZ = (getPosATL _obj) select 2;

            if (!_inExcluded && {_atlZ <= 15}) then {
                _checked = _checked + 1;
                private _groundAsl = getTerrainHeightASL _posW;
                private _originAsl = (getPosASL _obj) select 2;
                private _bb = boundingBoxReal _obj;
                private _bottomAsl = (ATLToASL (_obj modelToWorld [0, 0, (_bb select 0) select 2])) select 2;
                private _topAsl = (ATLToASL (_obj modelToWorld [0, 0, (_bb select 1) select 2])) select 2;
                private _bcZ = (boundingCenter _obj) select 2;

                private _originDelta = _originAsl - _groundAsl;
                private _bottomDelta = _bottomAsl - _groundAsl;

                if (_bottomDelta > 0.35) then {
                    _floating = _floating + 1;
                    diag_log format [
                        "[SG2_AUDIT] FLOATING %1 (%2) @ %3 | originDelta=%4m bottomDelta=%5m bcZ=%6m",
                        typeOf _obj,
                        vehicleVarName _obj,
                        _posW,
                        _originDelta toFixed 3,
                        _bottomDelta toFixed 3,
                        _bcZ toFixed 3
                    ];
                } else {
                    if (_originDelta < -1.0 || {(_topAsl - _groundAsl) < 0.4}) then {
                        _buried = _buried + 1;
                        diag_log format [
                            "[SG2_AUDIT] BURIED %1 (%2) @ %3 | originDelta=%4m bottomDelta=%5m bcZ=%6m",
                            typeOf _obj,
                            vehicleVarName _obj,
                            _posW,
                            _originDelta toFixed 3,
                            _bottomDelta toFixed 3,
                            _bcZ toFixed 3
                        ];
                    };
                };
            };
        };
    } forEach (allMissionObjects "All");

    private _msg = format [
        "[SG-2 Placement Audit] Checked %1 objects: %2 floating, %3 buried (details in RPT).",
        _checked,
        _floating,
        _buried
    ];
    diag_log _msg;
    systemChat _msg;
    hintSilent _msg;

    [_floating, _buried, _checked]
};

SG2_fnc_edenOnMissionLoad = {
    private _padsFile = getMissionPath "terrain_pads.sqf";
    if (_padsFile != "" && {fileExists _padsFile}) then {
        missionNamespace setVariable ["sg2_terrain_pads_raw_backup", createHashMap];
        call compile preprocessFileLineNumbers _padsFile;
        if (!isNil "SG2_TERRAIN_PADS") then {
            private _count = [SG2_TERRAIN_PADS] call SG2_fnc_applyTerrainPads;
            systemChat format [
                "[SG-2] Auto-applied %1 terrain pad(s) (%2 verts) for Eden WYSIWYG.",
                count SG2_TERRAIN_PADS,
                _count
            ];
        };
    };
    true
};
