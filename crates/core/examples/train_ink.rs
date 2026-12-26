//! Addestra il riconoscitore di cifre e misura gli errori.
//!
//!     cargo run --release -p whist-core --example train_ink -- <cartella>
//!
//! La cartella contiene `pendigits-orig.tra` e `pendigits-orig.tes` (Alpaydin e
//! Alimoglu, "Pen-Based Recognition of Handwritten Digits", UCI, CC BY 4.0).
//! Scrive `crates/core/src/ink.bin`. Le persone del file `.tes` non compaiono
//! nell'addestramento.

use std::{env, fs, path::Path};
use whist_core::ink::read_digit;
use whist_core::ink::{
    features, probabilities, softmax, Stroke, DIGITS, HIDDEN, INPUTS, MODEL_BYTES,
};

const EPOCHS: usize = 40;

struct Sample {
    digit: usize,
    strokes: Vec<Stroke>,
}

fn load(path: &Path) -> Vec<Sample> {
    let bytes = fs::read(path).expect("file dei dati");
    let mut samples: Vec<Sample> = Vec::new();
    let mut down = false;
    for line in String::from_utf8_lossy(&bytes).lines() {
        if let Some(rest) = line.strip_prefix(".SEGMENT DIGIT") {
            let digit = rest
                .split('"')
                .nth(1)
                .and_then(|d| d.parse().ok())
                .expect("cifra");
            samples.push(Sample {
                digit,
                strokes: Vec::new(),
            });
        } else if line.starts_with(".PEN_DOWN") {
            down = true;
            if let Some(s) = samples.last_mut() {
                s.strokes.push(Vec::new());
            }
        } else if line.starts_with(".PEN_UP") {
            down = false;
        } else if down && !line.starts_with('.') {
            let v: Vec<f32> = line
                .split_whitespace()
                .filter_map(|n| n.parse().ok())
                .collect();
            if let ([x, y], Some(s)) = (
                v[..].first_chunk::<2>().copied().unwrap_or([f32::NAN; 2]),
                samples.last_mut(),
            ) {
                if x.is_finite() {
                    // La tavoletta conta y dal basso, lo schermo dall'alto.
                    s.strokes.last_mut().expect("tratto").push([x, -y]);
                }
            }
        }
    }
    samples
}

/// xorshift: basta per mescolare e ricomincia sempre uguale.
struct Random(u64);
impl Random {
    fn unit(&mut self) -> f32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 >> 40) as f32 / (1u64 << 24) as f32
    }
    fn around(&mut self, r: f32) -> f32 {
        (self.unit() * 2.0 - 1.0) * r
    }
}

/// La stessa cifra un po' ruotata, inclinata e stirata.
fn vary(strokes: &[Stroke], rng: &mut Random) -> Vec<Stroke> {
    let (sin, cos) = rng.around(0.22).sin_cos();
    let (slant, wide, tall) = (
        rng.around(0.25),
        1.0 + rng.around(0.2),
        1.0 + rng.around(0.2),
    );
    let turn = |p: &[f32; 2]| {
        let (x, y) = ((p[0] + slant * p[1]) * wide, p[1] * tall);
        [x * cos - y * sin, x * sin + y * cos]
    };
    strokes
        .iter()
        .map(|s| s.iter().map(turn).collect())
        .collect()
}

struct Net {
    w1: Vec<f32>,
    b1: Vec<f32>,
    w2: Vec<f32>,
    b2: Vec<f32>,
}

