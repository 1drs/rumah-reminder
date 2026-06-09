# ===== Build Stage =====
FROM rust:1.95-slim AS builder

RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy semua source sekaligus
COPY Cargo.toml ./
COPY Cargo.loc[k] ./
COPY src ./src
COPY migrations ./migrations
COPY static ./static

RUN SQLX_OFFLINE=true cargo build --release

# ===== Runtime Stage =====
FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y \
    ca-certificates \
    libssl3 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY --from=builder /app/target/release/rumah-reminder .
COPY --from=builder /app/migrations ./migrations
COPY --from=builder /app/static ./static

EXPOSE 3000

CMD ["./rumah-reminder"]
