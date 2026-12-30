#!/usr/bin/env python3
"""Stage a reviewed frozen QA export only after matching independent source inventories.
No DB connection, no network, no production, no archive registration. Input stays private.
"""
from catalog_coverage import verify_bundle
import argparse
import os
import re
from pathlib import Path
from runner import (QA_PROJECT, capture_meta, load_json, lock, sha_file, sha_ok,
                    uuid_ok, stage, private_dir)

# V2 covers all inventoried operational, Pro, Team, Auth MFA and Storage metadata.
FORMAT = "temporu-qa-source-v2"
COPY_TABLES = {
    "public.alta_clientes": "alta_clientes",
    "public.appointments": "appointments",
    "public.blocks": "blocks",
    "public.business_members": "business_members",
    "public.businesses": "businesses",
    "public.clients": "clients",
    "public.platform_masters": "platform_masters",
    "public.services": "services",
    "public.staff": "staff",
    "temporu_pro.alert_events": "pro_alert_events",
    "temporu_pro.alert_preferences": "pro_alert_preferences",
    "temporu_pro.alerts": "pro_alerts",
    "temporu_pro.assignments": "pro_assignments",
    "temporu_pro.brands": "pro_brands",
    "temporu_pro.commercial_events": "pro_commercial_events",
    "temporu_pro.invitations": "pro_invitations",
    "temporu_pro.invite_delivery": "pro_invite_delivery",
    "temporu_pro.locations": "pro_locations",
    "temporu_team_private.admin_permissions": "team_admin_permissions",
    "temporu_team_private.audit_events": "team_audit_events",
    "temporu_team_private.booking_aliases": "team_booking_aliases",
    "temporu_team_private.invitations": "team_invitations",
    "temporu_team_private.media_archive_proof": "team_media_archive_proof",
    "temporu_team_private.media_attempts": "team_media_attempts",
    "temporu_team_private.media_budget": "team_media_budget",
    "temporu_team_private.media_month_budget": "team_media_month_budget",
    "temporu_team_private.media_slots": "team_media_slots",
    "temporu_team_private.onboarding_admin_drafts": "team_onboarding_admin_drafts",
    "temporu_team_private.owner_professional_links": "team_owner_professional_links",
    "temporu_team_private.permission_catalog": "team_permission_catalog",
    "auth.users": "auth_users",
    "auth.identities": "auth_identities",
    "auth.mfa_factors": "auth_mfa_factors",
    "storage.buckets": "storage_buckets",
    "storage.objects": "storage_objects",
    "supabase_migrations.schema_migrations": "migrations",
}
TABLES = frozenset(COPY_TABLES.values())
COPY = re.compile(r'^COPY "?([a-z_][a-z_0-9]*)"?\."?([a-z_][a-z_0-9]*)"? \(.*\) FROM stdin;$')

def verify_copy_counts(source, inventory):
    observed = {}
    for file in ("data.sql","history_data.sql"):
        active = None
        rows = 0
        with (source/file).open(encoding="utf-8") as f:
            for raw in f:
                line = raw.rstrip("\r\n")
                if active is not None:
                    if line == r"\.":
                        if active in COPY_TABLES:
                            label = COPY_TABLES[active]
                            if (label == "migrations") != (file == "history_data.sql"):
                                raise ValueError("COPY table belongs to wrong export")
                            if label in observed:
                                raise ValueError("Duplicate COPY table")
                            observed[label] = rows
                        active = None
                    else:
                        rows += 1
                elif (match := COPY.fullmatch(line)):
                    active = ".".join(match.groups())
                    rows = 0
            if active is not None:
                raise ValueError("Truncated COPY data")
    if observed != {k:v["count"] for k,v in inventory["tables"].items()}:
        raise ValueError("COPY row counts do not match source tables")


