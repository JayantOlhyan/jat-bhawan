# SEO ranking plan: Jat Bhawan, Najafgarh

What the site needs to rank, page by page and off the site. The code side is done;
almost everything left is outside the code. Written 6 December 2026, before launch.

## What people search, and who ranks today

| Search | Who ranks now | What wins it |
|---|---|---|
| Jat Bhawan Najafgarh / जाट भवन नजफगढ़ | Nobody: no page about the Bhawan exists yet, only a bare Maps entry ("Jat Bhawan", plus code V7RP+4WW) | Launch + Google Business Profile. Should be #1 within weeks of indexing |
| Jat Samaj Najafgarh | Wikipedia / Jatland pages about the town | The site (the domain carries the name) + a few mentions from community pages |
| marriage hall / banquet hall in Najafgarh, बारात घर नजफगढ़ | Listing sites: WedMeGood, VenueLook, WeddingWire, Weddingz | The **map pack** (Google Business Profile + reviews) and **being listed on those same sites**. The site's own page ranks below the listing sites for a long time; that is normal for any single venue |
| community hall Najafgarh | DDA booking portal + listing sites | Same as above |

No tool can promise #1 for every search. The branded searches are winnable fast; the
"hall in Najafgarh" searches are won mostly in Google Maps, not in the blue links.

## Target keyword per page (in the code now)

| Page | Primary | Also covers |
|---|---|---|
| /hi, /en (home) | Jat Bhawan Najafgarh | Jat Samaj Najafgarh, जाट समाज नजफगढ़ |
| /hall | marriage hall in Najafgarh / नजफगढ़ में विवाह हॉल | community hall, बारात घर, wedding/bhaat venue, South West Delhi |
| /contact | Jat Bhawan Najafgarh address / phone | directions |
| /about | about Jat Bhawan / Jat Samaj Najafgarh | trust, history |
| /donate, /donors | donate to Jat Bhawan | donor list |
| /gallery | Jat Bhawan photos | hall, rooms, terrace |

## 1. Before launch (blocks everything)

1. Replace placeholders with the office's real facts: address and a landmark, phone,
   email, hours, hall capacity, rates, facilities, rules. The hall page's questions
   (`Hall.faq` in `messages/*.json`, or Admin → Website text) need four answers confirmed.
2. Launch switch: in Netlify set `NEXT_PUBLIC_SITE_URL=https://jat-samaj-najafgarh.in`
   and `NEXT_PUBLIC_SITE_INDEXABLE=true`, then redeploy.
3. Search Console (already verified): submit `/sitemap.xml`, request indexing of
   `/hi`, `/en`, `/hi/hall`, `/en/hall`.
4. Bing Webmaster Tools: import from Search Console, submit the sitemap
   (feeds Bing, Copilot and ChatGPT search).

## 2. Google Business Profile (the biggest lever for "hall in Najafgarh")

- Search Maps for "Jat Bhawan Najafgarh" first. If a listing already exists, **claim it**
  rather than creating a second one.
- Primary category: *Wedding venue* (or *Banquet hall*); secondary: *Community center*,
  *Event venue*. Name exactly "Jat Bhawan" (no keywords stuffed into the name).
- Website: `https://jat-samaj-najafgarh.in/hi/hall`. Same address and phone as the site.
- 15+ real photos (hall, entrance, parking, rooms, terrace, stage), hours, description
  in Hindi and English, booking link.
- Reviews: ask every family after their function (a QR card at the office desk). Reply
  to every review within two days. Aim for 2+ new reviews a month.
- Post monthly: free dates in wedding season, samaj events, inauguration news.

## 3. Listings (these already rank for the hall searches)

Same name, address and phone on each:
- WedMeGood, VenueLook, WeddingWire, Weddingz (free venue listings)
- Justdial, Sulekha
- Bing Places, Apple Business Connect

## 4. Links and mentions

- Ask village and gotra associations, the Jat Mahasabha's Delhi unit and member
  businesses to link to the site.
- Local news (Navbharat Times, Dainik Jagran Delhi pages) about the inauguration or a
  samaj event, with a link.
- Jatland.com has a Najafgarh page: add the Bhawan there with a link.
- Share the site on the samaj's WhatsApp groups and social pages; add those profiles to
  the trust settings so they appear as `sameAs` in the schema.

## 5. AI answers (ChatGPT, Perplexity, Gemini, AI Overviews)

Done in code: AI crawlers allowed at launch, `llms.txt` + `llms-full.txt`, standalone
answers on the hall page. Left: real facts (step 1), and mentions on other sites (step 4)
— AI tools repeat what several sources agree on. After launch, ask each tool
"marriage hall in Najafgarh" and "what is Jat Bhawan Najafgarh" once a month and note
whether the Bhawan appears.

## 6. Measure (monthly)

- Search Console → Performance: clicks for "jat bhawan" queries vs. "hall najafgarh"
  queries. Non-branded clicks growing = real progress.
- Business Profile → Performance: calls, direction requests, website clicks.
- GA4: hall enquiries submitted (`hall_enquiry`), donations (`donation_complete`).

**How to know it failed:** three months after launch, if "Jat Bhawan Najafgarh" doesn't
show the site and the Maps listing at the top, check indexing in Search Console and the
Business Profile's verification first.
