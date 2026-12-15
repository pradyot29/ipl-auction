import express from 'express'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { networkInterfaces } from 'node:os'
import { attachRooms } from './rooms.js'
import { sameOrigin } from './origin.js'

const app = express()
const http = createServer(app)
attachRooms(http)
app.disable('x-powered-by')
app.use((req,res,next)=>{
  if(!sameOrigin(req))return res.sendStatus(403)
  next()
})
app.get(['/health','/api/health'], (_, res) => res.set('Cache-Control','no-store').json({ ok: true }))
app.get('/api/lan', (req, res) => {
  if(process.env.NODE_ENV==='production')return res.sendStatus(404)
  if (!['localhost','127.0.0.1','[::1]'].includes(req.hostname)) return res.sendStatus(404)
  const addresses = Object.values(networkInterfaces()).flat()
    .filter(n => n && n.family === 'IPv4' && !n.internal &&
      /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address))
    .map(n => n!.address)
  res.json(addresses)
})
app.use(express.static(resolve('client/dist')))
const port = Number(process.env.PORT ?? 3000)
http.listen(port, '0.0.0.0', () => console.log('IPL Auction listening on port', port))
