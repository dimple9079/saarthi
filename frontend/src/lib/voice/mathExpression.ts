/**
 * Deterministic Mathematical Expression Tree & Voice Navigation Engine for SAARTHI.
 *
 * Works directly on existing EquationBlock (`{ type: 'equation', label, notation, spoken, variables }`).
 * MathML and math_speech.py do NOT exist in this repository; this module provides a zero-dependency,
 * deterministic parser and stateful AST navigator compatible with real CBSE lesson notations.
 *
 * Safety & correctness rules:
 * - Never uses an LLM to parse, modify, or infer expression structure.
 * - Never guesses malformed, unbalanced, or ambiguous notation; returns `{ supported: false, reason }`.
 * - Distinguishes multiplication operators (×, ·, *) from the variable `x`.
 * - Distinguishes unary negative signs from binary subtraction operators.
 * - Falls back to `equation.spoken` ONLY for whole-expression narration when parsing is unsupported.
 */
import type { Block, Variable } from '../types'

export type EquationBlock = Extract<Block, { type: 'equation' }>

export type RelationOp = '=' | '≠' | '<' | '>' | '≤' | '≥' | '≈'
export type BinaryOp = '+' | '-' | '*'

export type MathNode =
  | { kind: 'number'; value: string }
  | { kind: 'symbol'; name: string }
  | { kind: 'unary_neg'; operand: MathNode }
  | { kind: 'binary'; op: BinaryOp; left: MathNode; right: MathNode }
  | { kind: 'relation'; op: RelationOp; left: MathNode; right: MathNode }
  | { kind: 'fraction'; numerator: MathNode; denominator: MathNode }
  | { kind: 'power'; base: MathNode; exponent: MathNode }
  | { kind: 'subscript'; base: MathNode; index: MathNode }
  | { kind: 'root'; degree: MathNode | null; radicand: MathNode }
  | { kind: 'group'; bracket: '(' | '[' | '{'; inner: MathNode }
  | { kind: 'scientific'; mantissa: string; exponent: string }
  | { kind: 'summation'; spec: string; body: MathNode }

export type ParseResult =
  | { supported: true; tree: MathNode; raw: string; normalized: string }
  | { supported: false; reason: string; raw: string; fallbackSpoken?: string }

const SUB_MAP: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  'ₛ': 's', 'ₚ': 'p', 'ᵢ': 'i', 'ⱼ': 'j', 'ₙ': 'n', 'ₘ': 'm', 'ₜ': 't', 'ₖ': 'k',
  'ₐ': 'a', 'ₑ': 'e', 'ₒ': 'o', 'ₓ': 'x', '₊': '+', '₋': '-',
}
const SUP_MAP: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  'ⁿ': 'n', '⁺': '+', '⁻': '-', 'ⁱ': 'i',
}

const SUB_RE = /[₀₁₂₃₄₅₆₇₈₉ₛₚᵢⱼₙₘₜₖₐₑₒₓ₊₋]+/g
const SUP_RE = /[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ⁺⁻ⁱ]+/g

const GREEK_SPOKEN: Record<string, string> = {
  'Δ': 'delta', 'ρ': 'rho', 'θ': 'theta', 'λ': 'lambda', 'π': 'pi',
  'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'μ': 'mu', 'σ': 'sigma',
  'ω': 'omega', 'Ω': 'ohm', 'ε': 'epsilon', 'φ': 'phi', 'η': 'eta',
}

const RELATION_SPOKEN: Record<RelationOp, string> = {
  '=': 'equals',
  '≠': 'is not equal to',
  '<': 'is less than',
  '>': 'is greater than',
  '≤': 'is less than or equal to',
  '≥': 'is greater than or equal to',
  '≈': 'is approximately equal to',
}

function normaliseNotation(raw: string): string {
  let out = raw.trim()
  // Reject ellipsis-incomplete expressions honestly as non-finite/partial notation rather than guessing terms.
  out = out.replace(/−/g, '-')
  out = out.replace(SUB_RE, (m) => `_{${[...m].map((c) => SUB_MAP[c] ?? c).join('')}}`)
  out = out.replace(SUP_RE, (m) => `^{${[...m].map((c) => SUP_MAP[c] ?? c).join('')}}`)
  out = out.replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠')
  out = out.replace(/÷/g, '/')
  return out
}

