use rusqlite::{params_from_iter, types::Value as Sql, Connection};
use serde_json::{Map, Value};
use std::path::Path;

const MIGRATIONS: &[&str] = &[include_str!("../schema.sql")];

fn columns(table: &str) -> Result<&'static [&'static str], String> {
    Ok(match table {
        "settings" => &["key", "value"],
        "palettes" => &["id", "name", "primary_color", "secondary_color", "highlight_color", "background_color", "gradient", "created_at"],
        "presets" => &["id", "name", "style_id", "palette_id", "configuration", "created_at"],
        "lyrics" => &["id", "track_title", "artist", "duration", "format", "content", "source", "created_at"],
        "favorites" => &["id", "type", "item_id"],
        "display_profiles" => &["id", "display_id", "configuration"],
        _ => return Err(format!("unknown table {table}")),
    })
}

fn text(e: rusqlite::Error) -> String {
    e.to_string()
}

pub fn open(path: &Path) -> Result<Connection, String> {
    match prepare(Connection::open(path).map_err(text)?) {
        Ok(c) => Ok(c),
        Err(e) => {
            // Keep the damaged file for recovery and start clean.
            log::error!("database unreadable: {e}");
            std::fs::rename(path, path.with_extension("corrupt")).map_err(|e| e.to_string())?;
            prepare(Connection::open(path).map_err(text)?)
        }
    }
}

pub fn prepare(conn: Connection) -> Result<Connection, String> {
    let done: usize = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(text)?;
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(done) {
        conn.execute_batch(sql).map_err(text)?;
        conn.pragma_update(None, "user_version", i + 1).map_err(text)?;
    }
    Ok(conn)
}

pub fn list(conn: &Connection, table: &str) -> Result<Vec<Map<String, Value>>, String> {
    let cols = columns(table)?;
    let mut stmt = conn.prepare(&format!("SELECT {} FROM {table}", cols.join(","))).map_err(text)?;
    let rows = stmt
        .query_map([], |r| {
            let mut out = Map::new();
            for (i, c) in cols.iter().enumerate() {
                let v: Sql = r.get(i)?;
                out.insert(
                    c.to_string(),
                    match v {
                        Sql::Integer(n) => n.into(),
                        Sql::Real(n) => n.into(),
                        Sql::Text(s) => s.into(),
                        _ => Value::Null,
                    },
                );
            }
            Ok(out)
        })
        .map_err(text)?;
    rows.collect::<Result<_, _>>().map_err(text)
}

pub fn put(conn: &Connection, table: &str, row: &Map<String, Value>) -> Result<(), String> {
    let used: Vec<&str> = columns(table)?.iter().copied().filter(|c| row.contains_key(*c)).collect();
    if used.is_empty() {
        return Err("empty row".into());
    }
    let values = used.iter().map(|c| match &row[*c] {
        Value::Null => Sql::Null,
        Value::Bool(b) => Sql::Integer(*b as i64),
        Value::Number(n) => n.as_i64().map(Sql::Integer).unwrap_or_else(|| Sql::Real(n.as_f64().unwrap_or(0.0))),
        Value::String(s) => Sql::Text(s.clone()),
        other => Sql::Text(other.to_string()),
    });
    let marks = vec!["?"; used.len()].join(",");
    let sql = format!("INSERT OR REPLACE INTO {table} ({}) VALUES ({marks})", used.join(","));
    conn.execute(&sql, params_from_iter(values)).map_err(text)?;
    Ok(())
}

pub fn delete(conn: &Connection, table: &str, id: Option<&str>) -> Result<(), String> {
    let key = if columns(table)?.contains(&"id") { "id" } else { "key" };
    match id {
        Some(id) => conn.execute(&format!("DELETE FROM {table} WHERE {key} = ?1"), [id]),
        None => conn.execute(&format!("DELETE FROM {table}"), []),
    }
    .map_err(text)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn settings_persist_without_duplicates() {
        let path = std::env::temp_dir().join(format!("lumiverse-test-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        for value in ["\"en\"", "\"fr\""] {
            let c = open(&path).unwrap();
            put(&c, "settings", json!({"key": "lang", "value": value}).as_object().unwrap()).unwrap();
        }
        let rows = list(&open(&path).unwrap(), "settings").unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0]["value"], "\"fr\"");
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn rejects_unknown_tables_and_recovers_corruption() {
        let c = prepare(Connection::open_in_memory().unwrap()).unwrap();
        assert!(list(&c, "settings; DROP TABLE lyrics").is_err());
        let path = std::env::temp_dir().join(format!("lumiverse-bad-{}.db", std::process::id()));
        std::fs::write(&path, b"definitely not a database, just some text".repeat(20)).unwrap();
        assert!(open(&path).is_ok());
        let _ = std::fs::remove_file(path.with_extension("corrupt"));
        let _ = std::fs::remove_file(path);
    }
}
