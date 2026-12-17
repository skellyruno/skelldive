// Draft 6 AltitudeCore/Context.swift: UTF-8 estimate, recent turns, reset.
// Unlike the Swift implementation, drop evicted text rather than retaining a summary.
class ContextWindow {
  #turns = []
  #tokens = 0
  #maxTokens
  #maxTurnTokens
  #keepTurns
  constructor({maxTokens=520, maxTurnTokens=180, keepTurns=2}={}) {
    if (![maxTokens,maxTurnTokens,keepTurns].every(Number.isSafeInteger) ||
        maxTokens<4 || maxTurnTokens<2 || keepTurns<1) throw new RangeError('Invalid history budget')
    this.#maxTokens=maxTokens
    this.#maxTurnTokens=Math.min(maxTurnTokens,Math.floor(maxTokens/2))
    this.#keepTurns=keepTurns
  }
  #fit(value) {
    let text='', n=0
    const cap=4*(this.#maxTurnTokens-1)
    for (const character of value) {
      const cp=character.codePointAt(0), bytes=cp<128?1:cp<2048?2:cp<65536?3:4
      if (n+bytes>cap) break
      n+=bytes; text+=character
    }
    return {text, cost:1+Math.ceil(n/4)}
  }
  append(user,assistant) {
    if (typeof user!=='string'||typeof assistant!=='string'||!user.trim()||!assistant.trim()) return false
    const u=this.#fit(user), a=this.#fit(assistant), cost=u.cost+a.cost
    this.#turns.push({u:u.text,a:a.text,cost}); this.#tokens+=cost
    while(this.#turns.length>this.#keepTurns||this.#tokens>this.#maxTokens) this.#tokens-=this.#turns.shift().cost
    return true
  }
  messages() { return this.#turns.flatMap(({u,a})=>[u,a]) }
  get estimatedTokens() { return this.#tokens }
  clear() { this.#turns=[]; this.#tokens=0 }
}
if (typeof module !== 'undefined') module.exports={ContextWindow}
