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
        for source in ("click Title; type private text", "open calculator", "click Star; ", "expect Purple;" * 13):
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
