import type { Token, TokenType } from "./pineLexer";
import type {
  ProgramNode,
  StatementNode,
  ExpressionNode,
  CallArgument,
} from "./pineAst";

export class PineParser {
  private tokens: Token[];
  private current = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parse(): ProgramNode {
    const body: StatementNode[] = [];

    while (!this.isAtEnd()) {
      // Skip empty lines
      if (this.match("NEWLINE")) continue;

      const startPos = this.current;
      try {
        const stmt = this.statement();
        if (stmt) body.push(stmt);
      } catch {
        // Skip to next newline on error
        this.synchronize();
      }

      // Guarantee forward progress even if a statement failed/skipped without advancing
      if (this.current === startPos && !this.isAtEnd()) {
        this.advance();
      }
    }

    return { type: "Program", body };
  }

  private static readonly DECL_PREFIXES = new Set([
    "var",
    "varip",
    "int",
    "float",
    "bool",
    "string",
    "color",
    "line",
    "label",
    "box",
    "table",
  ]);

  private statement(): StatementNode | null {
    const startToken = this.peek();
    const line = startToken.line;
    const baseCol = startToken.col;

    // 1. Handle user-defined function declaration: ident(...) => ...
    if (this.isFunctionDeclaration()) {
      const fnName = this.advance().value; // function name
      this.consume("LPAREN", "Expected '(' in function declaration.");
      const params: string[] = [];
      if (!this.check("RPAREN")) {
        do {
          // Support optional type annotation like `label id`, `float price`, `series float x`
          const idents: string[] = [];
          while (this.check("IDENT")) {
            idents.push(this.advance().value);
          }
          if (idents.length > 0) {
            params.push(idents[idents.length - 1]);
          }
          // Skip optional default value (e.g. `= 0`)
          if (this.match("ASSIGN")) {
            while (!this.isAtEnd() && !this.check("COMMA") && !this.check("RPAREN")) {
              this.advance();
            }
          }
        } while (this.match("COMMA"));
      }
      this.consume("RPAREN", "Expected ')' in function declaration.");
      this.consume("ASSIGN", "Expected '=>' in function declaration.");
      this.consume("GT", "Expected '=>' in function declaration.");

      let body: StatementNode[] = [];
      if (!this.check("NEWLINE") && !this.isAtEnd()) {
        const inlineStmt = this.statement();
        if (inlineStmt) body = [inlineStmt];
      } else {
        this.consumeLineEnd();
        body = this.parseIndentedBlock(baseCol);
      }

      return {
        type: "FunctionDeclaration",
        name: fnName,
        params,
        body,
        line,
      };
    }

    // 2. Handle switch block: switch expr ...
    if (this.check("IDENT") && this.peek().value === "switch") {
      this.skipIndentedBlock(baseCol);
      return null;
    }

    // 3. Handle if / else block
    if (this.check("IDENT") && this.peek().value === "if") {
      this.advance(); // consume 'if'
      const test = this.expression();
      this.consumeLineEnd();
      const consequent = this.parseIndentedBlock(baseCol);
      let alternate: StatementNode[] | undefined;
      if (
        !this.isAtEnd() &&
        this.check("IDENT") &&
        this.peek().value === "else" &&
        this.peek().col === baseCol
      ) {
        this.advance(); // consume 'else'
        this.consumeLineEnd();
        alternate = this.parseIndentedBlock(baseCol);
      }
      return {
        type: "IfStatement",
        test,
        consequent,
        alternate,
        line,
      };
    }

    // 4. Handle tuple assignment: [a, b] = expr
    if (this.check("LBRACKET")) {
      const saved = this.current;
      try {
        this.advance(); // '['
        const targets: string[] = [];
        if (this.check("IDENT")) {
          targets.push(this.advance().value);
          while (this.match("COMMA")) {
            targets.push(this.consume("IDENT", "Expected identifier in tuple.").value);
          }
          if (this.match("RBRACKET") && this.match("ASSIGN", "REASSIGN")) {
            const value = this.expression();
            this.consumeLineEnd();
            return {
              type: "TupleAssignmentStatement",
              targets,
              value,
              line,
            };
          }
        }
      } catch {
        /* fallback to expression */
      }
      this.current = saved;
    }

    // 5. Handle optional 'var' / type annotations before assignment (e.g. var line pdhLine = na)
    if (this.check("IDENT") && PineParser.DECL_PREFIXES.has(this.peek().value)) {
      const saved = this.current;
      while (this.check("IDENT") && PineParser.DECL_PREFIXES.has(this.peek().value)) {
        // Stop if this keyword itself is being assigned (unlikely) or called
        if (
          this.peekNext()?.type === "ASSIGN" ||
          this.peekNext()?.type === "REASSIGN" ||
          this.peekNext()?.type === "LPAREN"
        ) {
          break;
        }
        this.advance();
      }
      if (
        this.check("IDENT") &&
        (this.peekNext()?.type === "ASSIGN" || this.peekNext()?.type === "REASSIGN")
      ) {
        const targetToken = this.advance();
        const opToken = this.advance();
        const expr = this.expression();
        this.consumeLineEnd();
        return {
          type: "AssignmentStatement",
          target: targetToken.value,
          op: opToken.type === "REASSIGN" ? ":=" : "=",
          value: expr,
          line,
        };
      }
      this.current = saved;
    }

    // 6. Standard assignment: IDENT = expr or IDENT := expr
    if (
      this.check("IDENT") &&
      (this.peekNext()?.type === "ASSIGN" || this.peekNext()?.type === "REASSIGN")
    ) {
      const targetToken = this.advance();
      const opToken = this.advance(); // = or :=
      const expr = this.expression();
      this.consumeLineEnd();
      return {
        type: "AssignmentStatement",
        target: targetToken.value,
        op: opToken.type === "REASSIGN" ? ":=" : "=",
        value: expr,
        line,
      };
    }

    // 7. Expression statement (e.g. indicator(...), plot(...), plotshape(...), fill(...))
    const expr = this.expression();
    this.consumeLineEnd();
    return {
      type: "ExpressionStatement",
      expression: expr,
      line,
    };
  }

