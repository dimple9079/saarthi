const SMALL: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
  ek: 1, do: 2, don: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, pachis: 25, chhe: 6, chhah: 6, saha: 6,
  saat: 7, aath: 8, nau: 9, das: 10, gyaarah: 11, gyarah: 11, barah: 12, terah: 13,
  chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19,
  शून्य: 0, एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9,
  दस: 10, ग्यारह: 11, बारह: 12, तेरह: 13, चौदह: 14, पंद्रह: 15, पन्द्रह: 15, सोलह: 16,
  सत्रह: 17, अठारह: 18, उन्नीस: 19,
  पाच: 5, दोन: 2, सहा: 6, दहा: 10, अकरा: 11, सोळा: 16, सतरा: 17, अठरा: 18, एकोणीस: 19, पंधरा: 15, वीस: 20,
}

const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  bees: 20, tees: 30, chalees: 40, chalis: 40, pachaas: 50, sath: 60, sattar: 70, assi: 80, nabbe: 90,
  बीस: 20, वीस: 20, तीस: 30, चालीस: 40, पचास: 50, पन्नास: 50, साठ: 60, सत्तर: 70, अस्सी: 80, ऐंशी: 80, नब्बे: 90, नव्वद: 90,
}

const COMPOUND: Record<string, number> = {
  इक्कीस: 21, बाईस: 22, तेईस: 23, चौबीस: 24, पच्चीस: 25, छब्बीस: 26, सत्ताईस: 27, अट्ठाईस: 28, उनतीस: 29,
  इकतीस: 31, बत्तीस: 32, तैंतीस: 33, चौंतीस: 34, पैंतीस: 35, छत्तीस: 36, सैंतीस: 37, अड़तीस: 38, उनतालीस: 39,
  इकतालीस: 41, बयालीस: 42, तैंतालीस: 43, चवालीस: 44, पैंतालीस: 45, छियालीस: 46, सैंतालीस: 47, अड़तालीस: 48, उनचास: 49,
  इक्यावन: 51, बावन: 52, तिरपन: 53, चौवन: 54, पचपन: 55, छप्पन: 56, सत्तावन: 57, अट्ठावन: 58, उनसठ: 59,
  इकसठ: 61, बासठ: 62, तिरसठ: 63, चौंसठ: 64, पैंसठ: 65, छियासठ: 66, सड़सठ: 67, अड़सठ: 68, उनहत्तर: 69,
  इकहत्तर: 71, बहत्तर: 72, तिहत्तर: 73, चौहत्तर: 74, पचहत्तर: 75, छिहत्तर: 76, सतहत्तर: 77, अठहत्तर: 78, उन्नासी: 79,
  इक्यासी: 81, बयासी: 82, तिरासी: 83, चौरासी: 84, पचासी: 85, छियासी: 86, सतासी: 87, अट्ठासी: 88, नवासी: 89,
  इक्यानवे: 91, बानवे: 92, तिरानवे: 93, चौरानवे: 94, पचानवे: 95, छियानवे: 96, सत्तानवे: 97, अट्ठानवे: 98, निन्यानवे: 99,
  एकवीस: 21, बावीस: 22, तेवीस: 23, चोवीस: 24, पंचवीस: 25, सव्वीस: 26, सत्तावीस: 27, अठ्ठावीस: 28, एकोणतीस: 29,
  एकतीस: 31, तेहेतीस: 33, चौतीस: 34, पस्तीस: 35, सदतीस: 37, अडतीस: 38, एक्केचाळीस: 41, बेचाळीस: 42,
  त्रेचाळीस: 43, चव्वेचाळीस: 44, पंचेचाळीस: 45, शेहेचाळीस: 46, सत्तेचाळीस: 47, अठ्ठेचाळीस: 48,
  एक्कावन्न: 51, बावन्न: 52, त्रेपन्न: 53, चौपन्न: 54, पंचावन्न: 55, सत्तावन्न: 57, अठ्ठावन्न: 58,
  एकसष्ठ: 61, बासष्ठ: 62, त्रेसष्ठ: 63, चौसष्ठ: 64, पासष्ठ: 65, सहासष्ठ: 66, सदुसष्ठ: 67, अडुसष्ठ: 68,
  एकाहत्तर: 71, बहात्तर: 72, त्र्याहत्तर: 73, चौऱ्याहत्तर: 74, पंच्याहत्तर: 75, शहात्तर: 76,
  एक्याऐंशी: 81, ब्याऐंशी: 82, त्र्याऐंशी: 83, चौऱ्याऐंशी: 84, पंच्याऐंशी: 85, शहाऐंशी: 86,
  एक्याण्णव: 91, ब्याण्णव: 92, त्र्याण्णव: 93, चौऱ्याण्णव: 94, पंच्याण्णव: 95, शहाण्णव: 96,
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
    } else if (token in COMPOUND) {
      group += COMPOUND[token]
    } else if (token in SMALL) {
      group += SMALL[token]
    } else if (token in TENS) {
      group += TENS[token]
    } else if (token === 'hundred' || token === 'सौ' || token === 'शंभर') {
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
    .replace(/\b(?:minus|negative)\b|माइनस|ऋण|उणे/g, ' minus ')
    .replace(/\b(?:point|decimal|dot)\b|दशमलव|दशांश|पॉइंट/g, ' point ')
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
