// Run only locally. Output is private and must remain outside Git.
import {generateKeyPairSync,randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
const [file,email]=process.argv.slice(2);
if(!file||!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Usage: node scripts/generate-temple-push-secrets.mjs <private-output-file> <contact-email>');
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const jwk=privateKey.export({format:'jwk'});
const pub=publicKey.export({format:'jwk'});
const raw=Buffer.concat([Buffer.from([4]),Buffer.from(pub.x,'base64url'),Buffer.from(pub.y,'base64url')]);
writeFileSync(file,[
 'TEMPLE_VAPID_PRIVATE_JWK='+JSON.stringify(jwk),
 'TEMPLE_VAPID_PUBLIC_KEY='+raw.toString('base64url'),
 'TEMPLE_VAPID_SUBJECT=mailto:'+email,
 'TEMPLE_DISPATCH_SECRET='+randomBytes(32).toString('hex'),
].join('\n')+'\n',{flag:'wx',mode:0o600});
console.log('Private push configuration created. Do not commit, share or paste the values into chat.');
