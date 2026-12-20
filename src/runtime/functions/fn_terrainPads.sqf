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
    private _overlaps = 0;
    private _solidBoxes = [];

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
                private _bmin = _bb select 0;
                private _bmax = _bb select 1;
                private _bottomAsl = (ATLToASL (_obj modelToWorld [0, 0, _bmin select 2])) select 2;
                private _topAsl = (ATLToASL (_obj modelToWorld [0, 0, _bmax select 2])) select 2;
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

                private _cls = typeOf _obj;
                private _clsLow = toLower _cls;
                private _cat = "structure";
                if (_clsLow != "sga_gate_orbital" && {("_wall_" in _clsLow) || {"_gate_" in _clsLow}}) then {
                    _cat = "wall";
                } else {
                    if (("boulder" in _clsLow) || {"stone" in _clsLow}) then {
                        _cat = "rock";
                    } else {
                        if (("crate" in _clsLow) || {"laptop" in _clsLow} || {"column" in _clsLow}) then {
                            _cat = "prop";
                        };
                    };
                };

                private _hx = ((_bmax select 0) - (_bmin select 0)) * 0.5;
                private _hy = ((_bmax select 1) - (_bmin select 1)) * 0.5;
                if (_hx > 0.05 && {_hy > 0.05}) then {
                    _solidBoxes pushBack [_cls, vehicleVarName _obj, _posW select 0, _posW select 1, getDir _obj, _hx, _hy, _cat];
                };
            };
        };
    } forEach (allMissionObjects "All");

    // Live 2D OBB (SAT) overlap check across outdoor non-ignored objects
    private _nBoxes = count _solidBoxes;
    for "_i" from 0 to (_nBoxes - 2) do {
        private _a = _solidBoxes select _i;
        _a params ["_aType", "_aName", "_ax", "_ay", "_aDir", "_aHx", "_aHy", "_aCat"];
        private _aReach = sqrt (_aHx * _aHx + _aHy * _aHy);
        private _ac = cos _aDir;
        private _as = sin _aDir;
        private _aCorners = [
            [_ax + (-_aHx * _ac) + (-_aHy * _as), _ay - (-_aHx * _as) + (-_aHy * _ac)],
            [_ax + (_aHx * _ac) + (-_aHy * _as), _ay - (_aHx * _as) + (-_aHy * _ac)],
            [_ax + (_aHx * _ac) + (_aHy * _as), _ay - (_aHx * _as) + (_aHy * _ac)],
            [_ax + (-_aHx * _ac) + (_aHy * _as), _ay - (-_aHx * _as) + (_aHy * _ac)]
        ];

        for "_j" from (_i + 1) to (_nBoxes - 1) do {
            private _b = _solidBoxes select _j;
            _b params ["_bType", "_bName", "_bx", "_by", "_bDir", "_bHx", "_bHy", "_bCat"];
            private _dist = [_ax, _ay] distance2D [_bx, _by];
            private _bReach = sqrt (_bHx * _bHx + _bHy * _bHy);

            if (_dist <= (_aReach + _bReach)) then {
                private _maxAllowed = 0.35;
                if (_aCat == "wall" && {_bCat == "wall"}) then {
                    _maxAllowed = 3.5;
                } else {
                    if (_aCat == "rock" && {_bCat == "rock"}) then {
                        _maxAllowed = 6.0;
                    } else {
                        if ((_aCat == "wall" && {_bCat == "rock"}) || {_aCat == "rock" && {_bCat == "wall"}}) then {
                            _maxAllowed = 1.5;
                        } else {
                            if ((_aCat == "structure" && {_bCat == "wall"}) || {_aCat == "wall" && {_bCat == "structure"}}) then {
                                _maxAllowed = 0.5;
                            } else {
                                if ((_aCat == "structure" && {_bCat == "rock"}) || {_aCat == "rock" && {_bCat == "structure"}}) then {
                                    _maxAllowed = 0.5;
                                };
                            };
                        };
                    };
                };

                private _bc = cos _bDir;
                private _bs = sin _bDir;
                private _bCorners = [
                    [_bx + (-_bHx * _bc) + (-_bHy * _bs), _by - (-_bHx * _bs) + (-_bHy * _bc)],
                    [_bx + (_bHx * _bc) + (-_bHy * _bs), _by - (_bHx * _bs) + (-_bHy * _bc)],
                    [_bx + (_bHx * _bc) + (_bHy * _bs), _by - (_bHx * _bs) + (_bHy * _bc)],
                    [_bx + (-_bHx * _bc) + (_bHy * _bs), _by - (-_bHx * _bs) + (_bHy * _bc)]
                ];

                private _axes = [[_ac, -_as], [_as, _ac], [_bc, -_bs], [_bs, _bc]];
                private _minPen = 1e9;
                private _separated = false;

                {
                    if (!_separated) then {
                        private _ux = _x select 0;
                        private _uy = _x select 1;
                        private _minA = 1e9; private _maxA = -1e9;
                        private _minB = 1e9; private _maxB = -1e9;
                        {
                            private _p = ((_x select 0) * _ux) + ((_x select 1) * _uy);
                            if (_p < _minA) then { _minA = _p; };
                            if (_p > _maxA) then { _maxA = _p; };
                        } forEach _aCorners;
                        {
                            private _p = ((_x select 0) * _ux) + ((_x select 1) * _uy);
                            if (_p < _minB) then { _minB = _p; };
                            if (_p > _maxB) then { _maxB = _p; };
                        } forEach _bCorners;

                        private _ov = (_maxA min _maxB) - (_minA max _minB);
                        if (_ov <= 0) then {
                            _separated = true;
                        } else {
                            if (_ov < _minPen) then { _minPen = _ov; };
                        };
                    };
                } forEach _axes;

                if (!_separated && {_minPen > _maxAllowed}) then {
                    _overlaps = _overlaps + 1;
                    diag_log format [
                        "[SG2_AUDIT] OVERLAP %1 (%2) <-> %3 (%4) | pen=%5m dist=%6m",
                        _aType,
                        _aName,
                        _bType,
                        _bName,
                        _minPen toFixed 2,
                        _dist toFixed 2
                    ];
                };
            };
        };
    };

    // NPC & Waypoint floor support + wall/glass crossing audit (reusable across all Episodes)
    private _npcIssues = 0;
    private _auditedGroups = [];
    {
        private _u = _x;
        if (isNull _u || {isPlayer _u} || {!alive _u}) then {continue};

        private _uPosASL = getPosASL _u;
        private _ux = _uPosASL select 0;
        private _uy = _uPosASL select 1;
        private _uz = _uPosASL select 2;
        private _uTerrainZ = getTerrainHeightASL [_ux, _uy];
        private _uSupported = (abs (_uz - _uTerrainZ) <= 0.35) || {
            (count (lineIntersectsSurfaces [[_ux, _uy, _uz + 0.6], [_ux, _uy, _uz - 0.6], _u, objNull, true, 1, "ROADWAY", "GEOM"])) > 0
        };
        if (!_uSupported) then {
            _npcIssues = _npcIssues + 1;
            diag_log format ["[SG2_AUDIT] NPC_FLOATING %1 (%2) @ %3", typeOf _u, vehicleVarName _u, _uPosASL];
        };

        private _grp = group _u;
        if !(_grp in _auditedGroups) then {
            _auditedGroups pushBack _grp;
            private _nonCycleWps = (waypoints _grp) select {(waypointType _x) != "CYCLE"};
            private _wpCount = count _nonCycleWps;
            if (_wpCount >= 2) then {
                for "_wi" from 0 to (_wpCount - 1) do {
                    private _wpA = AGLToASL (waypointPosition (_nonCycleWps select _wi));
                    private _wpB = AGLToASL (waypointPosition (_nonCycleWps select ((_wi + 1) mod _wpCount)));
                    private _pA = [_wpA select 0, _wpA select 1, _uz];
                    private _pB = [_wpB select 0, _wpB select 1, _uz];
                    private _pMid = [((_pA select 0) + (_pB select 0)) * 0.5, ((_pA select 1) + (_pB select 1)) * 0.5, _uz];

                    {
                        private _pt = _x;
                        private _ptTerrainZ = getTerrainHeightASL [_pt select 0, _pt select 1];
                        private _ptSupported = (abs ((_pt select 2) - _ptTerrainZ) <= 0.35) || {
                            (count (lineIntersectsSurfaces [_pt vectorAdd [0, 0, 0.6], _pt vectorAdd [0, 0, -0.6], _u, objNull, true, 1, "ROADWAY", "GEOM"])) > 0
                        };
                        if (!_ptSupported) exitWith {
                            _npcIssues = _npcIssues + 1;
                            diag_log format ["[SG2_AUDIT] WP_UNSUPPORTED %1 leg=%2 @ %3", vehicleVarName _u, _wi, _pt];
                        };
                    } forEach [_pA, _pMid, _pB];

                    if ((_pA distance2D _pB) > 0.25) then {
                        private _hits = (lineIntersectsSurfaces [
                            _pA vectorAdd [0, 0, 1.1],
                            _pB vectorAdd [0, 0, 1.1],
                            _u,
                            objNull,
                            true,
                            4,
                            "GEOM",
                            "VIEW"
                        ]) select {!((_x select 2) isKindOf "CAManBase")};
                        if (count _hits > 0) then {
                            _npcIssues = _npcIssues + 1;
                            diag_log format ["[SG2_AUDIT] WP_BLOCKED %1 leg=%2 %3 -> %4", vehicleVarName _u, _wi, _pA, _pB];
                        };
                    };
                };
            };
        };
    } forEach allUnits;

    private _msg = format [
        "[SG-2 Placement Audit] Checked %1 objects: %2 floating, %3 buried, %4 overlaps, %5 npc/wp issues (details in RPT).",
        _checked,
        _floating,
        _buried,
        _overlaps,
        _npcIssues
    ];
    diag_log _msg;
    systemChat _msg;
    hintSilent _msg;

    [_floating, _buried, _overlaps, _checked, _npcIssues]
};

