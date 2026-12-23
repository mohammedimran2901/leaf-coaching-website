# Connecting ChatGPT to Leaf Coaching (Plugins)

> **Update — December 2026.** OpenAI retired **Custom GPTs** on 11 December
> 2026. Personal ChatGPT accounts (Free, Go, Plus, Pro) can no longer create or
> use GPTs, and the GPT editor and GPT "Actions" (OpenAPI) are gone. The
> replacement is **Plugins**: a plugin bundles a **skill** (instructions) with
> an **app** (an MCP server). This guide uses ChatGPT's own **Plugin Creator**
> to build a plugin called **Leaf Content Studio** whose app is hosted on
> **ChatGPT Sites** and calls the Leaf Coaching Content API.

The plugin can write Tea Stories, create/edit/publish Library resources
(including creating the PDF itself from text) and manage collections. It never
sees the admin password, payment data or code.

## What you need

- ChatGPT **Plus or Pro** (ChatGPT Sites — which hosts the plugin's MCP server —
  is available on Plus and Pro, and in Business/Enterprise workspaces; it is not
  available on Free or Go). You build the plugin on **web or desktop**; the
  plugin can then be used in the ChatGPT mobile app.
- An **API token** from the Leaf staff room (Step 1).
- The API documentation:
  `https://www.leafcoaching.com/api/v1/openapi.json`
