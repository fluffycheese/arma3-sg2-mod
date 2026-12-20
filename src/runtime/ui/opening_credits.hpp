// Stargate SG-2: Fullscreen 1997 TV Opening Credits Overlay Dialog (IDD 5400)
// Plays clean textless intro_s01_*.ogv inside controlsBackground VideoGroup (IDC 5410)
// so Cinzel DXT5 .paa credit cards (IDC 5403/5404) and skip prompt (IDC 5405) always render above video.

#ifndef SG2_CONTROLS_GROUP_DEFINED
#define SG2_CONTROLS_GROUP_DEFINED
class SG2_RscControlsGroupNoScrollbars
{
    type = 15;
    idc = -1;
    x = 0;
    y = 0;
    w = 1;
    h = 1;
    shadow = 0;
    style = 16;
    class VScrollbar
    {
        width = 0;
        autoScrollEnabled = 0;
        autoScrollSpeed = -1;
        autoScrollDelay = 5;
        autoScrollRewind = 0;
        color[] = {1, 1, 1, 0};
        colorActive[] = {1, 1, 1, 0};
        colorDisabled[] = {1, 1, 1, 0};
        thumb = "#(argb,8,8,3)color(0,0,0,0)";
        arrowEmpty = "#(argb,8,8,3)color(0,0,0,0)";
        arrowFull = "#(argb,8,8,3)color(0,0,0,0)";
        border = "#(argb,8,8,3)color(0,0,0,0)";
    };
    class HScrollbar
    {
        height = 0;
        color[] = {1, 1, 1, 0};
        colorActive[] = {1, 1, 1, 0};
        colorDisabled[] = {1, 1, 1, 0};
        thumb = "#(argb,8,8,3)color(0,0,0,0)";
        arrowEmpty = "#(argb,8,8,3)color(0,0,0,0)";
        arrowFull = "#(argb,8,8,3)color(0,0,0,0)";
        border = "#(argb,8,8,3)color(0,0,0,0)";
    };
    class Controls {};
};
#endif

class SG2_OpeningCreditsDialog
{
    idd = 5400;
    movingEnable = 0;
    enableSimulation = 1;
    onLoad = "uiNamespace setVariable ['sg2_oc_display', _this select 0];";
    onUnload = "uiNamespace setVariable ['sg2_oc_display', displayNull]; uiNamespace setVariable ['sg2_oc_video_stopped', true];";

    class controlsBackground
    {
        class Backdrop: SG2_RscText
        {
            idc = 5401;
            x = "safezoneX";
            y = "safezoneY";
            w = "safezoneW";
            h = "safezoneH";
            colorBackground[] = {0.016, 0.031, 0.047, 1};
            text = "";
        };

        // RscVideo (IDC 5402) is dynamically created inside this background controls group
        // so foreground .paa credit cards always render above the video plane.
        class VideoGroup: SG2_RscControlsGroupNoScrollbars
        {
            idc = 5410;
            x = "safezoneX";
            y = "safezoneY";
            w = "safezoneW";
            h = "safezoneH";
        };
    };

    class controls
    {
        class CreditCard: SG2_RscPicture
        {
            idc = 5403;
            x = "safezoneX";
            y = "safezoneY";
            w = 0.4;
            h = 0.1;
            colorBackground[] = {0, 0, 0, 0};
            colorText[] = {1, 1, 1, 1};
            fade = 1;
            text = "";
        };

        class TitleCard: SG2_RscPicture
        {
            idc = 5404;
            x = "safezoneX";
            y = "safezoneY";
            w = 0.6;
            h = 0.15;
            colorBackground[] = {0, 0, 0, 0};
            colorText[] = {1, 1, 1, 1};
            fade = 1;
            text = "";
        };

        class SkipHint: SG2_RscStructuredText
        {
            idc = 5405;
            x = "safezoneX + safezoneW - (0.28 * safezoneW)";
            y = "safezoneY + (0.032 * safezoneH)";
            w = "0.255 * safezoneW";
            h = "0.035 * safezoneH";
            colorBackground[] = {0, 0, 0, 0};
            fade = 1;
            text = "<t align='right' font='PuristaMedium' size='0.78' color='#cbd5e1' shadow='2'>SPACE / ESC TO SKIP</t>";
        };

        class FadeCurtain: SG2_RscText
        {
            idc = 5406;
            x = "safezoneX";
            y = "safezoneY";
            w = "safezoneW";
            h = "safezoneH";
            colorBackground[] = {0, 0, 0, 1};
            fade = 1;
            text = "";
        };
    };
};
