# syntax=docker/dockerfile:1
FROM rust:1.100.1-slim-bookworm AS rust
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && rustup target add wasm32-unknown-unknown
# Stessa versione di wasm-bindgen in Cargo.lock.
ARG WASM_BINDGEN=0.2.131
RUN set -eu; name="wasm-bindgen-$WASM_BINDGEN-$(uname -m)-unknown-linux-musl"; \
    [ "$(uname -m)" = aarch64 ] && name="wasm-bindgen-$WASM_BINDGEN-aarch64-unknown-linux-gnu"; \
    url="https://github.com/wasm-bindgen/wasm-bindgen/releases/download/$WASM_BINDGEN/$name.tar.gz"; \
    curl -fsSL "$url" -o /tmp/wb.tgz; \
    curl -fsSL "$url.sha256sum" | cut -c1-64 | sed 's|$|  /tmp/wb.tgz|' | sha256sum -c -; \
    tar -xzf /tmp/wb.tgz -C /usr/local/bin --strip-components=1 "$name/wasm-bindgen"; \
    rm /tmp/wb.tgz
COPY Cargo.toml Cargo.lock ./
COPY crates crates
RUN cargo build --release --locked -p whist-server
# Stessi passi di scripts/build-wasm.mjs, senza Node.
RUN CARGO_PROFILE_RELEASE_STRIP=none cargo build --release --locked -p whist-wasm --target wasm32-unknown-unknown \
 && wasm-bindgen target/wasm32-unknown-unknown/release/whist_wasm.wasm \
      --target web --remove-name-section --out-dir /wasm

FROM node:24-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY src src
COPY --from=rust /wasm src/wasm
# Non "npm run build": il WASM è già pronto e qui non c'è Rust.
RUN npx tsc --noEmit && npx vite build

FROM debian:bookworm-slim
RUN useradd --system --no-create-home whist
WORKDIR /app
COPY --from=rust /app/target/release/whist-server /usr/local/bin/whist-server
COPY --from=web /app/dist dist
USER whist
ENV PORT=8080 STATIC_DIR=/app/dist
EXPOSE 8080
CMD ["whist-server"]
