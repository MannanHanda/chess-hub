-- The same protection as user_numbers, for linked accounts. Without it, an import still
-- running for a removed account could carry on into a stranger's new account with the same number.
CREATE TABLE account_numbers (id INTEGER PRIMARY KEY AUTOINCREMENT);
INSERT INTO account_numbers (id) SELECT MAX(id) FROM linked_accounts HAVING MAX(id) IS NOT NULL;
