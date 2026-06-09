use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::Type, PartialEq)]
#[sqlx(type_name = "item_type", rename_all = "snake_case")]
#[serde(rename_all = "snake_case")]
pub enum ItemType {
    Periodic,
    Expiry,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::Type, PartialEq)]
#[sqlx(type_name = "item_status", rename_all = "snake_case")]
#[serde(rename_all = "snake_case")]
pub enum ItemStatus {
    Active,
    Done,
    Empty,
    Discarded,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::Type, PartialEq)]
#[sqlx(type_name = "priority_level", rename_all = "snake_case")]
#[serde(rename_all = "snake_case")]
pub enum PriorityLevel {
    High,
    Medium,
    Low,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::Type, PartialEq)]
#[sqlx(type_name = "interval_unit", rename_all = "snake_case")]
#[serde(rename_all = "snake_case")]
pub enum IntervalUnit {
    Days,
    Weeks,
    Months,
    Years,
}

// Raw struct untuk menerima data dari PostgreSQL (semua enum sebagai String)
#[derive(Debug, sqlx::FromRow)]
pub struct ItemRow {
    pub id: Uuid,
    pub name: String,
    pub category: String,
    pub item_type: String,
    pub priority: Option<String>,
    pub description: Option<String>,
    pub storage_location: Option<String>,
    pub status: String,
    pub image_url: Option<String>,
    pub link_url: Option<String>,
    pub start_date: Option<NaiveDate>,
    pub interval_value: Option<i32>,
    pub interval_unit: Option<String>,
    pub reminder_days_before: Option<i32>,
    pub last_done_date: Option<NaiveDate>,
    pub next_due_date: Option<NaiveDate>,
    pub purchase_date: Option<NaiveDate>,
    pub expiry_date: Option<NaiveDate>,
    pub alert_days_before: Option<i32>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

// Struct yang dikirim ke frontend (enum tetap sebagai string via serde)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Item {
    pub id: Uuid,
    pub name: String,
    pub category: String,
    pub item_type: String,
    pub priority: Option<String>,
    pub description: Option<String>,
    pub storage_location: Option<String>,
    pub status: String,
    pub image_url: Option<String>,
    pub link_url: Option<String>,
    pub start_date: Option<NaiveDate>,
    pub interval_value: Option<i32>,
    pub interval_unit: Option<String>,
    pub reminder_days_before: Option<i32>,
    pub last_done_date: Option<NaiveDate>,
    pub next_due_date: Option<NaiveDate>,
    pub purchase_date: Option<NaiveDate>,
    pub expiry_date: Option<NaiveDate>,
    pub alert_days_before: Option<i32>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl From<ItemRow> for Item {
    fn from(r: ItemRow) -> Self {
        Item {
            id: r.id,
            name: r.name,
            category: r.category,
            item_type: r.item_type,
            priority: r.priority,
            description: r.description,
            storage_location: r.storage_location,
            status: r.status,
            image_url: r.image_url,
            link_url: r.link_url,
            start_date: r.start_date,
            interval_value: r.interval_value,
            interval_unit: r.interval_unit,
            reminder_days_before: r.reminder_days_before,
            last_done_date: r.last_done_date,
            next_due_date: r.next_due_date,
            purchase_date: r.purchase_date,
            expiry_date: r.expiry_date,
            alert_days_before: r.alert_days_before,
            created_at: r.created_at,
            updated_at: r.updated_at,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct CreateItemRequest {
    pub name: String,
    pub category: String,
    pub item_type: String,
    pub priority: Option<String>,
    pub description: Option<String>,
    pub storage_location: Option<String>,
    pub image_url: Option<String>,
    pub link_url: Option<String>,
    pub start_date: Option<NaiveDate>,
    pub interval_value: Option<i32>,
    pub interval_unit: Option<String>,
    pub reminder_days_before: Option<i32>,
    pub last_done_date: Option<NaiveDate>,
    pub purchase_date: Option<NaiveDate>,
    pub expiry_date: Option<NaiveDate>,
    pub alert_days_before: Option<i32>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateItemRequest {
    pub name: Option<String>,
    pub category: Option<String>,
    pub priority: Option<String>,
    pub description: Option<String>,
    pub storage_location: Option<String>,
    pub status: Option<String>,
    pub image_url: Option<String>,
    pub link_url: Option<String>,
    pub start_date: Option<NaiveDate>,
    pub interval_value: Option<i32>,
    pub interval_unit: Option<String>,
    pub reminder_days_before: Option<i32>,
    pub last_done_date: Option<NaiveDate>,
    pub purchase_date: Option<NaiveDate>,
    pub expiry_date: Option<NaiveDate>,
    pub alert_days_before: Option<i32>,
}

#[derive(Debug, Serialize)]
pub struct NotificationItem {
    pub id: Uuid,
    pub name: String,
    pub category: String,
    pub item_type: String,
    pub priority: Option<String>,
    pub storage_location: Option<String>,
    pub due_date: NaiveDate,
    pub days_remaining: i64,
    pub alert_type: String,
}

#[derive(Debug, Serialize)]
pub struct DashboardStats {
    pub total_items: i64,
    pub active_items: i64,
    pub overdue_count: i64,
    pub due_today_count: i64,
    pub due_soon_count: i64,
    pub expired_count: i64,
}