SG2_fnc_edenOnMissionLoad = {
    private _padsRel = "terrain_pads.sqf";
    private _exists = fileExists _padsRel;
    diag_log format ["[SG2_TERRAIN] Eden OnMissionLoad: padsRel=%1 exists=%2", _padsRel, _exists];
    if (_exists) then {
        missionNamespace setVariable ["sg2_terrain_pads_raw_backup", createHashMap];
        call compile preprocessFileLineNumbers _padsRel;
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

SG2_fnc_edenLevelUnderSelected = {
    private _selected = get3DENSelected "object";
    if (count _selected == 0) exitWith {
        systemChat "[SG-2] Select one or more objects in Eden first.";
        false
    };

    private _sumX = 0;
    private _sumZ = 0;
    private _sumOriginAsl = 0;
    {
        private _posW = getPosWorld _x;
        private _originAsl = ((getPosASL _x) select 2) - ((boundingCenter _x) select 2);
        _sumX = _sumX + (_posW select 0);
        _sumZ = _sumZ + (_posW select 1);
        _sumOriginAsl = _sumOriginAsl + _originAsl;
    } forEach _selected;

    private _n = count _selected;
    private _cx = round (_sumX / _n);
    private _cz = round (_sumZ / _n);
    private _targetAsl = (round ((_sumOriginAsl / _n) * 100)) / 100;

    private _maxDist = 6;
    {
        private _posW = getPosWorld _x;
        private _bb = boundingBoxReal _x;
        private _bmin = _bb select 0;
        private _bmax = _bb select 1;
        private _halfDiag = 0.5 * sqrt (
            (((_bmax select 0) - (_bmin select 0)) ^ 2) +
            (((_bmax select 1) - (_bmin select 1)) ^ 2)
        );
        private _d = ([_cx, _cz] distance2D [_posW select 0, _posW select 1]) + _halfDiag;
        if (_d > _maxDist) then { _maxDist = _d; };
    } forEach _selected;

    private _flatR = ceil (_maxDist + 4);
    private _blendR = 16 max (round (_flatR * 0.4));

    private _verts = [["pad_selected", [_cx, _cz], _flatR, _blendR, _targetAsl]] call SG2_fnc_applyTerrainPads;
    private _snippet = format [
        '["pad_custom", [%1, %2], %3, %4, %5]',
        _cx,
        _cz,
        _flatR,
        _blendR,
        _targetAsl
    ];
    copyToClipboard _snippet;
    diag_log format ["[SG2_TERRAIN] LevelUnderSelected applied (%1 verts): %2", _verts, _snippet];
    systemChat format ["[SG-2] Leveled %1 verts; pad copied to clipboard: %2", _verts, _snippet];
    true
};
