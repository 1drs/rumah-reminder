use axum::{
    extract::{Path, State},
    Json,
};
use chrono::Local;
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    db::calculate_next_due,
    error::{AppError, AppResult},
    models::{CreateItemRequest, Item, ItemRow, UpdateItemRequest},
};

const SELECT_COLS: &str = concat!(
    "id, name, category,",
    " item_type::TEXT AS item_type,",
    " priority::TEXT AS priority,",
    " description, storage_location,",
    " status::TEXT AS status,",
    " image_url, link_url,",
    " start_date, interval_value,",
    " interval_unit::TEXT AS interval_unit,",
    " reminder_days_before, last_done_date, next_due_date,",
    " purchase_date, expiry_date, alert_days_before,",
    " created_at, updated_at"
);

pub async fn list_items(
    State(pool): State<PgPool>,
) -> AppResult<Json<Vec<Item>>> {
    let sql = format!(
        "SELECT {} FROM items WHERE status::TEXT != 'discarded' \
         ORDER BY CASE WHEN next_due_date IS NOT NULL THEN next_due_date \
                       WHEN expiry_date IS NOT NULL THEN expiry_date \
                       ELSE NULL END ASC NULLS LAST, created_at DESC",
        SELECT_COLS
    );
    let rows = sqlx::query_as::<_, ItemRow>(&sql)
        .fetch_all(&pool)
        .await?;
    Ok(Json(rows.into_iter().map(Item::from).collect()))
}

