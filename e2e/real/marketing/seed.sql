-- Datos de la suite E2E real del Marketing System. Lo aplica stack.mjs sobre una base desechable
-- recién migrada, después del seed de referencia (el plan 3 incluye las features 108-111 de
-- marketing) y de seed:admin (company 1, merchant 1 y el portal_admin, user 1). Ids fijos:
-- marketing-real.spec.ts compara los números de pantalla con esto.
--
-- Company 2 "Harbor Bistro Group" (USD, plan 3): merchants 2 Downtown y 3 Uptown.
-- Usuario de la prueba: admin@harborbistro-e2e.com (merchant_admin de Downtown, misma contraseña
-- que el portal_admin). Todo lo de Uptown (merchant 3) no debe verse nunca en pantalla.
--
-- Campañas de Downtown (7 visibles; la 8 está borrada):
--   DRAFT 2 (5 INAPP, 6 POPUP) · SCHEDULED 2 (3 PUSH, 4 EMAIL) · SENT 2 (1 EMAIL, 2 SMS) · CANCELLED 1 (7 SMS)
--   Canales: EMAIL 2 · SMS 2 · PUSH 1 · INAPP 1 · POPUP 1
-- Automations de Downtown: 1-4 (3 pausada), 5 borrada.
-- Automation actions: 9 de Downtown (8 activas, 1 borrada), 1 de Uptown.
-- Audiencia de Downtown: 10 filas (2 PENDING, 1 SENT, 2 DELIVERED, 1 OPENED, 2 CLICKED, 2 FAILED).
BEGIN;

INSERT INTO company (id, name, legal_name, status, email, phone, tax_id, address, city, state, country, base_currency) VALUES
  (2, 'Harbor Bistro Group', 'Harbor Bistro Group LLC', 'active', 'finance@harborbistro-e2e.com', '+1 415 555 0100', '94-1234567', '1 Embarcadero Center', 'San Francisco', 'California', 'United States', 'USD');

INSERT INTO company_subscription (company_id, plan_id, "startDate", "endDate", "renewalDate", status, payment_method) VALUES
  (2, 3, CURRENT_DATE - 30, CURRENT_DATE + 335, CURRENT_DATE + 335, 'active', 'card');

INSERT INTO merchant (id, name, email, phone, tax_id, address, city, state, country, timezone, status, "companyId") VALUES
  (2, 'Harbor Bistro Downtown', 'downtown@harborbistro-e2e.com', '+1 415 555 0101', '94-1234567', '100 Market Street', 'San Francisco', 'California', 'United States', 'America/Los_Angeles', 'active', 2),
  (3, 'Harbor Bistro Uptown', 'uptown@harborbistro-e2e.com', '+1 415 555 0102', '94-1234567', '2200 Fillmore Street', 'San Francisco', 'California', 'United States', 'America/Los_Angeles', 'active', 2);

-- Misma contraseña que el portal_admin (E2eMarketingOwner123!)
INSERT INTO users (id, username, email, password, role, scope, "isActive", "merchantId")
SELECT v.id, v.username, v.email, (SELECT password FROM users WHERE id = 1), v.role::users_role_enum, v.scope::users_scope_enum, true, v.merchant
  FROM (VALUES
    (2, 'laura_admin', 'admin@harborbistro-e2e.com', 'merchant_admin', 'merchant_web', 2),
    (3, 'tom_uptown', 'admin@harborbistro-uptown-e2e.com', 'merchant_admin', 'merchant_web', 3)
  ) AS v(id, username, email, role, scope, merchant);

INSERT INTO collaborator (id, user_id, merchant_id, name, role, status) VALUES
  (1, 2, 2, 'Laura Admin', 'manager', 'active'),
  (2, 3, 3, 'Tom Uptown', 'manager', 'active');

