-- Dados do Farol por conta (conta criada automaticamente em cada aparelho).
--
-- Os contatos de emergência e o perfil pertencem a UM usuário (`user_id` = id do
-- Better Auth, TEXT). Toda leitura e escrita no servidor filtra por esse id
-- verificado. Apagar o usuário apaga tudo (on delete cascade).

create table if not exists farol_profile (
  user_id text primary key references "user" ("id") on delete cascade,
  owner_name text not null default '',
  police_number text not null default '190',
  updated_at timestamptz not null default now()
);

create table if not exists farol_contacts (
  user_id text not null references "user" ("id") on delete cascade,
  position smallint not null check (position between 0 and 4),
  name text not null default '',
  phone text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, position)
);
