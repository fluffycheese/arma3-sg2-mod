// Stargate SG-2: Non-Blocking Field Banter Overlay (RscTitles, IDD 5600)
// Included inside `class RscTitles { ... };` by description.ext codegen.
// Positioned bottom-center above the DUI radar so overland/combat movement never halts.

class SG2_RscFieldBanter
{
    idd = 5600;
    name = "SG2_RscFieldBanter";
    movingEnable = 0;
    enableSimulation = 1;
    duration = 999999;
    fadein = 0.2;
    fadeout = 0.3;
    onLoad = "uiNamespace setVariable ['sg2_field_banter_display', _this select 0];";
    onUnload = "uiNamespace setVariable ['sg2_field_banter_display', displayNull];";

    class controlsBackground
    {
        class FieldBanterBg
        {
            access = 0;
            type = 0;
            idc = 5601;
            style = 0;
            x = "safezoneX + safezoneW * 0.28";
            y = "safezoneY + safezoneH * 0.775";
            w = "safezoneW * 0.44";
            h = "safezoneH * 0.095";
            font = "PuristaMedium";
            sizeEx = 0;
            colorBackground[] = {0.02, 0.05, 0.04, 0.86};
            colorText[] = {1, 1, 1, 0};
            text = "";
            fixedWidth = 0;
            shadow = 0;
        };
    };

    class controls
    {
        class FieldBanterPortrait
        {
            access = 0;
            type = 0;
            idc = 5602;
            style = 48;
            x = "safezoneX + safezoneW * 0.286";
            y = "safezoneY + safezoneH * 0.783";
            w = "safezoneW * 0.048";
            h = "safezoneH * 0.079";
            font = "PuristaMedium";
            sizeEx = 0;
            lineSpacing = 0;
            colorBackground[] = {0.03, 0.07, 0.05, 0.95};
            colorText[] = {1, 1, 1, 1};
            text = "#(argb,8,8,3)color(0.08,0.16,0.12,1)";
            fixedWidth = 0;
            shadow = 0;
        };

        class FieldBanterSpeaker
        {
            access = 0;
            type = 0;
            idc = 5603;
            style = 0;
            x = "safezoneX + safezoneW * 0.340";
            y = "safezoneY + safezoneH * 0.783";
            w = "safezoneW * 0.372";
            h = "safezoneH * 0.026";
            font = "PuristaSemiBold";
            sizeEx = 0.028;
            colorBackground[] = {0.07, 0.15, 0.11, 0.75};
            colorText[] = {0.65, 0.98, 0.75, 1};
            text = "";
            fixedWidth = 0;
            shadow = 1;
        };

        class FieldBanterSubtitle
        {
            access = 0;
            type = 13;
            idc = 5604;
            style = 0;
            x = "safezoneX + safezoneW * 0.340";
            y = "safezoneY + safezoneH * 0.812";
            w = "safezoneW * 0.372";
            h = "safezoneH * 0.052";
            size = 0.028;
            colorBackground[] = {0, 0, 0, 0};
            colorText[] = {0.90, 0.98, 0.92, 1};
            text = "";
            shadow = 1;
            class Attributes
            {
                font = "PuristaMedium";
                color = "#e8fff0";
                align = "left";
                shadow = 1;
            };
        };
    };
};
