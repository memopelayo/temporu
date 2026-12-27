#!/usr/bin/env python3
"""Offline release evidence completeness check; never deploys or authenticates evidence."""
import argparse, json, re, sys
QA_PROJECT = "rtvtfhdwfemyjfqjpnrm"
GATES = (
    "main_reconciled", "otp_auth_and_email", "live_role_acceptance",
    "public_booking_live", "solo_team_regression", "security_review",
    "live_full_restore", "commercial_policy", "pilot_acceptance", "owner_release_approval",
)
def validate(record, candidate):
    if not isinstance(record, dict) or not re.fullmatch(r"[0-9a-f]{40}", candidate):
        return ["Invalid manifest or candidate SHA"]
    errors = []
    if record.get("candidate_sha") != candidate: errors.append("Candidate SHA mismatch")
    if record.get("qa_project") != QA_PROJECT: errors.append("Wrong QA project")
    gates = record.get("gates")
    if not isinstance(gates, dict): return errors + ["Missing gates"]
    if set(gates) != set(GATES): errors.append("Gate list mismatch")
    for name in GATES:
        item = gates.get(name)
        if not isinstance(item, dict) or item.get("status") != "pass" or item.get("candidate_sha") != candidate:
            errors.append(name + ": missing, unapproved or stale")
            continue
        for field in ("reviewer", "evidence", "reviewed_at"):
            value = item.get(field)
            if not isinstance(value, str) or not value.strip() or value.strip().lower() in ("pending", "todo", "placeholder"):
                errors.append(name + ": missing " + field)
    return errors
def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("manifest")
    p.add_argument("--candidate", required=True)
    args = p.parse_args()
    try:
        with open(args.manifest, encoding="utf-8") as f:
            errors = validate(json.load(f), args.candidate)
    except (OSError, ValueError):
        errors = ["Unreadable evidence manifest"]
    if errors:
        print("NO GO: " + "; ".join(errors))
        return 1
    print("Evidence fields complete. Human verification and release authorization still required. No deployment performed.")
    return 0
if __name__ == "__main__":
    sys.exit(main())
