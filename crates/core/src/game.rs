use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use crate::rules::*;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Phase {
    Bids,
    Tricks,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Game {
    pub players: Vec<String>,
    pub settings: Settings,
    pub hands: Vec<Hand>,
    pub phase: Phase,
    pub bids: Draft,
    pub tricks: Draft,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Action {
    SetBid { player: usize, value: u8 },
    SetTricks { player: usize, value: u8 },
    ConfirmBids,
    ConfirmTricks,
    Undo,
    EditHand { index: usize, hand: Hand },
}

/// Tutto quello che serve a disegnare la partita, calcolato dallo stato.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct View {
    pub sequence: Vec<u8>,
    pub over: bool,
    pub cards: Option<u8>,
    pub dealer: Option<usize>,
    pub order: Vec<usize>,
    pub forbidden: Option<u8>,
    pub ready: bool,
    pub rows: Vec<Vec<Cell>>,
    pub totals: Vec<i32>,
    pub ranking: Vec<Rank>,
}

type Res<T = ()> = Result<T, String>;

fn ensure(ok: bool, message: impl Into<String>) -> Res {
    if ok {
        Ok(())
    } else {
        Err(message.into())
    }
}

fn check_hand(hand: &Hand, players: usize, cards: u8) -> Res {
    ensure(
        hand.bids.len() == players && hand.tricks.len() == players,
        "La mano non ha un valore per ogni giocatore.",
    )?;
    ensure(
        hand.bids.iter().chain(&hand.tricks).all(|&v| v <= cards),
        format!("I valori non possono superare {cards}."),
    )?;
    ensure(
        valid_bids(&hand.bids, cards),
        format!("Le dichiarazioni non possono sommare a {cards}."),
    )?;
    ensure(
        valid_tricks(&hand.tricks, cards),
        format!("Le prese devono sommare a {cards}."),
    )
}

impl Game {
    /// Nuova partita; gli spazi attorno ai nomi vengono tolti.
    pub fn new(players: Vec<String>, settings: Settings) -> Res<Self> {
        let n = players.len();
        let game = Game {
            players: players.iter().map(|p| p.trim().to_string()).collect(),
            settings,
            hands: Vec::new(),
            phase: Phase::Bids,
            bids: vec![None; n],
            tricks: vec![None; n],
        };
        game.validate()?;
        Ok(game)
    }

    /// Controllo completo di una partita di provenienza non fidata.
    pub fn validate(&self) -> Res {
        let n = self.players.len();
        ensure(
            (MIN_PLAYERS..=MAX_PLAYERS).contains(&n),
            "I giocatori devono essere da 3 a 6.",
        )?;
        let mut seen = HashSet::new();
        for name in &self.players {
            let name = name.trim();
            ensure(!name.is_empty(), "Ogni giocatore deve avere un nome.")?;
            ensure(
                name.chars().count() <= MAX_NAME,
                format!("I nomi possono avere al massimo {MAX_NAME} caratteri."),
            )?;
            ensure(
                seen.insert(name.to_lowercase()),
                "Due giocatori hanno lo stesso nome.",
            )?;
        }
        ensure(
            matches!(self.settings.prize, 0 | 5 | 10),
            "Il premio può essere 0, 5 o 10.",
        )?;
        ensure(
            (5..=8).contains(&self.settings.streak),
            "La serie per il premio va da 5 a 8 mani.",
        )?;

        let sequence = sequence(n);
        ensure(self.hands.len() <= sequence.len(), "Ci sono troppe mani.")?;
        for (hand, &cards) in self.hands.iter().zip(&sequence) {
            check_hand(hand, n, cards)?;
        }

        ensure(
            self.bids.len() == n && self.tricks.len() == n,
            "La mano in corso non ha un valore per ogni giocatore.",
        )?;
        let Some(&cards) = sequence.get(self.hands.len()) else {
            return ensure(
                self.phase == Phase::Bids
                    && self.bids.iter().chain(&self.tricks).all(Option::is_none),
                "La partita è finita: non può esserci una mano in corso.",
            );
        };
        ensure(
            self.bids
                .iter()
                .chain(&self.tricks)
                .flatten()
                .all(|&v| v <= cards),
            format!("I valori non possono superare {cards}."),
        )?;
        match complete(&self.bids) {
            Some(bids) => ensure(
                valid_bids(&bids, cards),
                format!("Le dichiarazioni non possono sommare a {cards}."),
            ),
            None => ensure(
                self.phase == Phase::Bids,
                "Mancano delle dichiarazioni nella mano in corso.",
            ),
        }
    }

    /// Carte della mano in corso, `None` a partita finita.
    pub fn cards(&self) -> Option<u8> {
        sequence(self.players.len()).get(self.hands.len()).copied()
    }

    /// Applica un'azione. In caso di errore la partita resta com'era.
    /// La partita deve essere valida (vedi [`Game::validate`]).
    pub fn apply(&mut self, action: Action) -> Res {
        let n = self.players.len();
        match action {
            Action::SetBid { player, value } => {
                let cards = self.check_entry(Phase::Bids, player, value)?;
                self.bids[player] = Some(value);
                // Se cambia una dichiarazione precedente, quella del mazziere può diventare vietata.
                let dealer = dealer_of(self.hands.len(), n);
                let forbidden = forbidden_bid(&self.bids, dealer, cards);
                if forbidden.is_some() && self.bids[dealer] == forbidden {
                    self.bids[dealer] = None;
                }
            }
            Action::SetTricks { player, value } => {
                let cards = self.check_entry(Phase::Tricks, player, value)?;
                self.tricks[player] = Some(value);
                // L'ultimo giocatore mancante si ricava dalle prese rimaste.
                let taken: u32 = self.tricks.iter().flatten().map(|&v| u32::from(v)).sum();
                let left = u32::from(cards)
                    .checked_sub(taken)
                    .and_then(|l| u8::try_from(l).ok());
                let mut missing = self.tricks.iter_mut().filter(|t| t.is_none());
                if let (Some(last), None, Some(left)) = (missing.next(), missing.next(), left) {
                    *last = Some(left);
                }
            }
            Action::ConfirmBids => {
                let cards = self.current(Phase::Bids)?;
                let ok = complete(&self.bids).is_some_and(|b| valid_bids(&b, cards));
                ensure(ok, "Le dichiarazioni non sono complete o valide.")?;
                self.phase = Phase::Tricks;
                self.tricks = vec![None; n];
            }
            Action::ConfirmTricks => {
                let cards = self.current(Phase::Tricks)?;
                let (Some(bids), Some(tricks)) = (complete(&self.bids), complete(&self.tricks))
                else {
                    return Err("Mancano delle prese.".into());
                };
                let hand = Hand { bids, tricks };
                check_hand(&hand, n, cards)?;
                self.hands.push(hand);
                self.phase = Phase::Bids;
                self.bids = vec![None; n];
                self.tricks = vec![None; n];
            }
            Action::Undo => match self.phase {
                Phase::Tricks => {
                    self.phase = Phase::Bids;
                    self.tricks = vec![None; n];
                }
                Phase::Bids => {
                    let last = self.hands.pop().ok_or("Non c'è niente da annullare.")?;
                    self.phase = Phase::Tricks;
                    self.bids = last.bids.into_iter().map(Some).collect();
                    self.tricks = last.tricks.into_iter().map(Some).collect();
                }
            },
            Action::EditHand { index, hand } => {
                let cards = sequence(n).get(index).copied().unwrap_or(0);
                let slot = self
                    .hands
                    .get_mut(index)
                    .ok_or("Questa mano non è ancora stata giocata.")?;
                check_hand(&hand, n, cards)?;
                *slot = hand;
            }
        }
        Ok(())
    }

    fn current(&self, phase: Phase) -> Res<u8> {
        let cards = self.cards().ok_or("La partita è finita.")?;
        ensure(self.phase == phase, "Azione non valida in questa fase.")?;
        Ok(cards)
    }

    fn check_entry(&self, phase: Phase, player: usize, value: u8) -> Res<u8> {
        let cards = self.current(phase)?;
        ensure(player < self.players.len(), "Giocatore inesistente.")?;
        ensure(
            value <= cards,
            format!("Il valore non può superare {cards}."),
        )?;
        Ok(cards)
    }

    /// La partita deve essere valida (vedi [`Game::validate`]).
    pub fn view(&self) -> View {
        let n = self.players.len();
        let hand = self.hands.len();
        let cards = self.cards();
        let dealer = cards.map(|_| dealer_of(hand, n));
        let rows = score_sheet(&self.hands, n, &self.settings);
        let totals: Vec<i32> = match rows.last() {
            Some(row) => row.iter().map(|c| c.total).collect(),
            None => vec![0; n],
        };
        let bidding = self.phase == Phase::Bids;
        View {
            sequence: sequence(n),
            over: cards.is_none(),
            cards,
            dealer,
            order: cards.map(|_| bid_order(hand, n)).unwrap_or_default(),
            forbidden: match (cards, dealer) {
                (Some(c), Some(d)) if bidding => forbidden_bid(&self.bids, d, c),
                _ => None,
            },
            ready: cards.is_some_and(|c| {
                if bidding {
                    complete(&self.bids).is_some_and(|b| valid_bids(&b, c))
                } else {
                    complete(&self.tricks).is_some_and(|t| valid_tricks(&t, c))
                }
            }),
            ranking: ranking(&totals),
            rows,
            totals,
        }
    }
}
