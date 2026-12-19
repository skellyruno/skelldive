import json
import os
import re
import unittest
from unittest.mock import patch

import diagnostics


class DiagnosticTests(unittest.TestCase):
    def test_fixed_schema_no_environment_or_identity(self):
        with patch.dict(os.environ, {"API_KEY": "KEY-CANARY", "USERPROFILE": "/private/PATH-CANARY"}):
            with patch("sys.platform", "win32"):
                facts = diagnostics.report()
        self.assertEqual(set(facts), {"schema", "product", "python", "platform_family", "capabilities"})
        self.assertEqual(facts["schema"], 1)
        self.assertEqual(facts["platform_family"], "Windows")
        self.assertRegex(facts["python"], re.compile(r"^\d+\.\d+\.\d+$"))
        self.assertEqual(facts["capabilities"]["desktop_review"], "available")
        self.assertNotIn("CANARY", json.dumps(facts))

    def test_unknown_platform_is_not_disclosed(self):
        with patch("sys.platform", "IDENTITY-CANARY"):
            facts = diagnostics.report()
        self.assertEqual(facts["platform_family"], "Other")
        self.assertEqual(facts["capabilities"]["desktop_review"], "Windows only")
        self.assertNotIn("CANARY", json.dumps(facts))

    def test_fresh_caps_per_report(self):
        facts = diagnostics.report()
        facts["capabilities"]["practice"] = "caller-modified"
        self.assertEqual(diagnostics.report()["capabilities"]["practice"], "simulated")


if __name__ == "__main__":
    unittest.main()
