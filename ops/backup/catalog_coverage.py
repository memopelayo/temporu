#!/usr/bin/env python3
"""Offline QA catalog coverage guard. No network, dump, upload, or restore."""
import hashlib
import json
import re

FORMAT = "temporu-qa-catalog-v1"
RELATION = re.compile(r"[a-z_][a-z_0-9]*\.[a-z_][a-z_0-9]*")
MANAGED = frozenset({
    "auth.users", "auth.identities", "auth.mfa_factors", "storage.buckets",
    "storage.objects", "supabase_migrations.schema_migrations",
})


def relations(record):
    if not isinstance(record, dict) or set(record) != {"format", "relations"} or record["format"] != FORMAT:
        raise ValueError("Unexpected catalog format")
    rows = record["relations"]
    if not isinstance(rows, list) or not rows:
        raise ValueError("Empty or malformed catalog")
    for name in rows:
        if not isinstance(name, str) or not RELATION.fullmatch(name):
            raise ValueError("Invalid catalog relation")
        schema = name.split(".", 1)[0]
        if schema != "public" and not schema.startswith("temporu_") and name not in MANAGED:
            raise ValueError("Unexpected catalog scope")
    if len(set(rows)) != len(rows):
        raise ValueError("Duplicate catalog relations")
    return set(rows)


def verify_coverage(before, after, copy_tables):
    """Exact set comparison, not proof of source identity or full schema backup."""
    a, b = relations(before), relations(after)
    if a != b:
        raise ValueError("Catalog changed during capture; review and recapture")
    expected = set(copy_tables)
    missing = sorted(a - expected)
    absent = sorted(expected - a)
    if missing or absent:
        raise ValueError("Catalog coverage mismatch; unverified: " + ", ".join(missing)
                         + "; expected but absent: " + ", ".join(absent))
    if not MANAGED <= expected:
        raise ValueError("Required managed metadata is missing")


def private_file(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_mode & 0o077:
        raise ValueError("Private catalog file required")
    return path.read_bytes()


def verify_bundle(source, before, after, copy_tables):
    """Bind catalog snapshots to the frozen capture; only reads local files."""
    if source.is_symlink() or not source.is_dir() or source.stat().st_mode & 0o077:
        raise ValueError("Private capture directory required")
    a, b = private_file(before), private_file(after)
    verify_coverage(json.loads(a), json.loads(b), copy_tables)
    meta = json.loads(private_file(source / "capture.json"))
    for label, raw in (("before", a), ("after", b)):
        if meta.get("catalog_sha256_" + label) != hashlib.sha256(raw).hexdigest():
            raise ValueError("Catalog digest missing or mismatched")
        if private_file(source / ("catalog_" + label + ".json")) != raw:
            raise ValueError("Catalog snapshot missing or changed in capture")