type TokenType =
  | 'num' | 'ident' | 'op' | 'rel' | 'lparen' | 'rparen' | 'comma'
  | 'slash' | 'caret' | 'under' | 'root' | 'sum'

interface Token {
  type: TokenType
  value: string
}

const MATCH_BRACKET: Record<string, string> = { '(': ')', '[': ']', '{': '}' }

function tokenise(src: string): { tokens: Token[]; error?: string } {
  const tokens: Token[] = []
  let i = 0
  while (i < src.length) {
    const ch = src[i]
    if (/\s/.test(ch)) { i++; continue }

    if (ch === '∑' || ch === 'Σ') {
      tokens.push({ type: 'sum', value: '∑' })
      i++
      continue
    }
    if (ch === '√') { tokens.push({ type: 'root', value: 'sqrt' }); i++; continue }
    if (ch === '∛') { tokens.push({ type: 'root', value: 'cbrt' }); i++; continue }

    if (ch === '(' || ch === '[' || ch === '{') { tokens.push({ type: 'lparen', value: ch }); i++; continue }
    if (ch === ')' || ch === ']' || ch === '}') { tokens.push({ type: 'rparen', value: ch }); i++; continue }
    if (ch === ',') { tokens.push({ type: 'comma', value: ',' }); i++; continue }
    if (ch === '/') { tokens.push({ type: 'slash', value: '/' }); i++; continue }
    if (ch === '^') { tokens.push({ type: 'caret', value: '^' }); i++; continue }
    if (ch === '_') { tokens.push({ type: 'under', value: '_' }); i++; continue }

    if (ch === '+' || ch === '-') { tokens.push({ type: 'op', value: ch }); i++; continue }
    if (ch === '×' || ch === '·' || ch === '*') { tokens.push({ type: 'op', value: '*' }); i++; continue }
    if ('=≠<>≤≥≈'.includes(ch)) { tokens.push({ type: 'rel', value: ch }); i++; continue }

    if (/\d/.test(ch) || (ch === '.' && /\d/.test(src[i + 1] ?? ''))) {
      let j = i
      while (j < src.length && /[\d.]/.test(src[j])) j++
      const numStr = src.slice(i, j)
      if ((numStr.match(/\./g) ?? []).length > 1) {
        return { tokens: [], error: `Malformed number "${numStr}".` }
      }
      // Scientific notation e-form like 1.5e-3 (only when followed by optional sign and digits).
      if ((src[j] === 'e' || src[j] === 'E') && /^[-+]?\d+/.test(src.slice(j + 1))) {
        let k = j + 1
        if (src[k] === '+' || src[k] === '-') k++
        while (k < src.length && /\d/.test(src[k])) k++
        tokens.push({ type: 'num', value: src.slice(i, k) })
        i = k
        continue
      }
      tokens.push({ type: 'num', value: numStr })
      i = j
      continue
    }

    if (/\p{L}/u.test(ch)) {
      let j = i
      while (j < src.length && /\p{L}/u.test(src[j])) j++
      const word = src.slice(i, j)
      const lower = word.toLowerCase()
      if (lower === 'sqrt' || lower === 'cbrt' || lower === 'nthroot') {
        tokens.push({ type: 'root', value: lower })
      } else if (lower === 'sum') {
        tokens.push({ type: 'sum', value: 'sum' })
      } else {
        tokens.push({ type: 'ident', value: word })
      }
      i = j
      continue
    }

    return { tokens: [], error: `Unsupported symbol "${ch}".` }
  }
  return { tokens }
}

class Parser {
  private pos = 0
  private readonly tokens: Token[]

  constructor(tokens: Token[]) {
    this.tokens = tokens
  }

  private peek(): Token | undefined { return this.tokens[this.pos] }
  private consume(): Token { return this.tokens[this.pos++] }

  parse(): MathNode {
    const node = this.parseRelation()
    if (this.pos < this.tokens.length) {
      throw new Error(`Unexpected token "${this.tokens[this.pos].value}".`)
    }
    return node
  }

