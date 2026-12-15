// Stargate SG-2: Recap Selector Dialog (IDD 5300)
// Allows standalone Episode launches to configure prior Season Dossier decisions (ADR-0003).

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
    size = 0.036;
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
    h = 0.045;
    shadow = 1;
    font = "PuristaMedium";
    sizeEx = 0.033;
    offsetX = 0;
    offsetY = 0;
    offsetPressedX = 0.002;
    offsetPressedY = 0.002;
    borderSize = 0.004;
};

#endif

class SG2_RecapSelector
{
    idd = 5300;
    movingEnable = 0;
    enableSimulation = 0;
    onLoad = "_this call SG2_fnc_onRecapSelectorLoad;";
    onUnload = "_this call SG2_fnc_onRecapSelectorUnload;";

    class ControlsBackground
    {
        class RecapOuterBezel : SG2_RscText
        {
            idc = -1;
            x = "safezoneX + safezoneW * 0.16";
            y = "safezoneY + safezoneH * 0.12";
            w = "safezoneW * 0.68";
            h = "safezoneH * 0.76";
            colorBackground[] = {0.02, 0.04, 0.05, 0.95};
        };

        class RecapHeaderBanner : SG2_RscText
        {
            idc = -1;
            x = "safezoneX + safezoneW * 0.175";
            y = "safezoneY + safezoneH * 0.135";
            w = "safezoneW * 0.65";
            h = "safezoneH * 0.048";
            sizeEx = 0.042;
            font = "PuristaSemiBold";
            colorBackground[] = {0.06, 0.14, 0.19, 0.92};
            colorText[] = {0.72, 0.94, 1.00, 1};
            text = "PREVIOUSLY ON SG-2: SEASON DOSSIER ARCHIVE";
        };
    };

    class Controls
    {
        class RecapPrompt : SG2_RscStructuredText
        {
            idc = 5301;
            x = "safezoneX + safezoneW * 0.175";
            y = "safezoneY + safezoneH * 0.195";
            w = "safezoneW * 0.65";
            h = "safezoneH * 0.11";
            colorBackground[] = {0.03, 0.07, 0.09, 0.9};
            text = "";
        };

        class RecapSummary : SG2_RscStructuredText
        {
            idc = 5302;
            x = "safezoneX + safezoneW * 0.175";
            y = "safezoneY + safezoneH * 0.315";
            w = "safezoneW * 0.65";
            h = "safezoneH * 0.13";
            size = 0.032;
            colorBackground[] = {0.04, 0.09, 0.11, 0.88};
            text = "";
        };

        class RecapOption0 : SG2_RscButton
        {
            idc = 5310;
            x = "safezoneX + safezoneW * 0.175";
            y = "safezoneY + safezoneH * 0.46";
            w = "safezoneW * 0.65";
            h = "safezoneH * 0.045";
            action = "[0] call SG2_fnc_selectRecapOption;";
        };

        class RecapOption1 : SG2_RscButton
        {
            idc = 5311;
            x = "safezoneX + safezoneW * 0.175";
            y = "safezoneY + safezoneH * 0.51";
            w = "safezoneW * 0.65";
            h = "safezoneH * 0.045";
            action = "[1] call SG2_fnc_selectRecapOption;";
        };

        class RecapOption2 : SG2_RscButton
        {
            idc = 5312;
            x = "safezoneX + safezoneW * 0.175";
            y = "safezoneY + safezoneH * 0.56";
            w = "safezoneW * 0.65";
            h = "safezoneH * 0.045";
            action = "[2] call SG2_fnc_selectRecapOption;";
        };

        class RecapOption3 : SG2_RscButton
        {
            idc = 5313;
            x = "safezoneX + safezoneW * 0.175";
            y = "safezoneY + safezoneH * 0.61";
            w = "safezoneW * 0.65";
            h = "safezoneH * 0.045";
            action = "[3] call SG2_fnc_selectRecapOption;";
        };

        class RecapOption4 : SG2_RscButton
        {
            idc = 5314;
            x = "safezoneX + safezoneW * 0.175";
            y = "safezoneY + safezoneH * 0.66";
            w = "safezoneW * 0.65";
            h = "safezoneH * 0.045";
            action = "[4] call SG2_fnc_selectRecapOption;";
        };

        class RecapOption5 : SG2_RscButton
        {
            idc = 5315;
            x = "safezoneX + safezoneW * 0.175";
            y = "safezoneY + safezoneH * 0.71";
            w = "safezoneW * 0.65";
            h = "safezoneH * 0.045";
            action = "[5] call SG2_fnc_selectRecapOption;";
        };

        class RecapConfirmCommit : SG2_RscButton
        {
            idc = 5320;
            x = "safezoneX + safezoneW * 0.505";
            y = "safezoneY + safezoneH * 0.79";
            w = "safezoneW * 0.32";
            h = "safezoneH * 0.055";
            font = "PuristaSemiBold";
            colorBackground[] = {0.10, 0.30, 0.22, 0.96};
            text = "CONFIRM & COMMIT SEASON DOSSIER";
            action = "[] call SG2_fnc_confirmRecapSelector;";
        };
    };
};
