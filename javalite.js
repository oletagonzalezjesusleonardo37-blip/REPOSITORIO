/* JavaLite: mini intérprete de Java (subconjunto de nivel básico) para ejecutar en el navegador */
(function (root) {
'use strict';
class JErr extends Error { constructor(n, m) { super(m); this.jn = n; this.jm = m; } }
class Stop extends Error {}
const TYPES = { int:'int', short:'int', byte:'int', long:'long', double:'double', float:'double', char:'char', boolean:'boolean', String:'String', var:'var' };
const V = (t, v) => ({ t, v });
const I = v => V('int', v | 0), D = v => V('double', v), S = v => V('String', v), B = v => V('boolean', v);
const NUL = V('null', null);
const isN = x => x.t === 'int' || x.t === 'long' || x.t === 'double' || x.t === 'char';

function lex(src) {
  const T = []; let i = 0, line = 1; const n = src.length;
  const esc = c => ({ n:'\n', t:'\t', r:'\r', '0':'\0', b:'\b' }[c] ?? c);
  const ops = ['>>>=','<<=','>>=','==','!=','<=','>=','&&','||','++','--','+=','-=','*=','/=','%=','<<','>>','->'];
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i+1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i+1] === '*') { const e = src.indexOf('*/', i+2); const end = e < 0 ? n : e; line += (src.slice(i, end).match(/\n/g) || []).length; i = e < 0 ? n : e + 2; continue; }
    if (c === '"') { let s = ''; i++; while (i < n && src[i] !== '"') { if (src[i] === '\\') { i++; s += esc(src[i]); } else s += src[i]; i++; } i++; T.push({ k:'str', v:s, line }); continue; }
    if (c === "'") { i++; let ch; if (src[i] === '\\') { i++; ch = esc(src[i]); } else ch = src[i]; i += 2; T.push({ k:'chr', v:ch.charCodeAt(0), line }); continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i+1]))) {
      const m = /^(?:0[xX][0-9a-fA-F]+|(?:\d[\d_]*\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)[lLfFdD]?/.exec(src.slice(i));
      const raw = m[0]; i += raw.length;
      const hex = /^0[xX]/.test(raw), suf = /[lLfFdD]$/.test(raw) && !hex ? raw.slice(-1).toLowerCase() : '';
      const body = raw.replace(/_/g, '').replace(/[lLfFdD]$/, hex ? '$&' : '');
      T.push({ k:'num', v:Number(hex ? raw.replace(/[lL]$/, '') : body), dbl: !hex && (/[.eE]/.test(body) || suf === 'f' || suf === 'd'), lng: suf === 'l', line });
      continue;
    }
    if (/[\p{L}_$]/u.test(c)) { const m = /^[\p{L}\p{N}_$]+/u.exec(src.slice(i))[0]; i += m.length; T.push({ k:'id', v:m, line }); continue; }
    const o = ops.find(x => src.startsWith(x, i));
    if (o) { T.push({ k:'op', v:o, line }); i += o.length; continue; }
    T.push({ k:'op', v:c, line }); i++;
  }
  T.push({ k:'eof', v:'<fin>', line });
  return T;
}

