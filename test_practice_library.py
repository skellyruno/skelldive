import tempfile
import unittest
from pathlib import Path

from practice_library import PracticeLibrary, TemplateError

DEMO = "click Title; type {{project}}; click Star; expect Starred"


class LibraryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name)
        self.library = PracticeLibrary(self.path)
        self.addCleanup(self.temp.cleanup)

    def test_persists_templates_across_instances_and_can_remove_one(self):
        record = self.library.save("  Skelly review  ", DEMO)
        self.library.save("Another board", "click Color; expect Purple")
        library = PracticeLibrary(self.path)
        self.assertEqual(library.list()[1], record)
        library.remove(record["id"])
        self.assertEqual([e["name"] for e in library.list()], ["Another board"])

    def test_does_not_save_literal_text_or_desktop_commands(self):
        for source in ("click Title; type private text", "open calculator", "click Star; ", ";".join(["expect Purple"] * 41)):
            with self.subTest(source=source), self.assertRaises(TemplateError):
                self.library.save("Should not be saved", source)
        self.assertFalse(list(self.path.iterdir()))

    def test_duplicate_names_invalid_member_and_path_safety(self):
        self.library.save("Practice", "click Color")
        with self.assertRaises(TemplateError):
            self.library.save("PRACTICE", "click Title")
        with self.assertRaises(TemplateError):
            self.library.remove("../foreign")
        (self.path / ("1" * 32 + ".json")).write_text('[]')
        (self.path / ("2" * 32 + ".json")).write_text('{"version":1, "name":"test", "source":"open remote"}')
        self.assertEqual(len(self.library.list()), 1)

    def test_batch_keeps_existing_versions_and_validates_before_writing(self):
        original = self.library.save("Keeper", "click Star")
        results = self.library.import_reviewed([
            {"name": "KEEPER", "source": "click Star"},
            {"name": "keeper", "source": "click Color"},
            {"name": "New", "source": DEMO},
        ])
        self.assertEqual(results, {"added": 1, "duplicates": 1, "conflicts": 1})
        reloaded = PracticeLibrary(self.path)
        self.assertEqual(reloaded.list()[0], original)
        self.assertEqual(reloaded.list()[1]["source"], DEMO)
        with self.assertRaises(TemplateError):
            self.library.import_reviewed([
                {"name": "Valid", "source": DEMO},
                {"name": "Invalid", "source": "type private value"},
            ])
        self.assertEqual(len(reloaded.list()), 2)

    def test_import_case_matches_command_but_preserves_field_identity_and_source(self):
        original = self.library.save("Board", "Click {{Track}}; EXPECT Green")
        file = self.path / (original["id"] + ".json")
        before = file.read_bytes()
        results = self.library.import_reviewed([
            {"name": "BOARD", "source": "CLICK {{Track}}; expect GREEN"},
            {"name": "Board", "source": "Click {{track}}; EXPECT Green"},
        ])
        self.assertEqual(results, {"added": 0, "duplicates": 1, "conflicts": 1})
        self.assertEqual(self.library.list(), [original])
        self.assertEqual(file.read_bytes(), before)

    def test_lack_of_batch_capacity_never_overwrites_or_partially_imports(self):
        self.library.import_reviewed([{"name": f"Test {n}", "source": DEMO} for n in range(63)])
        with self.assertRaises(TemplateError):
            self.library.import_reviewed([{"name": f"Extra {n}", "source": DEMO} for n in range(2)])
        self.assertEqual(len(self.library.list()), 63)

    def test_failed_second_write_rolls_back_this_batch_only(self):
        from unittest.mock import patch
        first = self.library.save("Already saved", DEMO)
        write = self.library._write_template

        def flaky(name, source):
            if name == "Broken storage":
                raise OSError("synthetic write failure")
            return write(name, source)

        with patch.object(self.library, "_write_template", side_effect=flaky):
            with self.assertRaises(OSError):
                self.library.import_reviewed([
                    {"name": "Batch started", "source": DEMO},
                    {"name": "Broken storage", "source": DEMO},
                ])
        self.assertEqual(self.library.list(), [first])
