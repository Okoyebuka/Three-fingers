-- Three Fingers seller fee update: NGN 50,000 per completed sale.
-- Existing seller agreements are intentionally preserved so sellers must explicitly
-- accept the new fee before listing/selling under the updated terms.
insert into platform_settings (key, value)
values ('fee_kobo', '5000000')
on conflict (key) do update set value = excluded.value;

insert into platform_settings (key, value)
values ('fee_version', '2026.2')
on conflict (key) do update set value = excluded.value;
