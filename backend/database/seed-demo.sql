USE bloodconnect;

-- Optional local development record only. Replace it with verified hospital data.
INSERT INTO hospitals (name, address, city, state, phone, is_verified, is_active)
VALUES ('Demo Blood Donation Centre', 'Replace with a verified address', 'Pune', 'Maharashtra', NULL, FALSE, TRUE);
