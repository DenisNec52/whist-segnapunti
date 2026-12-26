use whist_core::*;

fn settings(prize: u8, streak: u8, ones_count: bool) -> Settings {
    Settings {
        prize,
        streak,
        ones_count,
    }
}

/// Lo 0 e il 2 azzeccano sempre, l'1 dichiara 0 e prende tutto.
fn hands(n: usize) -> Vec<Hand> {
    sequence(3)[..n]
        .iter()
        .map(|&c| Hand {
            bids: vec![0; 3],
            tricks: vec![0, c, 0],
        })
        .collect()
}

fn prizes(sheet: &[Vec<Cell>], player: usize) -> Vec<(usize, i32)> {
    sheet
        .iter()
        .enumerate()
        .filter(|(_, r)| r[player].prize != 0)
        .map(|(i, r)| (i + 1, r[player].prize))
        .collect()
}

#[test]
fn sequenza() {
    for n in 3..=6 {
        assert_eq!(sequence(n).len(), 3 * n + 12);
    }
    assert_eq!(
        sequence(3),
        [1, 1, 1, 2, 3, 4, 5, 6, 7, 8, 8, 8, 7, 6, 5, 4, 3, 2, 1, 1, 1]
    );
}

#[test]
fn mazziere_ultimo() {
    assert_eq!(bid_order(0, 4), [1, 2, 3, 0]);
    assert_eq!(bid_order(5, 4), [2, 3, 0, 1]);
}

#[test]
fn somma_vietata() {
    assert_eq!(forbidden_bid(&[None, Some(1), Some(2)], 0, 5), Some(2));
    assert_eq!(forbidden_bid(&[None, Some(4), Some(4)], 0, 5), None);
    assert_eq!(forbidden_bid(&[None, None, Some(2)], 0, 5), None);
    assert!(!valid_bids(&[2, 1, 2], 5));
    assert!(valid_bids(&[3, 1, 2], 5));
}

#[test]
fn somma_prese() {
    assert!(valid_tricks(&[1, 2, 2], 5));
    assert!(!valid_tricks(&[1, 2, 1], 5));
    assert_eq!(complete(&[Some(5), None, Some(0)]), None);
}

#[test]
fn punti() {
    assert_eq!(hand_points(0, 0), 5);
    assert_eq!(hand_points(3, 3), 8);
    assert_eq!(hand_points(1, 4), -3);
    assert_eq!(hand_points(4, 1), -3);
}

#[test]
fn premio_e_serie_che_riparte() {
    let s = score_sheet(&hands(10), 3, &settings(10, 5, true));
    assert_eq!(prizes(&s, 0), [(5, 10), (10, 10)]);
    assert_eq!(prizes(&s, 1), [(5, -10), (10, -10)]);
    let totals: Vec<i32> = s[4].iter().map(|c| c.total).collect();
    assert_eq!(totals, [35, -18, 35]);

    let s = score_sheet(&hands(16), 3, &settings(10, 8, true));
    assert_eq!(prizes(&s, 0), [(8, 10), (16, 10)]);
    assert_eq!(prizes(&s, 1), [(8, -10), (16, -10)]);
}

#[test]
fn serie_interrotta() {
    let mut h = hands(6);
    h[2] = Hand {
        bids: vec![1, 0, 1],
        tricks: vec![0, 1, 0],
    };
    assert!(prizes(&score_sheet(&h, 3, &settings(10, 5, true)), 0).is_empty());
}

#[test]
fn mani_da_uno_e_senza_premio() {
    let s = score_sheet(&hands(8), 3, &settings(5, 5, false));
    assert_eq!(prizes(&s, 0), [(8, 5)]);
    let s = score_sheet(&hands(5), 3, &settings(0, 5, true));
    assert_eq!(s[4][0].total, 25);
}

#[test]
fn pari_merito() {
    let ranks: Vec<usize> = ranking(&[5, 9, 5, 1]).iter().map(|r| r.rank).collect();
    assert_eq!(ranks, [1, 2, 2, 4]);
}
