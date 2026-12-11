//! Query embeddings. With the `fastembed` feature, MiniLM (384 dims, same model as ingestion)
//! embeds the query for pgvector cosine search. Without it, or if the model cannot load,
//! search runs on full-text, trigram and facets only.

#[cfg(feature = "fastembed")]
use std::sync::{Arc, Mutex};

pub struct Embedder {
    #[cfg(feature = "fastembed")]
    model: Arc<Mutex<fastembed::TextEmbedding>>,
}

impl Embedder {
    #[cfg(feature = "fastembed")]
    pub fn load() -> Option<Self> {
        if std::env::var("SEARCH_EMBEDDINGS").as_deref() == Ok("off") {
            return None;
        }
        let opts = fastembed::InitOptions::new(fastembed::EmbeddingModel::AllMiniLML6V2);
        match fastembed::TextEmbedding::try_new(opts) {
            Ok(m) => Some(Self {
                model: Arc::new(Mutex::new(m)),
            }),
            Err(e) => {
                tracing::warn!(error = %e, "embedding model unavailable; full-text search only");
                None
            }
        }
    }

    #[cfg(not(feature = "fastembed"))]
    pub fn load() -> Option<Self> {
        None
    }

    #[cfg(feature = "fastembed")]
    pub async fn embed(&self, text: &str) -> Option<Vec<f32>> {
        let model = self.model.clone();
        let text = text.to_string();
        tokio::task::spawn_blocking(move || {
            let mut m = model.lock().ok()?;
            m.embed(vec![text], None).ok()?.into_iter().next()
        })
        .await
        .ok()
        .flatten()
    }

    #[cfg(not(feature = "fastembed"))]
    pub async fn embed(&self, _text: &str) -> Option<Vec<f32>> {
        None
    }
}

/// pgvector text literal: [0.1,0.2,...]
pub fn to_pgvector(v: &[f32]) -> String {
    let parts: Vec<String> = v.iter().map(|x| format!("{x}")).collect();
    format!("[{}]", parts.join(","))
}

#[cfg(test)]
mod tests {
    #[test]
    fn pgvector_literal() {
        assert_eq!(super::to_pgvector(&[0.5, -1.0]), "[0.5,-1]");
    }
}