  private parseRelation(): MathNode {
    const left = this.parseAdditive()
    const t = this.peek()
    if (t && t.type === 'rel') {
      this.consume()
      const right = this.parseAdditive()
      if (this.peek()?.type === 'rel') {
        throw new Error('Chained relations are ambiguous and not supported yet.')
      }
      return { kind: 'relation', op: t.value as RelationOp, left, right }
    }
    return left
  }

  private parseAdditive(): MathNode {
    let node = this.parseMultiplicative()
    while (this.peek()?.type === 'op' && (this.peek()!.value === '+' || this.peek()!.value === '-')) {
      const op = this.consume().value as '+' | '-'
      const right = this.parseMultiplicative()
      node = { kind: 'binary', op, left: node, right }
    }
    return node
  }

  private startsImplicitMul(t: Token | undefined): boolean {
    if (!t) return false
    return t.type === 'lparen' || t.type === 'ident' || t.type === 'root' || t.type === 'sum'
  }

  private parseMultiplicative(): MathNode {
    let node = this.parseUnary()
    while (true) {
      const t = this.peek()
      if (t && t.type === 'op' && t.value === '*') {
        this.consume()
        const right = this.parseUnary()
        // Detect explicit scientific notation: <number> * 10^<exponent>
        if (
          node.kind === 'number'
          && right.kind === 'power'
          && right.base.kind === 'number'
          && right.base.value === '10'
        ) {
          const expStr = right.exponent.kind === 'number'
            ? right.exponent.value
            : right.exponent.kind === 'unary_neg' && right.exponent.operand.kind === 'number'
              ? `-${right.exponent.operand.value}`
              : right.exponent.kind === 'group' && right.exponent.inner.kind === 'number'
                ? right.exponent.inner.value
                : right.exponent.kind === 'group'
                  && right.exponent.inner.kind === 'unary_neg'
                  && right.exponent.inner.operand.kind === 'number'
                  ? `-${right.exponent.inner.operand.value}`
                  : null
          if (expStr !== null) {
            node = { kind: 'scientific', mantissa: node.value, exponent: expStr }
            continue
          }
        }
        node = { kind: 'binary', op: '*', left: node, right }
      } else if (t && t.type === 'slash') {
        this.consume()
        const right = this.parseUnary()
        node = { kind: 'fraction', numerator: node, denominator: right }
      } else if (this.startsImplicitMul(t)) {
        const right = this.parseUnary()
        node = { kind: 'binary', op: '*', left: node, right }
      } else {
        break
      }
    }
    return node
  }

  private parseUnary(): MathNode {
    const t = this.peek()
    if (t && t.type === 'op' && t.value === '-') {
      this.consume()
      return { kind: 'unary_neg', operand: this.parseUnary() }
    }
    if (t && t.type === 'op' && t.value === '+') {
      this.consume()
      return this.parseUnary()
    }
    return this.parsePostfix()
  }

  private parsePostfix(): MathNode {
    let node = this.parsePrimary()
    while (true) {
      const t = this.peek()
      if (t && t.type === 'caret') {
        this.consume()
        const exponent = this.parseUnary()
        node = { kind: 'power', base: node, exponent }
      } else if (t && t.type === 'under') {
        this.consume()
        const index = this.parsePrimary()
        node = { kind: 'subscript', base: node, index }
      } else {
        break
      }
    }
    return node
  }

