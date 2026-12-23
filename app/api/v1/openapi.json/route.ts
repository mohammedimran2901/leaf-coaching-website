import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const errorResponse = {
  description: 'Request failed',
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/Error' },
    },
  },
}

const ok = (description: string) => ({
  description,
  content: { 'application/json': { schema: { type: 'object' } } },
})

const pathId = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string' },
}

const publishBody = {
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { published: { type: 'boolean', default: true } },
      },
    },
  },
}

const components = {
  securitySchemes: {
    bearerAuth: { type: 'http', scheme: 'bearer' },
  },
  schemas: {
    Error: {
      type: 'object',
      properties: { error: { type: 'string' } },
      required: ['error'],
    },
    TeaStoryDraft: {
      type: 'object',
      required: ['title', 'body'],
      properties: {
        title: { type: 'string', description: '2–140 characters' },
        body: {
          type: 'string',
          description:
            'Story text. Supports a small Markdown subset: blank lines for paragraphs, ## headings, > quotes, - lists, **bold**, *italic*.',
        },
        excerpt: { type: 'string', description: 'Optional short introduction (max 240 chars)' },
        slug: { type: 'string', description: 'Optional web address; generated from the title' },
        publishedAt: { type: 'string', description: 'Date YYYY-MM-DD' },
        status: { type: 'string', enum: ['draft', 'published'], default: 'draft' },
        imageUrl: {
          type: 'string',
          description: 'Optional https image URL to use as the cover (imported and stored by the site)',
        },
      },
    },
    ResourceDraft: {
      type: 'object',
      required: ['title', 'description'],
      properties: {
        title: { type: 'string', description: '2–140 characters' },
        description: { type: 'string', description: 'Long description (Markdown subset supported)' },
        summary: { type: 'string', description: 'Optional short summary (max 320 chars)' },
        subtitle: { type: 'string' },
        slug: { type: 'string' },
        kind: {
          type: 'string',
          enum: ['booklet', 'workbook', 'ebook', 'pdf', 'audio', 'video', 'template', 'other'],
        },
        access: { type: 'string', enum: ['free', 'paid'], default: 'free' },
        price: { type: 'number', description: 'Required when access is paid (GBP)' },
        compareAtPrice: { type: 'number' },
        saleLabel: { type: 'string' },
        badge: { type: 'string' },
        meta: { type: 'string', description: 'e.g. "Digital PDF · 30 pages · instant download"' },
        tags: { type: 'array', items: { type: 'string' } },
        collectionIds: { type: 'array', items: { type: 'string' } },
        featured: { type: 'boolean' },
        coverImageUrl: { type: 'string', description: 'Optional https image URL for the cover' },
        fileUrl: {
          type: 'string',
          description:
            'Optional https link to a direct-download PDF (e.g. Dropbox ?dl=1, or https://drive.google.com/uc?export=download&id=…). The site downloads it and stores it privately (max 25 MB), so a paid resource can be published without uploading in the staff room.',
        },
        previewFileUrl: {
          type: 'string',
          description:
            'Optional https link to a direct-download sample/preview PDF (max 25 MB).',
        },
        pdfContent: {
          type: 'string',
          description:
            'Full text of the PDF, written in the same Markdown subset as descriptions (## and ### headings, - lists, > quotes, --- rules, **bold**, *italic*). The site typesets it into a branded Leaf Coaching PDF — cover page, headings, page numbers — and stores it as the resource file. Use this to create the PDF yourself from writing instead of supplying a fileUrl. Max 60,000 characters. When given it becomes the resource PDF (replacing any existing file); add status "published" to create and publish in one call.',
        },
        externalUrl: { type: 'string', description: 'Optional external link (e.g. video) instead of a PDF' },
        status: { type: 'string', enum: ['draft', 'published'], default: 'draft' },
        publishedAt: { type: 'string' },
      },
    },
    CollectionDraft: {
      type: 'object',
      required: ['title'],
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        slug: { type: 'string' },
        order: { type: 'number' },
        coverImageUrl: { type: 'string' },
      },
    },
    MediaUpload: {
      type: 'object',
      description:
        'JSON form of an image upload: send either "dataUrl" or "base64". (You can also send multipart/form-data with a "file" field, or a raw image/* request body.)',
      properties: {
        dataUrl: {
          type: 'string',
          description: 'Base64 image data URL, e.g. "data:image/png;base64,iVBORw0KGgo…"',
        },
        base64: { type: 'string', description: 'Raw base64 image bytes (PNG, JPEG or WebP)' },
        contentType: {
          type: 'string',
          enum: ['image/png', 'image/jpeg', 'image/webp'],
          description: 'Optional hint; the server checks the real file bytes',
        },
        filename: { type: 'string', description: 'Optional filename to remember for the image' },
      },
    },
    MediaUploadResult: {
      type: 'object',
      required: ['url'],
      properties: {
        url: {
          type: 'string',
          description:
            'Permanent https URL for the stored image. Pass it as imageUrl (Tea Story) or coverImageUrl (Library resource).',
        },
        contentType: { type: 'string', enum: ['image/png', 'image/jpeg', 'image/webp'] },
        size: { type: 'number', description: 'Image size in bytes' },
        filename: { type: 'string' },
        usage: {
          type: 'object',
          description:
            'Ready-made field names: teaStory.imageUrl and libraryResource.coverImageUrl',
        },
      },
    },
  },
}

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'Leaf Coaching Content API',
    version: '1.0.0',
    description:
      'Create and manage Tea Stories (blog posts), Library resources (booklets, workbooks, free downloads) and Library collections. Drafts are private until published. Upload images (PNG, JPEG, WebP; up to 3 MB) with POST /api/v1/media/upload and pass the returned URL as imageUrl or coverImageUrl. PDFs can come from a link (fileUrl) or text (pdfContent); larger files can be uploaded in the staff room at /admin/library.',
  },
  servers: [{ url: 'https://www.leafcoaching.com' }],
  security: [{ bearerAuth: [] }],
  components,
  paths: {
    '/api/v1/me': {
      get: {
        summary: 'Check the token and its permissions',
        responses: { 200: ok('Token details'), 401: errorResponse },
      },
    },
    '/api/v1/stories': {
      get: {
        summary: 'List Tea Stories',
        parameters: [
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['draft', 'published'] },
          },
        ],
        responses: { 200: ok('Stories'), 401: errorResponse },
      },
      post: {
        summary: 'Create a Tea Story (draft by default)',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/TeaStoryDraft' } },
          },
        },
        responses: { 201: ok('Story created'), 400: errorResponse, 403: errorResponse },
      },
    },
    '/api/v1/stories/{id}': {
      get: {
        summary: 'Read one Tea Story',
        parameters: [pathId],
        responses: { 200: ok('Story'), 404: errorResponse },
      },
      patch: {
        summary: 'Update a Tea Story (drafts with content:write; live stories need content:publish)',
        parameters: [pathId],
        requestBody: {
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/TeaStoryDraft' } },
          },
        },
        responses: { 200: ok('Story updated'), 403: errorResponse, 404: errorResponse },
      },
    },
    '/api/v1/stories/{id}/publish': {
      post: {
        summary: 'Publish or unpublish a Tea Story (needs content:publish)',
        parameters: [pathId],
        requestBody: publishBody,
        responses: { 200: ok('Story status changed'), 400: errorResponse, 403: errorResponse },
      },
    },
    '/api/v1/resources': {
      get: {
        summary: 'List Library resources',
        parameters: [
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['draft', 'published'] },
          },
        ],
        responses: { 200: ok('Resources'), 401: errorResponse },
      },
      post: {
        summary:
          'Create a Library resource (draft by default). Attach the PDF with fileUrl (a link) or pdfContent (the site typesets the PDF from your text), and send status "published" with a content:publish token to create and publish in one call.',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/ResourceDraft' } },
          },
        },
        responses: { 201: ok('Resource created'), 400: errorResponse, 403: errorResponse },
      },
    },
    '/api/v1/resources/{id}': {
      get: {
        summary: 'Read one Library resource',
        parameters: [pathId],
        responses: { 200: ok('Resource'), 404: errorResponse },
      },
      patch: {
        summary: 'Update a Library resource',
        parameters: [pathId],
        requestBody: {
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/ResourceDraft' } },
          },
        },
        responses: { 200: ok('Resource updated'), 403: errorResponse, 404: errorResponse },
      },
    },
    '/api/v1/resources/{id}/publish': {
      post: {
        summary: 'Publish or unpublish a Library resource (needs content:publish)',
        parameters: [pathId],
        requestBody: publishBody,
        responses: { 200: ok('Resource status changed'), 400: errorResponse, 403: errorResponse },
      },
    },
    '/api/v1/collections': {
      get: {
        summary: 'List Library collections',
        responses: { 200: ok('Collections'), 401: errorResponse },
      },
      post: {
        summary: 'Create a Library collection',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/CollectionDraft' } },
          },
        },
        responses: { 201: ok('Collection created'), 400: errorResponse },
      },
    },
    '/api/v1/collections/{id}': {
      get: {
        summary: 'Read one Library collection',
        parameters: [pathId],
        responses: { 200: ok('Collection'), 404: errorResponse },
      },
      patch: {
        summary: 'Update a Library collection',
        parameters: [pathId],
        requestBody: {
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/CollectionDraft' } },
          },
        },
        responses: { 200: ok('Collection updated'), 404: errorResponse },
      },
    },
    '/api/v1/media/upload': {
      post: {
        summary:
          'Upload an image (PNG, JPEG or WebP, max 3 MB) and get a permanent https URL to use as a Tea Story imageUrl or Library resource coverImageUrl',
        description:
          'Accepts multipart/form-data with the image in a "file" field, a JSON body with "dataUrl" or "base64", or a raw image/* request body. The file type is checked from the image bytes (not the declared type). Returns { url, contentType, size, filename }. Pass url to imageUrl when creating or updating a Tea Story, or to coverImageUrl when creating or updating a Library resource. Nothing is published by this endpoint — content stays a draft until it is published (needs content:publish).',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['file'],
                properties: {
                  file: {
                    type: 'string',
                    format: 'binary',
                    description: 'PNG, JPEG or WebP image (max 3 MB)',
                  },
                },
              },
            },
            'application/json': { schema: { $ref: '#/components/schemas/MediaUpload' } },
            'image/png': { schema: { type: 'string', format: 'binary' } },
            'image/jpeg': { schema: { type: 'string', format: 'binary' } },
            'image/webp': { schema: { type: 'string', format: 'binary' } },
          },
        },
        responses: {
          201: {
            description: 'Image stored',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/MediaUploadResult' },
              },
            },
          },
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
          413: errorResponse,
          415: errorResponse,
        },
      },
    },
  },
}

export async function GET(request: Request) {
  const url = new URL(request.url)

  // ?download=1 returns the same document as a named file attachment, which is
  // handy for attaching to a ChatGPT Plugin Creator conversation.
  if (url.searchParams.has('download')) {
    return new NextResponse(JSON.stringify(spec, null, 2), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': 'attachment; filename="leaf-content-api.json"',
        'cache-control': 'no-store',
      },
    })
  }

  return NextResponse.json(spec)
}

