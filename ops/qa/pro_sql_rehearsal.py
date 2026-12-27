#!/usr/bin/env python3
"""Generate the exact review-only SQL rehearsal for Temporu-Test.

This is a generator, not an executor. No network, credentials, or deployment.
The operator MUST select QA project rtvtfhdwfemyjfqjpnrm. Never use production.
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
QA_PROJECT = "rtvtfhdwfemyjfqjpnrm"
GROK = "supabase/migrations/20261227053000_bloque_correcciones.sql"
CANDIDATES = (
    "supabase/candidates/pro_grok_onboarding_guard_v1.sql",
    "supabase/candidates/pro_grok_booking_security_v1.sql",
    "supabase/candidates/pro_expiry_mexico_v1.sql",
)
FIXTURES = (
    "pro_commercial_qa.sql", "pro_commercial_real_role_qa.sql",
    "pro_commercial_lifecycle_extended_qa.sql", "pro_expiry_mexico_qa.sql",
    "pro_dashboard_qa.sql", "pro_foundation_qa.sql",
    "pro_grok_booking_security_qa.sql", "pro_invites_mfa_qa.sql",
    "pro_locations_qa.sql", "pro_operations_qa.sql",
    "pro_real_role_lifecycle_qa.sql", "pro_restore_graph_qa.sql",
    "pro_restore_roundtrip_qa.sql", "pro_solo_team_regression_qa.sql",
    "pro_grok_acl_qa.sql", "pro_grok_team_invites_qa.sql",
)

def read(path):
    return (ROOT / path).read_text(encoding="utf-8")

def fixture_body(sql):
    # Fixtures must be standalone rollback scripts. Strip only the outer statements.
    body, starts = re.subn(r"(?im)^\s*begin;\s*$", "", sql, count=1)
    body, ends = re.subn(r"(?im)^\s*rollback;\s*\Z", "", body, count=1)
    if starts != 1 or ends != 1 or re.search(r"(?im)^\s*(?:commit|rollback|begin);\s*$", body):
        raise ValueError("Fixture is missing an outer transaction or contains nested transaction control")
    return body.strip()

def build():
    parts = [f"-- REVIEW ONLY; project {QA_PROJECT}; never production.",
             "begin;", read(GROK), *(read(p) for p in CANDIDATES)]
    for i, path in enumerate(FIXTURES):
        marker = f"fixture_{i}"
        parts.extend([f"-- {path}", f"savepoint {marker};",
                      fixture_body(read("supabase/tests/" + path)),
                      f"rollback to savepoint {marker};", f"release savepoint {marker};"])
    parts.extend([f"select '{len(FIXTURES)} SQL fixtures passed' as result;", "rollback;", ""])
    return "\n".join(parts)

if __name__ == "__main__":
    print(build(), end="")
