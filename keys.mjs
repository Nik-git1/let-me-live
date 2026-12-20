// Run once from a private terminal. Never commit the private JWK.
const pair = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
console.log('VAPID_PUBLIC',Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url'))
console.log('VAPID_PRIVATE',JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey)))