-- Clientes 1-6 de Downtown, 7 de Uptown
INSERT INTO customer (id, name, email, phone, document_id, address, city, state, country, "merchantId", "companyId") VALUES
  (1, 'Olivia Martinez', 'olivia@guests-e2e.com', '+1 415 555 0201', NULL, '10 Mission Street', 'San Francisco', 'California', 'United States', 2, 2),
  (2, 'Noah Kim', 'noah@guests-e2e.com', '+1 415 555 0202', NULL, '22 Howard Street', 'San Francisco', 'California', 'United States', 2, 2),
  (3, 'Emma Johnson', 'emma@guests-e2e.com', '+1 415 555 0203', NULL, '35 Folsom Street', 'San Francisco', 'California', 'United States', 2, 2),
  (4, 'Liam Chen', 'liam@guests-e2e.com', '+1 415 555 0204', NULL, '48 Harrison Street', 'San Francisco', 'California', 'United States', 2, 2),
  (5, 'Ava Patel', 'ava@guests-e2e.com', '+1 415 555 0205', NULL, '51 Bryant Street', 'San Francisco', 'California', 'United States', 2, 2),
  (6, 'Lucas Rossi', 'lucas@guests-e2e.com', '+1 415 555 0206', NULL, '67 Brannan Street', 'San Francisco', 'California', 'United States', 2, 2),
  (7, 'Uptown Guest', 'guest@uptown-e2e.com', '+1 415 555 0207', NULL, '3100 Fillmore Street', 'San Francisco', 'California', 'United States', 3, 2);

