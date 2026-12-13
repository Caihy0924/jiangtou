/* 实时模拟：安全表达式解析 + 定步长数值积分（纯逻辑，可在 Node 里测） */

const FUNCS = {
  sin: [1, Math.sin],
  cos: [1, Math.cos],
  tan: [1, Math.tan],
  sqrt: [1, Math.sqrt],
  abs: [1, Math.abs],
  exp: [1, Math.exp],
  log: [1, Math.log],
  ln: [1, Math.log],
  floor: [1, Math.floor],
  ceil: [1, Math.ceil],
  round: [1, Math.round],
  pow: [2, Math.pow],
  min: [2, Math.min],
  max: [2, Math.max]
};

const CONSTS = { pi: Math.PI, e: Math.E };

export const SIM_KEY_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,15}$/;

function tokenize(src) {
  const s = String(src == null ? "" : src);
  const out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i += 1; continue; }
    if ((c >= "0" && c <= "9") || c === ".") {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i));
      if (!m) throw new Error("数字格式不对");
      out.push({ t: "num", v: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      const m = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(s.slice(i));
      out.push({ t: "id", v: m[0] });
      i += m[0].length;
      continue;
    }
    if ("+-*/^(),".includes(c)) { out.push({ t: "op", v: c }); i += 1; continue; }
    throw new Error("不认识的字符：" + c);
  }
  return out;
}

function buildAst(tokens, allowed) {
  let pos = 0;
  const peek = () => tokens[pos];
  const isOp = (v) => peek() && peek().t === "op" && peek().v === v;

  function expr() { return add(); }

  function add() {
    let left = mul();
    while (peek() && peek().t === "op" && (peek().v === "+" || peek().v === "-")) {
      const op = tokens[pos].v;
      pos += 1;
      left = { type: "bin", op: op, l: left, r: mul() };
    }
    return left;
  }

  function mul() {
    let left = unary();
    while (peek() && peek().t === "op" && (peek().v === "*" || peek().v === "/")) {
      const op = tokens[pos].v;
      pos += 1;
      left = { type: "bin", op: op, l: left, r: unary() };
    }
    return left;
  }

  function unary() {
    if (peek() && peek().t === "op" && (peek().v === "+" || peek().v === "-")) {
      const op = tokens[pos].v;
      pos += 1;
      const v = unary();
      return op === "-" ? { type: "neg", v: v } : v;
    }
    return power();
  }

  function power() {
    const base = primary();
    if (isOp("^")) {
      pos += 1;
      return { type: "bin", op: "^", l: base, r: unary() };
    }
    return base;
  }

  function primary() {
    const t = peek();
    if (!t) throw new Error("公式不完整");
    if (t.t === "num") { pos += 1; return { type: "num", v: t.v }; }
    if (t.t === "id") {
      const name = t.v;
      pos += 1;
      if (isOp("(")) {
        const fn = FUNCS[name.toLowerCase()];
        if (!fn) throw new Error("不支持的函数：" + name);
        pos += 1;
        const args = [];
        if (!isOp(")")) {
          args.push(expr());
          while (isOp(",")) { pos += 1; args.push(expr()); }
        }
        if (!isOp(")")) throw new Error("缺少右括号");
        pos += 1;
        if (args.length !== fn[0]) throw new Error(name + " 需要 " + fn[0] + " 个参数");
        return { type: "call", name: name.toLowerCase(), args: args };
      }
      const key = name.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(CONSTS, key)) {
        return { type: "num", v: CONSTS[key] };
      }
      if (!allowed.has(name) && !allowed.has(key)) throw new Error("未知变量：" + name);
      return { type: "var", name: allowed.has(name) ? name : key };
    }
    if (t.t === "op" && t.v === "(") {
      pos += 1;
      const inner = expr();
      if (!isOp(")")) throw new Error("缺少右括号");
      pos += 1;
      return inner;
    }
    throw new Error("公式里有不认识的符号：" + t.v);
  }

  const ast = expr();
  if (pos !== tokens.length) throw new Error("公式后面多了东西");
  return ast;
}

/* 解析一条公式；allowed 是可用的变量名集合。返回 {ok, ast} 或 {ok:false, error} */
export function parseSimExpr(src, allowedNames) {
  try {
    const allowed = allowedNames instanceof Set ? allowedNames : new Set(allowedNames || []);
    const tokens = tokenize(src);
    if (!tokens.length) throw new Error("公式是空的");
    return { ok: true, ast: buildAst(tokens, allowed) };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

export function evalSimExpr(ast, scope) {
  if (!ast) return NaN;
  switch (ast.type) {
    case "num":
      return ast.v;
    case "var":
      return typeof scope[ast.name] === "number" ? scope[ast.name] : NaN;
    case "neg":
      return -evalSimExpr(ast.v, scope);
    case "bin": {
      const a = evalSimExpr(ast.l, scope);
      const b = evalSimExpr(ast.r, scope);
      if (ast.op === "+") return a + b;
      if (ast.op === "-") return a - b;
      if (ast.op === "*") return a * b;
      if (ast.op === "/") return a / b;
      if (ast.op === "^") return Math.pow(a, b);
      return NaN;
    }
    case "call": {
      const fn = FUNCS[ast.name];
      if (!fn) return NaN;
      const args = ast.args.map((x) => evalSimExpr(x, scope));
      return fn[1].apply(Math, args);
    }
    default:
      return NaN;
  }
}

/* 把清洗后的 sim 参数变成一个可步进的引擎；公式坏了会抛错 */
export function createSimEngine(params) {
  const stateKeys = params.state.map((s) => s.key);
  const varKeys = params.vars.map((v) => v.key);
  const names = new Set(stateKeys.concat(varKeys, ["dt", "t"]));
  const dt = params.dt;

  const vars = {};
  params.vars.forEach((v) => { vars[v.key] = v.value; });
  const initState = {};
  params.state.forEach((s) => { initState[s.key] = s.init; });
  let state = Object.assign({}, initState);
  let time = 0;

  const rules = params.rules.map((r) => {
    const parsed = parseSimExpr(r.expr, names);
    if (!parsed.ok) throw new Error(r.target + "：" + parsed.error);
    return { target: r.target, ast: parsed.ast };
  });

  function scope() {
    return Object.assign({}, state, vars, { dt: dt, t: time });
  }

  return {
    names: names,
    vars: vars,
    state: () => Object.assign({}, state),
    time: () => time,
    setVar(key, value) {
      if (Object.prototype.hasOwnProperty.call(vars, key)) {
        const n = Number(value);
        if (Number.isFinite(n)) vars[key] = n;
      }
    },
    step() {
      const sc = scope();
      const next = {};
      for (let i = 0; i < rules.length; i++) {
        const r = rules[i];
        const v = evalSimExpr(r.ast, sc);
        if (!Number.isFinite(v) || Math.abs(v) > 1e9) return false;
        next[r.target] = v;
      }
      Object.assign(state, next);
      time += dt;
      return true;
    },
    reset() {
      state = Object.assign({}, initState);
      time = 0;
      params.vars.forEach((v) => { vars[v.key] = v.value; });
    },
    evalExpr(ast) {
      return evalSimExpr(ast, scope());
    }
  };
}
