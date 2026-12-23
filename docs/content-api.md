# Leaf Coaching Content API (v1)

The site exposes a small, secure JSON API so ChatGPT (or any other tool) can
draft Tea Stories and Library resources without touching code or your admin
password.

> **ChatGPT note (December 2026):** Custom GPT "Actions" were retired with
> Custom GPTs on 11 December 2026. ChatGPT now reaches this API through a
> **plugin** (a skill + an MCP server/app, usually built with Plugin Creator
> and hosted on ChatGPT Sites) — see [chatgpt-plugin.md](chatgpt-plugin.md).
> The endpoints and tokens below are unchanged.

- Base URL: `https://www.leafcoaching.com`
- OpenAPI schema: `https://www.leafcoaching.com/api/v1/openapi.json`
- Auth: `Authorization: Bearer leaf_...` (create tokens in **Staff → API tokens**;
  only the account owner can make or revoke them)

## Permissions (scopes)

| Scope | Allows |
| --- | --- |
| `content:read` | List and read stories, resources and collections (including drafts) |
| `content:write` | Create and edit **drafts**; edit collections |
| `content:publish` | Publish/unpublish, and edit content that is already live |

A "draft assistant" token should only have `content:read` + `content:write`.
Tokens are hashed at rest, can expire (1–365 days) and can be revoked at any
time. Requests are rate-limited (120/minute per token). Every change is written
to **Staff → Activity** with the token name as the actor.

## How drafting and publishing works

1. ChatGPT creates a **draft** (stories and resources default to `draft`).
2. The response includes a signed `previewUrl` (valid 72 hours, `noindex`) that
   renders the draft on the live site.
3. For a resource, the PDF comes from one of three places: pass a link as
   `fileUrl` (below), let the site write it from your text as `pdfContent`
   (below), or upload the PDF and cover image in **Staff → Library**
   (`/admin/library`) — the resource editor shows the draft and its Preview link.
4. Publishing needs a token with `content:publish` (or a publisher/owner in the
   staff room). Stories cannot be published without a cover image; paid
   resources cannot be published without a PDF. With `fileUrl` or `pdfContent`
   **and** `content:publish`, a single `POST /api/v1/resources` with
   `"status": "published"` creates and publishes a complete product in one go.

## Endpoints

### Check the token

```http
GET /api/v1/me
```

Returns the token name, scopes and expiry.

### Tea Stories (blog)

```http
GET    /api/v1/stories?status=draft|published
POST   /api/v1/stories
GET    /api/v1/stories/{id}
PATCH  /api/v1/stories/{id}
POST   /api/v1/stories/{id}/publish      { "published": true | false }
```

Create example:

```bash
curl -X POST https://www.leafcoaching.com/api/v1/stories \
  -H "Authorization: Bearer $LEAF_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "The tea that tasted like home",
    "excerpt": "A short reflection on belonging.",
    "body": "Opening paragraph.\n\n## A heading\n\nSecond paragraph.",
    "imageUrl": "https://example.com/cover.jpg"
  }'
```

`body` supports the site's safe Markdown subset: blank lines for paragraphs,
`##` / `###` headings, `>` quotes, `-` lists, `**bold**`, `*italic*` and `---`.
`imageUrl` is optional for drafts (and required before publishing); the server
downloads it, checks it is a JPG/PNG/WebP/AVIF under 8 MB, and stores it. (A URL
returned by `POST /api/v1/media/upload` is already stored and is used as-is.)

### Library resources (booklets, workbooks, free downloads)

```http
GET    /api/v1/resources?status=draft|published
POST   /api/v1/resources
GET    /api/v1/resources/{id}
PATCH  /api/v1/resources/{id}
POST   /api/v1/resources/{id}/publish    { "published": true | false }
```

Create example:

```bash
curl -X POST https://www.leafcoaching.com/api/v1/resources \
  -H "Authorization: Bearer $LEAF_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "A Little Booklet of Calm",
    "description": "A short practice booklet with five gentle exercises.\n\n## What is inside\n\n- Five exercises\n- Space to write",
    "kind": "booklet",
    "access": "paid",
    "price": 3.50,
    "meta": "Digital PDF · 12 pages · instant download",
    "tags": ["calm", "reflection"],
    "coverImageUrl": "https://example.com/cover.jpg"
  }'
```

