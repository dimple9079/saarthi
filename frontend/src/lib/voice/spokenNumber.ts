const SMALL: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, pachis: 25, chhe: 6, chhah: 6,
  saat: 7, aath: 8, nau: 9, das: 10, gyaarah: 11, gyarah: 11, barah: 12, terah: 13,
  chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19,
  शून्य: 0, एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9,
  दस: 10, ग्यारह: 11, बारह: 12, तेरह: 13, चौदह: 14, पंद्रह: 15, पन्द्रह: 15, सोलह: 16,
  सत्रह: 17, अठारह: 18, उन्नीस: 19,
}

const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  bees: 20, tees: 30, chalees: 40, chalis: 40, pachaas: 50, sath: 60, sattar: 70, assi: 80, nabbe: 90,
  बीस: 20, तीस: 30, चालीस: 40, पचास: 50, साठ: 60, सत्तर: 70, अस्सी: 80, नब्बे: 90,
}

function parseInteger(tokens: string[]): number | null {
  const words = tokens.filter((token) => token !== 'and' && token !== 'और')
  if (!words.length) return null
  if (words.every((token) => /^\d+$/.test(token))) return Number(words.join(''))
  let total = 0
  let group = 0
  for (const token of words) {
    if (/^\d+$/.test(token)) {
      group += Number(token)
    } else if (token in SMALL) {
      group += SMALL[token]
    } else if (token in TENS) {
      group += TENS[token]
    } else if (token === 'hundred' || token === 'सौ') {
      group = (group || 1) * 100
    } else if (token === 'thousand' || token === 'हजार' || token === 'हज़ार') {
      total += (group || 1) * 1000
      group = 0
    } else {
      return null
    }
  }
  return total + group
}

export function parseSpokenNumber(input: string): string | null {
  const normalized = input.toLocaleLowerCase()
    .replace(/[,:]/g, ' ')
    .replace(/\b(?:the answer is|answer is|my answer is)\b/g, ' ')
    .replace(/\b(?:minus|negative)\b|माइनस/g, ' minus ')
    .replace(/\b(?:point|decimal|dot)\b|दशमलव/g, ' point ')
    .replace(/\s+/g, ' ')
    .trim()
  const numericLiteral = normalized.replace(/\s+/g, '')
  if (/^[+-]?\d+(?:\.\d+)?$/.test(numericLiteral)) return numericLiteral
  const tokens = normalized.split(' ').filter(Boolean)
  let negative = false
  while (tokens[0] === 'minus') {
    negative = !negative
    tokens.shift()
  }
  if (!tokens.length) return null
  const signedLiteral = tokens.join('')
  if (/^\d+(?:\.\d+)?$/.test(signedLiteral)) return negative ? `-${signedLiteral}` : signedLiteral
  const point = tokens.indexOf('point')
  if (point !== -1 && tokens.indexOf('point', point + 1) !== -1) return null
  const integer = parseInteger(point === -1 ? tokens : tokens.slice(0, point))
  if (integer === null) return null
  let result = String(integer)
  if (point !== -1) {
    const fraction = tokens.slice(point + 1)
    if (!fraction.length) return null
    const digits = fraction.every((token) => /^\d+$/.test(token))
      ? fraction.join('')
      : fraction.every((token) => (token in SMALL && SMALL[token] < 10))
        ? fraction.map((token) => SMALL[token]).join('')
        : parseInteger(fraction)
    if (digits === null) return null
    result += `.${digits}`
  }
  return negative ? `-${result}` : result
}
