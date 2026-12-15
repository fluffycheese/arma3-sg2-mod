// Stargate SG-2: Gaze-Aware Dual-Pane 2D Portrait Dialogue Overlay (IDD 5200)
// Centered graphic-novel conversation interface (ADR-0001, ADR-0011).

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

class SG2_PortraitDialogue
{
    idd = 5200;
    movingEnable = 0;
    enableSimulation = 0;
    onLoad = "_this call SG2_fnc_onPortraitDialogueLoad;";
    onUnload = "_this call SG2_fnc_onPortraitDialogueUnload;";

    class ControlsBackground
    {
        class CRT_OuterBezel : SG2_RscText
        {
            idc = -1;
            x = "safezoneX + safezoneW * 0.19";
            y = "safezoneY + safezoneH * 0.04";
            w = "safezoneW * 0.62";
            h = "safezoneH * 0.92";
            colorBackground[] = {0.02, 0.04, 0.03, 0.94};
        };

        class CRT_InnerFrame : SG2_RscText
        {
            idc = -1;
            x = "safezoneX + safezoneW * 0.196";
            y = "safezoneY + safezoneH * 0.05";
            w = "safezoneW * 0.608";
            h = "safezoneH * 0.90";
            colorBackground[] = {0.04, 0.08, 0.06, 0.96};
        };

        class PortraitStage_Bezel : SG2_RscText
        {
            idc = -1;
            x = "safezoneX + safezoneW * 0.199";
            y = "safezoneY + safezoneH * 0.056";
            w = "safezoneW * 0.602";
            h = "safezoneH * 0.528";
            colorBackground[] = {0.01, 0.02, 0.02, 1};
        };
    };

    class Controls
    {
        class SpeakerPortraitLeft : SG2_RscPicture
        {
            idc = 5201;
            x = "safezoneX + safezoneW * 0.2025";
            y = "safezoneY + safezoneH * 0.06";
            w = "safezoneW * 0.2925";
            h = "safezoneH * 0.52";
            text = "#(argb,8,8,3)color(0.08,0.16,0.12,1)";
        };

        class LeftPaneDimmer : SG2_RscText
        {
            idc = 5206;
            x = "safezoneX + safezoneW * 0.2025";
            y = "safezoneY + safezoneH * 0.06";
            w = "safezoneW * 0.2925";
            h = "safezoneH * 0.52";
            colorBackground[] = {0, 0, 0, 0.45};
            text = "";
        };

        class SpeakerPortraitRight : SG2_RscPicture
        {
            idc = 5205;
            x = "safezoneX + safezoneW * 0.505";
            y = "safezoneY + safezoneH * 0.06";
            w = "safezoneW * 0.2925";
            h = "safezoneH * 0.52";
            text = "#(argb,8,8,3)color(0.08,0.16,0.12,1)";
        };

        class RightPaneDimmer : SG2_RscText
        {
            idc = 5207;
            x = "safezoneX + safezoneW * 0.505";
            y = "safezoneY + safezoneH * 0.06";
            w = "safezoneW * 0.2925";
            h = "safezoneH * 0.52";
            colorBackground[] = {0, 0, 0, 0.45};
            text = "";
        };

        class ScenePlateWide : SG2_RscPicture
        {
            idc = 5208;
            x = "safezoneX + safezoneW * 0.2025";
            y = "safezoneY + safezoneH * 0.06";
            w = "safezoneW * 0.595";
            h = "safezoneH * 0.52";
            text = "#(argb,8,8,3)color(0.05,0.10,0.08,1)";
        };

        class SpeakerHeader : SG2_RscText
        {
            idc = 5202;
            x = "safezoneX + safezoneW * 0.2025";
            y = "safezoneY + safezoneH * 0.588";
            w = "safezoneW * 0.595";
            h = "safezoneH * 0.036";
            sizeEx = 0.036;
            font = "PuristaSemiBold";
            colorBackground[] = {0.07, 0.15, 0.11, 0.9};
            colorText[] = {0.65, 0.98, 0.75, 1};
            text = "SGC PORTRAIT COMM LINK";
        };

        class DialogueBody : SG2_RscStructuredText
        {
            idc = 5203;
            x = "safezoneX + safezoneW * 0.2025";
            y = "safezoneY + safezoneH * 0.628";
            w = "safezoneW * 0.595";
            h = "safezoneH * 0.095";
            size = 0.033;
            colorBackground[] = {0.02, 0.05, 0.04, 0.85};
            text = "";
        };

        class SpecialistTelemetryBar : SG2_RscStructuredText
        {
            idc = 5204;
            x = "safezoneX + safezoneW * 0.2025";
            y = "safezoneY + safezoneH * 0.727";
            w = "safezoneW * 0.595";
            h = "safezoneH * 0.030";
            size = 0.026;
            colorBackground[] = {0.05, 0.11, 0.08, 0.9};
            text = "SG-2 TELEMETRY: STANDBY";
        };

        class ChoiceBtn0 : SG2_RscButton
        {
            idc = 5210;
            x = "safezoneX + safezoneW * 0.2025";
            y = "safezoneY + safezoneH * 0.763";
            w = "safezoneW * 0.595";
            h = "safezoneH * 0.028";
            action = "[0] call SG2_fnc_selectDialogueChoice;";
        };

        class ChoiceBtn1 : SG2_RscButton
        {
            idc = 5211;
            x = "safezoneX + safezoneW * 0.2025";
            y = "safezoneY + safezoneH * 0.794";
            w = "safezoneW * 0.595";
            h = "safezoneH * 0.028";
            action = "[1] call SG2_fnc_selectDialogueChoice;";
        };

        class ChoiceBtn2 : SG2_RscButton
        {
            idc = 5212;
            x = "safezoneX + safezoneW * 0.2025";
            y = "safezoneY + safezoneH * 0.825";
            w = "safezoneW * 0.595";
            h = "safezoneH * 0.028";
            action = "[2] call SG2_fnc_selectDialogueChoice;";
        };

        class ChoiceBtn3 : SG2_RscButton
        {
            idc = 5213;
            x = "safezoneX + safezoneW * 0.2025";
            y = "safezoneY + safezoneH * 0.856";
            w = "safezoneW * 0.595";
            h = "safezoneH * 0.028";
            action = "[3] call SG2_fnc_selectDialogueChoice;";
        };

        class ChoiceBtn4 : SG2_RscButton
        {
            idc = 5214;
            x = "safezoneX + safezoneW * 0.2025";
            y = "safezoneY + safezoneH * 0.887";
            w = "safezoneW * 0.595";
            h = "safezoneH * 0.028";
            action = "[4] call SG2_fnc_selectDialogueChoice;";
        };

        class ChoiceBtn5 : SG2_RscButton
        {
            idc = 5215;
            x = "safezoneX + safezoneW * 0.2025";
            y = "safezoneY + safezoneH * 0.918";
            w = "safezoneW * 0.595";
            h = "safezoneH * 0.028";
            action = "[5] call SG2_fnc_selectDialogueChoice;";
        };
    };
};
