"""Mock-based cache integrity checks for the runtime asset download path.

No network, Kiri command, or container operation is performed here: urlopen is
always patched with an in-memory response.
"""

import hashlib
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from gamecomposer.runtime import RuntimeError_, _cache_hit, _sha256, _source_path

URL = "https://example.invalid/assets/rom.bin"
FILENAME = "rom.bin"


def _digest(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


class _Response:
    def __init__(self, chunks, *, fail_after=None):
        self._chunks = list(chunks)
        self._index = 0
        self._fail_after = fail_after

    def __enter__(self):
        return self

    def __exit__(self, *exc_info):
        return False

    def read(self, size=-1):
        if self._fail_after is not None and self._index >= self._fail_after:
            raise OSError("connection reset mid-download")
        if self._index >= len(self._chunks):
            return b""
        chunk = self._chunks[self._index]
        self._index += 1
        return chunk


class CacheIntegrityTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.cache = self.root / ".gamecomposer" / "cache"
        self.cache.mkdir(parents=True)

    def _source(self, payload, **extra):
        return {"url": URL, "sha256": _digest(payload), **extra}

    def _destination(self, digest):
        return self.cache / digest / FILENAME

    def _downloads(self):
        return list(self.cache.rglob(".download-*"))

    def test_valid_cached_entry_is_reused_without_network(self):
        payload = b"complete-asset"
        digest = _digest(payload)
        destination = self._destination(digest)
        destination.parent.mkdir(parents=True)
        destination.write_bytes(payload)

        with patch("gamecomposer.runtime.urllib.request.urlopen", side_effect=AssertionError("network used")):
            result = _source_path(self.root, self._source(payload), self.cache)

        self.assertEqual(result, destination)
        self.assertEqual(destination.read_bytes(), payload)
        self.assertTrue(_cache_hit(destination, digest))

    def test_corrupt_cached_entry_is_redownloaded_then_reused(self):
        payload = b"complete-asset"
        digest = _digest(payload)
        destination = self._destination(digest)
        destination.parent.mkdir(parents=True)
        destination.write_bytes(b"partial-or-tampered")
        self.assertFalse(_cache_hit(destination, digest))

        response = _Response([payload[:4], payload[4:]])
        with patch("gamecomposer.runtime.urllib.request.urlopen", return_value=response) as urlopen:
            result = _source_path(self.root, self._source(payload), self.cache)
        self.assertEqual(urlopen.call_count, 1)
        self.assertEqual(result, destination)
        self.assertEqual(destination.read_bytes(), payload)

        with patch("gamecomposer.runtime.urllib.request.urlopen", side_effect=AssertionError("network used")):
            self.assertEqual(_source_path(self.root, self._source(payload), self.cache), destination)

    def test_partial_download_leaves_no_valid_cache_entry(self):
        payload = b"complete-asset"
        digest = _digest(payload)
        destination = self._destination(digest)

        response = _Response([payload[:4], payload[4:]], fail_after=1)
        with patch("gamecomposer.runtime.urllib.request.urlopen", return_value=response):
            with self.assertRaises(RuntimeError_):
                _source_path(self.root, self._source(payload), self.cache)

        self.assertFalse(destination.exists())
        self.assertEqual(self._downloads(), [])
        self.assertFalse(_cache_hit(destination, digest))

    def test_digest_mismatch_never_publishes_entry(self):
        payload = b"complete-asset"
        digest = _digest(payload)
        destination = self._destination(digest)

        response = _Response([b"wrong-content"])
        with patch("gamecomposer.runtime.urllib.request.urlopen", return_value=response):
            with self.assertRaisesRegex(RuntimeError_, "SHA-256 mismatch"):
                _source_path(self.root, self._source(payload), self.cache)

        self.assertFalse(destination.exists())
        self.assertEqual(self._downloads(), [])

    def test_truncated_on_disk_write_is_not_published(self):
        payload = b"complete-asset"
        digest = _digest(payload)
        destination = self._destination(digest)
        real_replace = os.replace

        def fake_sha256(path):
            return "0" * 64

        with patch("gamecomposer.runtime.urllib.request.urlopen", return_value=_Response([payload])), \
             patch("gamecomposer.runtime._sha256", side_effect=fake_sha256), \
             patch("gamecomposer.runtime.os.replace", wraps=real_replace) as replace:
            with self.assertRaisesRegex(RuntimeError_, "downloaded file"):
                _source_path(self.root, self._source(payload), self.cache)

        replace.assert_not_called()
        self.assertFalse(destination.exists())
        self.assertEqual(self._downloads(), [])

    def test_successful_download_is_published_by_atomic_rename(self):
        payload = b"complete-asset"
        digest = _digest(payload)
        destination = self._destination(digest)
        real_replace = os.replace
        seen = []

        def spy_replace(source, target):
            source_path, target_path = Path(source), Path(target)
            self.assertTrue(source_path.name.startswith(".download-"))
            self.assertEqual(source_path.parent, target_path.parent)
            self.assertFalse(target_path.exists(), "target must appear only via atomic rename")
            seen.append((source_path, target_path))
            return real_replace(source, target)

        with patch("gamecomposer.runtime.urllib.request.urlopen", return_value=_Response([payload])), \
             patch("gamecomposer.runtime.os.replace", side_effect=spy_replace):
            result = _source_path(self.root, self._source(payload), self.cache)

        self.assertEqual(len(seen), 1)
        self.assertEqual(seen[0][1], destination)
        self.assertEqual(result, destination)
        self.assertEqual(destination.read_bytes(), payload)
        self.assertEqual(destination.stat().st_mode & 0o777, 0o755)  # .bin is executable
        self.assertEqual(self._downloads(), [])

    def test_maxbytes_overflow_leaves_no_valid_cache_entry(self):
        payload = b"complete-asset"
        digest = _digest(payload)
        destination = self._destination(digest)

        response = _Response([payload])
        source = self._source(payload, maxBytes=4)
        with patch("gamecomposer.runtime.urllib.request.urlopen", return_value=response):
            with self.assertRaisesRegex(RuntimeError_, "maxBytes"):
                _source_path(self.root, source, self.cache)

        self.assertFalse(destination.exists())
        self.assertEqual(self._downloads(), [])

    def test_sha256_reads_full_file(self):
        payload = b"a" * (1024 * 1024 + 7)
        path = self.root / "payload.bin"
        path.write_bytes(payload)
        self.assertEqual(_sha256(path), _digest(payload))
        self.assertTrue(_cache_hit(path, _digest(payload)))
        self.assertFalse(_cache_hit(path, "0" * 64))


if __name__ == "__main__":
    unittest.main()
