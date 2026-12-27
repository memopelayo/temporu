import unittest
from pro_release_gate import GATES, QA_PROJECT, validate
class ReleaseGateTest(unittest.TestCase):
    def setUp(self):
        self.sha = "a"*40
        self.record = {"candidate_sha": self.sha, "qa_project": QA_PROJECT, "gates": {
            name: {"status":"pass","candidate_sha":self.sha,"reviewer":"Synthetic reviewer","evidence":"synthetic test reference","reviewed_at":"2026-12-26"} for name in GATES}}
    def test_valid(self):
        self.assertEqual(validate(self.record,self.sha),[])
    def test_pending_missing(self):
        self.record["gates"]["otp_auth_and_email"]["status"]="pending"
        del self.record["gates"]["live_full_restore"]
        self.assertTrue(validate(self.record,self.sha))
    def test_stale(self):
        self.record["gates"]["pilot_acceptance"]["candidate_sha"]="b"*40
        self.assertTrue(validate(self.record,self.sha))
    def test_wrong_environment(self):
        self.record["qa_project"]="production"
        self.assertTrue(validate(self.record,self.sha))
    def test_missing_evidence(self):
        self.record["gates"]["security_review"]["evidence"]=" "
        self.assertTrue(validate(self.record,self.sha))
if __name__ == "__main__":
    unittest.main()
