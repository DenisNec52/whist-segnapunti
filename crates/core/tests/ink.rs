use whist_core::ink::{read_digit, Stroke};

fn zero() -> Vec<Stroke> {
    let point = |i: i32| {
        let a = i as f32 / 24.0 * std::f32::consts::TAU;
        [50.0 + 22.0 * a.sin(), 50.0 - 35.0 * a.cos()]
    };
    vec![(0..=24).map(point).collect()]
}

fn seven() -> Vec<Stroke> {
    vec![vec![[20.0, 15.0], [60.0, 15.0], [35.0, 85.0]]]
}

fn sure(strokes: &[Stroke], max: u8) -> Option<u8> {
    read_digit(strokes, max).filter(|r| r.sure).map(|r| r.digit)
}

#[test]
fn legge_cifre_semplici() {
    assert_eq!(sure(&zero(), 8), Some(0));
    assert_eq!(sure(&[vec![[40.0, 10.0], [40.0, 80.0]]], 8), Some(1));
    assert_eq!(sure(&seven(), 8), Some(7));
}

#[test]
fn posizione_grandezza_e_verso_non_contano() {
    let moved = |s: &Stroke| {
        s.iter()
            .rev()
            .map(|p| [p[0] * 3.0 + 500.0, p[1] * 3.0 - 90.0])
            .collect()
    };
    let far: Vec<Stroke> = seven().iter().map(moved).collect();
    assert_eq!(sure(&far, 8), Some(7));
}

#[test]
fn senza_segno_non_c_e_lettura() {
    assert_eq!(read_digit(&[], 8), None);
    assert_eq!(read_digit(&[vec![[5.0, 5.0]]], 8), None);
    assert_eq!(read_digit(&[vec![[5.0, 5.0], [5.0, 5.0]]], 8), None);
    assert_eq!(read_digit(&[vec![[f32::NAN, 5.0], [9.0, 5.0]]], 8), None);
    assert_eq!(
        read_digit(&[vec![[f32::MIN, 5.0], [f32::MAX, 5.0]]], 8),
        None
    );
}
