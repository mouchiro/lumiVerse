//! Turns the irregular position reports of system media sessions into a continuous position.

#[derive(Clone, Copy)]
pub struct Anchor {
    position: f64,
    updated: i64,
    playing: bool,
    /// Wall clock instant at which `base` was the true position.
    at: i64,
    base: f64,
}

/// `updated` is the player's own timestamp for `position`, or zero when it gives none.
pub fn estimate(previous: Option<Anchor>, position: f64, updated: i64, playing: bool, rate: f64, now: i64) -> (f64, Anchor) {
    let trusted = updated > 0 && updated <= now && now - updated < 24 * 3_600_000;
    let advance = |base: f64, at: i64| base + if playing { (now - at).max(0) as f64 / 1000.0 * rate } else { 0.0 };
    let fresh = |base: f64, at: i64| Anchor { position, updated, playing, at, base };
    let anchor = match previous {
        Some(a) if a.position == position && a.updated == updated => {
            if a.playing == playing {
                a
            } else if playing {
                // Resumed without a new report: the pause must not count as playback.
                fresh(a.base, now)
            } else {
                fresh(a.base + (now - a.at).max(0) as f64 / 1000.0 * rate, now)
            }
        }
        // A new report while paused is already exact.
        _ => fresh(position, if trusted && playing { updated } else { now }),
    };
    (advance(anchor.base, anchor.at), anchor)
}

#[cfg(test)]
mod tests {
    use super::*;

    const T: i64 = 1_000_000_000;

    #[test]
    fn keeps_advancing_when_the_player_never_refreshes() {
        let (p, a) = estimate(None, 10.0, 0, true, 1.0, T);
        assert_eq!(p, 10.0);
        let (p, _) = estimate(Some(a), 10.0, 0, true, 1.0, T + 4000);
        assert_eq!(p, 14.0);
    }

    #[test]
    fn does_not_count_a_pause_as_playback() {
        let (_, a) = estimate(None, 10.0, T, true, 1.0, T);
        let (p, a) = estimate(Some(a), 10.0, T, false, 1.0, T + 2000);
        assert_eq!(p, 12.0);
        let (p, a) = estimate(Some(a), 10.0, T, true, 1.0, T + 60_000);
        assert_eq!(p, 12.0);
        let (p, _) = estimate(Some(a), 10.0, T, true, 1.0, T + 61_000);
        assert_eq!(p, 13.0);
    }

    #[test]
    fn follows_a_seek() {
        let (_, a) = estimate(None, 10.0, T, true, 1.0, T);
        let (p, _) = estimate(Some(a), 90.0, T + 900, true, 1.0, T + 1000);
        assert!((p - 90.1).abs() < 1e-9);
    }
}