- `kind`: `booklet | workbook | ebook | pdf | audio | video | template | other`
- `access`: `free | paid` (`price` is required in GBP when paid)
- `coverImageUrl` is optional; `externalUrl` can be used instead of a PDF for
  video/audio links.
- `fileUrl` (and optional `previewFileUrl`) attaches a PDF from a public link —
  the server downloads it, checks it is a PDF and stores it privately.
- `PATCH` accepts any of the same fields, plus `collectionIds`.
- Binary uploads are still done in `/admin/library`; `fileUrl` is for links.

#### Attaching the PDF from a link (`fileUrl`)

```bash
curl -X POST https://www.leafcoaching.com/api/v1/resources \
  -H "Authorization: Bearer $LEAF_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "A Little Booklet of Calm",
    "description": "Five gentle exercises for a hard week.",
    "kind": "booklet",
    "access": "paid",
    "price": 3.50,
    "fileUrl": "https://example.com/calm-booklet.pdf",
    "status": "published"
  }'
```

- The link must be **https** and must return the PDF itself, not a web page.
  Direct-download links that work:
  - Dropbox: share link ending in `?dl=1` (change `?dl=0` to `?dl=1`)
  - Google Drive: `https://drive.google.com/uc?export=download&id=<FILE_ID>`
  - OneDrive: share link ending in `?download=1`
  - Any of your own hosting (e.g. `https://www.leafcoaching.com/downloads/...`)
- Maximum 25 MB (larger files must be uploaded in `/admin/library`).
- If the link opens an HTML page (e.g. a normal Drive preview link), the API
  returns a 415 with a plain-language message; a non-PDF body also returns 415.
- `previewFileUrl` does the same for the free sample PDF.
- `PATCH /api/v1/resources/{id}` with `fileUrl` replaces the existing PDF;
  `removeFile: true` removes it.

#### Writing the PDF yourself (`pdfContent`)

If there is no PDF yet — you want ChatGPT to write the workbook and deliver a
finished PDF — pass the **text** instead of a file. The site typesets it into a
Leaf Coaching PDF (forest-green cover page with the title and subtitle, running
header, page numbers) and stores it privately as the resource file:

```bash
curl -X POST https://www.leafcoaching.com/api/v1/resources \
  -H "Authorization: Bearer $LEAF_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "A Little Booklet of Calm",
    "subtitle": "Five gentle exercises for a hard week",
    "description": "A short practice booklet with five gentle exercises.",
    "kind": "booklet",
    "access": "paid",
    "price": 3.50,
    "pdfContent": "## Before you begin\n\nThis booklet is yours to keep...\n\n## One: Notice your breath\n\n- Sit somewhere warm\n- Breathe in for four\n\n> You do not have to fix anything today.",
    "status": "published"
  }'
```

- Uses the same Markdown subset as descriptions: blank lines for paragraphs,
  `##` / `###` headings, `-` lists, `> ` quotes, `---` rules, `**bold**`,
  `*italic*`. Single newlines inside a paragraph become line breaks.
- The PDF's cover uses the resource **title** and **subtitle**.
- Minimum 40 characters, maximum 60,000 characters (about 120 pages max —
  split longer works into two resources).
- `PATCH` with `pdfContent` re-typesets and replaces the PDF.
- Precedence when several are sent: an uploaded file (staff room) wins, then
  `fileUrl`, then `pdfContent`.

### Media uploads (images)

```http
POST /api/v1/media/upload
```

Upload an image from ChatGPT or your own device and get back a **permanent
https URL** to use as a cover — no downloading and re-uploading in the staff
room.

- Accepted types: **PNG, JPEG or WebP** — checked from the file's bytes, not the
  declared type.
