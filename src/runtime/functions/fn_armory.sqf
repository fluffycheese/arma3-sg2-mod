// Stargate SG-2: Armory 2D Deployment Kit & Curated Weapon Preset Selector (B-004, ADR-0006)
// Strictly uses verified Season Core Modpack classnames with vanilla isClass fallbacks so missing
// CUP Weapons or TRYK packs never trigger config popups.

SG2_fnc_resolveArmoryClass = {
    params [
        ["_candidates", [], [[]]],
        ["_cfgRoot", "CfgWeapons", [""]]
    ];
    private _resolved = "";
    {
        if (_x != "" && {isClass (configFile >> _cfgRoot >> _x)}) exitWith {
            _resolved = _x;
        };
    } forEach _candidates;
    _resolved
};

SG2_fnc_resolveArmorySlot4 = {
    private _roster = missionNamespace getVariable ["SG2_EP_SQUAD_ROSTER", []];
    private _hasTalia = false;
    {
        if (_x isEqualType "" && {_x == "sg2_talia"}) exitWith {
            _hasTalia = true;
        };
        if (_x isEqualType createHashMap && {(_x getOrDefault ["unitId", ""]) == "sg2_talia"}) exitWith {
            _hasTalia = true;
        };
    } forEach _roster;

    if (!_hasTalia) then {
        private _taliaObj = missionNamespace getVariable ["sg2_talia", objNull];
        if (!isNull _taliaObj && {alive _taliaObj}) then {
            _hasTalia = true;
        };
    };

    if (_hasTalia) then {
        ["sg2_talia", "Talia of Abydos (Guide / Specialist)"]
    } else {
        ["sg2_sterling", "Dr. Julian Sterling (Scientist / Specialist)"]
    }
};

SG2_fnc_getArmoryKitSpecs = {
    createHashMapFromArray [
        ["kit_01_onbase", createHashMapFromArray [
            ["kitId", "kit_01_onbase"],
            ["label", "On-Base Blue"],
            ["buttonIdc", 5510],
            ["uniforms", ["SGA_SGC_BLUE", "SGA_SG1_Uniform_blue"]],
            ["vests", ["SGA_sgc_vest"]],
            ["headgear", ["sga_H_Cap_blue", "sga_sgc_hat_blue"]],
            ["goggles", []],
            ["backpack", ""],
            ["summary", "SGC blue fatigues, duty vest, garrison cap. Garrison standard only."]
        ]],
        ["kit_02_temperate", createHashMapFromArray [
            ["kitId", "kit_02_temperate"],
            ["label", "Temperate OD Green"],
            ["buttonIdc", 5511],
            ["uniforms", ["SGA_SG1_Uniform", "TRYK_U_B_OD_OD_CombatUniform"]],
            ["vests", ["SGA_sgc_vest"]],
            ["headgear", ["sga_sgc_helmet_olive", "sga_sgc_hat_blue"]],
            ["goggles", []],
            ["backpack", "B_AssaultPack_rgr"],
            ["summary", "Classic SG-1 olive BDU, tactical vest, patrol pack. Ideal for forests."]
        ]],
        ["kit_03_desert", createHashMapFromArray [
            ["kitId", "kit_03_desert"],
            ["label", "Desert Recon"],
            ["buttonIdc", 5512],
            ["uniforms", ["SGA_SG1_Uniform_desert", "TRYK_U_B_3CD_BLK_BDUTshirt", "TRYK_U_B_TANTAN_CombatUniform"]],
            ["vests", ["TRYK_V_ArmorVest_tan", "SGA_sgc_vest"]],
            ["headgear", ["H_Booniehat_khk", "H_Cap_tan"]],
            ["goggles", ["TRYK_Shemagh"]],
            ["backpack", "B_AssaultPack_cbr"],
            ["summary", "Desert 3-color/tan BDU, tan vest, shemagh, desert pack. Ideal for dunes."]
        ]]
    ]
};

