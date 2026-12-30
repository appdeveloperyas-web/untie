-- stands in for pg_net in tests: it writes down what would be sent
create schema net;
create table net.sent(id bigserial primary key, url text, body jsonb);
create function net.http_post(url text, body jsonb default '{}') returns bigint language sql as $$ insert into net.sent(url, body) values (url, body) returning id $$;