function parse(T) {
  let p = 0;
  const pk = (o = 0) => T[Math.min(p + o, T.length - 1)];
  const err = m => { throw new JErr('CompileError', `línea ${pk().line}: ${m}`); };
  const isOp = (s, o = 0) => pk(o).k === 'op' && pk(o).v === s;
  const isId = (s, o = 0) => pk(o).k === 'id' && pk(o).v === s;
  const eat = s => { if (isOp(s)) { p++; return true; } return false; };
  const eatId = s => { if (isId(s)) { p++; return true; } return false; };
  const exp = s => { if (!eat(s)) err(`se esperaba «${s}» pero se encontró «${pk().v}»`); };
  const ident = () => { if (pk().k !== 'id') err(`se esperaba un identificador y se encontró «${pk().v}»`); return T[p++].v; };
  const MODS = new Set(['public','private','protected','static','final','abstract','synchronized']);

  function skipGenerics() { if (isOp('<')) { let d = 0; do { if (isOp('<')) d++; if (isOp('>')) d--; p++; } while (d > 0 && pk().k !== 'eof'); } }
  function parseType() { let n = ident(); while (isOp('.') && pk(1).k === 'id') { p++; n = ident(); } skipGenerics(); let d = 0; while (isOp('[') && isOp(']', 1)) { p += 2; d++; } return { n, d }; }
  function isDecl() {
    let o = 0; while (isId('final', o)) o++;
    if (pk(o).k !== 'id') return false;
    const nm = pk(o).v;
    if (TYPES[nm] && pk(o + 1).k === 'id') return true;
    if (TYPES[nm] && isOp('[', o + 1)) return true;
    if (pk(o + 1).k === 'id' && !['return','else','new','case','throw'].includes(nm) && (isOp('=', o + 2) || isOp(';', o + 2) || isOp(',', o + 2) || isOp(':', o + 2))) return true;
    if (isOp('[', o + 1) && isOp(']', o + 2)) return true;
    if (/^[A-Z]/.test(nm) && isOp('<', o + 1)) return true;
    return false;
  }
  function declType(t) { const b = TYPES[t.n] || t.n; return t.d ? { arr:true, et:b, d:t.d } : b; }

  function parseDecl(noSemi) {
    while (eatId('final'));
    const t = parseType(); const ty = declType(t); const items = [];
    do {
      const name = ident(); let d = 0; while (isOp('[') && isOp(']', 1)) { p += 2; d++; }
      let init = null; if (eat('=')) init = isOp('{') ? arrLit(d || t.d) : expr();
      items.push({ name, init });
    } while (eat(','));
    if (!noSemi) exp(';');
    return { k:'decl', ty, items };
  }
  function arrLit(d) { exp('{'); const el = []; while (!isOp('}')) { el.push(isOp('{') ? arrLit(d - 1) : expr()); if (!eat(',')) break; } exp('}'); return { k:'arrlit', el }; }

  function block() { exp('{'); const b = []; while (!isOp('}')) { if (pk().k === 'eof') err('falta cerrar una llave «}»'); b.push(stmt()); } exp('}'); return { k:'block', b }; }
  function stmt() {
    if (isOp('{')) return block();
    if (eat(';')) return { k:'empty' };
    if (isDecl()) return parseDecl();
    const t = pk();
    if (t.k === 'id') switch (t.v) {
      case 'if': { p++; exp('('); const c = expr(); exp(')'); const th = stmt(); const el = eatId('else') ? stmt() : null; return { k:'if', c, th, el }; }
      case 'while': { p++; exp('('); const c = expr(); exp(')'); return { k:'while', c, body: stmt() }; }
      case 'do': { p++; const body = stmt(); if (!eatId('while')) err('falta «while» del do-while'); exp('('); const c = expr(); exp(')'); exp(';'); return { k:'dowhile', c, body }; }
      case 'for': {
        p++; exp('(');
        if (isDecl()) {
          const save = p; while (eatId('final'));
          const t2 = parseType(); const nm = ident();
          if (eat(':')) { const it = expr(); exp(')'); return { k:'foreach', ty: declType(t2), name: nm, it, body: stmt() }; }
          p = save;
        }
        let init = null; if (!isOp(';')) init = isDecl() ? parseDecl(true) : { k:'exprs', e: exprList() }; exp(';');
        const c = isOp(';') ? null : expr(); exp(';');
        const upd = isOp(')') ? [] : exprList(); exp(')');
        return { k:'for', init, c, upd, body: stmt() };
      }
      case 'switch': {
        p++; exp('('); const e = expr(); exp(')'); exp('{'); const cases = [];
        while (!isOp('}')) {
          let labels = null;
          if (eatId('default')) labels = null; else if (eatId('case')) { labels = [ternary()]; while (eat(',')) labels.push(ternary()); } else err('se esperaba case o default');
          if (!eat(':')) { exp('-'); exp('>'); }
          const body = []; while (!isId('case') && !isId('default') && !isOp('}')) body.push(stmt());
          cases.push({ labels, body });
        }
        exp('}'); return { k:'switch', e, cases };
      }
      case 'break': p++; exp(';'); return { k:'break' };
      case 'continue': p++; exp(';'); return { k:'continue' };
      case 'return': { p++; const e = isOp(';') ? null : expr(); exp(';'); return { k:'return', e }; }
    }
    const e = expr(); exp(';'); return { k:'expr', e };
  }
  const exprList = () => { const l = [expr()]; while (eat(',')) l.push(expr()); return l; };

  function expr() {
    const l = ternary();
    const t = pk();
    if (t.k === 'op' && ['=','+=','-=','*=','/=','%='].includes(t.v)) { p++; return { k:'asg', op:t.v, l, r: expr() }; }
    return l;
  }
  function ternary() { const c = bin(1); if (eat('?')) { const a = expr(); exp(':'); return { k:'tern', c, a, b: ternary() }; } return c; }
  const PREC = { '||':1, '&&':2, '==':3, '!=':3, '<':4, '>':4, '<=':4, '>=':4, '+':5, '-':5, '*':6, '/':6, '%':6 };
  function bin(min) {
    let l = unary();
    for (;;) { const t = pk(); const pr = t.k === 'op' ? PREC[t.v] : 0; if (!pr || pr < min) return l; p++; const r = bin(pr + 1); l = { k:'bin', op:t.v, l, r }; }
  }
  function unary() {
    const t = pk();
    if (t.k === 'op') {
      if (t.v === '!' || t.v === '-' || t.v === '+') { p++; return { k:'un', op:t.v, e: unary() }; }
      if (t.v === '++' || t.v === '--') { p++; return { k:'inc', op:t.v, pre:true, e: unary() }; }
      if (t.v === '(' && pk(1).k === 'id' && TYPES[pk(1).v] && pk(1).v !== 'var' && (isOp(')', 2) || isOp('[', 2))) { p++; const ty = TYPES[ident()]; while (eat('[')) exp(']'); exp(')'); return { k:'cast', ty, e: unary() }; }
    }
    return postfix(primary());
  }
  function postfix(e) {
    for (;;) {
      if (eat('[')) { const i = expr(); exp(']'); e = { k:'idx', a:e, i }; }
      else if (isOp('.')) { p++; const name = ident(); if (isOp('(')) { p++; e = { k:'call', o:e, name, args: args() }; } else e = { k:'mem', o:e, name }; }
      else if (isOp('++') || isOp('--')) { e = { k:'inc', op: T[p++].v, pre:false, e }; }
      else return e;
    }
  }
  function args() { const a = []; if (!isOp(')')) a.push(expr()); while (eat(',')) a.push(expr()); exp(')'); return a; }
  function primary() {
    const t = pk();
    if (t.k === 'num') { p++; return { k:'lit', v: t.dbl ? D(t.v) : t.lng ? V('long', t.v) : I(t.v) }; }
    if (t.k === 'str') { p++; return { k:'lit', v:S(t.v) }; }
    if (t.k === 'chr') { p++; return { k:'lit', v:V('char', t.v) }; }
    if (t.k === 'op' && t.v === '(') { p++; const e = expr(); exp(')'); return e; }
    if (t.k === 'id') {
      if (t.v === 'true' || t.v === 'false') { p++; return { k:'lit', v:B(t.v === 'true') }; }
      if (t.v === 'null') { p++; return { k:'lit', v:NUL }; }
      if (t.v === 'new') {
        p++; let n = ident(); while (isOp('.')) { p++; n = ident(); } skipGenerics();
        if (isOp('[')) {
          const dims = []; let extra = 0;
          while (isOp('[')) { p++; if (isOp(']')) { p++; extra++; } else { dims.push(expr()); exp(']'); } }
          if (!dims.length) return { k:'newarr', et: TYPES[n] || n, dims:[], init: arrLit(extra) };
          return { k:'newarr', et: TYPES[n] || n, dims, extra };
        }
        exp('('); return { k:'new', cls:n, args: args() };
      }
      p++;
      if (isOp('(')) { p++; return { k:'call', o:null, name:t.v, args: args() }; }
      return { k:'var', name:t.v };
    }
    err(`expresión no válida cerca de «${t.v}»`);
  }

  // Clase(s): se aplanan métodos y campos estáticos
  const methods = {}, fields = [];
  function member() {
    while (pk().k === 'id' && MODS.has(pk().v)) p++;
    if (isId('class') || isId('interface') || isId('enum')) { p++; ident(); skipGenerics(); while (!isOp('{')) p++; classBody(); return; }
    if (isOp('{')) { block(); return; }
    const t = parseType(); const isCtor = isOp('(');
    const name = isCtor ? t.n : ident();
    if (isOp('(')) {
      p++; const params = [];
      while (!isOp(')')) { while (eatId('final')); const pt = parseType(); params.push({ ty: declType(pt), name: ident() }); if (!eat(',')) break; }
      exp(')'); while (!isOp('{') && !isOp(';')) p++;
      const body = isOp('{') ? block() : (p++, null);
      methods[name] = { params, body, ret: t.n };
    } else fieldDecl(t, name);
  }
  function fieldDecl(t, firstName) {
    const ty = declType(t); let name = firstName;
    for (;;) { let init = null; if (eat('=')) init = isOp('{') ? arrLit(t.d) : expr(); fields.push({ ty, name, init }); if (eat(',')) name = ident(); else break; }
    exp(';');
  }
  function classBody() { exp('{'); while (!isOp('}')) { if (pk().k === 'eof') err('falta cerrar la llave de la clase'); member(); } exp('}'); }
  if (eatId('package')) { while (!eat(';')) p++; }
  while (isId('import')) { while (!eat(';')) p++; }
  while (pk().k !== 'eof') {
    while (pk().k === 'id' && MODS.has(pk().v)) p++;
    if (eatId('class') || eatId('interface') || eatId('enum')) { ident(); skipGenerics(); while (!isOp('{') && pk().k !== 'eof') p++; classBody(); } else err(`se esperaba «class» y se encontró «${pk().v}»`);
  }
  return { methods, fields };
}

