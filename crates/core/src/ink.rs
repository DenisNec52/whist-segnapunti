//! Riconoscimento delle cifre scritte a penna.
//!
//! I tratti diventano una griglia che dice dove passa la penna e con quale
//! inclinazione; una piccola rete (addestrata da `examples/train_ink.rs`)
//! ne ricava la cifra. Ordine e verso dei tratti non contano.

use serde::Serialize;

/// Punti di un tratto: x verso destra, y verso il basso, in qualsiasi unità.
pub type Stroke = Vec<[f32; 2]>;

const GRID: usize = 7;
const ANGLES: usize = 4;
pub const INPUTS: usize = GRID * GRID * ANGLES;
pub const HIDDEN: usize = 64;
pub const DIGITS: usize = 10;
/// Per ogni strato: due scale f32 (pesi e soglie), poi pesi e soglie in i8.
pub const MODEL_BYTES: usize = 16 + (INPUTS + 1) * HIDDEN + (HIDDEN + 1) * DIGITS;
static MODEL: &[u8; MODEL_BYTES] = include_bytes!("ink.bin");

/// Quanto è raro che si scriva un numero non ammesso in quel momento.
const UNLIKELY: f32 = 0.02;
/// Sotto questa sicurezza si chiede di riscrivere.
const SURE: f32 = 0.9;

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Reading {
    pub digit: u8,
    /// Falso se la scrittura è dubbia: il numero non va inserito da solo.
    pub sure: bool,
}

/// Griglia delle inclinazioni; `None` se non c'è un segno leggibile.
pub fn features(strokes: &[Stroke]) -> Option<[f32; INPUTS]> {
    let points = || strokes.iter().flatten();
    if points().flatten().any(|v| !v.is_finite()) {
        return None;
    }
    let (mut min, mut max) = ([f32::MAX; 2], [f32::MIN; 2]);
    for p in points() {
        for k in 0..2 {
            min[k] = min[k].min(p[k]);
            max[k] = max[k].max(p[k]);
        }
    }
    let size = (max[0] - min[0]).max(max[1] - min[1]);
    if !size.is_finite() || size <= 0.0 {
        return None;
    }

    let mut grid = [0.0; INPUTS];
    let place = |v: f32, k: usize| (v - (min[k] + max[k]) / 2.0) / size + 0.5;
    for stroke in strokes {
        for pair in stroke.windows(2) {
            let [a, b] = [pair[0], pair[1]].map(|p| [place(p[0], 0), place(p[1], 1)]);
            let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
            let length = dx.hypot(dy);
            if length == 0.0 {
                continue;
            }
            // Inclinazione senza verso: 0 e 180 gradi sono lo stesso segno.
            let turn = dy.atan2(dx).rem_euclid(std::f32::consts::PI) / std::f32::consts::PI;
            let steps = (length / 0.02).ceil();
            for s in 0..steps as usize {
                let t = (s as f32 + 0.5) / steps;
                let x = (a[0] + dx * t) * (GRID - 1) as f32;
                let y = (a[1] + dy * t) * (GRID - 1) as f32;
                for (row, wy) in split(y) {
                    for (col, wx) in split(x) {
                        for (angle, wa) in split(turn * ANGLES as f32) {
                            if row < GRID && col < GRID {
                                grid[(row * GRID + col) * ANGLES + angle % ANGLES] +=
                                    wy * wx * wa * length / steps;
                            }
                        }
                    }
                }
            }
        }
    }
    // La radice avvicina i segni ripassati a quelli semplici.
    Some(grid.map(|v| (v * 6.0).sqrt()))
}

/// Divide un valore fra le due caselle più vicine.
fn split(v: f32) -> [(usize, f32); 2] {
    let v = v.max(0.0);
    let i = v.floor();
    [(i as usize, 1.0 - (v - i)), (i as usize + 1, v - i)]
}

/// Probabilità di ogni cifra da 0 a 9.
pub fn probabilities(strokes: &[Stroke]) -> Option<[f32; DIGITS]> {
    let input = features(strokes)?;
    let (first, second) = MODEL.split_at(8 + (INPUTS + 1) * HIDDEN);
    let mut hidden = [0.0; HIDDEN];
    layer(first, &input, &mut hidden);
    let hidden = hidden.map(|v| v.max(0.0));
    let mut out = [0.0; DIGITS];
    layer(second, &hidden, &mut out);
    Some(softmax(out))
}

fn layer(bytes: &[u8], input: &[f32], out: &mut [f32]) {
    let scale =
        |at: usize| f32::from_le_bytes([bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]]);
    let (weights, biases) = bytes[8..].split_at(input.len() * out.len());
    for (n, value) in out.iter_mut().enumerate() {
        let row = &weights[n * input.len()..][..input.len()];
        let total: f32 = row
            .iter()
            .zip(input)
            .map(|(&w, x)| f32::from(w as i8) * x)
            .sum();
        *value = total * scale(0) + f32::from(biases[n] as i8) * scale(4);
    }
}

pub fn softmax(values: [f32; DIGITS]) -> [f32; DIGITS] {
    let top = values.iter().copied().fold(f32::MIN, f32::max);
    let exp = values.map(|v| (v - top).exp());
    let total: f32 = exp.iter().sum();
    exp.map(|v| v / total)
}

/// Legge una cifra sapendo che di norma va da 0 a `max`: con 3 carte un segno
/// a metà fra 1 e 7 è un 1. Un 7 chiaro resta un 7, e sta a chi chiama rifiutarlo.
pub fn read_digit(strokes: &[Stroke], max: u8) -> Option<Reading> {
    let mut odds = probabilities(strokes)?;
    for (digit, p) in odds.iter_mut().enumerate() {
        if digit > usize::from(max) {
            *p *= UNLIKELY;
        }
    }
    let total: f32 = odds.iter().sum();
    let (digit, best) = odds
        .iter()
        .copied()
        .enumerate()
        .max_by(|a, b| a.1.total_cmp(&b.1))?;
    Some(Reading {
        digit: digit as u8,
        sure: best / total >= SURE,
    })
}