  private parsePrimary(): MathNode {
    const t = this.peek()
    if (!t) throw new Error('Unexpected end of expression.')

    if (t.type === 'num') {
      this.consume()
      if (/[eE]/.test(t.value)) {
        const [mantissa, exp] = t.value.split(/[eE]/)
        return { kind: 'scientific', mantissa, exponent: exp }
      }
      return { kind: 'number', value: t.value }
    }

    if (t.type === 'ident') {
      this.consume()
      return { kind: 'symbol', name: t.value }
    }

    if (t.type === 'root') {
      this.consume()
      if (t.value === 'cbrt') {
        return { kind: 'root', degree: { kind: 'number', value: '3' }, radicand: this.parsePrimary() }
      }
      if (t.value === 'nthroot') {
        if (this.peek()?.type !== 'lparen') throw new Error('nthroot requires parentheses: nthroot(degree, value).')
        const open = this.consume().value
        const degree = this.parseAdditive()
        if (this.peek()?.type !== 'comma') throw new Error('nthroot requires a comma between degree and radicand.')
        this.consume()
        const radicand = this.parseAdditive()
        const close = this.peek()
        if (!close || close.type !== 'rparen' || close.value !== MATCH_BRACKET[open]) {
          throw new Error('Unbalanced bracket in nthroot.')
        }
        this.consume()
        return { kind: 'root', degree, radicand }
      }
      return { kind: 'root', degree: null, radicand: this.parsePrimary() }
    }

    if (t.type === 'sum') {
      this.consume()
      let spec = ''
      if (this.peek()?.type === 'lparen') {
        const open = this.consume().value
        const parts: string[] = []
        let depth = 1
        while (this.pos < this.tokens.length && depth > 0) {
          const cur = this.consume()
          if (cur.type === 'lparen') depth++
          else if (cur.type === 'rparen') {
            depth--
            if (depth === 0) {
              if (cur.value !== MATCH_BRACKET[open]) throw new Error('Mismatched bracket in summation limits.')
              break
            }
          }
          parts.push(cur.value)
        }
        if (depth !== 0) throw new Error('Unbalanced bracket in summation limits.')
        spec = parts.join(' ').trim()
      }
      const body = this.parseMultiplicative()
      return { kind: 'summation', spec, body }
    }

    if (t.type === 'lparen') {
      const open = this.consume().value as '(' | '[' | '{'
      if (this.peek()?.type === 'rparen') throw new Error('Empty brackets are not valid.')
      const inner = this.parseRelation()
      const close = this.peek()
      if (!close || close.type !== 'rparen' || close.value !== MATCH_BRACKET[open]) {
        throw new Error(`Unbalanced bracket "${open}".`)
      }
      this.consume()
      return { kind: 'group', bracket: open, inner }
    }

    throw new Error(`Unexpected token "${t.value}".`)
  }
}

export function parseMathExpression(raw: string, fallbackSpoken?: string): ParseResult {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { supported: false, reason: 'Expression notation is empty.', raw, fallbackSpoken }
  }
  if (trimmed.includes('...')) {
    return {
      supported: false,
      reason: 'This expression contains an ellipsis ("...") representing an infinite or unspecified series, so exact tree navigation is not claimed.',
      raw: trimmed,
      fallbackSpoken,
    }
  }
  const normalized = normaliseNotation(trimmed)
  const tok = tokenise(normalized)
  if (tok.error) {
    return { supported: false, reason: tok.error, raw: trimmed, fallbackSpoken }
  }
  if (!tok.tokens.length) {
    return { supported: false, reason: 'No mathematical symbols found.', raw: trimmed, fallbackSpoken }
  }
  try {
    const tree = new Parser(tok.tokens).parse()
    return { supported: true, tree, raw: trimmed, normalized }
  } catch (e) {
    return {
      supported: false,
      reason: e instanceof Error ? e.message : 'Unsupported or ambiguous notation.',
      raw: trimmed,
      fallbackSpoken,
    }
  }
}

function speakSymbol(name: string): string {
  if (GREEK_SPOKEN[name]) return GREEK_SPOKEN[name]
  return [...name].map((c) => GREEK_SPOKEN[c] ?? c).join(' ')
}

export function speakMathNode(node: MathNode): string {
  switch (node.kind) {
    case 'number':
      return node.value
    case 'symbol':
      return speakSymbol(node.name)
    case 'unary_neg':
      return `negative ${speakMathNode(node.operand)}`
    case 'scientific':
      return `${node.mantissa} times 10 to the power of ${node.exponent.replace('-', 'negative ')}`
    case 'binary': {
      const word = node.op === '+' ? 'plus' : node.op === '-' ? 'minus' : 'times'
      return `${speakMathNode(node.left)} ${word} ${speakMathNode(node.right)}`
    }
    case 'relation':
      return `${speakMathNode(node.left)} ${RELATION_SPOKEN[node.op]} ${speakMathNode(node.right)}`
    case 'fraction':
      return `fraction, numerator ${speakMathNode(node.numerator)}, over denominator ${speakMathNode(node.denominator)}`
    case 'power':
      return `${speakMathNode(node.base)} to the power of ${speakMathNode(node.exponent)}`
    case 'subscript':
      return `${speakMathNode(node.base)} subscript ${speakMathNode(node.index)}`
    case 'root': {
      if (!node.degree) return `square root of ${speakMathNode(node.radicand)}`
      const degText = speakMathNode(node.degree)
      if (degText === '3') return `cube root of ${speakMathNode(node.radicand)}`
      return `${degText}-th root of ${speakMathNode(node.radicand)}`
    }
    case 'group': {
      const label = node.bracket === '(' ? 'parentheses' : node.bracket === '[' ? 'square brackets' : 'braces'
      return `open ${label}, ${speakMathNode(node.inner)}, close ${label}`
    }
    case 'summation':
      return node.spec
        ? `summation over ${node.spec} of ${speakMathNode(node.body)}`
        : `summation of ${speakMathNode(node.body)}`
  }
}