pub async fn get_item(
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Item>> {
    let sql = format!("SELECT {} FROM items WHERE id = $1", SELECT_COLS);
    let row = sqlx::query_as::<_, ItemRow>(&sql)
        .bind(id)
        .fetch_optional(&pool)
        .await?
        .ok_or(AppError::NotFound)?;
    Ok(Json(Item::from(row)))
}

pub async fn create_item(
    State(pool): State<PgPool>,
    Json(req): Json<CreateItemRequest>,
) -> AppResult<Json<Item>> {
    if req.name.trim().is_empty() {
        return Err(AppError::Validation("Nama item tidak boleh kosong".into()));
    }

    let interval_unit = req.interval_unit.as_deref()
        .and_then(|u| u.parse::<crate::models::IntervalUnit>().ok());

    let next_due_date = if let (Some(ld), Some(iv), Some(ref iu)) =
        (req.last_done_date, req.interval_value, &interval_unit)
    {
        Some(calculate_next_due(ld, &iv, iu))
    } else if let (Some(sd), Some(iv), Some(ref iu)) =
        (req.start_date, req.interval_value, &interval_unit)
    {
        Some(calculate_next_due(sd, &iv, iu))
    } else {
        None
    };

    let id = Uuid::new_v4();
    let now = Local::now().with_timezone(&chrono::Utc);

    let sql = format!(
        "INSERT INTO items ( \
            id, name, category, item_type, priority, description, storage_location, \
            status, image_url, link_url, \
            start_date, interval_value, interval_unit, reminder_days_before, \
            last_done_date, next_due_date, \
            purchase_date, expiry_date, alert_days_before, \
            created_at, updated_at \
        ) VALUES ( \
            $1, $2, $3, $4::item_type, $5::priority_level, $6, $7, \
            'active', $8, $9, \
            $10, $11, $12::interval_unit, $13, \
            $14, $15, \
            $16, $17, $18, \
            $19, $19 \
        ) RETURNING {}",
        SELECT_COLS
    );

    let row = sqlx::query_as::<_, ItemRow>(&sql)
        .bind(id)
        .bind(req.name.trim())
        .bind(&req.category)
        .bind(&req.item_type)
        .bind(&req.priority)
        .bind(&req.description)
        .bind(&req.storage_location)
        .bind(&req.image_url)
        .bind(&req.link_url)
        .bind(req.start_date)
        .bind(req.interval_value)
        .bind(&req.interval_unit)
        .bind(req.reminder_days_before)
        .bind(req.last_done_date)
        .bind(next_due_date)
        .bind(req.purchase_date)
        .bind(req.expiry_date)
        .bind(req.alert_days_before)
        .bind(now)
        .fetch_one(&pool)
        .await?;

    Ok(Json(Item::from(row)))
}

pub async fn update_item(
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateItemRequest>,
) -> AppResult<Json<Item>> {
    let sel = format!("SELECT {} FROM items WHERE id = $1", SELECT_COLS);
    let existing = sqlx::query_as::<_, ItemRow>(&sel)
        .bind(id)
        .fetch_optional(&pool)
        .await?
        .ok_or(AppError::NotFound)?;

    let new_last_done = req.last_done_date.or(existing.last_done_date);
    let new_iv = req.interval_value.or(existing.interval_value);
    let new_iu_str = req.interval_unit.clone().or(existing.interval_unit.clone());
    let new_iu = new_iu_str.as_deref()
        .and_then(|u| u.parse::<crate::models::IntervalUnit>().ok());

    let next_due_date = if let (Some(ld), Some(iv), Some(ref iu)) = (new_last_done, new_iv, &new_iu) {
        Some(calculate_next_due(ld, &iv, iu))
    } else {
        existing.next_due_date
    };

    let sql = format!(
        "UPDATE items SET \
            name = COALESCE($2, name), \
            category = COALESCE($3, category), \
            priority = COALESCE($4::priority_level, priority), \
            description = COALESCE($5, description), \
            storage_location = COALESCE($6, storage_location), \
            status = COALESCE($7::item_status, status), \
            image_url = COALESCE($8, image_url), \
            link_url = COALESCE($9, link_url), \
            start_date = COALESCE($10, start_date), \
            interval_value = COALESCE($11, interval_value), \
            interval_unit = COALESCE($12::interval_unit, interval_unit), \
            reminder_days_before = COALESCE($13, reminder_days_before), \
            last_done_date = COALESCE($14, last_done_date), \
            next_due_date = COALESCE($15, next_due_date), \
            purchase_date = COALESCE($16, purchase_date), \
            expiry_date = COALESCE($17, expiry_date), \
            alert_days_before = COALESCE($18, alert_days_before), \
            updated_at = NOW() \
        WHERE id = $1 \
        RETURNING {}",
        SELECT_COLS
    );

    let row = sqlx::query_as::<_, ItemRow>(&sql)
        .bind(id)
        .bind(req.name.as_deref())
        .bind(req.category.as_deref())
        .bind(req.priority.as_deref())
        .bind(req.description.as_deref())
        .bind(req.storage_location.as_deref())
        .bind(req.status.as_deref())
        .bind(req.image_url.as_deref())
        .bind(req.link_url.as_deref())
        .bind(req.start_date)
        .bind(req.interval_value)
        .bind(req.interval_unit.as_deref())
        .bind(req.reminder_days_before)
        .bind(req.last_done_date)
        .bind(next_due_date)
        .bind(req.purchase_date)
        .bind(req.expiry_date)
        .bind(req.alert_days_before)
        .fetch_one(&pool)
        .await?;

    Ok(Json(Item::from(row)))
}

pub async fn delete_item(
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> AppResult<Json<serde_json::Value>> {
    let result = sqlx::query(
        "UPDATE items SET status = 'discarded', updated_at = NOW() WHERE id = $1"
    )
    .bind(id)
    .execute(&pool)
    .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    Ok(Json(serde_json::json!({ "message": "Item berhasil dihapus" })))
}

pub async fn mark_complete(
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Item>> {
    let sel = format!("SELECT {} FROM items WHERE id = $1", SELECT_COLS);
    let existing = sqlx::query_as::<_, ItemRow>(&sel)
        .bind(id)
        .fetch_optional(&pool)
        .await?
        .ok_or(AppError::NotFound)?;

    let today = Local::now().date_naive();
    let iu = existing.interval_unit.as_deref()
        .and_then(|u| u.parse::<crate::models::IntervalUnit>().ok());

    let next_due = if let (Some(iv), Some(ref iu)) = (existing.interval_value, &iu) {
        Some(calculate_next_due(today, &iv, iu))
    } else {
        None
    };

    let sql = format!(
        "UPDATE items SET \
            last_done_date = $2, \
            next_due_date = $3, \
            status = 'active', \
            updated_at = NOW() \
        WHERE id = $1 \
        RETURNING {}",
        SELECT_COLS
    );

    let row = sqlx::query_as::<_, ItemRow>(&sql)
        .bind(id)
        .bind(today)
        .bind(next_due)
        .fetch_one(&pool)
        .await?;

    Ok(Json(Item::from(row)))
}