- Maximum size: **3 MB** per image (kept under Vercel's request limit).
- Auth: any token with `content:write`.
- Stored in the same public image storage the staff room uses (`library/images/…`
  in Vercel Blob, or `public/uploads/library/images/` locally).
- Publishing is unchanged: this endpoint publishes nothing. Attach the URL to a
  draft, then publish explicitly with a `content:publish` token.

Three ways to send the image — use whichever is easiest:

**1. Multipart file upload**

```bash
curl -X POST https://www.leafcoaching.com/api/v1/media/upload \
  -H "Authorization: Bearer $LEAF_TOKEN" \
  -F "file=@cover.png"
```

**2. JSON with base64** (a full `dataUrl` such as
`data:image/png;base64,…` works too)

```bash
curl -X POST https://www.leafcoaching.com/api/v1/media/upload \
  -H "Authorization: Bearer $LEAF_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"dataUrl\":\"data:image/png;base64,$(base64 -w0 cover.png)\",\"filename\":\"cover.png\"}"
```

**3. Raw image body**

```bash
curl -X POST https://www.leafcoaching.com/api/v1/media/upload \
  -H "Authorization: Bearer $LEAF_TOKEN" \
  -H "Content-Type: image/png" \
  --data-binary @cover.png
```

The 201 response looks like:

```json
{
  "url": "https://….public.blob.vercel-storage.com/library/images/6b0f….png",
  "contentType": "image/png",
  "size": 48211,
  "filename": "cover.png",
  "usage": {
    "teaStory": { "field": "imageUrl", "value": "https://…" },
    "libraryResource": { "field": "coverImageUrl", "value": "https://…" }
  }
}
```

Then attach the URL to the draft:

```bash
# Tea Story draft with the uploaded cover
curl -X PATCH https://www.leafcoaching.com/api/v1/stories/$STORY_ID \
  -H "Authorization: Bearer $LEAF_TOKEN" -H "Content-Type: application/json" \
  -d '{"imageUrl":"https://….public.blob.vercel-storage.com/library/images/6b0f….png"}'

# Library resource draft with the uploaded cover
curl -X PATCH https://www.leafcoaching.com/api/v1/resources/$RESOURCE_ID \
  -H "Authorization: Bearer $LEAF_TOKEN" -H "Content-Type: application/json" \
  -d '{"coverImageUrl":"https://….public.blob.vercel-storage.com/library/images/6b0f….png"}'
```

Because the URL is already in Leaf's own image storage, `imageUrl` and
`coverImageUrl` adopt it directly (no second download); other https image links
still work and are imported as before. Replacing a cover or deleting a story
does not remove an uploaded image that is still used by another resource or
story.

Errors: `400` bad base64 or a missing `file` field, `401` missing token, `403`
token lacks `content:write`, `413` image over 3 MB, `415` not a PNG/JPEG/WebP.

### Collections

```http
GET   /api/v1/collections
POST  /api/v1/collections
GET   /api/v1/collections/{id}
PATCH /api/v1/collections/{id}
```

```bash
curl -X POST https://www.leafcoaching.com/api/v1/collections \
  -H "Authorization: Bearer $LEAF_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"For the hard days","description":"Short practices for difficult weeks.","order":1}'
```

## How paid resources reach checkout

A published, paid resource is merged into the live catalogue automatically when
a Library resource is published. The site serves `/library`, `/library/{slug}`
and `/library/collections/{slug}`, and `/pay?product={resourceId}` begins
working immediately. Prices are always recalculated server-side from the
stored resource before a PayPal order is created or captured.

## Preview links

Preview URLs look like:

```
/preview/story/{id}?token=...
/preview/resource/{id}?token=...
```

They are signed with the server secret, expire after 72 hours and send
`noindex`. Anyone with the link can view that draft until it expires.

## Backups and recovery

- **Staff → Backups** creates a dated snapshot of every story, resource and
  collection and can restore a snapshot (owner only).
- `GET` or `POST /api/cron/backup` with `Authorization: Bearer $CRON_SECRET`
  creates a snapshot for a scheduler (for example a daily Vercel Cron).
- Every save also writes a hidden revision under `revisions/<type>/<id>/` in the
  content store.
- Code history lives in GitHub; Vercel keeps every deployment for rollback.
