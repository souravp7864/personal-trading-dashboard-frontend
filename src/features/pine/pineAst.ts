export type ASTNode =
  | ProgramNode
  | StatementNode
  | ExpressionNode;

export interface ProgramNode {
  type: "Program";
  body: StatementNode[];
}

export type StatementNode =
  | AssignmentStatementNode
  | TupleAssignmentStatementNode
  | IfStatementNode
  | FunctionDeclarationNode
  | ExpressionStatementNode;

export interface FunctionDeclarationNode {
  type: "FunctionDeclaration";
  name: string;
  params: string[];
  body: StatementNode[];
  line: number;
}

export interface AssignmentStatementNode {
  type: "AssignmentStatement";
  target: string;
  op: "=" | ":=";
  value: ExpressionNode;
  line: number;
}

export interface TupleAssignmentStatementNode {
  type: "TupleAssignmentStatement";
  targets: string[];
  value: ExpressionNode;
  line: number;
}

export interface IfStatementNode {
  type: "IfStatement";
  test: ExpressionNode;
  consequent: StatementNode[];
  alternate?: StatementNode[];
  line: number;
}

export interface ExpressionStatementNode {
  type: "ExpressionStatement";
  expression: ExpressionNode;
  line: number;
}

export type ExpressionNode =
  | NumberLiteralNode
  | StringLiteralNode
  | BooleanLiteralNode
  | ArrayLiteralNode
  | IdentifierNode
  | MemberAccessNode
  | UnaryExpressionNode
  | BinaryExpressionNode
  | ConditionalExpressionNode
  | CallExpressionNode
  | HistoryIndexNode;

export interface ArrayLiteralNode {
  type: "ArrayLiteral";
  elements: ExpressionNode[];
}

export interface NumberLiteralNode {
  type: "NumberLiteral";
  value: number;
}

export interface StringLiteralNode {
  type: "StringLiteral";
  value: string;
}

export interface BooleanLiteralNode {
  type: "BooleanLiteral";
  value: boolean;
}

export interface IdentifierNode {
  type: "Identifier";
  name: string;
}

export interface MemberAccessNode {
  type: "MemberAccess";
  object: string; // e.g. "ta", "color", "location", "shape", "request"
  property: string; // e.g. "ema", "green", "belowbar", "triangleup", "security"
}

export interface UnaryExpressionNode {
  type: "UnaryExpression";
  op: "+" | "-" | "not" | "!";
  argument: ExpressionNode;
}

export interface BinaryExpressionNode {
  type: "BinaryExpression";
  op: string; // "+", "-", "*", "/", "%", "==", "!=", "<", "<=", ">", ">=", "and", "or"
  left: ExpressionNode;
  right: ExpressionNode;
}

export interface ConditionalExpressionNode {
  type: "ConditionalExpression"; // test ? consequent : alternate
  test: ExpressionNode;
  consequent: ExpressionNode;
  alternate: ExpressionNode;
}

export interface CallArgument {
  name?: string; // e.g. "color=color.green"
  value: ExpressionNode;
}

export interface CallExpressionNode {
  type: "CallExpression";
  callee: string; // e.g. "ta.ema", "plot", "plotshape", "fill", "request.security"
  args: CallArgument[];
}

export interface HistoryIndexNode {
  type: "HistoryIndex"; // series[offset]
  target: ExpressionNode;
  offset: ExpressionNode;
}
