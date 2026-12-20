// Stargate SG-2: Armory 2D Deployment Kit & Weapon Preset Selector (IDD 5500)
// Lets players pick a squad-wide Priority 1 Deployment Kit and per-member weapon presets
// before stepping through the Stargate (B-004, ADR-0006).

#ifndef SG2_UI_BASE_DEFINED
#define SG2_UI_BASE_DEFINED

class SG2_RscText
{
    access = 0;
    type = 0;
    idc = -1;
    style = 0;
    w = 0.3;
    h = 0.04;
    font = "PuristaMedium";
    sizeEx = 0.036;
    colorBackground[] = {0, 0, 0, 0};
    colorText[] = {0.82, 0.96, 0.85, 1};
    text = "";
    fixedWidth = 0;
    shadow = 1;
};

class SG2_RscStructuredText
{
    access = 0;
    type = 13;
    idc = -1;
    style = 0;
    w = 0.5;
    h = 0.1;
    size = 0.034;
    colorBackground[] = {0, 0, 0, 0};
    colorText[] = {0.86, 0.96, 0.88, 1};
    text = "";
    shadow = 1;
    class Attributes
    {
        font = "PuristaMedium";
        color = "#d8f5e0";
        align = "left";
        shadow = 1;
    };
};

class SG2_RscPicture
{
    access = 0;
    type = 0;
    idc = -1;
    style = 48;
    colorBackground[] = {0.03, 0.06, 0.05, 1};
    colorText[] = {1, 1, 1, 1};
    font = "PuristaMedium";
    sizeEx = 0;
    lineSpacing = 0;
    text = "";
    fixedWidth = 0;
    shadow = 0;
    w = 0.2;
    h = 0.2;
};

class SG2_RscButton
{
    access = 0;
    type = 1;
    idc = -1;
    style = 0;
    text = "";
    colorText[] = {0.88, 0.98, 0.90, 1};
    colorDisabled[] = {0.42, 0.48, 0.44, 0.75};
    colorBackground[] = {0.07, 0.14, 0.11, 0.92};
    colorBackgroundDisabled[] = {0.04, 0.07, 0.06, 0.75};
    colorBackgroundActive[] = {0.14, 0.34, 0.24, 0.96};
    colorFocused[] = {0.11, 0.26, 0.19, 0.95};
    colorShadow[] = {0, 0, 0, 0.6};
    colorBorder[] = {0.22, 0.55, 0.38, 0.9};
    soundEnter[] = {"\A3\ui_f\data\sound\RscButton\soundEnter", 0.09, 1};
    soundPush[] = {"\A3\ui_f\data\sound\RscButton\soundPush", 0.09, 1};
    soundClick[] = {"\A3\ui_f\data\sound\RscButton\soundClick", 0.09, 1};
    soundEscape[] = {"\A3\ui_f\data\sound\RscButton\soundEscape", 0.09, 1};
    x = 0;
    y = 0;
    w = 0.5;
    h = 0.032;
    shadow = 1;
    font = "PuristaMedium";
    sizeEx = 0.030;
    offsetX = 0;
    offsetY = 0;
    offsetPressedX = 0.002;
    offsetPressedY = 0.002;
    borderSize = 0.004;
};

#endif

class SG2_ArmorySelector
{
    idd = 5500;
    movingEnable = 0;
    enableSimulation = 0;
    onLoad = "_this call SG2_fnc_onArmoryDialogLoad;";
    onUnload = "_this call SG2_fnc_onArmoryDialogUnload;";

    class ControlsBackground
    {
        class ArmoryOuterBezel : SG2_RscText
        {
            idc = -1;
            x = "safezoneX + safezoneW * 0.12";
            y = "safezoneY + safezoneH * 0.10";
            w = "safezoneW * 0.76";
            h = "safezoneH * 0.80";
            colorBackground[] = {0.02, 0.04, 0.05, 0.95};
        };

        class ArmoryInnerFrame : SG2_RscText
        {
            idc = -1;
            x = "safezoneX + safezoneW * 0.126";
            y = "safezoneY + safezoneH * 0.108";
            w = "safezoneW * 0.748";
            h = "safezoneH * 0.784";
            colorBackground[] = {0.03, 0.07, 0.09, 0.94};
        };

