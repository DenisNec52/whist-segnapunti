//! Ponte tra `whist-core` e l'interfaccia: stringhe JSON in ingresso e in uscita.

use serde::{de::DeserializeOwned, Serialize};
use serde_json::json;
use wasm_bindgen::prelude::*;
use whist_core::{lowest_card, sequence, Action, Game};

fn parse<T: DeserializeOwned>(json: &str) -> Result<T, String> {
    serde_json::from_str(json).map_err(|e| format!("Dati non validi: {e}"))
}

fn dump(value: &impl Serialize) -> Result<String, String> {
    serde_json::to_string(value).map_err(|e| e.to_string())
}

/// La partita può venire da un salvataggio rovinato o dalla rete: si controlla sempre.
fn load(json: &str) -> Result<Game, String> {
    let game: Game = parse(json)?;
    game.validate()?;
    Ok(game)
}

fn error(message: String) -> JsError {
    JsError::new(&message)
}

/// Crea una partita. Restituisce il JSON di Game.
#[wasm_bindgen]
pub fn new_game(players_json: &str, settings_json: &str) -> Result<String, JsError> {
    let create = || dump(&Game::new(parse(players_json)?, parse(settings_json)?)?);
    create().map_err(error)
}

/// Applica un'azione. Restituisce il JSON della nuova Game.
#[wasm_bindgen]
pub fn apply(game_json: &str, action_json: &str) -> Result<String, JsError> {
    let run = || {
        let mut game = load(game_json)?;
        game.apply(parse::<Action>(action_json)?)?;
        dump(&game)
    };
    run().map_err(error)
}

/// Restituisce il JSON di View.
#[wasm_bindgen]
pub fn view(game_json: &str) -> Result<String, JsError> {
    load(game_json)
        .and_then(|game| dump(&game.view()))
        .map_err(error)
}

/// Restituisce il JSON `{ sequence, lowestCard }` per un tavolo da 3 a 6 giocatori.
#[wasm_bindgen]
pub fn table_info(players: u32) -> Result<String, JsError> {
    let n = players as usize;
    let info = || {
        let lowest = lowest_card(n).ok_or("I giocatori devono essere da 3 a 6.")?;
        dump(&json!({ "sequence": sequence(n), "lowestCard": lowest }))
    };
    info().map_err(error)
}

/// Legge una cifra scritta a penna: tratti `[[[x, y], ...], ...]`, numero più alto ammesso.
/// Restituisce `{ digit, sure }`, o `null` se non c'è un segno leggibile.
#[wasm_bindgen]
pub fn read_digit(strokes_json: &str, max: u8) -> Result<String, JsError> {
    parse::<Vec<whist_core::ink::Stroke>>(strokes_json)
        .and_then(|strokes| dump(&whist_core::ink::read_digit(&strokes, max)))
        .map_err(error)
}