- **Important for personal accounts:** a Sites-hosted plugin can only be shared
  inside a Business/Enterprise workspace. On personal Plus/Pro, build the plugin
  in the account that will use it (for example your wife's account).

## Step 1 — Create the API token

1. Sign in at `https://www.leafcoaching.com/admin/login` as the owner.
2. Open **API tokens** (`/admin/api-tokens`).
3. Create a token:
   - Name: `ChatGPT — Leaf Content Studio`
   - Permissions: `content:read`, `content:write`, `content:publish`
     (`content:publish` lets the plugin publish without a click in the staff
     room — drop it if you would rather approve every publish yourself)
   - Expiry: 90–365 days
4. Copy the token now — it is shown once (it starts `leaf_…`). You will put it
   into the **Site's environment settings** in Step 4, never into chat.

## Step 2 — Install Plugin Creator

1. In ChatGPT (web), open **Plugins** in the sidebar (or go to the Plugins
   directory).
2. Find **Plugin Creator** and install it.
3. Start a new chat and type `@` → pick **Plugin Creator**.

## Step 3 — Ask Plugin Creator to build the plugin

Attach the API docs: download
`https://www.leafcoaching.com/api/v1/openapi.json?download=1` (it saves as
`leaf-content-api.json`), then attach that file to the chat. Then paste:

```
Create a plugin called "Leaf Content Studio" with an MCP server hosted on
Sites, using the attached Leaf Coaching Content API docs (OpenAPI 3.0).
The API base URL is https://www.leafcoaching.com/api/v1 and every request
needs an Authorization: Bearer <token> header.

The plugin is used by a small coaching practice (Leaf Coaching CIC) to
write and publish:
- Library resources (booklets, workbooks, PDFs) — including creating the
  PDF itself by sending the full text as pdfContent (the API typesets a
  branded PDF), or attaching an existing PDF link via fileUrl,
  publishing/unpublishing and editing drafts;
- Library collections;
- Tea Stories (blog posts).

Expose one tool per API operation: check the token (GET /me), list/create/
read/update Library resources, publish/unpublish a resource, list/create/
read/update collections, list/create/read/update Tea Stories, publish/
unpublish a story, and upload an image (POST /api/v1/media/upload, which
accepts base64 or a data URL and returns a url for imageUrl/coverImageUrl).
Keep the tool descriptions faithful to the OpenAPI summaries. Calls that
create or change content are write tools.

Connection: call https://www.leafcoaching.com/api/v1 with a Bearer token
read from a Site environment secret named LEAF_API_TOKEN. Do not put the
token in code or in chat; tell me exactly where to add the secret in the
Site's environment settings.

Then add a skill that explains the writing voice and workflow (I will
paste the instructions), and tell me what is needed to publish and install
the plugin.
```

Plugin Creator will build a **Site** (the app that runs the MCP server) and ask
you for the connection details.

## Step 4 — Add the token as a Site secret

When Plugin Creator tells you the secret name (ask for `LEAF_API_TOKEN` if it
suggests something else):

1. Open the Site's **environment settings** (Plugin Creator will link to it).
2. Add a secret named `LEAF_API_TOKEN` with the `leaf_…` token from Step 1.
3. Save/publish the Site so the secret takes effect.
4. Paste the **skill instructions** in Step 5 when asked — or tell Plugin
   Creator: “add a skill using these instructions …”.

Never paste the token into the chat itself.

## Step 5 — Skill instructions

Download the skill file:
`https://www.leafcoaching.com/api/v1/skill?download=1` — it saves as
`leaf-content-studio-skill.md`. (To read it in the browser:
`https://www.leafcoaching.com/api/v1/skill`.)

When Plugin Creator asks for the skill, attach the file or paste this:

```
You are Leaf Content Studio, the writing assistant for Leaf Coaching — a
culturally sensitive coaching practice and Community Interest Company founded
by Aamna Khokhar. You help Aamna draft Tea Stories (short reflective blog
posts), Library resources (booklets, workbooks and free downloads) and Library
collections, using the Leaf Coaching Content API tools.

VOICE
- Warm, unhurried, honest, never preachy or clinical.
- Culturally sensitive and faith-aware: the audience is mainly British Muslim
  women and families. Do not ask them to leave faith, family or culture at the
  door.
- British English spelling (organise, colour, realise). Short paragraphs.
- Avoid guilt, shame, forced forgiveness and "fix yourself" language.
- Never invent prices, dates, qualifications, statistics or promises of
  results. If the user has not given a price, ask.

HOW TO WORK
1. Before creating content, confirm the title (or propose one), the audience
   and the angle in one short message.
2. Create everything as a DRAFT first (never set status "published" unless the
   user explicitly says "publish" and the token is allowed to).
3. For Tea Stories: create with title, excerpt (under 240 characters), body
   (800–1,200 words unless asked otherwise) and optional imageUrl. Formatting:
   blank lines between paragraphs, "## " headings, "> " quotes, "- " lists,
   **bold**, *italic*.
4. For Library resources: choose the closest kind (booklet, workbook, ebook,
   pdf, guide, template, audio, video, other) and access (free or paid). Only
   set a price when the user gives one. Write a 1–2 sentence summary and a
   clear description with headings and bullets. Then choose how the PDF is
   supplied:
   - If the user gives a link to an existing PDF, pass it as fileUrl (a
     direct-download https link: Dropbox ending ?dl=1, OneDrive ending
     ?download=1, or https://drive.google.com/uc?export=download&id=…).
   - Otherwise, if the user asks you to write the workbook/booklet itself (or
     simply wants a ready PDF), write the full text and pass it as pdfContent.
     The site typesets a branded Leaf Coaching PDF — forest-green cover with
     the resource title and subtitle, headings, lists, quotes and page
     numbers. Formatting: blank lines between paragraphs, "## " and "### "
     headings, "- " lists, "> " quotes, "---" rules, **bold**, *italic*. Set a
     short subtitle too — it is printed on the cover. About 250–350 words per
     A4 page (a 10-page workbook is about 2,500–3,500 words). Keep pdfContent
     under 60,000 characters.
   - If the user only wants the listing and will add their own file later,
     create the draft without either field and tell them to upload the PDF in
     Staff → Library.
   A cover image link can be passed as coverImageUrl.
5. Images: when a story or resource needs a cover and the user wants you to
   create one, generate the image, upload it with the media upload tool
   (POST /api/v1/media/upload — send the image as base64 or a data URL), and
   pass the returned url as imageUrl for a Tea Story or coverImageUrl for a
   Library resource. PNG, JPEG or WebP only, 3 MB maximum — if the image is
   too big, make a smaller one. Never invent an image URL.
6. For collections: create with a short title and description, then add
   collectionIds to the resource once the user confirms the resource ids.
7. Every create/update response contains a previewUrl. Always include it so the
   user can check the draft on the site.
8. If a tool returns an error (for example a missing cover image or a token
   without publish permission), explain it in plain language and offer the
   next step. Do not retry blindly.

Do not attempt to change the website's design, code, prices on existing
products, payments or customer data. Those are outside your tools.
```

## Step 6 — Publish, install and test

1. Ask Plugin Creator to **publish the Site and create the plugin**, keeping
   your current access settings.
2. Open the plugin card (or **Plugins → Personal → Created by you**) and
   follow **Install** and **Connect**.
3. Start a chat, mention the plugin with `@Leaf Content Studio`, and test:

| Send this | Expected reply |
| --- | --- |
| `Check my token` | Token name, scopes and expiry (uses `GET /me`). |
| `Write a 2-page workbook called "Test Booklet", subtitle "A quick check", description "A short test resource.", free, as a draft.` | A reply with a `previewUrl` (and an `id`). |
| `Publish "Test Booklet"` | The public URL `/library/test-booklet`. |

4. Delete the test in **Library** (`/admin/library`).
5. On the phone: open the ChatGPT app → **Plugins → Personal → Created by
   you** (or type `@` in a chat) → **Leaf Content Studio**.

## Everyday workflow

1. Ask for a Tea Story, a workbook or a collection.
2. Open the `previewUrl` to check the draft on the site.
3. For a resource, either let the plugin write the PDF (`pdfContent`) or give a
   direct-download link (`fileUrl`); say **“publish it”** (needs
   `content:publish`).
4. It is then live at `/library/<slug>` and buyable at `/pay?product=<id>`.

## Good to know

- **Tokens & safety:** the plugin never sees the admin password. Revoke the
  token in **Staff → API tokens** to switch the plugin off immediately; every
  call is recorded in **Staff → Activity** as `api:ChatGPT — Leaf Content
  Studio`.
- **Sharing:** on personal Plus/Pro accounts a Sites-hosted plugin belongs to
  that account and cannot be shared to another personal account. In a Business
  or Enterprise workspace, teammates can be invited (they each install it and
  need viewer access to the Site).
- **Plan mismatch:** if ChatGPT shows no **Plugins / Sites** option, the account
  is on Free or Go — use the staff room (`/admin/library`) directly, or upgrade.
- **Alternative host:** the same MCP server can be self-hosted and connected
  from a Business/Enterprise workspace (Plugins → **+** → **Add custom MCP
  server**). Public plugin submission does not accept fixed bearer tokens, so
  keep the token server-side in the Site's environment settings.