-- Campañas --------------------------------------------------------------------------------
INSERT INTO marketing_campaigns (id, merchant_id, name, channel, content, status, scheduled_at, created_at, updated_at) VALUES
  (1, 2, 'Spring Menu Launch', 'email',
      'Spring is here at Harbor Bistro! Discover our new seasonal menu with fresh asparagus risotto, wild salmon with lemon butter and a strawberry rhubarb tart. Book your table this week and enjoy a complimentary glass of prosecco.',
      'sent', NOW() - INTERVAL '10 days', NOW() - INTERVAL '14 days', NOW() - INTERVAL '10 days'),
  (2, 2, 'Happy Hour SMS Blast', 'sms', 'Happy hour 4-6pm today: 2x1 cocktails and half-price oysters. Show this SMS at the bar.',
      'sent', NOW() - INTERVAL '3 days', NOW() - INTERVAL '5 days', NOW() - INTERVAL '3 days'),
  (3, 2, 'Weekend Brunch Push', 'push', 'Brunch is back this weekend: bottomless mimosas and eggs benedict from 10am.',
      'scheduled', NOW() + INTERVAL '3 days', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'),
  (4, 2, 'Loyalty Double Points', 'email', 'Earn double loyalty points on every order next week. Members only.',
      'scheduled', NOW() + INTERVAL '7 days', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'),
  (5, 2, 'Chef Tasting Night', 'inapp', 'Join Chef Rivera for an exclusive seven-course tasting night. Limited seats.',
      'draft', NULL, NOW() - INTERVAL '12 hours', NOW() - INTERVAL '12 hours'),
  (6, 2, 'Exit Survey Popup', 'popup', 'How was your visit today? Tell us in 30 seconds and get 10% off your next order.',
      'draft', NULL, NOW() - INTERVAL '6 hours', NOW() - INTERVAL '6 hours'),
  (7, 2, 'Holiday Closure Notice', 'sms', 'Harbor Bistro Downtown will be closed on December 25th. Happy holidays!',
      'cancelled', NOW() - INTERVAL '20 days', NOW() - INTERVAL '25 days', NOW() - INTERVAL '21 days'),
  (8, 2, 'Old Promo (deleted)', 'email', 'This campaign was deleted and must never be shown.',
      'deleted', NULL, NOW() - INTERVAL '40 days', NOW() - INTERVAL '30 days'),
  (9, 3, 'Uptown Grand Opening', 'email', 'Uptown campaign: must never be shown to Downtown.',
      'sent', NOW() - INTERVAL '4 days', NOW() - INTERVAL '6 days', NOW() - INTERVAL '4 days');

-- Automations -----------------------------------------------------------------------------
INSERT INTO marketing_automations (id, merchant_id, name, trigger, action, action_payload, active, status, created_at, updated_at) VALUES
  (1, 2, 'Welcome New Diners', 'on_new_customer', 'send_email', '{"template_id":1,"subject":"Welcome to Harbor Bistro!"}', true, 'active', NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days'),
  (2, 2, 'Birthday Treat', 'birthday', 'assign_coupon', '{"coupon_code":"BDAY20","discount":20}', true, 'active', NOW() - INTERVAL '20 days', NOW() - INTERVAL '20 days'),
  (3, 2, 'Win-back Lapsed Guests', 'inactivity', 'send_sms', '{"days_inactive":60}', false, 'active', NOW() - INTERVAL '15 days', NOW() - INTERVAL '2 days'),
  (4, 2, 'Post-Order Thank You', 'on_order_paid', 'send_email', '{"template_id":4,"subject":"Thanks for dining with us"}', true, 'active', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days'),
  (5, 2, 'Legacy Segment Mover', 'on_order_paid', 'move_segment', NULL, false, 'deleted', NOW() - INTERVAL '60 days', NOW() - INTERVAL '45 days'),
  (6, 3, 'Uptown Welcome', 'on_new_customer', 'send_email', NULL, true, 'active', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days');

-- Pasos de las automations (delay en segundos: 0, 90, 300, 1800, 3600, 86400, 604800, NULL)
INSERT INTO marketing_automation_actions (id, automation_id, sequence, action_type, target_id, payload, delay_seconds, status, created_at) VALUES
  (1, 1, 1, 'send_email', NULL, '{"template_id":1}', 0, 'active', NOW() - INTERVAL '30 days'),
  (2, 1, 2, 'assign_coupon', 1, '{"coupon_code":"WELCOME10"}', 86400, 'active', NOW() - INTERVAL '30 days'),
  (3, 1, 3, 'add_to_segment', 2, NULL, 604800, 'active', NOW() - INTERVAL '30 days'),
  (4, 2, 1, 'assign_coupon', 3, '{"coupon_code":"BDAY20"}', 0, 'active', NOW() - INTERVAL '20 days'),
  (5, 2, 2, 'send_push', NULL, '{"title":"Happy birthday!"}', 3600, 'active', NOW() - INTERVAL '20 days'),
  (6, 3, 1, 'send_sms', NULL, '{"text":"We miss you! 15% off this week."}', 90, 'active', NOW() - INTERVAL '15 days'),
  (7, 3, 2, 'notify_manager', 2, NULL, 1800, 'deleted', NOW() - INTERVAL '15 days'),
  (8, 4, 1, 'send_email', NULL, '{"template_id":4}', 300, 'active', NOW() - INTERVAL '10 days'),
  (9, 4, 2, 'add_loyalty_points', NULL, '{"points":50}', NULL, 'active', NOW() - INTERVAL '10 days'),
  (10, 6, 1, 'webhook', NULL, '{"url":"https://uptown.example/hook"}', 0, 'active', NOW() - INTERVAL '5 days');

-- Audiencia -------------------------------------------------------------------------------
INSERT INTO marketing_campaign_audience (id, marketing_campaign_id, customer_id, status, sent_at, delivered_at, opened_at, clicked_at, error_message, created_at, updated_at) VALUES
  (1, 1, 1, 'clicked', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days' + INTERVAL '1 minute', NOW() - INTERVAL '9 days', NOW() - INTERVAL '9 days' + INTERVAL '5 minutes', NULL, NOW() - INTERVAL '10 days', NOW() - INTERVAL '9 days'),
  (2, 1, 2, 'opened', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days' + INTERVAL '2 minutes', NOW() - INTERVAL '8 days', NULL, NULL, NOW() - INTERVAL '10 days', NOW() - INTERVAL '8 days'),
  (3, 1, 3, 'delivered', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days' + INTERVAL '1 minute', NULL, NULL, NULL, NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days'),
  (4, 1, 4, 'failed', NOW() - INTERVAL '10 days', NULL, NULL, NULL, 'Mailbox unavailable: 550 5.1.1 user unknown (hard bounce)', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days'),
  (5, 1, 5, 'sent', NOW() - INTERVAL '10 days', NULL, NULL, NULL, NULL, NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days'),
  (6, 2, 1, 'delivered', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days' + INTERVAL '10 seconds', NULL, NULL, NULL, NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
  (7, 2, 2, 'failed', NOW() - INTERVAL '3 days', NULL, NULL, NULL, 'Carrier rejected the message: invalid phone number', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
  (8, 2, 6, 'clicked', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days' + INTERVAL '8 seconds', NOW() - INTERVAL '3 days' + INTERVAL '1 hour', NOW() - INTERVAL '3 days' + INTERVAL '2 hours', NULL, NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
  (9, 3, 1, 'pending', NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'),
  (10, 3, 2, 'pending', NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'),
  (11, 9, 7, 'delivered', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days' + INTERVAL '1 minute', NULL, NULL, NULL, NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days');

-- Message logs ----------------------------------------------------------------------------
-- Downtown: 12 visibles (la 13 está borrada; la 14 es de Uptown).
--   Canales: EMAIL 5 · SMS 3 · PUSH 2 · INAPP 2
--   Estados: SENT 2 · DELIVERED 4 · OPENED 2 · CLICKED 2 · BOUNCED 2
--   Origen: campaña 8 · automatización 4 · 3 logs con más de 90 días (para PURGE ARCHIVED LOGS)
INSERT INTO marketing_message_logs (id, campaign_id, automation_id, customer_id, channel, status, sent_at, metadata, record_status, created_at, updated_at) VALUES
  (1, 1, NULL, 1, 'email', 'clicked', NOW() - INTERVAL '10 days', '{"subject":"Spring Menu Launch","provider":{"name":"sendgrid","messageId":"sg-0001","response":{"code":250,"text":"OK queued"}},"links":["https://harborbistro.example/menu","https://harborbistro.example/book"],"utm":{"source":"email","campaign":"spring-menu"}}', 'active', NOW() - INTERVAL '10 days', NOW() - INTERVAL '9 days'),
  (2, 1, NULL, 2, 'email', 'opened', NOW() - INTERVAL '10 days', '{"subject":"Spring Menu Launch","provider":{"name":"sendgrid","messageId":"sg-0002"},"opens":2}', 'active', NOW() - INTERVAL '10 days', NOW() - INTERVAL '8 days'),
  (3, 1, NULL, 3, 'email', 'delivered', NOW() - INTERVAL '10 days', '{"subject":"Spring Menu Launch"}', 'active', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days'),
  (4, 1, NULL, 4, 'email', 'bounced', NOW() - INTERVAL '10 days', '{"subject":"Spring Menu Launch","bounce":{"type":"hard","smtp":"550 5.1.1 The email account that you tried to reach does not exist. Please try double-checking the recipient email address for typos or unnecessary spaces."}}', 'active', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days'),
  (5, 2, NULL, 1, 'sms', 'delivered', NOW() - INTERVAL '3 days', '{"gateway":"twilio","sid":"SM000005","segments":1}', 'active', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
  (6, 2, NULL, 2, 'sms', 'bounced', NOW() - INTERVAL '3 days', 'Carrier rejected the message: invalid phone number (error 21211)', 'active', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
  (7, 2, NULL, 6, 'sms', 'clicked', NOW() - INTERVAL '3 days', '{"gateway":"twilio","sid":"SM000007","shortLink":"https://hb.example/s/happy"}', 'active', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
  (8, 7, NULL, 5, 'push', 'sent', NOW() - INTERVAL '120 days', NULL, 'active', NOW() - INTERVAL '120 days', NOW() - INTERVAL '120 days'),
  (9, NULL, 1, 5, 'email', 'delivered', NOW() - INTERVAL '95 days', '{"template_id":1,"subject":"Welcome to Harbor Bistro!"}', 'active', NOW() - INTERVAL '95 days', NOW() - INTERVAL '95 days'),
  (10, NULL, 2, 3, 'push', 'opened', NOW() - INTERVAL '200 days', '{"title":"Happy birthday!","coupon":"BDAY20"}', 'active', NOW() - INTERVAL '200 days', NOW() - INTERVAL '200 days'),
  (11, NULL, 4, 6, 'inapp', 'delivered', NOW() - INTERVAL '1 day', '{"template_id":4,"placement":"order-confirmation","variants":[{"id":"a","weight":50},{"id":"b","weight":50}]}', 'active', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'),
  (12, NULL, 4, 4, 'inapp', 'sent', NOW() - INTERVAL '2 hours', '[]', 'active', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '2 hours'),
  (13, 1, NULL, 6, 'email', 'delivered', NOW() - INTERVAL '10 days', '{"subject":"deleted"}', 'deleted', NOW() - INTERVAL '10 days', NOW() - INTERVAL '5 days'),
  (14, 9, NULL, 7, 'email', 'delivered', NOW() - INTERVAL '4 days', '{"subject":"Uptown only"}', 'active', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days');

-- Cupones, órdenes y redenciones ----------------------------------------------------------
INSERT INTO marketing_coupons (id, merchant_id, code, type, amount, percentage, max_uses, max_uses_per_customer, valid_from, valid_until, min_order_amount, applies_to, status, created_at, updated_at) VALUES
  (1, 2, 'WELCOME10', 'fixed', 10.00, NULL, 500, 1, NOW() - INTERVAL '60 days', NOW() + INTERVAL '60 days', 20.00, 'order', 'active', NOW() - INTERVAL '60 days', NOW() - INTERVAL '60 days'),
  (2, 2, 'BDAY20', 'percentage', NULL, 20, NULL, 1, NOW() - INTERVAL '60 days', NOW() + INTERVAL '300 days', NULL, 'order', 'active', NOW() - INTERVAL '60 days', NOW() - INTERVAL '60 days'),
  (3, 2, 'HAPPY5', 'fixed', 5.00, NULL, NULL, NULL, NOW() - INTERVAL '30 days', NULL, NULL, 'order', 'active', NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days'),
  (4, 3, 'UPTOWN12', 'fixed', 12.00, NULL, NULL, NULL, NULL, NULL, NULL, 'order', 'active', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days');

-- Órdenes 1-6 de Downtown (collaborator 1), 7 de Uptown.
--   3 cancelada · 4 con discount_total (3.00) menor que lo redimido (5.00) · 5 es de la clienta 1
--   pero la redención dice cliente 6 · 6 redimida dos veces con WELCOME10.
INSERT INTO orders (id, merchant_id, collaborator_id, type, status, customer_id, order_number, subtotal, tax_total, discount_total, tip_total, total, paid_total, balance_due, is_paid, created_at, closed_at, updated_at) VALUES
  (1, 2, 1, 'dine_in', 'paid', 1, 'D-1001', 58.00, 4.40, 10.00, 0, 52.40, 52.40, 0, true, NOW() - INTERVAL '9 days', NOW() - INTERVAL '9 days', NOW() - INTERVAL '9 days'),
  (2, 2, 1, 'take_out', 'paid', 2, 'D-1002', 42.50, 3.40, 8.50, 0, 37.40, 37.40, 0, true, NOW() - INTERVAL '8 days', NOW() - INTERVAL '8 days', NOW() - INTERVAL '8 days'),
  (3, 2, 1, 'dine_in', 'cancelled', 3, 'D-1003', 25.00, 2.00, 5.00, 0, 22.00, 0, 0, false, NOW() - INTERVAL '6 days', NULL, NOW() - INTERVAL '6 days'),
  (4, 2, 1, 'dine_in', 'paid', 4, 'D-1004', 30.00, 2.40, 3.00, 0, 29.40, 29.40, 0, true, NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days'),
  (5, 2, 1, 'delivery', 'paid', 1, 'D-1005', 78.75, 6.30, 15.75, 0, 69.30, 69.30, 0, true, NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days'),
  (6, 2, 1, 'dine_in', 'paid', 5, 'D-1006', 64.00, 5.12, 20.00, 0, 49.12, 49.12, 0, true, NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'),
  (7, 3, 2, 'dine_in', 'paid', 7, 'U-2001', 40.00, 3.20, 12.00, 0, 31.20, 31.20, 0, true, NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days');

-- Redenciones de Downtown: 7 activas (SUM discount_applied = 64.25), la 8 borrada; la 9 es de Uptown.
INSERT INTO marketing_coupon_redemptions (id, coupon_id, order_id, customer_id, redeemed_at, discount_applied, status, created_at, updated_at) VALUES
  (1, 1, 1, 1, NOW() - INTERVAL '9 days', 10.00, 'active', NOW() - INTERVAL '9 days', NOW() - INTERVAL '9 days'),
  (2, 2, 2, 2, NOW() - INTERVAL '8 days', 8.50, 'active', NOW() - INTERVAL '8 days', NOW() - INTERVAL '8 days'),
  (3, 3, 3, 3, NOW() - INTERVAL '6 days', 5.00, 'active', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days'),
  (4, 3, 4, 4, NOW() - INTERVAL '5 days', 5.00, 'active', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days'),
  (5, 2, 5, 6, NOW() - INTERVAL '4 days', 15.75, 'active', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days'),
  (6, 1, 6, 5, NOW() - INTERVAL '2 days', 10.00, 'active', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'),
  (7, 1, 6, 5, NOW() - INTERVAL '2 days' + INTERVAL '1 minute', 10.00, 'active', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'),
  (8, 1, 2, 2, NOW() - INTERVAL '8 days', 0.10, 'deleted', NOW() - INTERVAL '8 days', NOW() - INTERVAL '7 days'),
  (9, 4, 7, 7, NOW() - INTERVAL '3 days', 12.00, 'active', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days');

-- Segmentos y reglas ----------------------------------------------------------------------
-- Downtown: 5 visibles (3 automatic, 2 manual; la 6 está borrada; la 7 es de Uptown).
INSERT INTO marketing_segments (id, merchant_id, name, type, status, created_at, updated_at) VALUES
  (1, 2, 'San Francisco Locals', 'automatic', 'active', NOW() - INTERVAL '40 days', NOW() - INTERVAL '10 days'),
  (2, 2, 'VIP Diners', 'manual', 'active', NOW() - INTERVAL '35 days', NOW() - INTERVAL '5 days'),
  (3, 2, 'Lapsed Guests', 'automatic', 'active', NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days'),
  (4, 2, 'Gmail Subscribers', 'automatic', 'active', NOW() - INTERVAL '20 days', NOW() - INTERVAL '20 days'),
  (5, 2, 'Weekend brunch regulars who booked at least twice during the spring tasting menu season', 'manual', 'active', NOW() - INTERVAL '3 days', NOW() - INTERVAL '1 day'),
  (6, 2, 'Old Segment (deleted)', 'manual', 'deleted', NOW() - INTERVAL '90 days', NOW() - INTERVAL '60 days'),
  (7, 3, 'Uptown Regulars', 'automatic', 'active', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days');

INSERT INTO marketing_segment_rules (id, segment_id, field, operator, value, status, created_at, updated_at) VALUES
  (1, 1, 'city', '=', 'San Francisco', 'active', NOW() - INTERVAL '40 days', NOW() - INTERVAL '40 days'),
  (2, 2, 'name', 'IN', 'Olivia Martinez, Noah Kim', 'active', NOW() - INTERVAL '35 days', NOW() - INTERVAL '35 days'),
  (3, 4, 'email', 'LIKE', '%@gmail.com', 'active', NOW() - INTERVAL '20 days', NOW() - INTERVAL '20 days'),
  (4, 5, 'email', 'LIKE', '%guests-e2e.com', 'active', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
  (5, 5, 'name', '!=', 'Lucas Rossi', 'active', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
  (6, 3, 'city', '=', 'Oakland', 'deleted', NOW() - INTERVAL '30 days', NOW() - INTERVAL '29 days'),
  (7, 7, 'city', '=', 'San Francisco', 'active', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days');

-- Secuencias -------------------------------------------------------------------------------
SELECT setval(pg_get_serial_sequence('company', 'id'), (SELECT MAX(id) FROM company));
SELECT setval(pg_get_serial_sequence('merchant', 'id'), (SELECT MAX(id) FROM merchant));
SELECT setval(pg_get_serial_sequence('users', 'id'), (SELECT MAX(id) FROM users));
SELECT setval(pg_get_serial_sequence('collaborator', 'id'), (SELECT MAX(id) FROM collaborator));
SELECT setval(pg_get_serial_sequence('customer', 'id'), (SELECT MAX(id) FROM customer));
SELECT setval(pg_get_serial_sequence('marketing_campaigns', 'id'), (SELECT MAX(id) FROM marketing_campaigns));
SELECT setval(pg_get_serial_sequence('marketing_automations', 'id'), (SELECT MAX(id) FROM marketing_automations));
SELECT setval(pg_get_serial_sequence('marketing_automation_actions', 'id'), (SELECT MAX(id) FROM marketing_automation_actions));
SELECT setval(pg_get_serial_sequence('marketing_campaign_audience', 'id'), (SELECT MAX(id) FROM marketing_campaign_audience));
SELECT setval(pg_get_serial_sequence('marketing_message_logs', 'id'), (SELECT MAX(id) FROM marketing_message_logs));
SELECT setval(pg_get_serial_sequence('marketing_coupons', 'id'), (SELECT MAX(id) FROM marketing_coupons));
SELECT setval(pg_get_serial_sequence('orders', 'id'), (SELECT MAX(id) FROM orders));
SELECT setval(pg_get_serial_sequence('marketing_coupon_redemptions', 'id'), (SELECT MAX(id) FROM marketing_coupon_redemptions));
SELECT setval(pg_get_serial_sequence('marketing_segments', 'id'), (SELECT MAX(id) FROM marketing_segments));
SELECT setval(pg_get_serial_sequence('marketing_segment_rules', 'id'), (SELECT MAX(id) FROM marketing_segment_rules));

COMMIT;
