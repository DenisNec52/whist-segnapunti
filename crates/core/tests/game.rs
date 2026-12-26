use serde_json::{json, Value};
use whist_core::*;

fn game() -> Game {
    let settings = Settings {
        prize: 10,
        streak: 8,
        ones_count: true,
    };
    Game::new(
        vec!["Ana".into(), " Mihai ".into(), "Ioana".into()],
        settings,
    )
    .unwrap()
}

fn act(game: &mut Game, action: Value) -> Result<(), String> {
    game.apply(serde_json::from_value(action).unwrap())
}

fn bid(game: &mut Game, player: usize, value: u8) {
    act(game, json!({"type":"setBid","player":player,"value":value})).unwrap();
}

fn take(game: &mut Game, player: usize, value: u8) {
    act(
        game,
        json!({"type":"setTricks","player":player,"value":value}),
    )
    .unwrap();
}

fn play_hand(game: &mut Game) {
    let cards = game.cards().unwrap();
    for p in 0..3 {
        bid(game, p, 0);
    }
    act(game, json!({"type":"confirmBids"})).unwrap();
    take(game, 0, cards);
    take(game, 1, 0);
    act(game, json!({"type":"confirmTricks"})).unwrap();
}

#[test]
fn partita_completa_sempre_valida() {
    let mut g = game();
    assert_eq!(g.players[1], "Mihai");
    while !g.view().over {
        play_hand(&mut g);
        g.validate().unwrap();
    }
    let v = g.view();
    assert_eq!(
        (v.cards, v.dealer, v.ready, v.order.len()),
        (None, None, false, 0)
    );
    assert_eq!(v.rows.len(), 21);
    assert!(act(&mut g, json!({"type":"setBid","player":0,"value":0})).is_err());
    act(&mut g, json!({"type":"undo"})).unwrap();
    g.validate().unwrap();
    assert!(g.view().ready);
}

#[test]
fn dichiarazione_del_mazziere_azzerata_se_diventa_vietata() {
    let mut g = game();
    bid(&mut g, 1, 1);
    bid(&mut g, 2, 1);
    bid(&mut g, 0, 0);
    assert!(g.view().ready);
    bid(&mut g, 2, 0);
    assert_eq!(g.bids, [None, Some(1), Some(0)]);
    assert_eq!(g.view().forbidden, Some(0));
    assert!(act(&mut g, json!({"type":"confirmBids"})).is_err());
}

#[test]
fn ultima_presa_automatica_e_indietro() {
    let mut g = game();
    for p in 0..3 {
        bid(&mut g, p, 0);
    }
    act(&mut g, json!({"type":"confirmBids"})).unwrap();
    take(&mut g, 1, 0);
    assert!(!g.view().ready);
    take(&mut g, 2, 0);
    assert_eq!(g.tricks, [Some(1), Some(0), Some(0)]);
    act(&mut g, json!({"type":"confirmTricks"})).unwrap();
    act(&mut g, json!({"type":"undo"})).unwrap();
    assert_eq!((g.phase, g.hands.len()), (Phase::Tricks, 0));
    act(&mut g, json!({"type":"undo"})).unwrap();
    assert_eq!(g.phase, Phase::Bids);
    assert!(act(&mut g, json!({"type":"undo"})).is_err());
}

#[test]
fn correzione() {
    let mut g = game();
    play_hand(&mut g);
    let edit = |bids: [u8; 3], tricks: [u8; 3], index: usize| json!({"type":"editHand","index":index,"hand":{"bids":bids,"tricks":tricks}});
    let before = g.clone();
    assert!(act(&mut g, edit([1, 0, 0], [1, 0, 0], 0)).is_err());
    assert!(act(&mut g, edit([0, 0, 0], [0, 0, 0], 0)).is_err());
    assert!(act(&mut g, edit([1, 1, 0], [1, 0, 0], 1)).is_err());
    assert_eq!(g, before);
    act(&mut g, edit([1, 1, 0], [1, 0, 0], 0)).unwrap();
    assert_eq!(g.view().totals, [6, -1, 5]);
}

#[test]
fn azioni_ostili_senza_panic() {
    let mut g = game();
    let huge = usize::MAX;
    assert!(act(&mut g, json!({"type":"setBid","player":huge,"value":0})).is_err());
    assert!(act(&mut g, json!({"type":"setBid","player":0,"value":255})).is_err());
    assert!(act(&mut g, json!({"type":"setTricks","player":0,"value":0})).is_err());
    let hand = json!({"bids":[],"tricks":[]});
    assert!(act(
        &mut g,
        json!({"type":"editHand","index":huge,"hand":hand.clone()})
    )
    .is_err());
    play_hand(&mut g);
    assert!(act(&mut g, json!({"type":"editHand","index":0,"hand":hand})).is_err());
}

#[test]
fn validazione() {
    let mut g = game();
    play_hand(&mut g);
    let base = serde_json::to_value(&g).unwrap();
    let ok =
        |v: &Value| serde_json::from_value::<Game>(v.clone()).is_ok_and(|g| g.validate().is_ok());
    assert!(ok(&base));

    let hand = json!({"bids":[0,0,0],"tricks":[1,0,0]});
    let bad = [
        ("/players", json!(["A", "B"])),
        ("/players", json!(["A", "B", "C", "D", "E", "F", "G"])),
        ("/players", json!(["A", "a ", "C"])),
        ("/players", json!(["A", "  ", "C"])),
        ("/players", json!(["A", "quindici-lettere", "C"])),
        ("/settings/prize", json!(7)),
        ("/settings/streak", json!(4)),
        ("/settings/streak", json!(-1)),
        ("/hands", json!(vec![hand.clone(); 22])),
        ("/hands/0/bids", json!([1, 0, 0])),
        ("/hands/0/bids", json!([2, 0, 0])),
        ("/hands/0/bids", json!([0, 0])),
        ("/hands/0/tricks", json!([0, 0, 0])),
        ("/hands/0/tricks", json!([255, 255, 3])),
        ("/bids", json!([])),
        ("/bids", json!([9, null, null])),
        ("/bids", json!([1, 0, 0])),
        ("/tricks", json!([null])),
        ("/tricks", json!([null, 2, null])),
        ("/phase", json!("tricks")),
        ("/phase", json!("altro")),
    ];
    for (path, value) in bad {
        let mut v = base.clone();
        *v.pointer_mut(path).unwrap() = value.clone();
        assert!(!ok(&v), "accettato {path} = {value}");
    }
}
