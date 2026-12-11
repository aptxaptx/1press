# 1press Rust service: small multi-stage image (CLAUDE.md section 22).
FROM rust:1-slim-bookworm AS build
WORKDIR /src
RUN apt-get update && apt-get install -y --no-install-recommends pkg-config ca-certificates && rm -rf /var/lib/apt/lists/*
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo 'fn main() {}' > src/main.rs && echo '' > src/lib.rs && cargo build --release && rm -rf src
COPY src ./src
RUN touch src/main.rs src/lib.rs && cargo build --release --bin onepress-mcp

FROM gcr.io/distroless/cc-debian12:nonroot
COPY --from=build /src/target/release/onepress-mcp /usr/local/bin/onepress-mcp
ENV HOST=0.0.0.0 PORT=8080 APP_ENV=production RUST_LOG=info,sqlx=warn
EXPOSE 8080
USER nonroot
ENTRYPOINT ["/usr/local/bin/onepress-mcp"]
