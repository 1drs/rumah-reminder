-- Buat custom enum types
CREATE TYPE item_type AS ENUM ('periodic', 'expiry');
CREATE TYPE item_status AS ENUM ('active', 'done', 'empty', 'discarded');
CREATE TYPE priority_level AS ENUM ('high', 'medium', 'low');
CREATE TYPE interval_unit AS ENUM ('days', 'weeks', 'months', 'years');

-- Tabel utama items
CREATE TABLE IF NOT EXISTS items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    item_type item_type NOT NULL,
    priority priority_level,
    description TEXT,
    storage_location VARCHAR(255),
    status item_status NOT NULL DEFAULT 'active',
    image_url TEXT,
    link_url TEXT,

    -- Untuk Periodic
    start_date DATE,
    interval_value INTEGER CHECK (interval_value > 0),
    interval_unit interval_unit,
    reminder_days_before INTEGER DEFAULT 3 CHECK (reminder_days_before >= 0),
    last_done_date DATE,
    next_due_date DATE,

    -- Untuk Expiry
    purchase_date DATE,
    expiry_date DATE,
    alert_days_before INTEGER DEFAULT 7 CHECK (alert_days_before >= 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index untuk query yang sering digunakan
CREATE INDEX idx_items_status ON items(status);
CREATE INDEX idx_items_item_type ON items(item_type);
CREATE INDEX idx_items_next_due_date ON items(next_due_date) WHERE status = 'active';
CREATE INDEX idx_items_expiry_date ON items(expiry_date) WHERE status = 'active';
CREATE INDEX idx_items_category ON items(category);

-- Trigger untuk auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_items_updated_at
    BEFORE UPDATE ON items
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Sample data dihapus. Tambahkan item melalui UI.
