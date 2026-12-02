//! Local time for many messages at once.
//!
//! Asking the system's time zone is slow (on Windows it costs microseconds
//! per call), and statistics need the local time of every message. The
//! offset from UTC only changes when daylight saving time starts or ends, so
//! [`LocalClock`] asks once per day and reuses the answer.

use std::collections::HashMap;

use chrono::{
    DateTime, Datelike, Days, FixedOffset, NaiveDateTime, NaiveTime, Offset, TimeZone, Utc,
};

pub(crate) struct LocalClock<Tz> {
    tz: Tz,
    /// UTC day → its offset, or `None` for a day on which the offset changes.
    days: HashMap<i32, Option<FixedOffset>>,
}

impl<Tz: TimeZone> LocalClock<Tz> {
    pub(crate) fn new(tz: Tz) -> Self {
        LocalClock {
            tz,
            days: HashMap::new(),
        }
    }

    /// `time` on the wall clock of the time zone.
    pub(crate) fn local(&mut self, time: DateTime<Utc>) -> NaiveDateTime {
        let day = time.date_naive();
        let tz = &self.tz;
        let offset = *self.days.entry(day.num_days_from_ce()).or_insert_with(|| {
            // The same offset at both ends of the day means no change in
            // between. A day with a change is converted message by message.
            let start = day.and_time(NaiveTime::MIN);
            let end = start.checked_add_days(Days::new(1))?;
            let at_start = tz.offset_from_utc_datetime(&start).fix();
            let at_end = tz.offset_from_utc_datetime(&end).fix();
            (at_start == at_end).then_some(at_start)
        });
        match offset {
            Some(offset) => time.with_timezone(&offset).naive_local(),
            None => time.with_timezone(&self.tz).naive_local(),
        }
    }
}

impl Default for LocalClock<chrono::Local> {
    fn default() -> Self {
        LocalClock::new(chrono::Local)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{Duration, MappedLocalTime, NaiveDate};

    /// UTC+1 until 31 March 2024, 01:00 UTC, then UTC+2 (like Berlin).
    #[derive(Clone)]
    struct Switching;

    fn switch() -> NaiveDateTime {
        NaiveDate::from_ymd_opt(2024, 3, 31)
            .unwrap()
            .and_hms_opt(1, 0, 0)
            .unwrap()
    }

    impl TimeZone for Switching {
        type Offset = FixedOffset;

        fn from_offset(_: &FixedOffset) -> Self {
            Switching
        }

        fn offset_from_local_date(&self, _: &NaiveDate) -> MappedLocalTime<FixedOffset> {
            unimplemented!("not needed")
        }

        fn offset_from_local_datetime(&self, _: &NaiveDateTime) -> MappedLocalTime<FixedOffset> {
            unimplemented!("not needed")
        }

        fn offset_from_utc_date(&self, utc: &NaiveDate) -> FixedOffset {
            self.offset_from_utc_datetime(&utc.and_time(NaiveTime::MIN))
        }

        fn offset_from_utc_datetime(&self, utc: &NaiveDateTime) -> FixedOffset {
            let hours = if *utc < switch() { 1 } else { 2 };
            FixedOffset::east_opt(hours * 3600).unwrap()
        }
    }

    #[test]
    fn agrees_with_the_time_zone_across_a_change() {
        let mut clock = LocalClock::new(Switching);
        let first = Utc.from_utc_datetime(&(switch() - Duration::days(3)));
        // Every 7 minutes for six days, in both directions.
        let times: Vec<DateTime<Utc>> = (0..1300)
            .map(|i| first + Duration::minutes(7 * i))
            .collect();
        for time in times.iter().chain(times.iter().rev()) {
            assert_eq!(
                clock.local(*time),
                time.with_timezone(&Switching).naive_local(),
                "{time}"
            );
        }
        let before = Utc.from_utc_datetime(&(switch() - Duration::minutes(1)));
        let after = Utc.from_utc_datetime(&switch());
        assert_eq!(clock.local(before).to_string(), "2024-03-31 01:59:00");
        assert_eq!(clock.local(after).to_string(), "2024-03-31 03:00:00");
    }
}
