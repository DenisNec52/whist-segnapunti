use serde::{Deserialize, Serialize};

pub const MIN_PLAYERS: usize = 3;
pub const MAX_PLAYERS: usize = 6;
pub const MAX_NAME: usize = 14;

pub type Draft = Vec<Option<u8>>;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    /// Punti del premio: 0 (nessuno), 5 o 10.
    pub prize: u8,
    /// Mani consecutive necessarie per il premio, da 5 a 8.
    pub streak: u8,
    /// Se false, le mani da 1 carta non contano per la serie del premio.
    pub ones_count: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Hand {
    pub bids: Vec<u8>,
    pub tricks: Vec<u8>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Cell {
    pub points: i32,
    pub prize: i32,
    pub total: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Rank {
    pub player: usize,
    pub total: i32,
    pub rank: usize,
}

/// Carta più bassa da tenere: il mazzo ha sempre 8 carte per giocatore.
pub fn lowest_card(players: usize) -> Option<&'static str> {
    match players {
        3 => Some("9"),
        4 => Some("7"),
        5 => Some("5"),
        6 => Some("3"),
        _ => None,
    }
}

/// Sequenza 1-8-1: N×1, 2…7, N×8, 7…2, N×1.
pub fn sequence(players: usize) -> Vec<u8> {
    let times = |cards: u8| std::iter::repeat_n(cards, players);
    times(1)
        .chain(2..=7)
        .chain(times(8))
        .chain((2..=7).rev())
        .chain(times(1))
        .collect()
}

/// Il primo giocatore in lista dà le carte nella prima mano, poi si gira.
pub fn dealer_of(hand: usize, players: usize) -> usize {
    hand % players
}

/// Ordine di dichiarazione: inizia chi segue il mazziere, il mazziere è ultimo.
pub fn bid_order(hand: usize, players: usize) -> Vec<usize> {
    let dealer = dealer_of(hand, players);
    (1..=players).map(|i| (dealer + i) % players).collect()
}

pub fn sum(values: &[u8]) -> u32 {
    values.iter().map(|&v| u32::from(v)).sum()
}

/// I valori se il draft è completo.
pub fn complete(draft: &[Option<u8>]) -> Option<Vec<u8>> {
    draft.iter().copied().collect()
}

/// Dichiarazione vietata al mazziere (la somma non può dare il numero di carte).
pub fn forbidden_bid(bids: &[Option<u8>], dealer: usize, cards: u8) -> Option<u8> {
    let mut others = 0;
    for (i, bid) in bids.iter().enumerate() {
        if i != dealer {
            others += u32::from((*bid)?);
        }
    }
    let left = u32::from(cards).checked_sub(others)?;
    u8::try_from(left).ok()
}

pub fn valid_bids(bids: &[u8], cards: u8) -> bool {
    bids.iter().all(|&b| b <= cards) && sum(bids) != u32::from(cards)
}

pub fn valid_tricks(tricks: &[u8], cards: u8) -> bool {
    sum(tricks) == u32::from(cards)
}

pub fn hand_points(bid: u8, taken: u8) -> i32 {
    if bid == taken {
        5 + i32::from(bid)
    } else {
        -i32::from(bid.abs_diff(taken))
    }
}

/// Una riga per mano, una cella per giocatore, con totale progressivo.
pub fn score_sheet(hands: &[Hand], players: usize, settings: &Settings) -> Vec<Vec<Cell>> {
    let mut totals = vec![0i32; players];
    let mut streaks = vec![0i32; players]; // >0 azzeccate, <0 sbagliate
    let goal = i32::from(settings.streak);

    hands
        .iter()
        .zip(sequence(players))
        .map(|(hand, cards)| {
            let counts = settings.prize > 0 && (settings.ones_count || cards > 1);
            hand.bids
                .iter()
                .zip(&hand.tricks)
                .zip(totals.iter_mut().zip(&mut streaks))
                .map(|((&bid, &taken), (total, streak))| {
                    let made = bid == taken;
                    let points = hand_points(bid, taken);
                    let mut prize = 0;
                    if counts {
                        *streak = if made {
                            (*streak).max(0) + 1
                        } else {
                            (*streak).min(0) - 1
                        };
                        if streak.abs() == goal {
                            prize = i32::from(settings.prize) * streak.signum();
                            *streak = 0;
                        }
                    }
                    *total += points + prize;
                    Cell {
                        points,
                        prize,
                        total: *total,
                    }
                })
                .collect()
        })
        .collect()
}

/// Classifica con pari merito (1, 2, 2, 4).
pub fn ranking(totals: &[i32]) -> Vec<Rank> {
    let mut ranks: Vec<Rank> = totals
        .iter()
        .enumerate()
        .map(|(player, &total)| Rank {
            player,
            total,
            rank: 1 + totals.iter().filter(|&&t| t > total).count(),
        })
        .collect();
    ranks.sort_by_key(|r| r.rank);
    ranks
}
