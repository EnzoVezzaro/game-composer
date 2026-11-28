# URL-source verification

Read-only verification of the HTTPS `url` + `sha256` + `maxBytes` source form
declared by `examples/snes/gamecomposer.yml`. This suite does not launch Kiri
and does not write into `examples/snes`: downloads go to a temporary cache
outside the repository and the manifest is checksummed before and after.

## Run

From the repository root, with PyYAML and jsonschema installed:

```sh
URLSOURCE_PYTHON=/path/to/python tests/url-source/run-independent-report.sh
```

The script writes a verbatim command/response transcript to
`tests/url-source/evidence/independent-transcript.log`. The verifier itself can also be
called directly:

```sh
python tests/url-source/verify_url_source.py \
  --manifest examples/snes/gamecomposer.yml \
  --cache-dir /tmp/gc-url-cache \
  --json-out /tmp/gc-url-results.json
```

## Checks

- `config` parses and normalizes both URL sources without any download.
- Each declared URL downloads to a content-addressed cache path and its
  SHA-256 and byte length match the manifest (`maxBytes` honoured).
- A second read of each cached asset is served with network access blocked.
- Each URL source produces a read-only Kiri bind mount.
- Wrong digest, `maxBytes: 1`, non-HTTPS URLs, embedded credentials, and a
  missing `sha256` are rejected with exact error messages.
- The SNES manifest checksum is unchanged and no `examples/snes/.gamecomposer`
  directory is created.
