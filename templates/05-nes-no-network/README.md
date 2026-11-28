# 05 — NES local asset player

Uses the locally bundled homebrew ROM and publishes the browser player through
Kiri's bridge network. Kiri cannot publish a host port from `network: none`, so
this template cannot guarantee outbound network isolation.

Run with `gamecompose --file templates/05-nes-no-network/gamecomposer.yml up`.
Assets are downloaded and SHA-256 verified from the pinned sources; the Kiri sandbox is provisioned from the local image build context.
