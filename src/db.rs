use chrono::{Datelike, NaiveDate};
use std::str::FromStr;
use crate::models::IntervalUnit;

impl FromStr for IntervalUnit {
    type Err = ();
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "days" => Ok(IntervalUnit::Days),
            "weeks" => Ok(IntervalUnit::Weeks),
            "months" => Ok(IntervalUnit::Months),
            "years" => Ok(IntervalUnit::Years),
            _ => Err(()),
        }
    }
}

pub fn calculate_next_due(
    last_done: NaiveDate,
    interval_value: &i32,
    interval_unit: &IntervalUnit,
) -> NaiveDate {
    let iv = *interval_value;
    match interval_unit {
        IntervalUnit::Days => last_done + chrono::Duration::days(iv as i64),
        IntervalUnit::Weeks => last_done + chrono::Duration::weeks(iv as i64),
        IntervalUnit::Months => {
            let total_months = (last_done.year() as u32 * 12 + last_done.month() - 1) + iv as u32;
            let new_year = (total_months / 12) as i32;
            let new_month = (total_months % 12) + 1;
            let max_day = days_in_month(new_year, new_month);
            let new_day = last_done.day().min(max_day);
            NaiveDate::from_ymd_opt(new_year, new_month, new_day).unwrap_or(last_done)
        }
        IntervalUnit::Years => {
            NaiveDate::from_ymd_opt(
                last_done.year() + iv,
                last_done.month(),
                last_done.day(),
            ).unwrap_or(last_done)
        }
    }
}

fn days_in_month(year: i32, month: u32) -> u32 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => if year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) { 29 } else { 28 },
        _ => 30,
    }
}
