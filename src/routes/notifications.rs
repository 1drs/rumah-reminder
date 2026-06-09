use axum::{extract::State, Json};
use chrono::Local;
use sqlx::PgPool;

use crate::{
    error::AppResult,
    models::{DashboardStats, NotificationItem},
};

pub async fn get_notifications(
    State(pool): State<PgPool>,
) -> AppResult<Json<Vec<NotificationItem>>> {
    let today = Local::now().date_naive();

    #[derive(sqlx::FromRow)]
    struct NotifRow {
        id: uuid::Uuid,
        name: String,
        category: String,
        item_type: String,
        priority: Option<String>,
        storage_location: Option<String>,
        due_date: Option<chrono::NaiveDate>,
    }

    let rows = sqlx::query_as::<_, NotifRow>(
        r#"SELECT
            id, name, category,
            item_type::TEXT AS item_type,
            priority::TEXT AS priority,
            storage_location,
            COALESCE(next_due_date, expiry_date) AS due_date
        FROM items
        WHERE status::TEXT = 'active'
        AND (
            (item_type = 'periodic' AND next_due_date IS NOT NULL AND
             next_due_date <= $1 + (COALESCE(reminder_days_before, 0) * INTERVAL '1 day'))
            OR
            (item_type = 'expiry' AND expiry_date IS NOT NULL AND
             expiry_date <= $1 + (COALESCE(alert_days_before, 7) * INTERVAL '1 day'))
        )
        ORDER BY COALESCE(next_due_date, expiry_date) ASC"#
    )
    .bind(today)
    .fetch_all(&pool)
    .await?;

    let notifications = rows.into_iter().filter_map(|row| {
        let due_date = row.due_date?;
        let days_remaining = (due_date - today).num_days();

        let alert_type = match (row.item_type.as_str(), days_remaining) {
            ("expiry", d) if d < 0 => "expired",
            ("expiry", 0) => "expires_today",
            ("expiry", _) => "expiring_soon",
            ("periodic", d) if d < 0 => "overdue",
            ("periodic", 0) => "due_today",
            ("periodic", _) => "due_soon",
            _ => "unknown",
        };

        Some(NotificationItem {
            id: row.id,
            name: row.name,
            category: row.category,
            item_type: row.item_type,
            priority: row.priority,
            storage_location: row.storage_location,
            due_date,
            days_remaining,
            alert_type: alert_type.to_string(),
        })
    }).collect();

    Ok(Json(notifications))
}

pub async fn get_stats(
    State(pool): State<PgPool>,
) -> AppResult<Json<DashboardStats>> {
    let today = Local::now().date_naive();

    #[derive(sqlx::FromRow)]
    struct StatsRow {
        total_items: Option<i64>,
        active_items: Option<i64>,
        overdue_count: Option<i64>,
        due_today_count: Option<i64>,
        due_soon_count: Option<i64>,
    }

    let row = sqlx::query_as::<_, StatsRow>(
        r#"SELECT
            COUNT(*) FILTER (WHERE status::TEXT != 'discarded') AS total_items,
            COUNT(*) FILTER (WHERE status::TEXT = 'active') AS active_items,
            COUNT(*) FILTER (WHERE status::TEXT = 'active' AND (
                (item_type = 'periodic' AND next_due_date < $1) OR
                (item_type = 'expiry' AND expiry_date < $1)
            )) AS overdue_count,
            COUNT(*) FILTER (WHERE status::TEXT = 'active' AND (
                (item_type = 'periodic' AND next_due_date = $1) OR
                (item_type = 'expiry' AND expiry_date = $1)
            )) AS due_today_count,
            COUNT(*) FILTER (WHERE status::TEXT = 'active' AND (
                (item_type = 'periodic' AND next_due_date > $1 AND next_due_date <= $1 + INTERVAL '7 days') OR
                (item_type = 'expiry' AND expiry_date > $1 AND expiry_date <= $1 + INTERVAL '7 days')
            )) AS due_soon_count
        FROM items"#
    )
    .bind(today)
    .fetch_one(&pool)
    .await?;

    Ok(Json(DashboardStats {
        total_items: row.total_items.unwrap_or(0),
        active_items: row.active_items.unwrap_or(0),
        overdue_count: row.overdue_count.unwrap_or(0),
        due_today_count: row.due_today_count.unwrap_or(0),
        due_soon_count: row.due_soon_count.unwrap_or(0),
        expired_count: 0,
    }))
}
