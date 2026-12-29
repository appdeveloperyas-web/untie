-- stands in for Supabase Vault in tests (the real one encrypts)
create schema vault;
create table vault.secrets(id uuid primary key default gen_random_uuid(), name text unique, secret text not null);
create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
create function vault.create_secret(new_secret text, new_name text default null) returns uuid language sql as $$ insert into vault.secrets(secret, name) values (new_secret, new_name) returning id $$;