SG2_fnc_getArmoryMemberSpecs = {
    private _slot4 = [] call SG2_fnc_resolveArmorySlot4;
    _slot4 params ["_slot4Id", "_slot4Label"];

    [
        createHashMapFromArray [
            ["unitId", "sg2_mercer"],
            ["displayName", "Major Callum Mercer (Team Leader)"],
            ["presets", [
                createHashMapFromArray [
                    ["id", "p90"],
                    ["label", "P90"],
                    ["classes", ["CUP_smg_p90_black", "SMG_03C_black"]],
                    ["suppressedClasses", []],
                    ["suppressors", ["muzzle_snds_570"]],
                    ["supportsSuppressor", true],
                    ["sidearmOnly", false]
                ],
                createHashMapFromArray [
                    ["id", "mp5"],
                    ["label", "MP5A5 / MP5SD6"],
                    ["classes", ["CUP_smg_MP5A5", "SMG_02_F"]],
                    ["suppressedClasses", ["CUP_smg_MP5SD6"]],
                    ["suppressors", ["muzzle_snds_L"]],
                    ["supportsSuppressor", true],
                    ["sidearmOnly", false]
                ],
                createHashMapFromArray [
                    ["id", "m4a1"],
                    ["label", "M4A1"],
                    ["classes", ["CUP_arifle_M4A1_black", "CUP_arifle_Colt727", "arifle_MXC_Black_F"]],
                    ["suppressedClasses", []],
                    ["suppressors", ["CUP_muzzle_snds_M16", "muzzle_snds_M"]],
                    ["supportsSuppressor", true],
                    ["sidearmOnly", false]
                ],
                createHashMapFromArray [
                    ["id", "m16a2"],
                    ["label", "M16A2"],
                    ["classes", ["CUP_arifle_M16A2", "CUP_arifle_Colt645", "arifle_MX_Black_F"]],
                    ["suppressedClasses", []],
                    ["suppressors", ["CUP_muzzle_snds_M16", "muzzle_snds_M"]],
                    ["supportsSuppressor", true],
                    ["sidearmOnly", false]
                ]
            ]]
        ],
        createHashMapFromArray [
            ["unitId", "sg2_boone"],
            ["displayName", "Master Chief Marcus Boone (Point / Heavy)"],
            ["presets", [
                createHashMapFromArray [
                    ["id", "m249"],
                    ["label", "M249 SAW"],
                    ["classes", ["CUP_lmg_M249_E2", "CUP_lmg_m249_para", "LMG_Mk200_F"]],
                    ["suppressedClasses", []],
                    ["suppressors", []],
                    ["supportsSuppressor", false],
                    ["sidearmOnly", false]
                ],
                createHashMapFromArray [
                    ["id", "mp5"],
                    ["label", "MP5A5 / MP5SD6"],
                    ["classes", ["CUP_smg_MP5A5", "SMG_02_F"]],
                    ["suppressedClasses", ["CUP_smg_MP5SD6"]],
                    ["suppressors", ["muzzle_snds_L"]],
                    ["supportsSuppressor", true],
                    ["sidearmOnly", false]
                ],
                createHashMapFromArray [
                    ["id", "m4a1"],
                    ["label", "M4A1"],
                    ["classes", ["CUP_arifle_M4A1_black", "CUP_arifle_Colt727", "arifle_MXC_Black_F"]],
                    ["suppressedClasses", []],
                    ["suppressors", ["CUP_muzzle_snds_M16", "muzzle_snds_M"]],
                    ["supportsSuppressor", true],
                    ["sidearmOnly", false]
                ]
            ]]
        ],
        createHashMapFromArray [
            ["unitId", "sg2_hale"],
            ["displayName", "Captain Simon Hale (Engineer / Comms)"],
            ["presets", [
                createHashMapFromArray [
                    ["id", "p90"],
                    ["label", "P90"],
                    ["classes", ["CUP_smg_p90_black", "SMG_03C_black"]],
                    ["suppressedClasses", []],
                    ["suppressors", ["muzzle_snds_570"]],
                    ["supportsSuppressor", true],
                    ["sidearmOnly", false]
                ],
                createHashMapFromArray [
                    ["id", "mp5"],
                    ["label", "MP5SD6 / MP5A5"],
                    ["classes", ["CUP_smg_MP5A5", "SMG_02_F"]],
                    ["suppressedClasses", ["CUP_smg_MP5SD6"]],
                    ["suppressors", ["muzzle_snds_L"]],
                    ["supportsSuppressor", true],
                    ["sidearmOnly", false]
                ],
                createHashMapFromArray [
                    ["id", "m4a1"],
                    ["label", "M4A1"],
                    ["classes", ["CUP_arifle_M4A1_black", "CUP_arifle_Colt727", "arifle_MXC_Black_F"]],
                    ["suppressedClasses", []],
                    ["suppressors", ["CUP_muzzle_snds_M16", "muzzle_snds_M"]],
                    ["supportsSuppressor", true],
                    ["sidearmOnly", false]
                ]
            ]]
        ],
        createHashMapFromArray [
            ["unitId", _slot4Id],
            ["displayName", _slot4Label],
            ["presets", [
                createHashMapFromArray [
                    ["id", "m9_only"],
                    ["label", "M9 Sidearm Only"],
                    ["classes", ["CUP_hgun_M9", "hgun_P07_F"]],
                    ["suppressedClasses", ["CUP_hgun_M9_snds"]],
                    ["suppressors", ["muzzle_snds_L"]],
                    ["supportsSuppressor", true],
                    ["sidearmOnly", true]
                ],
                createHashMapFromArray [
                    ["id", "mp5_compact"],
                    ["label", "Compact MP5"],
                    ["classes", ["CUP_smg_MP5A5", "SMG_02_F"]],
                    ["suppressedClasses", ["CUP_smg_MP5SD6"]],
                    ["suppressors", ["muzzle_snds_L"]],
                    ["supportsSuppressor", true],
                    ["sidearmOnly", false]
                ]
            ]]
        ]
    ]
};

