import type {IncomingMessage} from 'node:http'

// Same-origin HTTP needs no CORS response headers. Render terminates HTTPS.
export function sameOrigin(req:Pick<IncomingMessage,'headers'|'socket'>){
  const {origin,host}=req.headers
  if(origin===undefined)return true // Navigation, same-origin GET or non-browser client
  if(!host||origin==='null')return false
  const https=process.env.RENDER==='true'||'encrypted' in req.socket
  return origin===(https?'https://':'http://')+host.toLowerCase()
}