        class LeftPanelLabel : SG2_RscText
        {
            idc = -1;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.300";
            w = "safezoneW * 0.265";
            h = "safezoneH * 0.032";
            sizeEx = 0.030;
            font = "PuristaSemiBold";
            colorBackground[] = {0.05, 0.12, 0.16, 0.92};
            colorText[] = {0.68, 0.90, 1.00, 1};
            text = "DEPLOYMENT KITS (SQUAD-WIDE)";
        };

        class RightPanelLabel : SG2_RscText
        {
            idc = -1;
            x = "safezoneX + safezoneW * 0.415";
            y = "safezoneY + safezoneH * 0.300";
            w = "safezoneW * 0.450";
            h = "safezoneH * 0.032";
            sizeEx = 0.030;
            font = "PuristaSemiBold";
            colorBackground[] = {0.05, 0.12, 0.16, 0.92};
            colorText[] = {0.68, 0.90, 1.00, 1};
            text = "SQUAD WEAPON PRESETS & SUPPRESSORS";
        };
    };

    class Controls
    {
        class ArmoryHeaderBanner : SG2_RscText
        {
            idc = 5501;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.115";
            w = "safezoneW * 0.730";
            h = "safezoneH * 0.048";
            sizeEx = 0.042;
            font = "PuristaSemiBold";
            colorBackground[] = {0.06, 0.14, 0.19, 0.94};
            colorText[] = {0.72, 0.94, 1.00, 1};
            text = "SGC HUB ARMORY: DEPLOYMENT KIT & LOADOUT SELECTOR";
        };

        class BiomeAdvisoryBox : SG2_RscStructuredText
        {
            idc = 5502;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.173";
            w = "safezoneW * 0.730";
            h = "safezoneH * 0.112";
            size = 0.031;
            colorBackground[] = {0.04, 0.09, 0.11, 0.90};
            colorText[] = {0.84, 0.95, 0.98, 1};
            text = "";
        };

        class KitBtnOnBase : SG2_RscButton
        {
            idc = 5510;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.340";
            w = "safezoneW * 0.265";
            h = "safezoneH * 0.056";
            colorBackground[] = {0.07, 0.14, 0.19, 0.94};
            colorBackgroundActive[] = {0.12, 0.28, 0.38, 0.98};
            colorFocused[] = {0.10, 0.22, 0.30, 0.96};
            colorBorder[] = {0.26, 0.56, 0.74, 0.9};
            text = "1. On-Base Blue";
            action = "['kit_01_onbase'] call SG2_fnc_selectDeploymentKit;";
        };

        class KitBtnTemperate : SG2_RscButton
        {
            idc = 5511;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.406";
            w = "safezoneW * 0.265";
            h = "safezoneH * 0.056";
            colorBackground[] = {0.07, 0.14, 0.19, 0.94};
            colorBackgroundActive[] = {0.12, 0.28, 0.38, 0.98};
            colorFocused[] = {0.10, 0.22, 0.30, 0.96};
            colorBorder[] = {0.26, 0.56, 0.74, 0.9};
            text = "2. Temperate OD Green";
            action = "['kit_02_temperate'] call SG2_fnc_selectDeploymentKit;";
        };

        class KitBtnDesert : SG2_RscButton
        {
            idc = 5512;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.472";
            w = "safezoneW * 0.265";
            h = "safezoneH * 0.056";
            colorBackground[] = {0.07, 0.14, 0.19, 0.94};
            colorBackgroundActive[] = {0.12, 0.28, 0.38, 0.98};
            colorFocused[] = {0.10, 0.22, 0.30, 0.96};
            colorBorder[] = {0.26, 0.56, 0.74, 0.9};
            text = "3. Desert Recon";
            action = "['kit_03_desert'] call SG2_fnc_selectDeploymentKit;";
        };

        class BiomeFitReadout : SG2_RscStructuredText
        {
            idc = 5515;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.542";
            w = "safezoneW * 0.265";
            h = "safezoneH * 0.250";
            size = 0.029;
            colorBackground[] = {0.04, 0.09, 0.11, 0.90};
            colorText[] = {0.84, 0.95, 0.98, 1};
            text = "";
        };