SG2_fnc_getBiomeCamoCoef = {
    params [
        ["_kitId", "", [""]],
        ["_biome", "", [""]]
    ];
    if (_kitId == "") then {
        _kitId = missionNamespace getVariable ["sg2_armory_selected_kit", "kit_01_onbase"];
    };
    if (_biome == "") then {
        _biome = missionNamespace getVariable ["sg2_episode_biome", "desert"];
    };
    private _biomeLow = toLower _biome;

    switch (_biomeLow) do {
        case "desert": {
            switch (_kitId) do {
                case "kit_03_desert": {0.65};
                case "kit_02_temperate": {0.95};
                case "kit_01_onbase": {1.35};
                default {1.00};
            }
        };
        case "temperate": {
            switch (_kitId) do {
                case "kit_02_temperate": {0.65};
                case "kit_03_desert": {0.95};
                case "kit_01_onbase": {1.30};
                default {1.00};
            }
        };
        case "onbase";
        case "sgc": {
            1.00
        };
        default {
            switch (_kitId) do {
                case "kit_01_onbase": {1.35};
                case "kit_02_temperate": {1.05};
                case "kit_03_desert": {1.00};
                default {1.00};
            }
        };
    }
};

SG2_fnc_getBiomeAdvisoryText = {
    params [["_biome", "", [""]]];
    if (_biome == "") then {
        _biome = missionNamespace getVariable ["sg2_episode_biome", "desert"];
    };
    private _biomeLow = toLower _biome;

    switch (_biomeLow) do {
        case "desert": {
            [
                "ABYDOS: ARID DESERT DUNES & QUARRY RUINS",
                "Open sightlines, sunlit sandstone ridges, tight quarry chambers. Flanking and stealth keep Garrison Alert low.",
                "Boone: Leave the blues in the locker. Desert Recon cuts detection to 0.65x. Pack M4A1 or suppressed P90 for the ruins; I will keep the SAW ready if it goes loud."
            ]
        };
        case "temperate": {
            [
                "OFF-WORLD: TEMPERATE WOODLAND & RUINS",
                "Mixed forest canopy, mid-range ambush lanes, and ancient stone structures.",
                "Boone: Temperate OD Green blends into the treeline at 0.65x detection. Suppressed MP5SD6 or M4A1 keeps contact quiet until we pick the fight."
            ]
        };
        case "onbase";
        case "sgc": {
            [
                "CHEYENNE MOUNTAIN: SGC HUB GARRISON",
                "On-base briefing, Armory prep, and Gate Room embarkation checks.",
                "Boone: On-Base Blue is regulation inside the mountain. Swap to field camo before stepping onto the Embarkation Ramp for an off-world drop."
            ]
        };
        default {
            [
                format ["OFF-WORLD: %1 ENVIRONMENT", toUpper _biome],
                "Uncharted terrain with mixed cover and variable engagement distances.",
                "Boone: Check camo fit before dialing out. On-Base Blue lights us up for every patrol in the sector."
            ]
        };
    }
};