  private isFunctionDeclaration(): boolean {
    if (!this.check("IDENT") || this.peekNext()?.type !== "LPAREN") return false;
    let idx = this.current + 2;
    let depth = 1;
    while (idx < this.tokens.length && depth > 0) {
      const t = this.tokens[idx];
      if (t.type === "EOF" || t.type === "NEWLINE") return false;
      if (t.type === "LPAREN") depth++;
      else if (t.type === "RPAREN") depth--;
      idx++;
    }
    if (depth !== 0 || idx + 1 >= this.tokens.length) return false;
    return (
      this.tokens[idx].type === "ASSIGN" &&
      this.tokens[idx + 1].type === "GT"
    );
  }

  private parseIndentedBlock(parentCol: number): StatementNode[] {
    const stmts: StatementNode[] = [];
    while (!this.isAtEnd()) {
      if (this.match("NEWLINE")) continue;
      if (this.peek().col <= parentCol) break;
      const startPos = this.current;
      try {
        const stmt = this.statement();
        if (stmt) stmts.push(stmt);
      } catch {
        this.synchronize();
      }
      if (this.current === startPos && !this.isAtEnd()) {
        this.advance();
      }
    }
    return stmts;
  }

  private skipIndentedBlock(parentCol: number) {
    // Skip remainder of the header line
    while (!this.isAtEnd() && !this.check("NEWLINE")) {
      this.advance();
    }
    this.consumeLineEnd();
    // Skip indented body lines
    while (!this.isAtEnd()) {
      if (this.match("NEWLINE")) continue;
      if (this.peek().col <= parentCol) break;
      while (!this.isAtEnd() && !this.check("NEWLINE")) {
        this.advance();
      }
      this.consumeLineEnd();
    }
  }