        class MemberLabel0 : SG2_RscText
        {
            idc = 5516;
            x = "safezoneX + safezoneW * 0.415";
            y = "safezoneY + safezoneH * 0.340";
            w = "safezoneW * 0.450";
            h = "safezoneH * 0.034";
            sizeEx = 0.030;
            font = "PuristaSemiBold";
            colorBackground[] = {0.04, 0.09, 0.12, 0.85};
            colorText[] = {0.78, 0.94, 1.00, 1};
            text = "Major Callum Mercer (Team Leader)";
        };

        class MemberWeapon0 : SG2_RscButton
        {
            idc = 5520;
            x = "safezoneX + safezoneW * 0.415";
            y = "safezoneY + safezoneH * 0.378";
            w = "safezoneW * 0.300";
            h = "safezoneH * 0.052";
            colorBackground[] = {0.06, 0.13, 0.17, 0.94};
            colorBackgroundActive[] = {0.11, 0.26, 0.35, 0.98};
            colorBorder[] = {0.22, 0.48, 0.64, 0.9};
            text = "Weapon: P90";
            action = "[0] call SG2_fnc_cycleMemberWeapon;";
        };

        class MemberSup0 : SG2_RscButton
        {
            idc = 5530;
            x = "safezoneX + safezoneW * 0.723";
            y = "safezoneY + safezoneH * 0.378";
            w = "safezoneW * 0.142";
            h = "safezoneH * 0.052";
            colorBackground[] = {0.06, 0.13, 0.17, 0.94};
            colorBackgroundActive[] = {0.11, 0.26, 0.35, 0.98};
            colorBorder[] = {0.22, 0.48, 0.64, 0.9};
            text = "LOUD";
            action = "[0] call SG2_fnc_toggleMemberSuppressor;";
        };

        class MemberLabel1 : SG2_RscText
        {
            idc = 5517;
            x = "safezoneX + safezoneW * 0.415";
            y = "safezoneY + safezoneH * 0.454";
            w = "safezoneW * 0.450";
            h = "safezoneH * 0.034";
            sizeEx = 0.030;
            font = "PuristaSemiBold";
            colorBackground[] = {0.04, 0.09, 0.12, 0.85};
            colorText[] = {0.78, 0.94, 1.00, 1};
            text = "Master Chief Marcus Boone (Point / Heavy)";
        };

        class MemberWeapon1 : SG2_RscButton
        {
            idc = 5521;
            x = "safezoneX + safezoneW * 0.415";
            y = "safezoneY + safezoneH * 0.492";
            w = "safezoneW * 0.300";
            h = "safezoneH * 0.052";
            colorBackground[] = {0.06, 0.13, 0.17, 0.94};
            colorBackgroundActive[] = {0.11, 0.26, 0.35, 0.98};
            colorBorder[] = {0.22, 0.48, 0.64, 0.9};
            text = "Weapon: M249 SAW";
            action = "[1] call SG2_fnc_cycleMemberWeapon;";
        };

        class MemberSup1 : SG2_RscButton
        {
            idc = 5531;
            x = "safezoneX + safezoneW * 0.723";
            y = "safezoneY + safezoneH * 0.492";
            w = "safezoneW * 0.142";
            h = "safezoneH * 0.052";
            colorBackground[] = {0.06, 0.13, 0.17, 0.94};
            colorBackgroundActive[] = {0.11, 0.26, 0.35, 0.98};
            colorBorder[] = {0.22, 0.48, 0.64, 0.9};
            text = "N/A";
            action = "[1] call SG2_fnc_toggleMemberSuppressor;";
        };

        class MemberLabel2 : SG2_RscText
        {
            idc = 5518;
            x = "safezoneX + safezoneW * 0.415";
            y = "safezoneY + safezoneH * 0.568";
            w = "safezoneW * 0.450";
            h = "safezoneH * 0.034";
            sizeEx = 0.030;
            font = "PuristaSemiBold";
            colorBackground[] = {0.04, 0.09, 0.12, 0.85};
            colorText[] = {0.78, 0.94, 1.00, 1};
            text = "Captain Simon Hale (Engineer / Comms)";
        };