/* Potencia con redondeo correcto (igual que Java) para exponentes enteros positivos */
function exactPow(x, n) {
  if (!isFinite(x) || x === 0 || !Number.isInteger(n) || n < 1 || n > 512) return Math.pow(x, n);
  const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, Math.abs(x));
  const hi = dv.getUint32(0), lo = dv.getUint32(4), be = (hi >>> 20) & 0x7ff;
  let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo), e;
  if (be === 0) e = -1074; else { m |= 1n << 52n; e = be - 1075; }
  const M = m ** BigInt(n), E = e * n, L = M.toString(2).length;
  let r;
  if (L <= 53) r = Number(M) * Math.pow(2, E);
  else {
    const sh = BigInt(L - 53); let q = M >> sh; const rem = M & ((1n << sh) - 1n), half = 1n << (sh - 1n);
    if (rem > half || (rem === half && (q & 1n))) q += 1n;
    r = Number(q) * Math.pow(2, E + L - 53);
  }
  return x < 0 && n % 2 ? -r : r;
}

/* ---------- formato ---------- */
function fmtD(v) {
  if (Number.isNaN(v)) return 'NaN'; if (v === Infinity) return 'Infinity'; if (v === -Infinity) return '-Infinity';
  const a = Math.abs(v);
  if (v === 0) return Object.is(v, -0) ? '-0.0' : '0.0';
  if (a >= 1e7 || a < 1e-3) { let s = v.toExponential().replace('e+', 'E').replace('e', 'E'); if (!/\./.test(s)) s = s.replace('E', '.0E'); return s; }
  return Number.isInteger(v) ? v.toFixed(1) : String(v);
}
function toStr(x) {
  switch (x.t) {
    case 'double': return fmtD(x.v);
    case 'char': return String.fromCharCode(x.v);
    case 'null': return 'null';
    case 'arr': return '[' + (x.et === 'int' ? 'I' : x.et === 'double' ? 'D' : 'Ljava.lang.String;') + '@1b6d3586';
    case 'obj': return x.v.cls + '@15db9742';
    default: return String(x.v);
  }
}
function format(f, a) {
  let i = 0;
  return f.replace(/%([-+0, ]*)(\d+)?(?:\.(\d+))?([a-zA-Z%])/g, (m, fl, w, pr, c) => {
    if (c === 'n') return '\n'; if (c === '%') return '%';
    const x = a[i++]; if (!x) throw new JErr('MissingFormatArgumentException', `Format specifier '${m}'`);
    let s;
    switch (c) {
      case 'd': if (x.t === 'double' || x.t === 'String') throw new JErr('IllegalFormatConversionException', `d != ${x.t === 'double' ? 'java.lang.Double' : 'java.lang.String'}`); s = String(Math.trunc(x.v)); if (fl.includes(',')) s = Number(s).toLocaleString('en-US'); break;
      case 'f': if (!isN(x) || x.t === 'int') { if (x.t === 'int') throw new JErr('IllegalFormatConversionException', 'f != java.lang.Integer'); } s = Number(x.v).toFixed(pr === undefined ? 6 : +pr); if (fl.includes(',')) { const [ip, fp] = s.split('.'); s = Number(ip).toLocaleString('en-US') + (fp ? '.' + fp : ''); } break;
      case 'e': case 'E': s = Number(x.v).toExponential(pr === undefined ? 6 : +pr).replace(/e([+-])(\d)$/, 'e$10$2'); if (c === 'E') s = s.toUpperCase(); break;
      case 's': case 'S': s = toStr(x); if (pr !== undefined) s = s.slice(0, +pr); if (c === 'S') s = s.toUpperCase(); break;
      case 'c': s = x.t === 'char' || x.t === 'int' ? String.fromCharCode(x.v) : toStr(x); break;
      case 'b': s = String(x.v); break;
      case 'x': s = (x.v >>> 0).toString(16); break;
      case 'X': s = (x.v >>> 0).toString(16).toUpperCase(); break;
      default: throw new JErr('UnknownFormatConversionException', `Conversion = '${c}'`);
    }
    if (fl.includes('+') && isN(x) && x.v >= 0 && 'dfeE'.includes(c)) s = '+' + s;
    if (w && s.length < +w) s = fl.includes('-') ? s.padEnd(+w) : (fl.includes('0') && 'dfeE'.includes(c) ? (s[0] === '-' || s[0] === '+' ? s[0] + s.slice(1).padStart(+w - 1, '0') : s.padStart(+w, '0')) : s.padStart(+w));
    return s;
  });
}

