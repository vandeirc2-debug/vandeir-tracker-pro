INSERT INTO public.bookmaker_aliases (user_id, bookmaker_id, alias, kind)
SELECT b.user_id, b.id, seed.alias, seed.kind
FROM (VALUES
  ('Betano', 'betano.com', 'domain'),
  ('Betano', 'br.betano.com', 'domain'),
  ('Betano', 'Betano Brasil', 'label'),
  ('Bet365', 'bet365.com', 'domain'),
  ('Bet365', 'bet365.bet.br', 'domain'),
  ('Bet365', 'bet 365', 'label'),
  ('Superbet', 'superbet.com', 'domain'),
  ('Superbet', 'superbet.bet.br', 'domain'),
  ('Superbet', 'Super Bet', 'label'),
  ('KTO', 'kto.com', 'domain'),
  ('KTO', 'kto.bet.br', 'domain'),
  ('KTO', 'KTO Brasil', 'label'),
  ('Novibet', 'novibet.com', 'domain'),
  ('Novibet', 'novibet.bet.br', 'domain'),
  ('Novibet', 'Novi Bet', 'label'),
  ('Betfair', 'betfair.com', 'domain'),
  ('Betfair', 'betfair.bet.br', 'domain'),
  ('Betfair', 'Betfair Exchange', 'label'),
  ('Esportiva', 'esportivabet.com', 'domain'),
  ('Esportiva', 'esportiva.bet.br', 'domain'),
  ('Esportiva', 'Esportiva Bet', 'label'),
  ('Esportiva', 'ESPORTIVAVIP', 'label'),
  ('BETesporte', 'betesporte.com', 'domain'),
  ('BETesporte', 'betesporte.bet.br', 'domain'),
  ('BETesporte', 'Betersporte', 'label'),
  ('Pitaco', 'reidopitaco.com', 'domain'),
  ('Pitaco', 'reidopitaco.bet.br', 'domain'),
  ('Pitaco', 'Rei do Pitaco', 'label')
) AS seed(canonical, alias, kind)
JOIN public.bookmakers b
  ON public.normalize_name(b.name) = public.normalize_name(seed.canonical)
ON CONFLICT (user_id, kind, alias_key) DO NOTHING;