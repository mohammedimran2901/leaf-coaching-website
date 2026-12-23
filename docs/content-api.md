# Leaf Coaching Content API (v1)

The site exposes a small, secure JSON API so ChatGPT (or any other tool) can
draft Tea Stories and Library resources without touching code or your admin
password.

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
3. For a resource, pass the PDF as `fileUrl` (a direct-download https link — see
   below) so the site downloads and stores it privately. If no link is given,
   upload the PDF and cover image in **Staff → Library** (`/admin/library`) —
   the resource editor shows the draft and its Preview link.
4. Publishing needs a token with `content:publish` (or a publisher/owner in the
   staff room). Stories cannot be published without a cover image; paid
   resources cannot be published without a PDF. With `fileUrl` **and**
   `content:publish`, a single `POST /api/v1/resources` with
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
downloads it, checks it is a JPG/PNG/WebP/AVIF under 8 MB, and stores it.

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
