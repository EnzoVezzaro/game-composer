"""Standalone network probes run explicitly, never during pytest collection."""
collect_ignore_glob = ["url-source/test_url_source.py", "url-swarm/test_*.py"]
