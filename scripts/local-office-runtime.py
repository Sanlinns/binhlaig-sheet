"""Windows-only read-only Office runtime inspection. Never prints secret values."""
import base64
import ctypes as c
from ctypes import wintypes as w
import json
import subprocess
import sys
from pathlib import Path

pid = int(sys.argv[1])
k = c.WinDLL("kernel32", use_last_error=True)
n = c.WinDLL("ntdll")
k.OpenProcess.argtypes = [w.DWORD, w.BOOL, w.DWORD]; k.OpenProcess.restype = w.HANDLE
k.ReadProcessMemory.argtypes = [w.HANDLE, c.c_void_p, c.c_void_p, c.c_size_t, c.POINTER(c.c_size_t)]
k.CloseHandle.argtypes = [w.HANDLE]
class PBI(c.Structure):
    _fields_ = [("reserved1", c.c_void_p), ("peb", c.c_void_p), ("reserved2", c.c_void_p * 2), ("pid", c.c_size_t), ("reserved3", c.c_void_p)]
n.NtQueryInformationProcess.argtypes = [w.HANDLE, w.ULONG, c.c_void_p, w.ULONG, c.c_void_p]
h = k.OpenProcess(0x410, False, pid)
if not h: raise RuntimeError("Cannot read local backend metadata")
def read(address, size):
    b = c.create_string_buffer(size); got = c.c_size_t()
    if not k.ReadProcessMemory(h, address, b, size, c.byref(got)): raise RuntimeError("Cannot read backend metadata")
    return b.raw[:got.value]
def ptr(address): return int.from_bytes(read(address, 8), "little")
def unicode_string(address):
    length = int.from_bytes(read(address, 2), "little")
    return read(ptr(address + 8), length).decode("utf-16-le")
try:
    pbi = PBI()
    if n.NtQueryInformationProcess(h, 0, c.byref(pbi), c.sizeof(pbi), None): raise RuntimeError("Cannot query backend metadata")
    params = ptr(pbi.peb + 0x20)
    cwd = unicode_string(params + 0x38)
    command = unicode_string(params + 0x70)
    if "com.binhlaig.pos.PosApplication" not in command and "pos-0.0.1-SNAPSHOT.jar" not in command: raise RuntimeError("PID is not the intended Spring Boot application")
    address = ptr(params + 0x80); raw = bytearray()
    for offset in range(0, 1048576, 2):
        raw.extend(read(address + offset, 2))
        if len(raw) >= 4 and raw[-4:] == b"\0\0\0\0": break
    env = dict(item.split("=", 1) for item in raw.decode("utf-16-le").split("\0") if "=" in item and not item.startswith("="))
    code = "require('@next/env').loadEnvConfig(process.cwd());process.stdout.write(JSON.stringify(Object.fromEntries(['OFFICE_JWT_SECRET_BASE64','OFFICE_JWT_ISSUER','OFFICE_JWT_AUDIENCE'].map(k=>[k,process.env[k]]))))"
    frontend = json.loads(subprocess.check_output(["node", "-e", code], text=True))
    backend = Path("../pos_project/backend_spring_boot/spring_pos_api").resolve()
    if Path(cwd).resolve() != backend: raise RuntimeError("Backend working directory did not match; no restart allowed")
    print("Backend working directory matches local repo:", True)
    for name in ["OFFICE_JWT_SECRET_BASE64", "OFFICE_JWT_ISSUER", "OFFICE_JWT_AUDIENCE"]:
        value = env.get(name)
        info = {"variable": name, "processEnvironmentPresent": bool(value)}
        if "SECRET" in name:
            try:
                key = base64.b64decode(value or "", validate=True)
                info.update(decodedLength=len(key), matchesFrontend=key == base64.b64decode(frontend.get(name, ""), validate=True))
            except Exception: info["validBase64"] = False
        else: info["matchesFrontendOrDefault"] = (value or {"OFFICE_JWT_ISSUER":"binhlaig-office","OFFICE_JWT_AUDIENCE":"binhlaig-sheet-api"}[name]) == frontend.get(name)
        print(json.dumps(info))
finally: k.CloseHandle(h)