SG2_fnc_ensureArmoryState = {
    if (isNil {missionNamespace getVariable "sg2_armory_selected_kit"}) then {
        missionNamespace setVariable ["sg2_armory_selected_kit", "kit_01_onbase"];
    };
    if (isNil {missionNamespace getVariable "sg2_armory_weapon_choices"}) then {
        missionNamespace setVariable ["sg2_armory_weapon_choices", [0, 0, 0, 0]];
    };
    if (isNil {missionNamespace getVariable "sg2_armory_suppressed_choices"}) then {
        missionNamespace setVariable ["sg2_armory_suppressed_choices", [false, false, false, false]];
    };
    if (isNil {missionNamespace getVariable "sg2_episode_biome"}) then {
        missionNamespace setVariable ["sg2_episode_biome", "desert"];
    };
    if (isNil {missionNamespace getVariable "sg2_armory_draft_kit"}) then {
        missionNamespace setVariable ["sg2_armory_draft_kit", missionNamespace getVariable ["sg2_armory_selected_kit", "kit_01_onbase"]];
    };
    if (isNil {missionNamespace getVariable "sg2_armory_draft_weapons"}) then {
        missionNamespace setVariable ["sg2_armory_draft_weapons", +(missionNamespace getVariable ["sg2_armory_weapon_choices", [0, 0, 0, 0]])];
    };
    if (isNil {missionNamespace getVariable "sg2_armory_draft_suppressed"}) then {
        missionNamespace setVariable ["sg2_armory_draft_suppressed", +(missionNamespace getVariable ["sg2_armory_suppressed_choices", [false, false, false, false]])];
    };
    true
};

SG2_fnc_resolveArmoryWeapon = {
    params [
        ["_preset", createHashMap, [createHashMap]],
        ["_wantSuppressed", false, [false]]
    ];
    private _supportsSup = _preset getOrDefault ["supportsSuppressor", false];
    private _useSup = _wantSuppressed && {_supportsSup};
    private _weaponClass = "";
    private _attachMuzzle = "";
    private _isIntegrated = false;

    if (_useSup) then {
        private _supCandidates = _preset getOrDefault ["suppressedClasses", []];
        if (count _supCandidates > 0) then {
            _weaponClass = [_supCandidates, "CfgWeapons"] call SG2_fnc_resolveArmoryClass;
            if (_weaponClass != "") then {
                _isIntegrated = true;
            };
        };
    };

    if (_weaponClass == "") then {
        _weaponClass = [_preset getOrDefault ["classes", []], "CfgWeapons"] call SG2_fnc_resolveArmoryClass;
    };

    if (_useSup && {!_isIntegrated} && {_weaponClass != ""}) then {
        private _muzzleCandidates = _preset getOrDefault ["suppressors", []];
        _attachMuzzle = [_muzzleCandidates, "CfgWeapons"] call SG2_fnc_resolveArmoryClass;
        if (_attachMuzzle != "" && {!isNil "BIS_fnc_compatibleItems"}) then {
            private _compat = [_weaponClass] call BIS_fnc_compatibleItems;
            if !(_attachMuzzle in _compat) then {
                _attachMuzzle = "";
            };
        };
    };

    private _magClass = "";
    if (_weaponClass != "") then {
        private _mags = getArray (configFile >> "CfgWeapons" >> _weaponClass >> "magazines");
        if (count _mags > 0) then {
            _magClass = _mags select 0;
        };
    };

    createHashMapFromArray [
        ["weaponClass", _weaponClass],
        ["magClass", _magClass],
        ["attachMuzzle", _attachMuzzle],
        ["isIntegrated", _isIntegrated],
        ["isSuppressed", _useSup && {_isIntegrated || {_attachMuzzle != ""}}]
    ]
};