def check_inventory(inv):
    if not isinstance(inv, dict) or set(inv) != {"format","tables","media","storage","vault_secret_count"} or inv["format"] != FORMAT:
        raise ValueError("Unexpected inventory format")
    if inv["vault_secret_count"] != 0:
        raise ValueError("Vault restore key custody requires a separate review")
    tables = inv["tables"]
    if not isinstance(tables,dict) or set(tables) != TABLES:
        raise ValueError("Missing source table fingerprints")
    if any(type(t.get("count")) is not int or t["count"] < 0 or not sha_ok(t.get("sha256")) for t in tables.values()):
        raise ValueError("Invalid source table fingerprint")
    if not isinstance(inv["media"], list) or not isinstance(inv["storage"],list):
        raise ValueError("Missing source binary inventory")
    media = {}
    for m in inv["media"]:
        if (not isinstance(m,dict) or not uuid_ok(m.get("version")) or m["version"] in media
            or not uuid_ok(m.get("business_id")) or m.get("media_kind") not in ("logo","local")
            or m.get("confirmed") is not True or not sha_ok(m.get("sha256"))
            or type(m.get("bytes")) is not int or m["bytes"] <= 0):
            raise ValueError("Invalid or unconfirmed media dependency")
        media[m["version"]] = m
    paths = set()
    for obj in inv["storage"]:
        p = obj.get("file") if isinstance(obj,dict) else None
        if not isinstance(p,str) or not p.startswith("storage/") or p in paths or any(x in ("",".","..") for x in p.split("/")) or "\\" in p:
            raise ValueError("Unsafe or duplicate Storage path")
        paths.add(p)
    return media, paths

def check_capture(source, media_root, before, after):
    # Prevent accidental exposure in shared directories and reject stale/incomplete exports.
    private_dir(source); private_dir(media_root)
    for p in (before,after):
        if p.is_symlink() or not p.is_file() or p.stat().st_mode & 0o077:
            raise ValueError("Private source inventory required")
    a,b=load_json(before),load_json(after)
    expected,paths=check_inventory(a)
    check_inventory(b)
    if a != b:
        raise ValueError("Source inventory changed during capture; freeze and recapture")
    meta=capture_meta(source)
    if meta["kind"] != "database" or meta.get("capture_class") != "live_qa_reviewed":
        raise ValueError("Explicit live QA capture class required")
    if meta.get("source_inventory_sha256_before") != sha_file(before) or meta.get("source_inventory_sha256_after") != sha_file(after):
        raise ValueError("Source inventory digest mismatch")
    verify_copy_counts(source,a)
    if {m["version"]:m["sha256"] for m in meta["media_dependencies"]} != {v:m["sha256"] for v,m in expected.items()}:
        raise ValueError("Capture omits or changes active media")
    if {obj["file"] for obj in load_json(source/"storage_inventory.json")} != paths:
        raise ValueError("Capture omits or changes Storage paths")
    actual_storage={p.relative_to(source).as_posix() for p in (source/"storage").rglob("*") if p.is_file()}
    if actual_storage != paths:
        raise ValueError("Unexpected Storage binary")
    # Verify both source snapshots are packed inside encrypted database archive.
    for name,p in (("source_inventory_before.json",before),("source_inventory_after.json",after)):
        bundled=source/name
        if bundled.is_symlink() or not bundled.is_file() or sha_file(bundled)!=sha_file(p):
            raise ValueError("Source inventory not bundled")
    if {p.name for p in media_root.iterdir()} != set(expected):
        raise ValueError("Missing or unexpected media directory")
    for v,m in expected.items():
        d=media_root/v
        private_dir(d)
        record=capture_meta(d)
        if record["kind"]!="media" or any(record.get(k)!=m[k] for k in ("version","business_id","media_kind","sha256")) or (d/"image.webp").stat().st_size != m["bytes"]:
            raise ValueError("Actual media bytes or identity mismatch")
    return meta, sorted(expected)

def main():
    os.umask(0o077)
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ("source","media-root","before","after","catalog-before","catalog-after","spool","cert"):
        p.add_argument("--"+arg,type=Path,required=True)
    p.add_argument("--fingerprint",required=True)
    a=p.parse_args()
    try:
        verify_bundle(a.source,a.catalog_before,a.catalog_after,COPY_TABLES)
        _,versions=check_capture(a.source,a.media_root,a.before,a.after)
        # Stage only after all dependencies pass. No cloud writes.
        with lock(a.spool):
            for v in versions:
                stage(a.spool,a.media_root/v,a.cert,a.fingerprint)
            stage(a.spool,a.source,a.cert,a.fingerprint)
        print("PASS: reviewed QA export and all listed media staged encrypted; no remote backup or restore claimed.")
    except (OSError,ValueError,KeyError,TypeError,RuntimeError):
        p.exit(1,"FAIL: QA capture review/stage failed; inspect privately; no remote operation performed.\n")
if __name__=="__main__":
    main()
