import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from catalog_coverage import FORMAT, MANAGED, verify_coverage, verify_bundle


def snapshot(names):
    return {"format": FORMAT, "relations": sorted(names)}


class CoverageTests(unittest.TestCase):
    def setUp(self):
        self.names = set(MANAGED) | {"public.appointments", "temporu_pro.brands"}
        self.record = snapshot(self.names)

    def test_exact_catalog(self):
        verify_coverage(self.record, self.record, self.names)

    def test_unknown_new_table_blocks(self):
        newer = snapshot(self.names | {"temporu_monitor_private.known_patterns"})
        with self.assertRaisesRegex(ValueError, "known_patterns"):
            verify_coverage(newer, newer, self.names)

    def test_missing_expected_table_blocks(self):
        smaller = snapshot(self.names - {"temporu_pro.brands"})
        with self.assertRaisesRegex(ValueError, "temporu_pro.brands"):
            verify_coverage(smaller, smaller, self.names)

    def test_changed_catalog_blocks(self):
        with self.assertRaisesRegex(ValueError, "changed"):
            verify_coverage(self.record, snapshot(self.names | {"public.new_table"}), self.names)

    def test_duplicate_invalid_and_wrong_format(self):
        for bad in ({"format": FORMAT, "relations": ["public.a", "public.a"]},
                    {"format": FORMAT, "relations": ["vault.secrets"]},
                    {"format": "old", "relations": []}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                verify_coverage(bad, bad, self.names)

    def test_required_managed_metadata(self):
        names = {"public.appointments"}
        with self.assertRaisesRegex(ValueError, "managed"):
            verify_coverage(snapshot(names), snapshot(names), names)

    def test_frozen_bundle_and_tamper(self):
        with tempfile.TemporaryDirectory() as d:
            source = Path(d) / "capture"
            source.mkdir(mode=0o700)
            raw = json.dumps(self.record).encode()
            digest = hashlib.sha256(raw).hexdigest()
            def write(p, data):
                p.write_bytes(data)
                p.chmod(0o600)
            before, after = Path(d) / "before", Path(d) / "after"
            for p in (before, after, source/"catalog_before.json", source/"catalog_after.json"):
                write(p, raw)
            write(source/"capture.json", json.dumps({
                "catalog_sha256_before": digest, "catalog_sha256_after": digest
            }).encode())
            verify_bundle(source, before, after, self.names)
            write(source/"catalog_after.json", b"not the same snapshot")
            with self.assertRaisesRegex(ValueError, "missing or changed"):
                verify_bundle(source, before, after, self.names)


if __name__ == "__main__":
    unittest.main()
