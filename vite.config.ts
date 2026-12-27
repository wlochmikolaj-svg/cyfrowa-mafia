import fs from 'node:fs'
import path from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const MAX_BODY_BYTES = 20 * 1024 * 1024 // 20 MB

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0

    req.on('data', (chunk: Buffer) => {
      total += chunk.length
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Plik jest za duży (maks. 20 MB).'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        reject(new Error('Nieprawidłowy format JSON.'))
      }
    })

    req.on('error', reject)
  })
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

function sanitizeFileBase(name: string): string {
  const withoutExt = name.replace(/\.[^/.]+$/, '')
  const normalized = withoutExt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || 'karta'
}

function mafiaDevStoragePlugin(): Plugin {
  const cardsDir = path.resolve(process.cwd(), 'public', 'cards')
  const imgDir = path.join(cardsDir, 'img')
  const dbPath = path.join(cardsDir, 'cards.json')

  const ensureDirs = () => {
    fs.mkdirSync(imgDir, { recursive: true })
  }

  return {
    name: 'mafia-dev-storage',
    apply: 'serve',
    configureServer(server) {
      ensureDirs()

      server.middlewares.use(async (req, res, next) => {
        const urlPath = (req.url || '').split('?')[0]

        if (urlPath === '/__dev/ping' && req.method === 'GET') {
          sendJson(res, 200, { ok: true })
          return
        }

        if (urlPath === '/__dev/read-cards' && req.method === 'GET') {
          try {
            ensureDirs()
            if (!fs.existsSync(dbPath)) {
              sendJson(res, 200, { greenCardBgUrl: '', cards: [] })
              return
            }
            const raw = fs.readFileSync(dbPath, 'utf-8')
            sendJson(res, 200, JSON.parse(raw))
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Błąd odczytu cards.json.'
            sendJson(res, 500, { error: msg })
          }
          return
        }

        if (urlPath === '/__dev/upload-image' && req.method === 'POST') {
          try {
            ensureDirs()
            const body = (await readJsonBody(req)) as {
              filename?: string
              dataUrl?: string
            }

            if (!body.filename || !body.dataUrl) {
              sendJson(res, 400, { error: 'Brak nazwy pliku lub danych obrazu.' })
              return
            }

            const match = body.dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/)
            if (!match) {
              sendJson(res, 400, {
                error: 'Obsługiwane formaty obrazów to PNG, JPG/JPEG oraz WEBP.',
              })
              return
            }

            const rawExt = match[1] === 'jpeg' ? 'jpg' : match[1]
            const safeBase = sanitizeFileBase(body.filename)
            const fileName = `${safeBase}-${Date.now()}.${rawExt}`
            const targetPath = path.join(imgDir, fileName)

            fs.writeFileSync(targetPath, Buffer.from(match[2], 'base64'))
            sendJson(res, 200, { url: `/cards/img/${fileName}` })
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Błąd zapisu obrazka.'
            sendJson(res, 500, { error: msg })
          }
          return
        }

        if (urlPath === '/__dev/save-cards' && req.method === 'POST') {
          try {
            ensureDirs()
            const body = await readJsonBody(req)
            fs.writeFileSync(dbPath, JSON.stringify(body, null, 2), 'utf-8')
            sendJson(res, 200, { ok: true })
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Błąd zapisu cards.json.'
            sendJson(res, 500, { error: msg })
          }
          return
        }

        if (urlPath.startsWith('/cards/img/') && req.method === 'GET') {
          try {
            const rawName = urlPath.slice('/cards/img/'.length)
            const requestedName = path.basename(decodeURIComponent(rawName))
            const filePath = path.join(imgDir, requestedName)
            if (requestedName && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
              const ext = path.extname(filePath).toLowerCase()
              const mimeMap: Record<string, string> = {
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.webp': 'image/webp',
              }
              res.statusCode = 200
              res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream')
              res.setHeader('Cache-Control', 'no-store')
              fs.createReadStream(filePath).pipe(res)
            } else {
              res.statusCode = 404
              res.end('Image not found')
            }
          } catch {
            res.statusCode = 400
            res.end('Bad image path')
          }
          return
        }

        if (urlPath === '/cards/cards.json' && req.method === 'GET') {
          if (fs.existsSync(dbPath)) {
            res.statusCode = 200
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.setHeader('Cache-Control', 'no-store')
            fs.createReadStream(dbPath).pipe(res)
          } else {
            sendJson(res, 404, { error: 'Brak pliku cards.json.' })
          }
          return
        }

        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), mafiaDevStoragePlugin()],
  server: {
    watch: {
      ignored: ['**/public/cards/**'],
    },
  },
})