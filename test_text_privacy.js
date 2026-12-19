const test=require('node:test'),a=require('node:assert/strict')
const {redactSupportText}=require('./text_privacy')
test('masks whole auth/cookie fields, nested JSON strings and supported keys',()=>{
 const input='Authorization: Custom hidden-canary\r\nCookie: A=cookie-canary; B=opaque\n{"ref":"ticket-7","api_key":"with spaces and \\"quotes\\" here"}\nkey github_pat_12345678901234567890'
 const result=redactSupportText(input)
 for(const phrase of ['hidden-canary','cookie-canary','opaque','with spaces','github_pat_'])a(!result.text.includes(phrase))
 a(result.text.includes('"ref":"ticket-7"'))
 a.equal(result.count,4)
})
test('drops URL credentials, path, query, fragment and PEM private blocks',()=>{
 const input='See https://user:pass@support.test:8443/private?id=stuff#fragment.\n-----BEGIN OPENSSH PRIVATE KEY-----\nSecret material\n-----END OPENSSH PRIVATE KEY-----\nrequest 12'
 const result=redactSupportText(input)
 a.equal(result.text,'See https://support.test:8443/[redacted].\n[redacted]\nrequest 12')
})
test('matches literal and percent-encoded extras without treating them as regex',()=>{
 const s=redactSupportText('leave abbbbc, strip a+b(c) and literal%20pin','a+b(c)\nliteral pin')
 a.equal(s.text,'leave abbbbc, strip [redacted] and [redacted]')
 a.equal(s.count,2)
 a.throws(()=>redactSupportText('a'.repeat(65537)),/64 KiB/)
 a.throws(()=>redactSupportText('note','abc'),/4–256/)
})
test('removes forbidden controls without merging lines and keeps benign text',()=>{
 a.equal(redactSupportText('support\u0000\r\nref\t12').text,'support\nref\t12')
})

test('ports Draft 5 connection-string and inline header rules without dropping useful fields',()=>{
 const input='Storage AccountKey=made-up+/=;AccountName=fixture;SharedAccessSignature=signed-canary&expiry=tomorrow\n'+
   'request x-goog-api-key: "another fixture" status=503\n'+
   'provider vck_12345678901234567890\n'+'X-API-Key: already-masked-in-first-pass'
 const out=redactSupportText(input)
 a.equal(out.text,'Storage AccountKey=[redacted];AccountName=fixture;SharedAccessSignature=[redacted]\n'+
    'request x-goog-api-key: "[redacted]" status=503\nprovider [redacted]\nX-API-Key: [redacted]')
 a.equal(out.count,5)
})
test('pasted text and exact-match budgets count UTF-8 bytes',()=>{
 a.equal(redactSupportText('é'.repeat(32768)).text.length,32768)
 a.throws(()=>redactSupportText('é'.repeat(32769)),/64 KiB/)
 a.throws(()=>redactSupportText('note',('😀'.repeat(100)+'\n').repeat(11)),/4 KiB/)
})

test('inline field assignments never redact the following line',()=>{
 const input='Error: AccountKey=\nUseful detail at next line'
 a.equal(redactSupportText(input).text,input)
})
