#!/usr/bin/env python3
"""
Attach Steam Workshop Required Items via the flat C API exported by libsteam_api.so.
Uses pure Python stdlib (ctypes) so no native compilation or extra npm deps are required.
"""

import ctypes
import json
import os
import sys
import time

K_I_CALLBACK_ADD_DEPENDENCY = 3412
K_E_RESULT_OK = 1
K_E_RESULT_DUPLICATE_REQUEST = 29
POLL_INTERVAL_SEC = 0.05
TIMEOUT_SEC = 15.0


class AddUGCDependencyResult(ctypes.Structure):
    # Linux Steamworks ABI uses VALVE_CALLBACK_PACK_SMALL (#pragma pack(push, 4))
    _pack_ = 4
    _fields_ = [
        ("m_eResult", ctypes.c_int32),
        ("m_nPublishedFileId", ctypes.c_uint64),
        ("m_nChildPublishedFileId", ctypes.c_uint64),
    ]


def main() -> int:
    if len(sys.argv) < 5:
        print(
            json.dumps(
                {
                    "error": "Usage: sync-dependencies.py <libsteam_api.so> <app_id> <parent_id> <child_id>..."
                }
            )
        )
        return 2

    lib_path = sys.argv[1]
    app_id = sys.argv[2]
    parent_id = int(sys.argv[3])
    child_ids = [int(x) for x in sys.argv[4:]]

    os.environ["SteamAppId"] = str(app_id)
    os.environ["SteamGameId"] = str(app_id)

    lib = ctypes.CDLL(lib_path)

    lib.SteamAPI_InitFlat.argtypes = [ctypes.c_char_p]
    lib.SteamAPI_InitFlat.restype = ctypes.c_int

    lib.SteamAPI_Shutdown.argtypes = []
    lib.SteamAPI_Shutdown.restype = None

    lib.SteamAPI_RunCallbacks.argtypes = []
    lib.SteamAPI_RunCallbacks.restype = None

    lib.SteamAPI_SteamUGC_v020.argtypes = []
    lib.SteamAPI_SteamUGC_v020.restype = ctypes.c_void_p

    lib.SteamAPI_SteamUtils_v010.argtypes = []
    lib.SteamAPI_SteamUtils_v010.restype = ctypes.c_void_p

    lib.SteamAPI_ISteamUGC_AddDependency.argtypes = [
        ctypes.c_void_p,
        ctypes.c_uint64,
        ctypes.c_uint64,
    ]
    lib.SteamAPI_ISteamUGC_AddDependency.restype = ctypes.c_uint64

    lib.SteamAPI_ISteamUtils_IsAPICallCompleted.argtypes = [
        ctypes.c_void_p,
        ctypes.c_uint64,
        ctypes.POINTER(ctypes.c_bool),
    ]
    lib.SteamAPI_ISteamUtils_IsAPICallCompleted.restype = ctypes.c_bool

    lib.SteamAPI_ISteamUtils_GetAPICallResult.argtypes = [
        ctypes.c_void_p,
        ctypes.c_uint64,
        ctypes.c_void_p,
        ctypes.c_int,
        ctypes.c_int,
        ctypes.POINTER(ctypes.c_bool),
    ]
    lib.SteamAPI_ISteamUtils_GetAPICallResult.restype = ctypes.c_bool

    err_buf = ctypes.create_string_buffer(1024)
    init_res = lib.SteamAPI_InitFlat(err_buf)
    if init_res != 0:
        err_msg = err_buf.value.decode("utf-8", errors="replace")
        print(
            json.dumps(
                {
                    "parentId": str(parent_id),
                    "error": f"SteamAPI_InitFlat failed (code={init_res}): {err_msg}",
                }
            )
        )
        return 1

    results = []
    failed = []
    ok_count = 0

    try:
        ugc = lib.SteamAPI_SteamUGC_v020()
        utils = lib.SteamAPI_SteamUtils_v010()
        if not ugc or not utils:
            print(
                json.dumps(
                    {
                        "parentId": str(parent_id),
                        "error": "Failed to acquire ISteamUGC_v020 or ISteamUtils_v010 interface",
                    }
                )
            )
            return 1

        for child_id in child_ids:
            call_handle = lib.SteamAPI_ISteamUGC_AddDependency(ugc, parent_id, child_id)
            if call_handle == 0:
                entry = {"childId": str(child_id), "result": -1, "ok": False, "error": "zero handle"}
                results.append(entry)
                failed.append(entry)
                continue

            deadline = time.monotonic() + TIMEOUT_SEC
            io_failed = ctypes.c_bool(False)
            completed = False

            while time.monotonic() < deadline:
                lib.SteamAPI_RunCallbacks()
                if lib.SteamAPI_ISteamUtils_IsAPICallCompleted(
                    utils, call_handle, ctypes.byref(io_failed)
                ):
                    completed = True
                    break
                time.sleep(POLL_INTERVAL_SEC)

            if not completed:
                entry = {"childId": str(child_id), "result": -2, "ok": False, "error": "timeout"}
                results.append(entry)
                failed.append(entry)
                continue

            if io_failed.value:
                entry = {"childId": str(child_id), "result": -3, "ok": False, "error": "io_failure"}
                results.append(entry)
                failed.append(entry)
                continue

            res_struct = AddUGCDependencyResult()
            res_failed = ctypes.c_bool(False)
            got = lib.SteamAPI_ISteamUtils_GetAPICallResult(
                utils,
                call_handle,
                ctypes.byref(res_struct),
                ctypes.sizeof(res_struct),
                K_I_CALLBACK_ADD_DEPENDENCY,
                ctypes.byref(res_failed),
            )
            if not got or res_failed.value:
                entry = {
                    "childId": str(child_id),
                    "result": -4,
                    "ok": False,
                    "error": "get_api_call_result_failed",
                }
                results.append(entry)
                failed.append(entry)
                continue

            e_result = int(res_struct.m_eResult)
            ok = e_result in (K_E_RESULT_OK, K_E_RESULT_DUPLICATE_REQUEST)
            entry = {"childId": str(child_id), "result": e_result, "ok": ok}
            results.append(entry)
            if ok:
                ok_count += 1
            else:
                failed.append(entry)
    finally:
        lib.SteamAPI_Shutdown()

    print(
        json.dumps(
            {
                "parentId": str(parent_id),
                "results": results,
                "okCount": ok_count,
                "failed": failed,
            }
        )
    )
    return 0 if len(failed) == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
