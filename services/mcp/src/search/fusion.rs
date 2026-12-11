//! Reciprocal rank fusion with a taste-score prior.

use std::collections::HashMap;

use uuid::Uuid;

/// RRF constant; 60 is the value from the original paper and works well for short lists.
pub const RRF_K: f64 = 60.0;
/// Weight of the taste prior: at most about a third of one first-place vote.
pub const TASTE_PRIOR: f64 = 0.005;

#[derive(Debug, Clone)]
pub struct RankedList {
    pub name: &'static str,
    pub weight: f64,
    pub ids: Vec<Uuid>,
}

/// Fuse ranked lists. `taste` maps id to a 0..=100 score. Ties break on id for determinism.
pub fn fuse(lists: &[RankedList], taste: &HashMap<Uuid, i32>) -> Vec<(Uuid, f64)> {
    let mut scores: HashMap<Uuid, f64> = HashMap::new();
    for list in lists {
        for (rank, id) in list.ids.iter().enumerate() {
            *scores.entry(*id).or_default() += list.weight / (RRF_K + rank as f64 + 1.0);
        }
    }
    let mut out: Vec<(Uuid, f64)> = scores
        .into_iter()
        .map(|(id, s)| {
            let prior = taste.get(&id).copied().unwrap_or(50).clamp(0, 100) as f64 / 100.0;
            (id, s + TASTE_PRIOR * prior)
        })
        .collect();
    out.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn id(n: u8) -> Uuid {
        Uuid::from_bytes([n; 16])
    }

    #[test]
    fn items_in_several_lists_win() {
        let lists = vec![
            RankedList {
                name: "a",
                weight: 1.0,
                ids: vec![id(1), id(2), id(3)],
            },
            RankedList {
                name: "b",
                weight: 1.0,
                ids: vec![id(3), id(2)],
            },
        ];
        let out = fuse(&lists, &HashMap::new());
        assert_eq!(out.len(), 3);
        let top: Vec<Uuid> = out[..2].iter().map(|x| x.0).collect();
        assert!(top.contains(&id(2)) && top.contains(&id(3)));
        // id(1) only appears once, so it ranks last.
        assert_eq!(out[2].0, id(1));
    }

    #[test]
    fn weights_change_order() {
        let lists = vec![
            RankedList {
                name: "a",
                weight: 1.0,
                ids: vec![id(1)],
            },
            RankedList {
                name: "b",
                weight: 2.0,
                ids: vec![id(2)],
            },
        ];
        let out = fuse(&lists, &HashMap::new());
        assert_eq!(out[0].0, id(2));
    }

    #[test]
    fn taste_prior_breaks_ties_only() {
        let lists = vec![
            RankedList {
                name: "a",
                weight: 1.0,
                ids: vec![id(1)],
            },
            RankedList {
                name: "b",
                weight: 1.0,
                ids: vec![id(2)],
            },
        ];
        let taste = HashMap::from([(id(1), 40), (id(2), 95)]);
        let out = fuse(&lists, &taste);
        assert_eq!(out[0].0, id(2));
        // The prior never beats a full rank step from a second list.
        let lists = vec![
            RankedList {
                name: "a",
                weight: 1.0,
                ids: vec![id(1), id(2)],
            },
            RankedList {
                name: "b",
                weight: 1.0,
                ids: vec![id(1)],
            },
        ];
        let taste = HashMap::from([(id(1), 0), (id(2), 100)]);
        assert_eq!(fuse(&lists, &taste)[0].0, id(1));
    }

    #[test]
    fn empty_lists_give_empty_result() {
        assert!(fuse(&[], &HashMap::new()).is_empty());
    }
}
