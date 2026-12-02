insert into platform_settings (key, value) values
  ('fee_kobo', '700000'),
  ('fee_version', '2026.1'),
  ('min_age', '18'),
  ('require_artwork_review', 'false'),
  ('require_seller_approval', 'false'),
  ('contact_email', 'hello@threefingers.art'),
  ('contact_phone', '+234 1 700 3464'),
  ('contact_address', '14 Breadfruit Lane, Lagos Island, Lagos'),
  ('low_value_policy', 'A work priced at or below the studio fee cannot be listed or sold. The fee is deducted from the artist after a verified sale. A full refund reverses the fee and the artist earnings. Historical sales keep the fee that applied on the day they were paid.')
on conflict (key) do nothing;

insert into categories (id, slug, name) values
  ('cat_digital', 'digital', 'Digital Art'),
  ('cat_handmade', 'handmade', 'Handmade Art')
on conflict (id) do nothing;

insert into profiles (
  user_id, role, is_admin, username, first_name, last_name, display_name,
  age, sex, location, address, phone, bio, share_phone, seller_status,
  bank_name, bank_account_name, bank_account_number, is_sample, created_at
) values
  ('seed_ada', 'seller', false, 'ada_okoye', 'Ada', 'Okoye', 'Ada Okoye',
    34, 'Female', 'Lagos', 'Sample studio address, Lagos', '08030000001',
    'Digital paintings of water, night, and heat. Sample studio — the works are real listings you can buy in this preview.',
    false, 'approved', 'GTBank', 'Ada Okoye', '0123456789', true, now() - interval '80 days'),
  ('seed_ngozi', 'seller', false, 'ngozi_eze', 'Ngozi', 'Eze', 'Ngozi Eze',
    41, 'Female', 'Enugu', 'Sample studio address, Enugu', '08030000002',
    'Stoneware and handmade paper from a small Enugu studio. Sample artist, clearly marked.',
    false, 'approved', 'Zenith Bank', 'Ngozi Eze', '2233445566', true, now() - interval '70 days'),
  ('seed_kunle', 'seller', false, 'kunle_studio', 'Kunle', 'Balogun', 'Kunle Balogun',
    38, 'Male', 'Ibadan', 'Sample studio address, Ibadan', '08030000003',
    'Indigo cloth and cast brass. Sample studio used to show handmade work.',
    false, 'approved', 'Access Bank', 'Kunle Balogun', '3344556677', true, now() - interval '60 days'),
  ('seed_tari', 'seller', false, 'tari_m', 'Tari', 'Mohammed', 'Tari Mohammed',
    29, 'Prefer not to say', 'Abuja', 'Sample studio address, Abuja', '08030000004',
    'Landscapes and quiet rooms, painted digitally. Sample studio.',
    false, 'approved', 'UBA', 'Tari Mohammed', '4455667788', true, now() - interval '50 days')
on conflict (user_id) do nothing;

insert into seller_agreements (id, user_id, version, fee_kobo, accepted_terms, explicit_consent, accepted_at)
values
  ('agr_ada', 'seed_ada', '2026.1', 700000,
    'I authorize Three Fingers to deduct a studio fee of 700000 kobo from every successfully completed sale.',
    true, now() - interval '80 days'),
  ('agr_ngozi', 'seed_ngozi', '2026.1', 700000,
    'I authorize Three Fingers to deduct a studio fee of 700000 kobo from every successfully completed sale.',
    true, now() - interval '70 days'),
  ('agr_kunle', 'seed_kunle', '2026.1', 700000,
    'I authorize Three Fingers to deduct a studio fee of 700000 kobo from every successfully completed sale.',
    true, now() - interval '60 days'),
  ('agr_tari', 'seed_tari', '2026.1', 700000,
    'I authorize Three Fingers to deduct a studio fee of 700000 kobo from every successfully completed sale.',
    true, now() - interval '50 days')
on conflict (id) do nothing;