SG2_fnc_refreshArmoryDialog = {
    disableSerialization;
    private _display = findDisplay 5500;
    if (isNull _display) exitWith {false};

    [] call SG2_fnc_ensureArmoryState;

    private _biome = missionNamespace getVariable ["sg2_episode_biome", "desert"];
    private _advisory = [_biome] call SG2_fnc_getBiomeAdvisoryText;
    _advisory params ["_biomeTitle", "_combatProfile", "_booneAdvice"];

    (_display displayCtrl 5502) ctrlSetStructuredText parseText (
        format [
            "<t size='1.05' color='#9ce8ff'>%1</t><br/><t color='#dceef5'>%2</t><br/><t color='#a8f0c6'>%3</t>",
            _biomeTitle,
            _combatProfile,
            _booneAdvice
        ]
    );

    private _kitSpecs = [] call SG2_fnc_getArmoryKitSpecs;
    private _draftKit = missionNamespace getVariable ["sg2_armory_draft_kit", "kit_01_onbase"];

    {
        private _kit = _kitSpecs get _x;
        private _idc = _kit get "buttonIdc";
        private _label = _kit get "label";
        private _btn = _display displayCtrl _idc;
        if (_x == _draftKit) then {
            _btn ctrlSetText format ["[ACTIVE] %1", _label];
            _btn ctrlSetBackgroundColor [0.12, 0.34, 0.28, 0.98];
        } else {
            _btn ctrlSetText _label;
            _btn ctrlSetBackgroundColor [0.07, 0.14, 0.19, 0.94];
        };
    } forEach ["kit_01_onbase", "kit_02_temperate", "kit_03_desert"];

    private _activeKitSpec = _kitSpecs getOrDefault [_draftKit, _kitSpecs get "kit_01_onbase"];
    private _coef = [_draftKit, _biome] call SG2_fnc_getBiomeCamoCoef;
    private _fitTag = "<t color='#f5d061'>ACCEPTABLE</t>";
    if (_coef <= 0.75) then {
        _fitTag = "<t color='#7cf5a8'>OPTIMAL CAMO</t>";
    };
    if (_coef >= 1.25) then {
        _fitTag = "<t color='#ff7b7b'>HIGH VISIBILITY WARNING</t>";
    };

    (_display displayCtrl 5515) ctrlSetStructuredText parseText (
        format [
            "<t size='1.02' color='#9ce8ff'>Kit:</t> <t color='#ffffff'>%1</t><br/><t color='#9ce8ff'>Biome Fit:</t> %2<br/><t color='#9ce8ff'>camouflageCoef:</t> <t color='#e6fff0'>%3x</t><br/><br/><t size='0.90' color='#cbd5e1'>%4</t>",
            _activeKitSpec getOrDefault ["label", _draftKit],
            _fitTag,
            _coef,
            _activeKitSpec getOrDefault ["summary", ""]
        ]
    );

    private _memberSpecs = [] call SG2_fnc_getArmoryMemberSpecs;
    private _draftWeps = missionNamespace getVariable ["sg2_armory_draft_weapons", [0, 0, 0, 0]];
    private _draftSups = missionNamespace getVariable ["sg2_armory_draft_suppressed", [false, false, false, false]];

    for "_i" from 0 to 3 do {
        private _mSpec = _memberSpecs select _i;
        private _presets = _mSpec get "presets";
        private _pIdx = (_draftWeps param [_i, 0]) mod (count _presets);
        private _preset = _presets select _pIdx;
        private _wantSup = _draftSups param [_i, false];
        private _supportsSup = _preset getOrDefault ["supportsSuppressor", false];

        (_display displayCtrl (5516 + _i)) ctrlSetText (_mSpec get "displayName");
        (_display displayCtrl (5520 + _i)) ctrlSetText format ["Weapon: %1", _preset get "label"];

        private _supBtn = _display displayCtrl (5530 + _i);
        if (_supportsSup) then {
            _supBtn ctrlEnable true;
            if (_wantSup) then {
                _supBtn ctrlSetText "[SUPPRESSED]";
                _supBtn ctrlSetBackgroundColor [0.10, 0.30, 0.24, 0.98];
            } else {
                _supBtn ctrlSetText "LOUD";
                _supBtn ctrlSetBackgroundColor [0.06, 0.13, 0.17, 0.94];
            };
        } else {
            _supBtn ctrlEnable false;
            _supBtn ctrlSetText "NO SUPP.";
            _supBtn ctrlSetBackgroundColor [0.05, 0.08, 0.10, 0.72];
        };
    };

    true
};

SG2_fnc_onArmoryDialogLoad = {
    params [["_display", displayNull, [displayNull]]];
    disableSerialization;
    if (!isNil "SG2_fnc_setDialogueCeasefire") then {
        [true] call SG2_fnc_setDialogueCeasefire;
    };
    true
};

SG2_fnc_onArmoryDialogUnload = {
    if (!isNil "SG2_fnc_setDialogueCeasefire" && {isNull (findDisplay 5200)} && {isNull (findDisplay 5300)}) then {
        [false] call SG2_fnc_setDialogueCeasefire;
    };
    true
};

