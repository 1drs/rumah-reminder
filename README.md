# RumahKeep — Home Reminder Web Application

A self-hosted home management reminder system built with **Rust** (Axum) and **PostgreSQL**. Tracks periodic maintenance schedules and product expiry dates for household items.

## Features

- **Periodic Reminders** — Track recurring tasks like vehicle oil changes, AC servicing, filter replacements with configurable intervals (days/weeks/months/years)
- **Expiry Tracking** — Monitor expiry dates for medicines, food, and other perishables with configurable alert windows
- **Dashboard** — At-a-glance view of urgent items, statistics, and upcoming schedules
- **Notification System** — Categorized alerts: overdue, due today, expiring soon
- **Category & Priority** — Organize items by category with High/Medium/Low priority levels
- **Storage Location** — Record where items are stored for quick retrieval
- **Item Details** — Photos, notes, links to manuals or invoices

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Backend | Rust 1.79+, Axum 0.7 |
| Database | PostgreSQL 16 |
| ORM/Query | SQLx 0.7 (compile-time checked queries) |
| Async Runtime | Tokio |
| Frontend | Vanilla HTML/CSS/JS (embedded in binary) |
| Fonts | Instrument Serif, Outfit, DM Mono |

## Project Structure

```
rumah-reminder/
├── src/
│   ├── main.rs              # App entry point, router setup
│   ├── models.rs            # Data structures, enums
│   ├── db.rs                # Database helpers (date calculations)
│   ├── error.rs             # Error types and HTTP responses
│   └── routes/
│       ├── mod.rs
│       ├── items.rs         # CRUD endpoints for items
│       └── notifications.rs # Notification & stats endpoints
├── migrations/
│   └── 20240101000000_initial.sql
├── static/
│   ├── index.html
│   ├── css/style.css
│   └── js/app.js
├── Cargo.toml
├── docker-compose.yml
├── Dockerfile
└── .env.example
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/items` | List all active items |
| POST | `/api/items` | Create new item |
| GET | `/api/items/:id` | Get item by ID |
| PUT | `/api/items/:id` | Update item |
| DELETE | `/api/items/:id` | Soft-delete item |
| POST | `/api/items/:id/complete` | Mark periodic item as done (recalculates next due date) |
| GET | `/api/notifications` | Get items needing attention |
| GET | `/api/stats` | Dashboard statistics |

## Quick Start with Docker Compose

```bash
git clone <repo>
cd rumah-reminder

# Start PostgreSQL and app
docker compose up -d

# App available at http://localhost:3000
```

## Development Setup (without Docker)

### Prerequisites

- Rust 1.79+ (`rustup update stable`)
- PostgreSQL 16
- `sqlx-cli` for migrations

```bash
# Install sqlx-cli
cargo install sqlx-cli --no-default-features --features postgres

# Create database
createdb rumahkeep

# Copy and edit environment
cp .env.example .env
# Edit DATABASE_URL in .env

# Run migrations
sqlx migrate run

# Build and run
cargo run

# Or for development with auto-reload:
cargo install cargo-watch
cargo watch -x run
```

## Vagrant Development Setup

If using Vagrant (Debian Bookworm):

```bash
# In your Vagrantfile, add port forwarding:
config.vm.network "forwarded_port", guest: 3000, host: 3000
config.vm.network "forwarded_port", guest: 5432, host: 5432

# Inside VM:
sudo apt-get update
sudo apt-get install -y curl build-essential pkg-config libssl-dev postgresql

# Install Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Setup PostgreSQL
sudo -u postgres createuser -P rumahkeep   # set password: password123
sudo -u postgres createdb -O rumahkeep rumahkeep

# Clone and run
git clone <repo> && cd rumah-reminder
cp .env.example .env
cargo run
```

## Data Model

### Common Fields (all items)
- `name` — Item/activity name
- `category` — Free-text category (Kendaraan, Obat-obatan, Makanan, etc.)
- `priority` — `high | medium | low` (optional)
- `description` — Notes
- `storage_location` — Where the item is stored
- `status` — `active | done | empty | discarded`
- `image_url` — Photo URL
- `link_url` — Manual/invoice link

### Periodic Items (item_type = 'periodic')
- `start_date` — When the cycle began
- `interval_value` + `interval_unit` — How often (e.g., 2 months)
- `last_done_date` — Last completion date
- `next_due_date` — Auto-calculated from last_done + interval
- `reminder_days_before` — Alert window (default: 3 days)

### Expiry Items (item_type = 'expiry')
- `purchase_date` — When purchased
- `expiry_date` — Official expiry date
- `alert_days_before` — Alert window (default: 7 days)

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | — | PostgreSQL connection string (required) |
| `HOST` | `0.0.0.0` | Bind host |
| `PORT` | `3000` | Bind port |
| `RUST_LOG` | `rumah_reminder=debug` | Log level |

## License

MIT
