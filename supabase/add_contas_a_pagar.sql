-- Contas a pagar (evolução dos custos fixos): código de barras, boleto
-- anexado e data em que foi paga. As contas "fixas" são as recorrentes; as
-- "avulsas" são as não recorrentes — usa a mesma tabela custos_fixos.
alter table public.custos_fixos
  add column if not exists codigo_barras text not null default '',
  add column if not exists boleto_path text,
  add column if not exists boleto_nome text,
  add column if not exists pago_em date;

-- Avisos no celular dos admins, usados pelo job diário (/api/alertas):
--  * contas que vencem em 3 dias;
--  * contas que vencem hoje;
--  * um resumo das contas vencidas e ainda não pagas.
-- Reaproveita a checagem de segredo de alertas_financeiros_hoje (se o segredo
-- estiver errado, ela dispara o erro 'não autorizado').
create or replace function public.alertas_contas_pagar(p_secret text)
returns table (titulo text, descricao text, valor numeric, link text)
language plpgsql
security definer
set search_path = public
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  perform 1 from public.alertas_financeiros_hoje(p_secret);
  return query
    select ('Vence em 3 dias: ' || cf.nome)::text,
           (cf.regiao || ' · ' || to_char(cf.data_vencimento, 'DD/MM'))::text,
           cf.valor::numeric,
           '/contas-a-pagar'::text
    from public.custos_fixos cf
    where cf.status = 'pendente' and cf.data_vencimento = hoje + 3
    union all
    select ('Hoje é dia de pagar: ' || cf.nome)::text,
           cf.regiao::text,
           cf.valor::numeric,
           '/contas-a-pagar'::text
    from public.custos_fixos cf
    where cf.status = 'pendente' and cf.data_vencimento = hoje
    union all
    select (count(*) || case when count(*) = 1 then ' conta vencida' else ' contas vencidas' end)::text,
           'Ainda não marcadas como pagas'::text,
           sum(cf.valor)::numeric,
           '/contas-a-pagar?filtro=vencidas'::text
    from public.custos_fixos cf
    where cf.status = 'pendente' and cf.data_vencimento < hoje
    having count(*) > 0;
end;
$$;