SG2_fnc_openArmoryDialog = {
    disableSerialization;
    [] call SG2_fnc_ensureArmoryState;

    // Seed draft choices from the currently equipped state so Cancel leaves gear untouched.
    missionNamespace setVariable ["sg2_armory_draft_kit", missionNamespace getVariable ["sg2_armory_selected_kit", "kit_01_onbase"]];
    missionNamespace setVariable ["sg2_armory_draft_weapons", +(missionNamespace getVariable ["sg2_armory_weapon_choices", [0, 0, 0, 0]])];
    missionNamespace setVariable ["sg2_armory_draft_suppressed", +(missionNamespace getVariable ["sg2_armory_suppressed_choices", [false, false, false, false]])];

    if (isNull (findDisplay 5500)) then {
        createDialog "SG2_ArmorySelector";
    };
    [] call SG2_fnc_refreshArmoryDialog;
    true
};

SG2_fnc_selectDeploymentKit = {
    params [["_kitId", "kit_01_onbase", [""]]];
    [] call SG2_fnc_ensureArmoryState;

    private _kitSpecs = [] call SG2_fnc_getArmoryKitSpecs;
    if !(_kitId in _kitSpecs) exitWith {false};

    missionNamespace setVariable ["sg2_armory_draft_kit", _kitId];
    [] call SG2_fnc_refreshArmoryDialog;
    true
};

SG2_fnc_cycleMemberWeapon = {
    params [["_memberIndex", 0, [0]]];
    [] call SG2_fnc_ensureArmoryState;

    private _memberSpecs = [] call SG2_fnc_getArmoryMemberSpecs;
    if (_memberIndex < 0 || {_memberIndex >= count _memberSpecs}) exitWith {false};

    private _presets = (_memberSpecs select _memberIndex) get "presets";
    private _draftWeps = +(missionNamespace getVariable ["sg2_armory_draft_weapons", [0, 0, 0, 0]]);
    private _nextIdx = ((_draftWeps param [_memberIndex, 0]) + 1) mod (count _presets);
    _draftWeps set [_memberIndex, _nextIdx];
    missionNamespace setVariable ["sg2_armory_draft_weapons", _draftWeps];

    private _nextPreset = _presets select _nextIdx;
    if !(_nextPreset getOrDefault ["supportsSuppressor", false]) then {
        private _draftSups = +(missionNamespace getVariable ["sg2_armory_draft_suppressed", [false, false, false, false]]);
        _draftSups set [_memberIndex, false];
        missionNamespace setVariable ["sg2_armory_draft_suppressed", _draftSups];
    };

    [] call SG2_fnc_refreshArmoryDialog;
    true
};

SG2_fnc_toggleMemberSuppressor = {
    params [["_memberIndex", 0, [0]]];
    [] call SG2_fnc_ensureArmoryState;

    private _memberSpecs = [] call SG2_fnc_getArmoryMemberSpecs;
    if (_memberIndex < 0 || {_memberIndex >= count _memberSpecs}) exitWith {false};

    private _presets = (_memberSpecs select _memberIndex) get "presets";
    private _draftWeps = missionNamespace getVariable ["sg2_armory_draft_weapons", [0, 0, 0, 0]];
    private _pIdx = (_draftWeps param [_memberIndex, 0]) mod (count _presets);
    private _preset = _presets select _pIdx;
    if !(_preset getOrDefault ["supportsSuppressor", false]) exitWith {false};

    private _draftSups = +(missionNamespace getVariable ["sg2_armory_draft_suppressed", [false, false, false, false]]);
    _draftSups set [_memberIndex, !(_draftSups param [_memberIndex, false])];
    missionNamespace setVariable ["sg2_armory_draft_suppressed", _draftSups];

    [] call SG2_fnc_refreshArmoryDialog;
    true
};

SG2_fnc_applyBiomeCamo = {
    params [
        ["_kitId", "", [""]],
        ["_biome", "", [""]]
    ];
    [] call SG2_fnc_ensureArmoryState;

    if (_kitId == "") then {
        _kitId = missionNamespace getVariable ["sg2_armory_selected_kit", "kit_01_onbase"];
    };
    if (_biome == "") then {
        _biome = missionNamespace getVariable ["sg2_episode_biome", "desert"];
    };

    private _coef = [_kitId, _biome] call SG2_fnc_getBiomeCamoCoef;
    private _units = [];
    if (!isNull player) then {
        _units = units (group player);
    };
    {
        if (!isNull _x && {alive _x}) then {
            _x setUnitTrait ["camouflageCoef", _coef];
        };
    } forEach _units;

    missionNamespace setVariable ["sg2_active_camo_coef", _coef];
    _coef
};

