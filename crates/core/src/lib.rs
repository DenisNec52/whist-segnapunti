//! Regole e stato del whist romeno. I totali si ricalcolano sempre dalle mani,
//! così le correzioni si propagano da sole.

mod game;
mod rules;

pub use game::{Action, Game, Phase, View};
pub use rules::*;