export interface NavNode {
  id: number
  node: MathNode
  role: string
  parent: NavNode | null
  children: NavNode[]
}

function buildNavTree(node: MathNode, role: string, parent: NavNode | null, counter: { n: number }): NavNode {
  const nav: NavNode = { id: counter.n++, node, role, parent, children: [] }
  const push = (child: MathNode, childRole: string) => nav.children.push(buildNavTree(child, childRole, nav, counter))

  switch (node.kind) {
    case 'relation':
      push(node.left, 'left side')
      push(node.right, 'right side')
      break
    case 'binary':
      push(node.left, 'first term')
      push(node.right, 'second term')
      break
    case 'unary_neg':
      push(node.operand, 'negated value')
      break
    case 'fraction':
      push(node.numerator, 'numerator')
      push(node.denominator, 'denominator')
      break
    case 'power':
      push(node.base, 'base')
      push(node.exponent, 'exponent')
      break
    case 'subscript':
      push(node.base, 'base symbol')
      push(node.index, 'subscript')
      break
    case 'root':
      if (node.degree) push(node.degree, 'root index')
      push(node.radicand, 'inside the root')
      break
    case 'group':
      push(node.inner, 'grouped expression')
      break
    case 'summation':
      push(node.body, 'summation body')
      break
    default:
      break
  }
  return nav
}

function describeNodePath(nav: NavNode): string {
  const parts: string[] = []
  let cur: NavNode | null = nav
  while (cur) {
    parts.push(cur.role)
    cur = cur.parent
  }
  return parts.join(', inside ')
}

export type StructureRole = 'numerator' | 'denominator' | 'exponent' | 'subscript' | 'root'

export interface NavigatorSnapshot {
  equationLabel: string
  nodeId: number
}

export class MathExpressionNavigator {
  readonly label: string
  readonly raw: string
  readonly fallbackSpoken: string
  readonly variables: Variable[]
  readonly parseResult: ParseResult
  private readonly root: NavNode | null
  private readonly nodesById = new Map<number, NavNode>()
  private current: NavNode | null

  constructor(block: EquationBlock) {
    this.label = block.label
    this.raw = block.notation
    this.fallbackSpoken = block.spoken
    this.variables = block.variables ?? []
    this.parseResult = parseMathExpression(block.notation, block.spoken)
    if (this.parseResult.supported) {
      this.root = buildNavTree(this.parseResult.tree, 'whole expression', null, { n: 0 })
      const walk = (n: NavNode) => {
        this.nodesById.set(n.id, n)
        n.children.forEach(walk)
      }
      walk(this.root)
      this.current = this.root
    } else {
      this.root = null
      this.current = null
    }
  }

  get supported(): boolean { return this.parseResult.supported }

  snapshot(): NavigatorSnapshot | null {
    return this.current ? { equationLabel: this.label, nodeId: this.current.id } : null
  }

  restore(snap: NavigatorSnapshot | null) {
    if (!snap || snap.equationLabel !== this.label) return
    const target = this.nodesById.get(snap.nodeId)
    if (target) this.current = target
  }

  readWhole(): string {
    if (!this.parseResult.supported) {
      return `Equation: ${this.label}. ${this.fallbackSpoken} Note: structured navigation is unavailable for this notation because ${this.parseResult.reason}`
    }
    return `Equation: ${this.label}. ${speakMathNode(this.parseResult.tree)}.`
  }

