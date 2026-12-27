import re
import unittest
import pro_sql_rehearsal as rehearsal

class RehearsalTest(unittest.TestCase):
    def test_review_script_contains_every_fixture_and_rollback(self):
        sql = rehearsal.build()
        self.assertIn(rehearsal.QA_PROJECT, sql)
        self.assertEqual(len(re.findall(r"(?m)^savepoint fixture_", sql)), len(rehearsal.FIXTURES))
        self.assertEqual(len(re.findall(r"(?m)^rollback to savepoint fixture_", sql)), len(rehearsal.FIXTURES))
        self.assertEqual(len(re.findall(r"(?im)^begin;$", sql)), 1)
        self.assertEqual(len(re.findall(r"(?im)^rollback;$", sql)), 1)
        self.assertTrue(sql.endswith("rollback;\n"))
        self.assertNotRegex(sql, r"(?im)^commit;$")
        self.assertNotIn("akykvhposjgtfuferewp", sql)

    def test_rejects_fixture_without_rollback(self):
        with self.assertRaises(ValueError):
            rehearsal.fixture_body("begin;\nselect 1;\ncommit;")

    def test_rejects_nested_transaction(self):
        with self.assertRaises(ValueError):
            rehearsal.fixture_body("begin;\ncommit;\nrollback;")

if __name__ == "__main__":
    unittest.main()
