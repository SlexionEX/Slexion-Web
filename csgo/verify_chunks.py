#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Verify CS:GO Webport asset packs under /csgo/chunks.

Each <pack>.index.json is {"version":..., "files":[[path, offset, size], ...]},
so the exact expected byte length of <pack>.data is max(offset + size).
That lets us detect truncated uploads precisely instead of guessing.
"""
import json
import os

CHUNKS = "/www/wwwroot/slexion.com/csgo/chunks"

REQUIRED = ["bootstrap"]
OPTIONAL = ["audio", "skins", "shaders"]
# The engine (csgo.js) only ever loads bootstrap -> audio/skins/shaders -> maps.
# These are listed by index.html's launcher (HEAD-probed for display) but are never
# referenced by csgo.js, so their absence is NOT an error.
LEGACY = ["case", "icons", "fixup", "buymenu", "cubemaps", "decals",
          "radar", "teamselect", "createdialog", "cfg", "anims", "uiicons", "vo",
          "map_surf2"]  # orphan: index.json exists, maps.json does not list it


def gi(n):
    return n / 1073741824.0


def main():
    known = {f[:-len(".index.json")] for f in os.listdir(CHUNKS) if f.endswith(".index.json")}
    known |= {f[:-len(".data")] for f in os.listdir(CHUNKS) if f.endswith(".data")}
    # missing packs have neither file, so seed the list with what the game expects
    packs = sorted(set(REQUIRED) | set(OPTIONAL) | known)

    print("%-16s %-10s %14s %14s  %s" % ("PACK", "ROLE", "EXPECTED", "ACTUAL", "STATUS"))
    print("-" * 78)

    problems = []

    for p in packs:
        idx = os.path.join(CHUNKS, p + ".index.json")
        dat = os.path.join(CHUNKS, p + ".data")
        role = ("required" if p in REQUIRED
                else "optional" if p in OPTIONAL
                else "legacy" if p in LEGACY
                else "map")

        expected = None
        if os.path.exists(idx):
            try:
                with open(idx, encoding="utf-8") as f:
                    j = json.load(f)
                files = j.get("files") or []
                if files:
                    expected = max(int(e[1]) + int(e[2]) for e in files)
            except Exception as e:
                problems.append("%s: index.json unreadable (%s)" % (p, e))

        if not os.path.exists(dat):
            if role == "legacy":
                print("%-16s %-10s %14s %14s  not referenced by engine (launcher-only, safe to skip)"
                      % (p, role, "-", "-"))
                continue
            print("%-16s %-10s %14s %14s  MISSING" % (p, role,
                  ("%.2f GB" % gi(expected)) if expected else "-", "-"))
            if role == "required":
                problems.append("%s.data missing (required)" % p)
            continue

        actual = os.path.getsize(dat)
        if expected is None:
            print("%-16s %-10s %14s %14s  no index" % (p, role, "-", "%.2f GB" % gi(actual)))
            continue

        if actual == expected:
            status = "OK"
        elif actual < expected:
            status = "TRUNCATED (%.1f%%)" % (100.0 * actual / expected)
            problems.append("%s.data truncated: %.2f GB of %.2f GB" % (p, gi(actual), gi(expected)))
        else:
            status = "LARGER than index"
        print("%-16s %-10s %14s %14s  %s" % (
            p, role, "%.2f GB" % gi(expected), "%.2f GB" % gi(actual), status))

    print()
    for f in ("maps.json", "manifest.json"):
        path = os.path.join(CHUNKS, f)
        if os.path.exists(path):
            print("meta %-12s present (%d bytes)" % (f, os.path.getsize(path)))
        else:
            print("meta %-12s MISSING  <-- index.html fetches this" % f)
            problems.append("%s missing" % f)

    print()
    if problems:
        print("PROBLEMS (%d):" % len(problems))
        for x in problems:
            print("  - " + x)
    else:
        print("All packs complete.")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
