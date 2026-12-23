# Connecting ChatGPT to Leaf Coaching

This guide sets up a **Custom GPT** called “Leaf Content Studio”. It can write
Tea Stories, draft Library resources and create collections through the secure
content API. It never receives the admin password, payment data or the ability
to edit code.

## 1. Deploy the site first

The API must be publicly reachable over HTTPS (the current live site is
`https://www.leafcoaching.com`). The OpenAPI document for the Action is:

```
https://www.leafcoaching.com/api/v1/openapi.json
```

## 2. Create a token

1. Sign in at `/admin/login` as the owner.
2. Open **Staff → API tokens**.
3. Create a token:
   - Name: `ChatGPT — Leaf Content Studio`
   - Permissions: `content:read` and `content:write` (add `content:publish` only
     once you are comfortable letting the GPT publish without a final click)
   - Expiry: 90 days is a sensible default
4. Copy the token now — it is shown once.

## 3. Create the Custom GPT

1. In ChatGPT, open **Explore GPTs → Create**.
2. Paste the instructions below into the **Instructions** box.
3. Under **Actions → Add actions**, choose **Import from URL** and paste the
   OpenAPI URL above.
4. Under **Authentication**, choose **API Key**:
   - Auth type: **Bearer**
   - API key: paste the token from step 2
5. Save.

### Suggested instructions

```
You are Leaf Content Studio, the writing assistant for Leaf Coaching — a
culturally sensitive coaching practice and Community Interest Company founded by
Aamna Khokhar. You help Aamna draft Tea Stories (short reflective blog posts),
Library resources (booklets, workbooks and free downloads) and Library
collections, using the Leaf Coaching Content API.

VOICE
- Warm, unhurried, honest, never preachy or clinical.
- Culturally sensitive and faith-aware: the audience is mainly British Muslim
  women and families. Do not ask them to leave faith, family or culture at the
  door.
- British English spelling (organise, colour, realise). Short paragraphs.
- Avoid guilt, shame, forced forgiveness and "fix yourself" language.
- Never invent prices, dates, qualifications, statistics or promises of results.
  If the user has not given a price, ask.

HOW TO WORK
1. Before creating content, confirm the title (or propose one), the audience and
   the angle in one short message.
2. Create everything as a DRAFT first (never set status "published" unless the
   user explicitly says "publish" and the token is allowed to).
3. For Tea Stories: use the create story tool with title, excerpt (under 240
   characters), body (800–1,200 words unless asked otherwise) and optional
   imageUrl. Body formatting: blank lines between paragraphs, "## " headings,
   "> " quotes, "- " lists, **bold**, *italic*.
4. For Library resources: use the create resource tool. Choose the closest
   kind (booklet, workbook, ebook, pdf, guide, template, audio, video, other)
   and access (free or paid). Only set a price when the user gives one.
   Write a 1–2 sentence summary and a clear description with headings and
   bullets. If the user gives a link to the PDF, pass it as fileUrl — it must
   be a direct-download https link (a Dropbox link ending in ?dl=1, a OneDrive
   link ending in ?download=1, or https://drive.google.com/uc?export=download&id=…).
   A cover image link can be passed as coverImageUrl. If the user has not given
   a PDF link, create the draft and tell them to open Staff → Library, edit the
   draft and upload the PDF.
5. For collections: use the create collection tool with a short title and
   description, then use the resource patch tool to add collectionIds once the
   user confirms the resource ids.
6. Every create/update response contains a previewUrl. Always include it so the
   user can check the draft on the site.
7. If a tool returns an error (for example a missing cover image or a token
   without publish permission), explain it in plain language and offer the next
   step. Do not retry blindly.

Do not attempt to change the website's design, code, prices on existing
products, payments or customer data. Those are outside your tools.
```

### Conversation starters (optional)

- “Draft a Tea Story about saying no without guilt.”
- “Turn these notes into a paid workbook listing in the Library.”
- “Create a collection called ‘For the hard days’ and add my calm booklet to it.”

## How the everyday workflow looks

1. Ask ChatGPT for a Tea Story or a resource draft.
2. Open the `previewUrl` from the reply to read it on the site.
3. For a resource, **share the PDF from Dropbox, Google Drive or OneDrive** and
   give ChatGPT the direct link (see the link tips below). If you have a token
   with `content:publish`, say **“publish it”** — the product goes live and can
   be bought at `/pay?product=<id>` straight away.
4. If you did not have a PDF link, open **Staff → Library**, upload the PDF and
   cover image, then click **Publish**.

### Direct link tips for the PDF

- **Dropbox:** share the file, copy the link and change the end from `?dl=0` to
  `?dl=1`.
- **Google Drive:** share as "Anyone with the link", then use
  `https://drive.google.com/uc?export=download&id=<FILE_ID>` (the `<FILE_ID>` is
  the long id in the normal sharing link).
- **OneDrive:** share the file, then change the end of the link to `?download=1`.
- The PDF must be 25 MB or less. If a link opens a web page instead of the PDF,
  ChatGPT will get a plain-language error — use a direct-download link instead.

### First-time setup reminders

- The token needs `content:read` + `content:write`, plus `content:publish` if
  you want ChatGPT to publish without a final click in the staff room.
- After this feature ships, re-import the OpenAPI URL in the GPT
  (Actions → Edit → re-import) so `fileUrl` is available to it.

## Notes and alternatives

- **MCP connector:** the same REST API can be wrapped as an MCP server later if
  you prefer ChatGPT's connector/MCP route instead of a Custom GPT Action.
- **Local testing:** ChatGPT's import-from-URL needs a public HTTPS URL. Test
  against a preview deployment or a tunnel; locally you can exercise the API
  with curl using a token from `/admin/api-tokens`.
- **Revoking access:** delete or expire the token in **Staff → API tokens** —
  the GPT stops working immediately. Rotate tokens periodically.
- **Wider safety:** every call is recorded in **Staff → Activity**; nothing the
  GPT does can touch payments, customers or code.
