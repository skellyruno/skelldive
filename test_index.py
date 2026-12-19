import collections
import difflib
import math
import random
import re
import unittest

from core import Index, STOP, tokens
from localdive.agent.targets import fold


def legacy_search(index, query):
    scores = collections.Counter()
    posts = collections.defaultdict(list)
    for i, (title, body) in enumerate(index.docs):
        counts = collections.Counter(tokens(title + " " + body))
        for term in set(tokens(title)):
            counts[term] += 6
        for term, freq in counts.items():
            posts[term].append((i, 1 + math.log(freq)))
    for term in dict.fromkeys(tokens(query)):
        if term not in posts and 5 <= len(term) <= 32 and term.startswith('sk'):
            term = next(iter(difflib.get_close_matches(term, posts, 1, .79)), term)
        hits = posts.get(term, ())
        weight = math.log1p(len(index.docs) / (1 + len(hits)))
        for i, tf in hits:
            scores[i] += tf * weight
    return [index.docs[i] for i, _ in scores.most_common(3)]


class IndexTests(unittest.TestCase):
    def test_ranking_is_unchanged_for_exact_typo_and_tie_inputs(self):
        data = ["SkellForge UI", "Skell Spacer", "Skell Master", "Skellay tails", "Skell Studio", "Skelly Choir"]
        rnd = random.Random(42)
        text = '\n'.join('# ' + title + '\n' + ' '.join(rnd.choices(data, k=24)) for title in data)
        index = Index(text)
        queries = data + ["skellforg UI", "skellforgee UI", "skellforg skellforgee", "unmatched", ""]
        queries += [' '.join(rnd.choices(data, k=3)) for _ in range(100)]
        for query in queries:
            self.assertEqual(index.search(query), legacy_search(index, query))

    def test_guide_fast_ascii_path_matches_localdive_normalization(self):
        sample = ''.join(map(chr, range(128)))
        for text in (sample, 'SKELL Master v3 - test_1', sample + ' İ ı écho αΣ 한글', 'élan e\u0301 Σς'):
            with self.subTest(text=text):
                self.assertEqual(tokens(text), [w for w in re.findall(r'\w+', fold(text)) if w not in STOP])

    def test_postings_match_reference_with_split_guides_and_repeated_weights(self):
        text = '# Skell Écho Écho\n' + 'écho skellphase ' * 210 + '\n# Skell Phase\n' + 'phase ' * 71 + '\n# empty'
        index = Index(text)
        posts = collections.defaultdict(list)
        for i, (title, body) in enumerate(index.docs):
            counts = collections.Counter(tokens(title))
            for term in counts:
                counts[term] += 6
            counts.update(tokens(body))
            for term, freq in counts.items():
                posts[term].append((i, 1 + math.log(freq)))
        expected = {term: tuple((i, tf * math.log1p(len(index.docs) / (1 + len(hits)))) for i, tf in hits)
                    for term, hits in posts.items()}
        self.assertGreater(len(index.docs), 4)
        self.assertEqual(dict(index.post), expected)
        self.assertEqual(list(index.post), list(expected))
        for query in ('écho skellphase', 'skellphas', 'phase', 'empty'):
            self.assertEqual(index.search(query), legacy_search(index, query))

    def test_typo_cache_is_bounded_and_not_shared_between_indexes(self):
        first = Index('# SkellForge\nCurrent tool')
        second = Index('# SkellForte\nNew tool')
        self.assertNotEqual(first.search('skellforg'), second.search('skellforg'))
        for i in range(200):
            first.search('skellprefix'+str(i))
        self.assertLessEqual(first._nearest.cache_info().currsize, 128)

    def test_missing_character_preserves_difflib_ties_and_fallback(self):
        words = ('skalpha0', 'skalphaa', 'skalphza', 'skallpha', 'skalphabeta',
                 'skαβκγδ', 'skαβγδλ', 'sk-archive', 'skell42')
        index = Index('\n'.join('# ' + word for word in words))
        for word in words:
            for i in range(2, len(word)):
                for query in (word[:i] + word[i+1:], word[:i] + 'x' + word[i:],
                              word[:i] + 'x' + word[i+1:]):
                    with self.subTest(query=query):
                        self.assertEqual(index.search(query), legacy_search(index, query))

    def test_single_guide_queries_preserve_ties_and_return_fresh_lists(self):
        text = '\n'.join(f'# SkellForge chapter{i}\nchorus note{i}' for i in range(150))
        index = Index(text)
        for query in ('skellforge', 'skellforg', 'ChOrUs chorus', 'unmatched'):
            with self.subTest(query=query):
                first = index.search(query)
                self.assertEqual(first, legacy_search(index, query))
                first.clear()
                self.assertEqual(index.search(query), legacy_search(index, query))
        for i in range(150):
            index.search(f'chapter{i}')
        self.assertLessEqual(index._single.cache_info().currsize, 128)

    def test_multi_term_rank_cache_preserves_order_multiplicity_and_fresh_lists(self):
        source = '\n'.join(f'# SkellForge chapter{i}\nchorus note{i}' for i in range(150))
        index = Index(source)
        queries = ('skellforg skellforge chorus', 'chorus skellforge', 'chorus skellforge no_match',
                   'chapter4 chapter3 chorus', 'chapter3 chapter4 chorus',
                   ' '.join(f'chapter{i}' for i in range(10)))
        for query in queries:
            expected = legacy_search(index, query)
            result = index.search(query)
            self.assertEqual(result, expected)
            result.clear()
            self.assertEqual(index.search(query), expected)
        self.assertEqual(index._ranked.cache_info().currsize, 4)
        for i in range(150):
            index.search(f'chorus chapter{i}')
        self.assertEqual(index._ranked.cache_info().currsize, 128)

    def test_search_uses_last_complete_index_during_reload(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event
        from unittest.mock import patch
        from core import Session
        rebuilding, finish = Event(), Event()
        old = Index('# Archive\nneedle old')
        new = Index('# Current\nneedle new')
        session = Session()
        with patch('core.load', return_value=old):
            self.assertEqual(session.guides('needle')['hits'], old.docs)

        def load_new():
            rebuilding.set()
            if not finish.wait(3):
                raise TimeoutError('test never released the rebuild')
            return new

        with patch('core.load', side_effect=load_new), ThreadPoolExecutor(2) as pool:
            reload = pool.submit(session.reload_guides)
            self.assertTrue(rebuilding.wait(2))
            try:
                search = pool.submit(session.guides, 'needle')
                self.assertEqual(search.result(timeout=.5)['hits'], old.docs)
            finally:
                finish.set()
            self.assertEqual(reload.result(timeout=2), {'text': '1 sections indexed.'})
        self.assertEqual(session.guides('needle')['hits'], new.docs)
        with patch('core.load', side_effect=ValueError('malformed source')):
            with self.assertRaises(ValueError):
                session.reload_guides()
        self.assertEqual(session.guides('needle')['hits'], new.docs)