/* ---------- ejecución ---------- */
class Env { constructor(p) { this.m = new Map(); this.p = p; } find(n) { for (let e = this; e; e = e.p) { const s = e.m.get(n); if (s) return s; } return null; } }
function coerce(ty, v) {
  if (typeof ty !== 'string') return v;
  if (ty === 'double' && isN(v)) return D(v.v);
  if (ty === 'long' && isN(v) && v.t !== 'double') return V('long', v.v);
  if (ty === 'int' && v.t === 'char') return I(v.v);
  if (ty === 'char' && v.t === 'int') return V('char', v.v);
  return v;
}
const defVal = et => et === 'int' ? I(0) : et === 'long' ? V('long', 0) : et === 'double' ? D(0) : et === 'boolean' ? B(false) : et === 'char' ? V('char', 0) : NUL;

async function run(src, host) {
  const ctl = host.ctl || (host.ctl = { stop: false });
  let steps = 0;
  const tick = async () => { if (ctl.stop) throw new Stop(); if (++steps % 3000 === 0) { await new Promise(r => setTimeout(r, 0)); if (ctl.stop) throw new Stop(); } if (steps > 2e7) throw new JErr('Error', 'Ejecución detenida: el programa parece no terminar (ciclo infinito).'); };
  let prog;
  try { prog = parse(lex(src)); } catch (e) { if (e instanceof JErr) { host.err(`Error de compilación: ${e.jm}\n`); return 1; } throw e; }
  if (!prog.methods.main) { host.err('Error: no se encontró el método main.\n'); return 1; }

  // Scanner con búfer de línea (igual que Java: nextInt deja el salto de línea pendiente)
  const sc = { buf: '', pos: 0 };
  const more = async () => { const l = await host.readLine(); if (ctl.stop) throw new Stop(); if (l === null) throw new JErr('NoSuchElementException', 'No line found'); sc.buf += l + '\n'; };
  const token = async () => {
    for (;;) {
      while (sc.pos < sc.buf.length && /\s/.test(sc.buf[sc.pos])) sc.pos++;
      if (sc.pos >= sc.buf.length) { await more(); continue; }
      const s = sc.pos; while (sc.pos < sc.buf.length && !/\s/.test(sc.buf[sc.pos])) sc.pos++;
      return sc.buf.slice(s, sc.pos);
    }
  };
  const nextLine = async () => { if (sc.pos >= sc.buf.length) await more(); const e = sc.buf.indexOf('\n', sc.pos); const s = sc.buf.slice(sc.pos, e); sc.pos = e + 1; return s; };
  const mismatch = t => new JErr('InputMismatchException', `For input string: "${t}"`);

  const globals = new Env(null);
  const call = async (name, args) => {
    const m = prog.methods[name]; if (!m) throw new JErr('Error', `método no encontrado: ${name}`);
    const env = new Env(globals); m.params.forEach((pa, i) => env.m.set(pa.name, { ty: pa.ty, v: coerce(pa.ty, args[i] ?? NUL) }));
    const r = await exec(m.body, env); return r && r.ret ? r.ret.v : NUL;
  };
  const mkArr = (et, dims, i, extra) => { const n = dims[i].v; if (n < 0) throw new JErr('NegativeArraySizeException', String(n)); const last = i === dims.length - 1;
    return V('arr', Array.from({ length: n }, () => last ? (extra ? NUL : defVal(et)) : mkArr(et, dims, i + 1, extra))); };
  const idxCheck = (a, i) => { if (a.t === 'null') throw new JErr('NullPointerException', 'el arreglo es null'); if (i.v < 0 || i.v >= a.v.length) throw new JErr('ArrayIndexOutOfBoundsException', `Index ${i.v} out of bounds for length ${a.v.length}`); };

  async function ref(n, env) {
    if (n.k === 'var') { const s = env.find(n.name); if (!s) throw new JErr('Error', `variable no declarada: ${n.name}`); return { get: () => s.v, set: v => { s.v = coerce(s.ty, v); } }; }
    if (n.k === 'idx') { const a = await ev(n.a, env), i = await ev(n.i, env); idxCheck(a, i); return { get: () => a.v[i.v], set: v => { a.v[i.v] = a.et ? coerce(a.et, v) : v; } }; }
    throw new JErr('Error', 'asignación no válida');
  }
  const arith = (op, a, b) => {
    if (op === '+' && (a.t === 'String' || b.t === 'String')) return S(toStr(a) + toStr(b));
    if (op === '==' || op === '!=') { const eq = (isN(a) && isN(b)) ? a.v === b.v : a.v === b.v; return B(op === '==' ? eq : !eq); }
    if (!isN(a) || !isN(b)) throw new JErr('Error', `operación «${op}» no válida entre ${a.t} y ${b.t}`);
    const x = a.v, y = b.v;
    if (op === '<') return B(x < y); if (op === '>') return B(x > y); if (op === '<=') return B(x <= y); if (op === '>=') return B(x >= y);
    const dbl = a.t === 'double' || b.t === 'double', lng = a.t === 'long' || b.t === 'long';
    let r;
    if (op === '+') r = x + y; else if (op === '-') r = x - y; else if (op === '*') r = x * y;
    else if (op === '/') { if (!dbl && y === 0) throw new JErr('ArithmeticException', '/ by zero'); r = dbl ? x / y : Math.trunc(x / y); }
    else if (op === '%') { if (!dbl && y === 0) throw new JErr('ArithmeticException', '/ by zero'); r = x % y; }
    return dbl ? D(r) : lng ? V('long', r) : I(r);
  };
  const strM = (s, name, a) => {
    const str = s.v; if (s.t === 'null') throw new JErr('NullPointerException', `no se puede llamar ${name}() sobre null`);
    switch (name) {
      case 'length': return I(str.length); case 'charAt': { const i = a[0].v; if (i < 0 || i >= str.length) throw new JErr('StringIndexOutOfBoundsException', `index ${i}, length ${str.length}`); return V('char', str.charCodeAt(i)); }
      case 'equals': return B(a[0].t === 'String' && a[0].v === str); case 'equalsIgnoreCase': return B(a[0].t === 'String' && a[0].v.toLowerCase() === str.toLowerCase());
      case 'toLowerCase': return S(str.toLowerCase()); case 'toUpperCase': return S(str.toUpperCase()); case 'trim': return S(str.trim());
      case 'isEmpty': return B(str.length === 0); case 'substring': return S(str.substring(a[0].v, a[1] ? a[1].v : undefined));
      case 'indexOf': return I(str.indexOf(a[0].t === 'char' ? String.fromCharCode(a[0].v) : a[0].v)); case 'contains': return B(str.includes(a[0].v));
      case 'compareTo': return I(str < a[0].v ? -1 : str > a[0].v ? 1 : 0); case 'toString': return s; case 'concat': return S(str + a[0].v);
    }
    throw new JErr('Error', `método String.${name}() no soportado`);
  };
  const M = Math;
  const mathM = (name, a) => {
    const x = a[0] && a[0].v, dbl = a.some(q => q.t === 'double'), lng = a.some(q => q.t === 'long');
    switch (name) {
      case 'pow': return D(exactPow(x, a[1].v)); case 'sqrt': return D(M.sqrt(x)); case 'cbrt': return D(M.cbrt(x));
      case 'abs': return dbl ? D(M.abs(x)) : V(lng ? 'long' : 'int', M.abs(x)); case 'max': return dbl ? D(M.max(x, a[1].v)) : V(lng ? 'long' : 'int', M.max(x, a[1].v));
      case 'min': return dbl ? D(M.min(x, a[1].v)) : V(lng ? 'long' : 'int', M.min(x, a[1].v)); case 'round': return V('long', M.floor(x + 0.5));
      case 'floor': return D(M.floor(x)); case 'ceil': return D(M.ceil(x)); case 'random': return D(M.random()); case 'log': return D(M.log(x)); case 'log10': return D(M.log10(x));
      case 'sin': return D(M.sin(x)); case 'cos': return D(M.cos(x)); case 'tan': return D(M.tan(x)); case 'hypot': return D(M.hypot(x, a[1].v)); case 'exp': return D(M.exp(x));
      case 'toRadians': return D(x * M.PI / 180); case 'toDegrees': return D(x * 180 / M.PI);
    }
    throw new JErr('Error', `Math.${name}() no soportado`);
  };
  const arraysM = (name, a) => {
    const arr = a[0];
    switch (name) {
      case 'sort': { const num = arr.et !== 'String'; const items = arr.v; const lo = a.length === 3 ? a[1].v : 0, hi = a.length === 3 ? a[2].v : items.length;
        const part = items.slice(lo, hi).sort((p, q) => num ? p.v - q.v : (p.v < q.v ? -1 : p.v > q.v ? 1 : 0)); part.forEach((v, i) => { items[lo + i] = v; }); return NUL; }
      case 'toString': return S('[' + arr.v.map(toStr).join(', ') + ']');
      case 'fill': arr.v.fill(coerce(arr.et, a[1])); return NUL;
      case 'copyOf': { const r = V('arr', Array.from({ length: a[1].v }, (_, i) => i < arr.v.length ? arr.v[i] : defVal(arr.et))); r.et = arr.et; return r; }
      case 'equals': return B(arr.v.length === a[1].v.length && arr.v.every((q, i) => q.v === a[1].v[i].v));
    }
    throw new JErr('Error', `Arrays.${name}() no soportado`);
  };
  const rnd = { cls: 'Random' };
  async function method(o, name, a) {
    if (o.t === 'String') return strM(o, name, a);
    if (o.t === 'null') throw new JErr('NullPointerException', `no se puede llamar ${name}() sobre null`);
    if (o.t === 'arr' && name === 'length') return I(o.v.length);
    const c = o.v && o.v.cls;
    switch (c) {
      case 'out': case 'err': {
        const w = c === 'err' ? host.err : host.out;
        if (name === 'println') { w((a.length ? toStr(a[0]) : '') + '\n'); return NUL; }
        if (name === 'print') { w(toStr(a[0])); return NUL; }
        if (name === 'printf' || name === 'format') { w(format(a[0].v, a.slice(1))); return NUL; }
        if (name === 'flush') return NUL; break;
      }
      case 'Scanner':
        switch (name) {
          case 'nextInt': case 'nextLong': { const t = await token(); if (!/^[+-]?\d+$/.test(t)) throw mismatch(t); return name === 'nextInt' ? I(+t) : V('long', +t); }
          case 'nextDouble': case 'nextFloat': { const t = await token(); if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) throw mismatch(t); return D(+t); }
          case 'next': return S(await token());
          case 'nextLine': return S(await nextLine());
          case 'nextBoolean': { const t = await token(); if (!/^(true|false)$/i.test(t)) throw mismatch(t); return B(t.toLowerCase() === 'true'); }
          case 'close': return NUL;
        } break;
      case 'Random':
        if (name === 'nextInt') return a.length ? I(M.floor(M.random() * a[a.length - 1].v) + (a.length === 2 ? a[0].v : 0)) : I((M.random() * 4294967296) - 2147483648);
        if (name === 'nextDouble') return D(M.random()); if (name === 'nextBoolean') return B(M.random() < 0.5); break;
      case 'Math': return mathM(name, a);
      case 'Arrays': return arraysM(name, a);
      case 'Integer': if (name === 'parseInt' || name === 'valueOf') { const t = a[0].t === 'String' ? a[0].v.trim() : String(a[0].v); if (!/^[+-]?\d+$/.test(t)) throw new JErr('NumberFormatException', `For input string: "${t}"`); return I(+t); } if (name === 'toString') return S(toStr(a[0])); break;
      case 'Double': if (name === 'parseDouble' || name === 'valueOf') { const t = String(a[0].v).trim(); if (t === '' || isNaN(+t)) throw new JErr('NumberFormatException', `For input string: "${t}"`); return D(+t); } break;
      case 'String': if (name === 'valueOf') return S(toStr(a[0])); if (name === 'format') return S(format(a[0].v, a.slice(1))); break;
      case 'System': if (name === 'currentTimeMillis') return V('long', Date.now()); if (name === 'nanoTime') return V('long', M.floor(performance.now() * 1e6)); if (name === 'exit') throw new Stop(); break;
    }
    throw new JErr('Error', `método ${name}() no soportado`);
  }
  const cls = n => V('obj', { cls: n });

  async function ev(n, env) {
    await tick();
    switch (n.k) {
      case 'lit': return n.v;
      case 'var': { const s = env.find(n.name); if (s) return s.v; if (/^[A-Z]/.test(n.name) || n.name === 'System') return cls(n.name); throw new JErr('Error', `variable no declarada: ${n.name}`); }
      case 'asg': {
        const r = await ref(n.l, env); let v = await ev(n.r, env);
        if (n.op !== '=') { const cur = r.get(); v = arith(n.op[0], cur, v); if (cur.t === 'int' && v.t === 'double') v = I(Math.trunc(v.v)); else if (cur.t === 'int') v = I(v.v); else if (cur.t === 'char') v = V('char', v.v); }
        r.set(v); return r.get();
      }
      case 'inc': { const r = await ref(n.e, env); const old = r.get(); const nv = old.t === 'double' ? D(old.v + (n.op === '++' ? 1 : -1)) : V(old.t, old.t === 'int' ? (old.v + (n.op === '++' ? 1 : -1)) | 0 : old.v + (n.op === '++' ? 1 : -1)); r.set(nv); return n.pre ? nv : old; }
      case 'un': { const v = await ev(n.e, env); if (n.op === '!') return B(!v.v); if (n.op === '-') return v.t === 'double' ? D(-v.v) : V(v.t === 'char' ? 'int' : v.t, -v.v); return v; }
      case 'bin': {
        if (n.op === '&&') { const l = await ev(n.l, env); return l.v ? B((await ev(n.r, env)).v) : B(false); }
        if (n.op === '||') { const l = await ev(n.l, env); return l.v ? B(true) : B((await ev(n.r, env)).v); }
        const l = await ev(n.l, env), r = await ev(n.r, env); const res = arith(n.op, l, r);
        return res.t === 'int' ? I(res.v) : res;
      }
      case 'tern': return (await ev(n.c, env)).v ? ev(n.a, env) : ev(n.b, env);
      case 'cast': { const v = await ev(n.e, env); if (n.ty === 'int') return I(Number.isNaN(v.v) ? 0 : Math.trunc(v.v)); if (n.ty === 'long') return V('long', Math.trunc(v.v)); if (n.ty === 'double') return D(v.v); if (n.ty === 'char') return V('char', v.v); return v; }
      case 'idx': { const a = await ev(n.a, env), i = await ev(n.i, env); idxCheck(a, i); return a.v[i.v]; }
      case 'mem': {
        const o = await ev(n.o, env);
        if (o.t === 'arr' && n.name === 'length') return I(o.v.length);
        if (o.v && o.v.cls === 'System') return cls(n.name);
        if (o.v && o.v.cls === 'Math') return D(n.name === 'PI' ? M.PI : M.E);
        if (o.v && o.v.cls === 'Integer') return I(n.name === 'MAX_VALUE' ? 2147483647 : -2147483648);
        if (o.v && o.v.cls === 'Double') return D(n.name === 'MAX_VALUE' ? Number.MAX_VALUE : Number.MIN_VALUE);
        throw new JErr('Error', `campo no soportado: ${n.name}`);
      }
      case 'call': {
        const a = []; for (const x of n.args) a.push(await ev(x, env));
        if (!n.o) return call(n.name, a);
        return method(await ev(n.o, env), n.name, a);
      }
      case 'new': {
        if (n.cls === 'Scanner') return cls('Scanner'); if (n.cls === 'Random') return cls('Random');
        if (n.cls === 'String') return S(n.args.length ? toStr(await ev(n.args[0], env)) : '');
        throw new JErr('Error', `no se puede crear «new ${n.cls}»: la clase no está soportada`);
      }
      case 'newarr': {
        if (n.init) return ev(n.init, env, n.et);
        const dims = []; for (const d of n.dims) dims.push(await ev(d, env));
        const a = mkArr(n.et, dims, 0, n.extra); tagArr(a, n.et, dims.length + (n.extra || 0)); return a;
      }
      case 'arrlit': { const vals = []; for (const x of n.el) vals.push(await ev(x, env)); return litArr(vals); }
    }
    throw new JErr('Error', `expresión no soportada: ${n.k}`);
  }
  function tagArr(a, et, depth) { a.et = depth > 1 ? 'arr' : et; if (depth > 1) a.v.forEach(x => x.t === 'arr' && tagArr(x, et, depth - 1)); }
  function litArr(vals) { const first = vals.find(x => x); const a = V('arr', vals); a.et = !first ? 'int' : first.t === 'double' ? 'double' : first.t === 'String' ? 'String' : first.t === 'arr' ? 'arr' : first.t === 'boolean' ? 'boolean' : first.t === 'char' ? 'char' : first.t === 'long' ? 'long' : 'int';
    if (a.et === 'double') a.v = vals.map(x => coerce('double', x)); return a; }

  async function exec(n, env) {
    await tick();
    switch (n.k) {
      case 'block': { const e = new Env(env); for (const s of n.b) { const r = await exec(s, e); if (r) return r; } return; }
      case 'empty': return;
      case 'decl':
        for (const it of n.items) {
          let v = it.init ? await ev(it.init, env) : (typeof n.ty === 'string' ? defVal(n.ty) : NUL);
          if (n.ty.arr && v.t === 'arr' && !v.et) v.et = n.ty.et;
          if (n.ty.arr && v.t === 'arr' && it.init && it.init.k === 'arrlit') { const et = n.ty.et; v.et = n.ty.d > 1 ? 'arr' : et; if (n.ty.d === 1) v.v = v.v.map(x => coerce(et, x)); }
          if (n.ty === 'var') n.ty = v.t;
          env.m.set(it.name, { ty: n.ty, v: coerce(n.ty, v) });
        }
        return;
      case 'expr': await ev(n.e, env); return;
      case 'exprs': for (const e of n.e) await ev(e, env); return;
      case 'if': if ((await ev(n.c, env)).v) return exec(n.th, env); else if (n.el) return exec(n.el, env); return;
      case 'while': while ((await ev(n.c, env)).v) { const r = await exec(n.body, env); if (r) { if (r.brk) break; if (r.cont) continue; return r; } } return;
      case 'dowhile': do { const r = await exec(n.body, env); if (r) { if (r.brk) break; if (r.cont) continue; return r; } } while ((await ev(n.c, env)).v); return;
      case 'for': {
        const e = new Env(env); if (n.init) await exec(n.init, e);
        while (!n.c || (await ev(n.c, e)).v) {
          const r = await exec(n.body, e); if (r) { if (r.brk) break; if (!r.cont) return r; }
          for (const u of n.upd) await ev(u, e);
        } return;
      }
      case 'foreach': {
        const it = await ev(n.it, env); const e = new Env(env);
        for (const x of it.v) { e.m.set(n.name, { ty: n.ty, v: coerce(n.ty, x) }); const r = await exec(n.body, e); if (r) { if (r.brk) break; if (!r.cont) return r; } } return;
      }
      case 'switch': {
        const v = await ev(n.e, env); let hit = -1;
        for (let i = 0; i < n.cases.length && hit < 0; i++) { const c = n.cases[i]; if (!c.labels) continue; for (const l of c.labels) { const lv = await ev(l, env); if (lv.v === v.v) { hit = i; break; } } }
        if (hit < 0) hit = n.cases.findIndex(c => !c.labels);
        if (hit < 0) return;
        const e = new Env(env);
        for (let i = hit; i < n.cases.length; i++) for (const s of n.cases[i].body) { const r = await exec(s, e); if (r) { if (r.brk) return; return r; } } return;
      }
      case 'break': return { brk: true };
      case 'continue': return { cont: true };
      case 'return': return { ret: n.e ? await ev(n.e, env) : NUL };
    }
    throw new JErr('Error', `sentencia no soportada: ${n.k}`);
  }

  try {
    for (const f of prog.fields) { const v = f.init ? await ev(f.init, globals) : defVal(f.ty); if (f.ty.arr && v.t === 'arr' && !v.et) v.et = f.ty.et; globals.m.set(f.name, { ty: f.ty, v: coerce(f.ty, v) }); }
    await call('main', [NUL]);
    return 0;
  } catch (e) {
    if (e instanceof Stop) return 130;
    if (e instanceof JErr) { host.err(`\nException in thread "main" ${e.jn}${e.jm ? ': ' + e.jm : ''}\n`); return 1; }
    if (e instanceof RangeError) { host.err('\nException in thread "main" StackOverflowError\n'); return 1; }
    host.err('\nError interno: ' + e.message + '\n'); return 1;
  }
}
root.JavaLite = { run };
if (typeof module !== 'undefined') module.exports = { run };
})(typeof window !== 'undefined' ? window : globalThis);
