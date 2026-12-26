"""Local, pure backup reconciliation planner. Does not connect or delete anything.
All input inventories are trusted private records; remote receipts require independent
verification by an adapter. Object SHA-256 is over source bytes; encrypted SHA-256
is separate. Do not expose object names or raw manifests to public destinations.
"""
from __future__ import annotations
import hashlib
import json
import re

DESTS = ("r2", "drive")
HEX = re.compile(r"[a-f0-9]{64}")

def valid_digest(value):
    return isinstance(value, str) and HEX.fullmatch(value) is not None

def version_id(path, sha):
    if not isinstance(path, str) or not path or not valid_digest(sha):
        raise ValueError("Invalid object identity")
    return hashlib.sha256(json.dumps([path, sha], separators=(",", ":")).encode()).hexdigest()

def plan(source, history, verified, *, complete=True):
    """source: path -> plaintext sha; history: path -> {current, previous};
    verified: destination -> {version_id: ciphertext sha} from verified receipt
    and destination bytes. A verified current version must have matching hashes
    on both destinations. History is updated ONLY after both are verified.
    Incomplete listing is fail closed; no deletion action exists.
    """
    if not complete:
        raise ValueError("Incomplete source inventory; retry before reconciliation")
    if set(verified) != set(DESTS):
        raise ValueError("Two destination inventory results required")
    for receipts in verified.values():
        for key, sha in receipts.items():
            if not valid_digest(key) or not valid_digest(sha):
                raise ValueError("Malformed verification receipt")
    for path, entry in history.items():
        if not isinstance(path,str) or not path or not valid_digest(entry.get("current")) or (entry.get("previous") is not None and not valid_digest(entry["previous"])):
            raise ValueError("Malformed history")
    next_history = {p: dict(h) for p,h in history.items()}
    tasks = []
    for path, raw_sha in sorted(source.items()):
        vid = version_id(path, raw_sha)
        entry = history.get(path, {})
        a, b = [verified[d].get(vid) for d in DESTS]
        if a is not None and b is not None and a != b:
            tasks.append({"kind": "investigate_mismatch", "path": path, "version": vid})
            continue
        if a is not None and b is not None:
            if entry.get("current") != vid:
                next_history[path] = {"current": vid, "previous": entry.get("current")}
            continue
        if a is not None or b is not None:
            src, dst = ("r2","drive") if a is not None else ("drive","r2")
            tasks.append({"kind": "repair_from_verified_copy", "path": path, "version": vid, "source": src, "destination": dst, "ciphertext_sha256": a or b})
        else:
            tasks.append({"kind": "encrypt_once_upload_both", "path": path, "version": vid, "source_sha256": raw_sha})
    # Previous versions and files no longer present still matter for retained DB snapshots.
    # Review loss without reflecting source deletes into backups.
    for path, entry in sorted(history.items()):
        for label in ("current", "previous"):
            vid = entry.get(label)
            if not vid or (label=="current" and path in source and version_id(path,source[path])==vid):
                continue
            a,b = [verified[d].get(vid) for d in DESTS]
            if a and b and a != b:
                tasks.append({"kind":"investigate_mismatch","path":path,"version":vid})
            elif bool(a) != bool(b):
                src,dst=("r2","drive") if a else ("drive","r2")
                tasks.append({"kind":"repair_from_verified_copy","path":path,"version":vid,"source":src,"destination":dst,"ciphertext_sha256":a or b})
            elif not a and not b:
                tasks.append({"kind":"alert_historical_version_unavailable","path":path,"version":vid})
        if path not in source:
            tasks.append({"kind":"retain_removed_source_for_review","path":path})
    # A prior version can become current again; avoid duplicate identical work.
    unique={json.dumps(t,sort_keys=True):t for t in tasks}
    return {"tasks":list(unique.values()),"next_history":next_history,"ok":not unique}