  reset(): string {
    if (!this.root) return this.readWhole()
    this.current = this.root
    return `Returned to the beginning. ${this.readCurrent()}`
  }

  readCurrent(): string {
    if (!this.current) return this.readWhole()
    return `${describeNodePath(this.current)}: ${speakMathNode(this.current.node)}.`
  }

  whereAmI(): string {
    if (!this.current) return this.readWhole()
    return `You are at ${describeNodePath(this.current)} of equation ${this.label}.`
  }

  enterInside(): string {
    if (!this.current) return this.readWhole()
    if (!this.current.children.length) {
      return `This component (${speakMathNode(this.current.node)}) has no inner parts.`
    }
    this.current = this.current.children[0]
    return this.readCurrent()
  }

  goBack(): string {
    if (!this.current) return this.readWhole()
    if (!this.current.parent) {
      return `Already at the whole expression of ${this.label}.`
    }
    this.current = this.current.parent
    return this.readCurrent()
  }

  next(): string {
    if (!this.current) return this.readWhole()
    if (!this.current.parent) {
      return `You are at the whole expression. Say go inside to move to its parts.`
    }
    const siblings = this.current.parent.children
    const idx = siblings.indexOf(this.current)
    if (idx >= siblings.length - 1) {
      return `Already at the last component here (${this.current.role}).`
    }
    this.current = siblings[idx + 1]
    return this.readCurrent()
  }

  previous(): string {
    if (!this.current) return this.readWhole()
    if (!this.current.parent) {
      return `You are at the whole expression. Say go inside to move to its parts.`
    }
    const siblings = this.current.parent.children
    const idx = siblings.indexOf(this.current)
    if (idx <= 0) {
      return `Already at the first component here (${this.current.role}).`
    }
    this.current = siblings[idx - 1]
    return this.readCurrent()
  }

  explainCurrent(): string {
    if (!this.current) return this.readWhole()
    const n = this.current.node
    const kindNote =
      n.kind === 'fraction' ? 'This is a fraction. Say enter numerator or enter denominator to explore it.'
        : n.kind === 'power' ? 'This is a power expression. Say enter exponent to hear the exponent.'
          : n.kind === 'subscript' ? 'This is a subscripted symbol. Say enter subscript to hear the index.'
            : n.kind === 'root' ? 'This is a root expression. Say enter root to hear what is inside.'
              : n.kind === 'unary_neg' ? 'This is a negative value (unary minus, not subtraction).'
                : n.kind === 'scientific' ? 'This is written in scientific notation.'
                  : n.kind === 'summation' ? 'This is a summation expression.'
                    : n.kind === 'relation' ? `This compares two sides using ${RELATION_SPOKEN[n.op]}.`
                      : n.kind === 'binary' && n.op === '*' ? 'This represents multiplication.'
                        : ''
    const symMatch = n.kind === 'symbol'
      ? this.variables.find((v) => v.symbol === n.name || v.symbol.toLowerCase() === n.name.toLowerCase())
      : undefined
    const varNote = symMatch
      ? `${symMatch.spoken} means ${symMatch.meaning}${symMatch.unit ? `, measured in ${symMatch.unit}` : ''}.`
      : ''
    return [this.readCurrent(), kindNote, varNote].filter(Boolean).join(' ')
  }

  enterByRole(role: StructureRole): string {
    if (!this.current || !this.root) return this.readWhole()
    const wantedRole = role === 'root' ? 'inside the root' : role
    const matches: NavNode[] = []
    const collect = (n: NavNode) => {
      if (n.role === wantedRole) matches.push(n)
      n.children.forEach(collect)
    }
    collect(this.current)
    if (matches.length === 0 && this.current !== this.root) {
      collect(this.root)
    }
    if (matches.length === 0) {
      return `There is no ${role} in equation ${this.label}.`
    }
    if (matches.length > 1) {
      const options = matches.map((m, i) => `${i + 1}: ${speakMathNode(m.node)} (${describeNodePath(m)})`).join('; ')
      return `This equation has ${matches.length} ${role} parts. Please say go inside and move to the one you want. Options: ${options}.`
    }
    this.current = matches[0]
    return this.readCurrent()
  }
}
