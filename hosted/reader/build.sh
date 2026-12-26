#!/bin/sh
# Rebuilds pkg/ from src/. Needs Rust with the wasm32-unknown-unknown target, and wasm-bindgen-cli
# at the version in Cargo.toml.
set -e
cd "$(dirname "$0")"
cargo build --release --locked --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir pkg target/wasm32-unknown-unknown/release/zec_reader.wasm
rm -f pkg/*_bg.wasm.d.ts
