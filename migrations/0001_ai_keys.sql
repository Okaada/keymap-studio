-- Chave do OpenRouter de cada usuário, cifrada pelo AWS KMS. Nada em claro aqui.
CREATE TABLE IF NOT EXISTS ai_keys (
  user_id    INTEGER PRIMARY KEY, -- id numérico da conta do GitHub
  ciphertext TEXT NOT NULL,       -- CiphertextBlob do KMS (base64)
  created_at TEXT NOT NULL
);