insert into artworks (
  id, seller_id, category_id, title, description, price_kobo, location, image_url,
  dimensions, medium, creation_year, availability, status, featured, rights_confirmed, created_at
) values
  ('art_lagoon', 'seed_ada', 'cat_digital', 'Lagoon Night',
    'A single-edition digital painting of water after dark. Indigo laid in thick passes, with small amber lights left as the only warmth. Delivered as a high-resolution file after payment is verified.',
    8600000, 'Lagos', '/art/lagoon.jpg', '4000 × 5334 px', 'Digital painting', 2025, 'Unique file',
    'published', true, true, now() - interval '18 days'),
  ('art_vessels', 'seed_ngozi', 'cat_handmade', 'Three Vessels',
    'A set of three stoneware vessels thrown and fired in Enugu. The glaze moves from clay red through cream to a moss rim. One physical set. It ships within Nigeria after the sale is verified.',
    5400000, 'Enugu', '/art/vessels.jpg', 'Each 18–26 cm tall', 'Stoneware', 2024, 'Unique set',
    'published', true, true, now() - interval '16 days'),
  ('art_adire', 'seed_kunle', 'cat_handmade', 'Indigo Study No. 4',
    'Resist-dyed cotton, stretched and framed. The geometry is drawn by hand, so the lines wander. One textile. Collection from Ibadan or delivery arranged with the buyer.',
    4500000, 'Abeokuta', '/art/adire.jpg', '70 × 90 cm framed', 'Indigo resist on cotton', 2025, 'Unique textile',
    'published', false, true, now() - interval '14 days'),
  ('art_harmattan', 'seed_tari', 'cat_digital', 'Harmattan Hour',
    'Dust light over low hills, painted digitally from memory of the road north of Abuja. A single edition file, not a print run.',
    3200000, 'Abuja', '/art/harmattan.jpg', '3600 × 4800 px', 'Digital painting', 2026, 'Unique file',
    'published', true, true, now() - interval '11 days'),
  ('art_brass', 'seed_kunle', 'cat_handmade', 'Brass Fragment',
    'A small cast-brass form, meant to be turned in the hand. One sculpture. The surface is left unfinished where the mould broke.',
    12000000, 'Ibadan', '/art/brass.jpg', '22 × 14 × 11 cm', 'Cast brass', 2023, 'Unique sculpture',
    'published', false, true, now() - interval '9 days'),
  ('art_river', 'seed_ngozi', 'cat_handmade', 'River Paper',
    'Handmade paper collage of a winding river. Fibres, copper thread, and moss pigment. One sheet, framed in pale wood.',
    2800000, 'Onitsha', '/art/river.jpg', '50 × 70 cm', 'Handmade paper collage', 2025, 'Unique work',
    'published', false, true, now() - interval '7 days'),
  ('art_coral', 'seed_ada', 'cat_digital', 'Coral Index',
    'An abstract file built like a reef: clay, blush, and ink. Printed editions are not offered. The buyer receives the master file.',
    6100000, 'Lagos', '/art/coral.jpg', '4200 × 5600 px', 'Digital print file', 2026, 'Unique file',
    'published', false, true, now() - interval '4 days'),
  ('art_studio', 'seed_tari', 'cat_digital', 'Studio Window',
    'A quiet room with one painting on the easel. Digital, single edition. The file is yours after the payment is verified on our server.',
    1850000, 'Kaduna', '/art/studio.jpg', '3200 × 4267 px', 'Digital painting', 2026, 'Unique file',
    'published', false, true, now() - interval '1 day')
on conflict (id) do nothing;

insert into artwork_images (id, artwork_id, url, sort_order) values
  ('img_lagoon', 'art_lagoon', '/art/lagoon.jpg', 0),
  ('img_vessels', 'art_vessels', '/art/vessels.jpg', 0),
  ('img_adire', 'art_adire', '/art/adire.jpg', 0),
  ('img_harmattan', 'art_harmattan', '/art/harmattan.jpg', 0),
  ('img_brass', 'art_brass', '/art/brass.jpg', 0),
  ('img_river', 'art_river', '/art/river.jpg', 0),
  ('img_coral', 'art_coral', '/art/coral.jpg', 0),
  ('img_studio', 'art_studio', '/art/studio.jpg', 0)
on conflict (id) do nothing;