fn train(samples: &[Sample]) -> Net {
    let mut rng = Random(0x5eed_1234_abcd);
    let mut net = Net {
        w1: (0..INPUTS * HIDDEN).map(|_| rng.around(0.12)).collect(),
        b1: vec![0.0; HIDDEN],
        w2: (0..HIDDEN * DIGITS).map(|_| rng.around(0.2)).collect(),
        b2: vec![0.0; DIGITS],
    };
    let mut order: Vec<usize> = (0..samples.len()).collect();
    for epoch in 0..EPOCHS {
        let rate = 0.03 * (1.0 - epoch as f32 / EPOCHS as f32) + 0.0005;
        for i in (1..order.len()).rev() {
            order.swap(i, (rng.unit() * (i + 1) as f32) as usize);
        }
        for &i in &order {
            let Some(x) = features(&vary(&samples[i].strokes, &mut rng)) else {
                continue;
            };
            let hidden: Vec<f32> = (0..HIDDEN)
                .map(|h| (dot(&net.w1[h * INPUTS..][..INPUTS], &x) + net.b1[h]).max(0.0))
                .collect();
            let mut out = [0.0; DIGITS];
            for (d, o) in out.iter_mut().enumerate() {
                *o = dot(&net.w2[d * HIDDEN..][..HIDDEN], &hidden) + net.b2[d];
            }
            let mut error = softmax(out);
            for (d, e) in error.iter_mut().enumerate() {
                // Bersaglio ammorbidito: la rete resta prudente sui casi dubbi.
                *e -= if d == samples[i].digit { 0.982 } else { 0.002 };
            }
            for h in (0..HIDDEN).filter(|&h| hidden[h] > 0.0) {
                let back: f32 = (0..DIGITS).map(|d| error[d] * net.w2[d * HIDDEN + h]).sum();
                for (w, v) in net.w1[h * INPUTS..][..INPUTS].iter_mut().zip(&x) {
                    *w -= rate * (back * v + 1e-5 * *w);
                }
                net.b1[h] -= rate * back;
            }
            for d in 0..DIGITS {
                for (w, v) in net.w2[d * HIDDEN..][..HIDDEN].iter_mut().zip(&hidden) {
                    *w -= rate * error[d] * v;
                }
                net.b2[d] -= rate * error[d];
            }
        }
    }
    net
}

fn dot(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b).map(|(a, b)| a * b).sum()
}

fn pack(net: &Net) -> Vec<u8> {
    let mut bytes = Vec::with_capacity(MODEL_BYTES);
    for (w, b) in [(&net.w1, &net.b1), (&net.w2, &net.b2)] {
        let scale = |v: &[f32]| v.iter().fold(1e-9f32, |m, x| m.max(x.abs())) / 127.0;
        let (sw, sb) = (scale(w), scale(b));
        bytes.extend(sw.to_le_bytes());
        bytes.extend(sb.to_le_bytes());
        bytes.extend(w.iter().map(|v| (v / sw).round() as i8 as u8));
        bytes.extend(b.iter().map(|v| (v / sb).round() as i8 as u8));
    }
    bytes
}

/// Misura il modello compilato: quello che finisce davvero nell'app.
fn report(samples: &[Sample]) {
    let right = samples
        .iter()
        .filter(|s| {
            let p = probabilities(&s.strokes).unwrap_or_default();
            (0..DIGITS).max_by(|&a, &b| p[a].total_cmp(&p[b])) == Some(s.digit)
        })
        .count();
    println!("cifre 0-9 giuste: {right} su {}", samples.len());
    for max in 1..=8u8 {
        let (mut n, mut ok, mut doubt, mut wrong) = (0, 0, 0, vec![]);
        for s in samples.iter().filter(|s| s.digit <= usize::from(max)) {
            n += 1;
            match read_digit(&s.strokes, max) {
                Some(r) if r.sure && usize::from(r.digit) == s.digit => ok += 1,
                Some(r) if r.sure => wrong.push(format!("{}>{}", s.digit, r.digit)),
                _ => doubt += 1,
            }
        }
        let pct = |v: usize| 100.0 * v as f32 / n as f32;
        println!(
            "{max} carte: {n} prove, giuste {:.2}%, da riscrivere {:.2}%, sbagliate {:.2}% {}",
            pct(ok),
            pct(doubt),
            pct(wrong.len()),
            wrong.join(" ")
        );
    }
}

fn main() {
    let dir = env::args().nth(1).expect("cartella dei dati");
    let dir = Path::new(&dir);
    if env::args().nth(2).as_deref() == Some("prova") {
        report(&load(&dir.join("pendigits-orig.tes")));
        return;
    }
    let net = train(&load(&dir.join("pendigits-orig.tra")));
    let out = Path::new(env!("CARGO_MANIFEST_DIR")).join("src/ink.bin");
    fs::write(&out, pack(&net)).expect("scrittura del modello");
    println!(
        "Scritto {}. Per misurarlo: stesso comando con `prova` in fondo.",
        out.display()
    );
}