SG2_fnc_applySquadArmoryLoadout = {
    [] call SG2_fnc_ensureArmoryState;

    private _kitId = missionNamespace getVariable ["sg2_armory_draft_kit", "kit_01_onbase"];
    private _weaponChoices = +(missionNamespace getVariable ["sg2_armory_draft_weapons", [0, 0, 0, 0]]);
    private _supChoices = +(missionNamespace getVariable ["sg2_armory_draft_suppressed", [false, false, false, false]]);

    missionNamespace setVariable ["sg2_armory_selected_kit", _kitId];
    missionNamespace setVariable ["sg2_armory_weapon_choices", _weaponChoices];
    missionNamespace setVariable ["sg2_armory_suppressed_choices", _supChoices];
    missionNamespace setVariable ["sg2_armory_mismatch_warned", false];

    private _kitSpecs = [] call SG2_fnc_getArmoryKitSpecs;
    private _kit = _kitSpecs getOrDefault [_kitId, _kitSpecs get "kit_01_onbase"];
    private _baseUniform = [_kit get "uniforms", "CfgWeapons"] call SG2_fnc_resolveArmoryClass;
    private _baseVest = [_kit get "vests", "CfgWeapons"] call SG2_fnc_resolveArmoryClass;
    private _baseHeadgear = [_kit get "headgear", "CfgWeapons"] call SG2_fnc_resolveArmoryClass;
    private _baseGoggles = [_kit get "goggles", "CfgGlasses"] call SG2_fnc_resolveArmoryClass;
    private _baseBackpack = _kit getOrDefault ["backpack", ""];
    if (_baseBackpack != "" && {!isClass (configFile >> "CfgVehicles" >> _baseBackpack)}) then {
        _baseBackpack = "";
    };

    private _sidearmFallback = [["CUP_hgun_M9", "hgun_P07_F"], "CfgWeapons"] call SG2_fnc_resolveArmoryClass;
    private _memberSpecs = [] call SG2_fnc_getArmoryMemberSpecs;

    {
        private _idx = _forEachIndex;
        private _unitId = _x get "unitId";
        private _unit = missionNamespace getVariable [_unitId, objNull];

        if (!isNull _unit && {alive _unit}) then {
            private _targetUniform = _baseUniform;
            private _targetVest = _baseVest;
            private _targetHeadgear = _baseHeadgear;
            private _targetGoggles = _baseGoggles;
            private _targetBackpack = _baseBackpack;

            // Preserve portrait-to-3D character identity continuity on base (docs/armory-loadouts.md).
            if (_unitId == "sg2_sterling") then {
                if (_kitId == "kit_01_onbase") then {
                    private _tweed = [["rds_uniform_schoolteacher", "SGA_SGC_BLUE"], "CfgWeapons"] call SG2_fnc_resolveArmoryClass;
                    if (_tweed != "") then {_targetUniform = _tweed;};
                    _targetVest = "";
                    _targetHeadgear = "";
                };
                private _specs = [["G_Spectacles"], "CfgGlasses"] call SG2_fnc_resolveArmoryClass;
                if (_specs != "") then {_targetGoggles = _specs;};
            };
            if (_unitId == "sg2_talia" && {_kitId == "kit_01_onbase"}) then {
                private _taliaJacket = [["TRYK_U_B_PCUODs", "SGA_SGC_BLUE"], "CfgWeapons"] call SG2_fnc_resolveArmoryClass;
                if (_taliaJacket != "") then {_targetUniform = _taliaJacket;};
                _targetVest = "";
                _targetHeadgear = "";
                private _scarf = [["TRYK_Shemagh"], "CfgGlasses"] call SG2_fnc_resolveArmoryClass;
                if (_scarf != "") then {_targetGoggles = _scarf;};
            };

            if (_targetUniform != "" && {uniform _unit != _targetUniform}) then {
                _unit forceAddUniform _targetUniform;
            };
            if (_targetVest != "") then {
                if (vest _unit != _targetVest) then {
                    removeVest _unit;
                    _unit addVest _targetVest;
                };
            } else {
                removeVest _unit;
            };
            if (_targetHeadgear != "") then {
                if (headgear _unit != _targetHeadgear) then {
                    _unit addHeadgear _targetHeadgear;
                };
            } else {
                removeHeadgear _unit;
            };
            if (_targetGoggles != "") then {
                _unit addGoggles _targetGoggles;
            } else {
                if (goggles _unit == "TRYK_Shemagh" && {_unitId != "sg2_talia"}) then {
                    removeGoggles _unit;
                };
            };
            if (_targetBackpack != "") then {
                if (backpack _unit != _targetBackpack) then {
                    removeBackpack _unit;
                    _unit addBackpack _targetBackpack;
                };
            } else {
                removeBackpack _unit;
            };

            private _presets = _x get "presets";
            private _pIdx = (_weaponChoices param [_idx, 0]) mod (count _presets);
            private _preset = _presets select _pIdx;
            private _wantSup = _supChoices param [_idx, false];
            private _resolvedWep = [_preset, _wantSup] call SG2_fnc_resolveArmoryWeapon;
            private _wepClass = _resolvedWep get "weaponClass";
            private _magClass = _resolvedWep get "magClass";
            private _attachMuzzle = _resolvedWep get "attachMuzzle";
            private _isSidearmOnly = _preset getOrDefault ["sidearmOnly", false];

            if (_wepClass != "") then {
                removeAllWeapons _unit;
                if (_isSidearmOnly) then {
                    if (_magClass != "") then {
                        _unit addMagazines [_magClass, 4];
                    };
                    _unit addWeapon _wepClass;
                    if (_attachMuzzle != "") then {
                        _unit addHandgunItem _attachMuzzle;
                    };
                } else {
                    if (_magClass != "") then {
                        _unit addMagazines [_magClass, 6];
                    };
                    _unit addWeapon _wepClass;
                    if (_attachMuzzle != "") then {
                        _unit addPrimaryWeaponItem _attachMuzzle;
                    };
                    if (_sidearmFallback != "") then {
                        private _sideMags = getArray (configFile >> "CfgWeapons" >> _sidearmFallback >> "magazines");
                        if (count _sideMags > 0) then {
                            _unit addMagazines [_sideMags select 0, 2];
                        };
                        _unit addWeapon _sidearmFallback;
                    };
                };
            };
        };
    } forEach _memberSpecs;

    private _coef = [_kitId] call SG2_fnc_applyBiomeCamo;

    if (!isNull (findDisplay 5500)) then {
        closeDialog 1;
    };
    if (hasInterface) then {
        hintSilent format [
            "Armory loadout applied: %1 (camouflageCoef: %2x).",
            _kit getOrDefault ["label", _kitId],
            _coef
        ];
    };
    true
};

