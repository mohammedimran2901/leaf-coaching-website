import { NextResponse } from 'next/server'
import { LEAF_CONTENT_STUDIO_SKILL, LEAF_SKILL_FILENAME } from '@/lib/leaf-skill'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * The Leaf Content Studio skill instructions for the ChatGPT plugin.
 * Open the URL to read it, or add ?download=1 to save it as a file to attach
 * in a Plugin Creator conversation.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const download = url.searchParams.has('download')

  const headers: Record<string, string> = {
    'content-type': 'text/markdown; charset=utf-8',
    'cache-control': 'no-store',
  }
  if (download) {
    headers['content-disposition'] = `attachment; filename="${LEAF_SKILL_FILENAME}"`
  }

  return new NextResponse(LEAF_CONTENT_STUDIO_SKILL, { headers })
}