        class MemberWeapon2 : SG2_RscButton
        {
            idc = 5522;
            x = "safezoneX + safezoneW * 0.415";
            y = "safezoneY + safezoneH * 0.606";
            w = "safezoneW * 0.300";
            h = "safezoneH * 0.052";
            colorBackground[] = {0.06, 0.13, 0.17, 0.94};
            colorBackgroundActive[] = {0.11, 0.26, 0.35, 0.98};
            colorBorder[] = {0.22, 0.48, 0.64, 0.9};
            text = "Weapon: P90";
            action = "[2] call SG2_fnc_cycleMemberWeapon;";
        };

        class MemberSup2 : SG2_RscButton
        {
            idc = 5532;
            x = "safezoneX + safezoneW * 0.723";
            y = "safezoneY + safezoneH * 0.606";
            w = "safezoneW * 0.142";
            h = "safezoneH * 0.052";
            colorBackground[] = {0.06, 0.13, 0.17, 0.94};
            colorBackgroundActive[] = {0.11, 0.26, 0.35, 0.98};
            colorBorder[] = {0.22, 0.48, 0.64, 0.9};
            text = "LOUD";
            action = "[2] call SG2_fnc_toggleMemberSuppressor;";
        };

        class MemberLabel3 : SG2_RscText
        {
            idc = 5519;
            x = "safezoneX + safezoneW * 0.415";
            y = "safezoneY + safezoneH * 0.682";
            w = "safezoneW * 0.450";
            h = "safezoneH * 0.034";
            sizeEx = 0.030;
            font = "PuristaSemiBold";
            colorBackground[] = {0.04, 0.09, 0.12, 0.85};
            colorText[] = {0.78, 0.94, 1.00, 1};
            text = "Dr. Julian Sterling (Specialist)";
        };

        class MemberWeapon3 : SG2_RscButton
        {
            idc = 5523;
            x = "safezoneX + safezoneW * 0.415";
            y = "safezoneY + safezoneH * 0.720";
            w = "safezoneW * 0.300";
            h = "safezoneH * 0.052";
            colorBackground[] = {0.06, 0.13, 0.17, 0.94};
            colorBackgroundActive[] = {0.11, 0.26, 0.35, 0.98};
            colorBorder[] = {0.22, 0.48, 0.64, 0.9};
            text = "Weapon: M9 Sidearm Only";
            action = "[3] call SG2_fnc_cycleMemberWeapon;";
        };

        class MemberSup3 : SG2_RscButton
        {
            idc = 5533;
            x = "safezoneX + safezoneW * 0.723";
            y = "safezoneY + safezoneH * 0.720";
            w = "safezoneW * 0.142";
            h = "safezoneH * 0.052";
            colorBackground[] = {0.06, 0.13, 0.17, 0.94};
            colorBackgroundActive[] = {0.11, 0.26, 0.35, 0.98};
            colorBorder[] = {0.22, 0.48, 0.64, 0.9};
            text = "LOUD";
            action = "[3] call SG2_fnc_toggleMemberSuppressor;";
        };

        class CancelBtn : SG2_RscButton
        {
            idc = 5541;
            x = "safezoneX + safezoneW * 0.415";
            y = "safezoneY + safezoneH * 0.812";
            w = "safezoneW * 0.180";
            h = "safezoneH * 0.058";
            font = "PuristaSemiBold";
            colorBackground[] = {0.14, 0.09, 0.10, 0.94};
            colorBackgroundActive[] = {0.28, 0.14, 0.16, 0.98};
            colorBorder[] = {0.58, 0.28, 0.30, 0.9};
            text = "Cancel";
            action = "closeDialog 2;";
        };

        class EquipCloseBtn : SG2_RscButton
        {
            idc = 5540;
            x = "safezoneX + safezoneW * 0.605";
            y = "safezoneY + safezoneH * 0.812";
            w = "safezoneW * 0.260";
            h = "safezoneH * 0.058";
            font = "PuristaSemiBold";
            colorBackground[] = {0.10, 0.30, 0.22, 0.96};
            colorBackgroundActive[] = {0.14, 0.42, 0.30, 0.98};
            colorBorder[] = {0.24, 0.68, 0.48, 0.95};
            text = "Equip Squad & Close";
            action = "[] call SG2_fnc_applySquadArmoryLoadout;";
        };
    };
};
