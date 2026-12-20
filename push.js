// Empty push, the service worker supplies the message locally.
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const json = data => encode(new TextEncoder().encode(JSON.stringify(data)))

export function validEndpoint(value) {
  if (typeof value!=='string' || value.length>2048) return false
  try {
    const u = new URL(value)
    return u.protocol==='https:' && !u.port && !u.username && !u.password &&
      ['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com',
       'wns.windows.com'].some(host=>u.hostname===host || u.hostname.endsWith('.'+host))
  } catch { return false }
}

export async function sendReminders(env,now) {
  if (!env.VAPID_PRIVATE) return
  const db = env.DB
  const {results} = await db.prepare('SELECT endpoint,due FROM reminders WHERE due<=? ORDER BY due LIMIT 18').bind(now).all()
  if (!results.length) return
  const key = await crypto.subtle.importKey('jwk',JSON.parse(env.VAPID_PRIVATE),
    {name:'ECDSA',namedCurve:'P-256'},false,['sign'])
  for (const {endpoint,due} of results) {
    if (now-due<3600000 && validEndpoint(endpoint)) {
      const data = json({typ:'JWT',alg:'ES256'})+'.'+json({aud:new URL(endpoint).origin,
        exp:Math.floor(now/1000)+3600,sub:env.CONTACT})
      const sig = await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(data))
      try {
        const res = await fetch(endpoint,{method:'POST',redirect:'error',body:'',headers:{
          Authorization:'vapid t='+data+'.'+encode(new Uint8Array(sig))+', k='+env.VAPID_PUBLIC,
          TTL:'3600',Topic:'garden-round'
        }})
        if (res.status===429 || res.status>=500) continue
        if (!res.ok) console.warn('Push rejected',res.status)
      } catch { continue }
    }
    await db.prepare('DELETE FROM reminders WHERE endpoint=? AND due=?').bind(endpoint,due).run()
  }
}
