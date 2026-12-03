// Stargate SG-2: 2D Portrait Dialogue Overlay (IDD 5200)
// Fallout 1/2-inspired tactical CRT conversation interface (ADR-0001).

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

class SG2_PortraitDialogue
{
    idd = 5200;
    movingEnable = 0;
    enableSimulation = 1;

    class ControlsBackground
    {
        class CRT_OuterBezel : SG2_RscText
        {
            idc = -1;
            x = "safezoneX + safezoneW * 0.11";
            y = "safezoneY + safezoneH * 0.10";
            w = "safezoneW * 0.78";
            h = "safezoneH * 0.80";
            colorBackground[] = {0.02, 0.04, 0.03, 0.94};
        };

        class CRT_InnerFrame : SG2_RscText
        {
            idc = -1;
            x = "safezoneX + safezoneW * 0.12";
            y = "safezoneY + safezoneH * 0.115";
            w = "safezoneW * 0.76";
            h = "safezoneH * 0.77";
            colorBackground[] = {0.04, 0.08, 0.06, 0.96};
        };

        class Portrait_Bezel : SG2_RscText
        {
            idc = -1;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.135";
            w = "safezoneW * 0.21";
            h = "safezoneH * 0.37";
            colorBackground[] = {0.01, 0.02, 0.02, 1};
        };
    };

    class Controls
    {
        class SpeakerPortrait : SG2_RscPicture
        {
            idc = 5201;
            x = "safezoneX + safezoneW * 0.14";
            y = "safezoneY + safezoneH * 0.142";
            w = "safezoneW * 0.20";
            h = "safezoneH * 0.355";
            text = "#(argb,8,8,3)color(0.08,0.16,0.12,1)";
        };

        class SpeakerHeader : SG2_RscText
        {
            idc = 5202;
            x = "safezoneX + safezoneW * 0.36";
            y = "safezoneY + safezoneH * 0.135";
            w = "safezoneW * 0.505";
            h = "safezoneH * 0.048";
            sizeEx = 0.042;
            font = "PuristaSemiBold";
            colorBackground[] = {0.07, 0.15, 0.11, 0.9};
            colorText[] = {0.65, 0.98, 0.75, 1};
            text = "SGC PORTRAIT COMM LINK";
        };

        class DialogueBody : SG2_RscStructuredText
        {
            idc = 5203;
            x = "safezoneX + safezoneW * 0.36";
            y = "safezoneY + safezoneH * 0.195";
            w = "safezoneW * 0.505";
            h = "safezoneH * 0.31";
            colorBackground[] = {0.02, 0.05, 0.04, 0.85};
            text = "";
        };

        class SpecialistTelemetryBar : SG2_RscStructuredText
        {
            idc = 5204;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.52";
            w = "safezoneW * 0.73";
            h = "safezoneH * 0.055";
            size = 0.031;
            colorBackground[] = {0.05, 0.11, 0.08, 0.9};
            text = "SG-2 TELEMETRY: STANDBY";
        };

        class ChoiceBtn0 : SG2_RscButton
        {
            idc = 5210;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.588";
            w = "safezoneW * 0.73";
            h = "safezoneH * 0.044";
            action = "[0] call SG2_fnc_selectDialogueChoice;";
        };

        class ChoiceBtn1 : SG2_RscButton
        {
            idc = 5211;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.637";
            w = "safezoneW * 0.73";
            h = "safezoneH * 0.044";
            action = "[1] call SG2_fnc_selectDialogueChoice;";
        };

        class ChoiceBtn2 : SG2_RscButton
        {
            idc = 5212;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.686";
            w = "safezoneW * 0.73";
            h = "safezoneH * 0.044";
            action = "[2] call SG2_fnc_selectDialogueChoice;";
        };

        class ChoiceBtn3 : SG2_RscButton
        {
            idc = 5213;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.735";
            w = "safezoneW * 0.73";
            h = "safezoneH * 0.044";
            action = "[3] call SG2_fnc_selectDialogueChoice;";
        };

        class ChoiceBtn4 : SG2_RscButton
        {
            idc = 5214;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.784";
            w = "safezoneW * 0.73";
            h = "safezoneH * 0.044";
            action = "[4] call SG2_fnc_selectDialogueChoice;";
        };

        class ChoiceBtn5 : SG2_RscButton
        {
            idc = 5215;
            x = "safezoneX + safezoneW * 0.135";
            y = "safezoneY + safezoneH * 0.833";
            w = "safezoneW * 0.73";
            h = "safezoneH * 0.044";
            action = "[5] call SG2_fnc_selectDialogueChoice;";
        };
    };
};
