export type TokenType =
  | "IDENT"
  | "NUMBER"
  | "STRING"
  | "ASSIGN"
  | "REASSIGN"
  | "PLUS"
  | "MINUS"
  | "STAR"
  | "SLASH"
  | "PERCENT"
  | "EQ"
  | "NEQ"
  | "LTE"
  | "GTE"
  | "LT"
  | "GT"
  | "AND"
  | "OR"
  | "NOT"
  | "QUESTION"
  | "COLON"
  | "LPAREN"
  | "RPAREN"
  | "LBRACKET"
  | "RBRACKET"
  | "COMMA"
  | "DOT"
  | "TRUE"
  | "FALSE"
  | "NA"
  | "NEWLINE"
  | "EOF";

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  col: number;
}

export function tokenizePineScript(input: string): Token[] {
  const tokens: Token[] = [];
  let pos = 0;
  let line = 1;
  let col = 1;
  let parenDepth = 0;
  let bracketDepth = 0;

  while (pos < input.length) {
    const char = input[pos];

    // 1. Comments: // ... to end of line
    if (char === "/" && input[pos + 1] === "/") {
      while (pos < input.length && input[pos] !== "\n") {
        pos++;
      }
      continue;
    }

    // 2. Whitespace (except newline)
    if (char === " " || char === "\t" || char === "\r") {
      pos++;
      col++;
      continue;
    }

    // 3. Newline (suppress inside parentheses/brackets to support multiline calls)
    if (char === "\n") {
      if (parenDepth === 0 && bracketDepth === 0) {
        tokens.push({ type: "NEWLINE", value: "\n", line, col });
      }
      pos++;
      line++;
      col = 1;
      continue;
    }

    // 4. Strings: "..." or '...'
    if (char === '"' || char === "'") {
      const quote = char;
      const startCol = col;
      pos++;
      col++;
      let str = "";
      while (pos < input.length && input[pos] !== quote) {
        if (input[pos] === "\\") {
          pos++;
          col++;
          if (pos < input.length) {
            str += input[pos];
            pos++;
            col++;
          }
        } else {
          str += input[pos];
          pos++;
          col++;
        }
      }
      if (pos < input.length && input[pos] === quote) {
        pos++;
        col++;
      }
      tokens.push({ type: "STRING", value: str, line, col: startCol });
      continue;
    }

    // 5. Numbers: integers and floats
    if (/[0-9]/.test(char) || (char === "." && /[0-9]/.test(input[pos + 1] || ""))) {
      const startCol = col;
      let numStr = "";
      let hasDot = false;
      while (pos < input.length) {
        const c = input[pos];
        if (/[0-9]/.test(c)) {
          numStr += c;
          pos++;
          col++;
        } else if (c === "." && !hasDot && /[0-9]/.test(input[pos + 1] || "")) {
          hasDot = true;
          numStr += c;
          pos++;
          col++;
        } else {
          break;
        }
      }
      tokens.push({ type: "NUMBER", value: numStr, line, col: startCol });
      continue;
    }

    // 6. Two-character operators
    const two = input.substring(pos, pos + 2);
    if (two === ":=") {
      tokens.push({ type: "REASSIGN", value: ":=", line, col });
      pos += 2;
      col += 2;
      continue;
    }
    if (two === "==") {
      tokens.push({ type: "EQ", value: "==", line, col });
      pos += 2;
      col += 2;
      continue;
    }
    if (two === "!=") {
      tokens.push({ type: "NEQ", value: "!=", line, col });
      pos += 2;
      col += 2;
      continue;
    }
    if (two === "<=") {
      tokens.push({ type: "LTE", value: "<=", line, col });
      pos += 2;
      col += 2;
      continue;
    }
    if (two === ">=") {
      tokens.push({ type: "GTE", value: ">=", line, col });
      pos += 2;
      col += 2;
      continue;
    }
    if (two === "&&") {
      tokens.push({ type: "AND", value: "and", line, col });
      pos += 2;
      col += 2;
      continue;
    }
    if (two === "||") {
      tokens.push({ type: "OR", value: "or", line, col });
      pos += 2;
      col += 2;
      continue;
    }

    // 7. Single-character operators and delimiters
    if (char === "=") {
      tokens.push({ type: "ASSIGN", value: "=", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === "+") {
      tokens.push({ type: "PLUS", value: "+", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === "-") {
      tokens.push({ type: "MINUS", value: "-", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === "*") {
      tokens.push({ type: "STAR", value: "*", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === "/") {
      tokens.push({ type: "SLASH", value: "/", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === "%") {
      tokens.push({ type: "PERCENT", value: "%", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === "<") {
      tokens.push({ type: "LT", value: "<", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === ">") {
      tokens.push({ type: "GT", value: ">", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === "?") {
      tokens.push({ type: "QUESTION", value: "?", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === ":") {
      tokens.push({ type: "COLON", value: ":", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === "(") {
      parenDepth++;
      tokens.push({ type: "LPAREN", value: "(", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === ")") {
      if (parenDepth > 0) parenDepth--;
      tokens.push({ type: "RPAREN", value: ")", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === "[") {
      bracketDepth++;
      tokens.push({ type: "LBRACKET", value: "[", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === "]") {
      if (bracketDepth > 0) bracketDepth--;
      tokens.push({ type: "RBRACKET", value: "]", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === ",") {
      tokens.push({ type: "COMMA", value: ",", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === ".") {
      tokens.push({ type: "DOT", value: ".", line, col });
      pos++;
      col++;
      continue;
    }
    if (char === "!") {
      tokens.push({ type: "NOT", value: "not", line, col });
      pos++;
      col++;
      continue;
    }

    // 8. Identifiers and Keywords
    if (/[a-zA-Z_]/.test(char)) {
      const startCol = col;
      let ident = "";
      while (pos < input.length && /[a-zA-Z0-9_]/.test(input[pos])) {
        ident += input[pos];
        pos++;
        col++;
      }

      if (ident === "and") {
        tokens.push({ type: "AND", value: "and", line, col: startCol });
      } else if (ident === "or") {
        tokens.push({ type: "OR", value: "or", line, col: startCol });
      } else if (ident === "not") {
        tokens.push({ type: "NOT", value: "not", line, col: startCol });
      } else if (ident === "true") {
        tokens.push({ type: "TRUE", value: "true", line, col: startCol });
      } else if (ident === "false") {
        tokens.push({ type: "FALSE", value: "false", line, col: startCol });
      } else if (ident === "na") {
        tokens.push({ type: "NA", value: "na", line, col: startCol });
      } else {
        tokens.push({ type: "IDENT", value: ident, line, col: startCol });
      }
      continue;
    }

    // Advance unknown characters
    pos++;
    col++;
  }

  tokens.push({ type: "EOF", value: "", line, col });
  return tokens;
}