  private consumeLineEnd() {
    while (!this.isAtEnd() && this.match("NEWLINE")) {
      // Consume trailing newlines
    }
  }

  private synchronize() {
    if (!this.isAtEnd()) {
      this.advance();
    }
    while (!this.isAtEnd()) {
      if (this.previous().type === "NEWLINE") return;
      this.advance();
    }
  }

  // ── Expressions (Operator Precedence) ────────────────────────────────

  private expression(): ExpressionNode {
    return this.conditional();
  }

  // Ternary: test ? consequent : alternate
  private conditional(): ExpressionNode {
    let expr = this.logicalOr();

    if (this.match("QUESTION")) {
      const consequent = this.expression();
      this.consume("COLON", "Expected ':' in conditional ternary operator.");
      const alternate = this.conditional();
      expr = {
        type: "ConditionalExpression",
        test: expr,
        consequent,
        alternate,
      };
    }

    return expr;
  }

  // Logical OR: a or b
  private logicalOr(): ExpressionNode {
    let expr = this.logicalAnd();

    while (this.match("OR")) {
      const op = this.previous().value;
      this.consumeLineEnd();
      const right = this.logicalAnd();
      expr = {
        type: "BinaryExpression",
        op,
        left: expr,
        right,
      };
    }

    return expr;
  }

  // Logical AND: a and b
  private logicalAnd(): ExpressionNode {
    let expr = this.equality();

    while (this.match("AND")) {
      const op = this.previous().value;
      this.consumeLineEnd();
      const right = this.equality();
      expr = {
        type: "BinaryExpression",
        op,
        left: expr,
        right,
      };
    }

    return expr;
  }

  // Equality: ==, !=
  private equality(): ExpressionNode {
    let expr = this.relational();

    while (this.match("EQ", "NEQ")) {
      const op = this.previous().value;
      const right = this.relational();
      expr = {
        type: "BinaryExpression",
        op,
        left: expr,
        right,
      };
    }

    return expr;
  }

  // Relational: <, <=, >, >=
  private relational(): ExpressionNode {
    let expr = this.additive();

    while (this.match("LT", "LTE", "GT", "GTE")) {
      const op = this.previous().value;
      const right = this.additive();
      expr = {
        type: "BinaryExpression",
        op,
        left: expr,
        right,
      };
    }

    return expr;
  }

  // Additive: +, -
  private additive(): ExpressionNode {
    let expr = this.multiplicative();

    while (this.match("PLUS", "MINUS")) {
      const op = this.previous().value;
      const right = this.multiplicative();
      expr = {
        type: "BinaryExpression",
        op,
        left: expr,
        right,
      };
    }

    return expr;
  }

  // Multiplicative: *, /, %
  private multiplicative(): ExpressionNode {
    let expr = this.unary();

    while (this.match("STAR", "SLASH", "PERCENT")) {
      const op = this.previous().value;
      const right = this.unary();
      expr = {
        type: "BinaryExpression",
        op,
        left: expr,
        right,
      };
    }

    return expr;
  }

  // Unary: not, -, +
  private unary(): ExpressionNode {
    if (this.match("NOT", "MINUS", "PLUS")) {
      const op = this.previous().value as "+" | "-" | "not" | "!";
      const argument = this.unary();
      return {
        type: "UnaryExpression",
        op,
        argument,
      };
    }

    return this.postfix();
  }

