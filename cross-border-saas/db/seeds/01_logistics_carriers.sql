-- Seed: logistics carriers (global table)
INSERT INTO logistics_carriers (code, name, api_endpoint, status) VALUES
  ('4px',         '4PX Express',     'https://api.4px.com',         'active'),
  ('yunexpress',  'YunExpress',      'https://api.yunexpress.com',  'active')
ON DUPLICATE KEY UPDATE name = VALUES(name);
