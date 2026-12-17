# Adyton sync server

A tiny zero-knowledge server: it stores one encrypted vault bundle per sync token and never sees a key or a password.

## Build and run

```sh
cargo build --release
./target/release/adyton-server
```

One file, no runtime to install (SQLite is built in). Settings come from two environment variables:

| Variable | Default | |
|---|---|---|
| `ADYTON_ADDRESS` | `127.0.0.1:8787` | Use `0.0.0.0:8787` to listen on the network |
| `ADYTON_DATABASE` | `adyton-server.db` | Path of the SQLite file |

## Reaching it from other devices

The server speaks plain HTTP. Put HTTPS in front of it, for example with [Caddy](https://caddyserver.com) (`reverse_proxy 127.0.0.1:8787`), or reach it only through a VPN such as WireGuard or Tailscale. Never expose it on the internet without HTTPS: the sync token travels with every request. On your own home network the app also accepts plain `http://` to the private address (for example `http://192.168.1.20:8787`, with `ADYTON_ADDRESS=0.0.0.0:8787`).

## Raspberry Pi or another CPU

Build for the target, for example a 64-bit Raspberry Pi OS: `cargo zigbuild --release --target aarch64-unknown-linux-musl` (or build on the Pi itself), then copy the binary over.

## API

| Request | Answer |
|---|---|
| `GET /vault` | `200` + the bundle; `404` if nothing was uploaded yet |
| `PUT /vault/{version}` (body = bundle) | `204` stored; `409` if the server already has this or a newer version; `413` over 10 MB |

Every request needs `Authorization: Bearer <token>` (at least 32 characters), else `401`. The first upload with a new token creates its vault.