  // Postfix: function calls and history index series[offset]
  private postfix(): ExpressionNode {
    let expr = this.primary();

    while (true) {
      if (this.match("DOT")) {
        const propToken = this.consume(
          "IDENT",
          "Expected property identifier after '.'"
        );
        if (expr.type === "Identifier") {
          expr = {
            type: "MemberAccess",
            object: expr.name,
            property: propToken.value,
          };
        } else if (expr.type === "MemberAccess") {
          expr = {
            type: "MemberAccess",
            object: `${expr.object}.${expr.property}`,
            property: propToken.value,
          };
        }
      } else if (this.match("LPAREN")) {
        // Function call
        let calleeName = "";
        if (expr.type === "Identifier") {
          calleeName = expr.name;
        } else if (expr.type === "MemberAccess") {
          calleeName = `${expr.object}.${expr.property}`;
        } else {
          calleeName = "anonymous";
        }

        const args = this.argumentList();
        this.consume("RPAREN", "Expected ')' after function arguments.");
        expr = {
          type: "CallExpression",
          callee: calleeName,
          args,
        };
      } else if (this.match("LBRACKET")) {
        // History index: expr[offset]
        const offset = this.expression();
        this.consume("RBRACKET", "Expected ']' after history index.");
        expr = {
          type: "HistoryIndex",
          target: expr,
          offset,
        };
      } else {
        break;
      }
    }

    return expr;
  }

  private argumentList(): CallArgument[] {
    const args: CallArgument[] = [];

    if (!this.check("RPAREN")) {
      do {
        // Check for named argument: name = expr
        if (this.check("IDENT") && this.peekNext()?.type === "ASSIGN") {
          const nameToken = this.advance();
          this.advance(); // consume '='
          const val = this.expression();
          args.push({ name: nameToken.value, value: val });
        } else {
          const val = this.expression();
          args.push({ value: val });
        }
      } while (this.match("COMMA"));
    }

    return args;
  }

  // Primary literals
  private primary(): ExpressionNode {
    if (this.match("NUMBER")) {
      return { type: "NumberLiteral", value: parseFloat(this.previous().value) };
    }
    if (this.match("STRING")) {
      return { type: "StringLiteral", value: this.previous().value };
    }
    if (this.match("TRUE")) {
      return { type: "BooleanLiteral", value: true };
    }
    if (this.match("FALSE")) {
      return { type: "BooleanLiteral", value: false };
    }
    if (this.match("NA")) {
      if (this.check("LPAREN")) {
        return { type: "Identifier", name: "na" };
      }
      return { type: "NumberLiteral", value: NaN };
    }
    if (this.match("IDENT")) {
      return { type: "Identifier", name: this.previous().value };
    }

    if (this.match("LPAREN")) {
      const expr = this.expression();
      this.consume("RPAREN", "Expected ')' after parenthesized expression.");
      return expr;
    }

    if (this.match("LBRACKET")) {
      const elements: ExpressionNode[] = [];
      if (!this.check("RBRACKET")) {
        do {
          elements.push(this.expression());
        } while (this.match("COMMA"));
      }
      this.consume("RBRACKET", "Expected ']' after array literal.");
      return { type: "ArrayLiteral", elements };
    }

    throw new Error(
      `Unexpected token '${this.peek().value}' at line ${this.peek().line}, col ${this.peek().col}`
    );
  }

  // Helper methods
  private match(...types: TokenType[]): boolean {
    for (const type of types) {
      if (this.check(type)) {
        this.advance();
        return true;
      }
    }
    return false;
  }

  private check(type: TokenType): boolean {
    if (this.isAtEnd()) return false;
    return this.peek().type === type;
  }

  private advance(): Token {
    if (!this.isAtEnd()) this.current++;
    return this.previous();
  }

  private isAtEnd(): boolean {
    return this.peek().type === "EOF";
  }

  private peek(): Token {
    return this.tokens[this.current] || { type: "EOF", value: "", line: 0, col: 0 };
  }

  private peekNext(): Token | undefined {
    return this.tokens[this.current + 1];
  }

  private previous(): Token {
    return this.tokens[this.current - 1];
  }

  private consume(type: TokenType, message: string): Token {
    if (this.check(type)) return this.advance();
    throw new Error(
      `${message} (Found '${this.peek().value}' at line ${this.peek().line})`
    );
  }
}