SG2_fnc_checkRampKitMismatch = {
    params [["_force", false, [false]]];
    [] call SG2_fnc_ensureArmoryState;

    private _meta = missionNamespace getVariable ["SG2_EP_MANIFEST_META", createHashMap];
    private _commitTrigger = _meta getOrDefault ["commitTrigger", "episode_debrief"];
    if (_commitTrigger == "prologue_cold_open") exitWith {false};

    private _biome = toLower (missionNamespace getVariable ["sg2_episode_biome", "desert"]);
    if (_biome == "onbase" || {_biome == "sgc"}) exitWith {false};

    private _kitId = missionNamespace getVariable ["sg2_armory_selected_kit", "kit_01_onbase"];
    if (_kitId != "kit_01_onbase") exitWith {false};

    if (!_force && {missionNamespace getVariable ["sg2_armory_mismatch_warned", false]}) exitWith {false};
    missionNamespace setVariable ["sg2_armory_mismatch_warned", true];

    private _line = format [
        "Boone: Boss, we are still in On-Base Blue for a %1 drop. Hit the Armory down the hall if you want proper camo.",
        _biome
    ];
    private _played = false;
    if (!isNil "SG2_fnc_playFieldBanter") then {
        private _banterEntry = createHashMapFromArray [
            ["id", "ramp_kit_mismatch"],
            ["lines", [
                createHashMapFromArray [
                    ["speakerName", "Master Chief Boone"],
                    ["text", _line]
                ]
            ]]
        ];
        _played = [_banterEntry] call SG2_fnc_playFieldBanter;
    };
    if (!_played && {hasInterface}) then {
        titleText [_line, "PLAIN DOWN", 0.6];
        hintSilent format [
            "Armory Advisory: On-Base Blue raises visibility in %1 terrain (camouflageCoef: 1.35x).",
            _biome
        ];
    };
    true
};
