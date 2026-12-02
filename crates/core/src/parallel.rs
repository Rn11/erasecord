//! Spreading work that is independent per item over all cores.

/// Splits `items` into one consecutive part per core, calls `work` with each
/// part on its own thread and returns the results in the order of the parts.
pub(crate) fn map_chunks<T: Sync, R: Send>(items: &[T], work: impl Fn(&[T]) -> R + Sync) -> Vec<R> {
    let workers = std::thread::available_parallelism().map_or(1, |n| n.get());
    let chunk = items.len().div_ceil(workers).max(1);
    std::thread::scope(|scope| {
        let handles: Vec<_> = items
            .chunks(chunk)
            .map(|part| {
                let work = &work;
                scope.spawn(move || work(part))
            })
            .collect();
        handles
            .into_iter()
            .map(|handle| handle.join().expect("worker thread"))
            .collect()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parts_cover_everything_in_order() {
        let items: Vec<u32> = (0..1000).collect();
        let parts = map_chunks(&items, |part| part.to_vec());
        assert_eq!(parts.concat(), items);
        assert!(map_chunks(&[] as &[u32], |part| part.len()).is_empty());
    }
}
