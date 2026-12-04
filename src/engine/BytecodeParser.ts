import type { OpCode, ParseResult, ParsedInstruction } from '../types/runtime';

const ZERO_ARG_OPCODES = new Set<OpCode>([
  'POP',
  'DUP',
  'ADD',
  'SUB',
  'MUL',
  'DIV',
  'PRINT',
  'HALT',
]);

const ALL_OPCODES = new Set<OpCode>([
  'PUSH',
  'POP',
  'DUP',
  'ADD',
  'SUB',
  'MUL',
  'DIV',
  'ALLOC',
  'STORE',
  'LOAD',
  'GSTORE',
  'GLOAD',
  'SET_FIELD',
  'GET_FIELD',
  'DROP_REF',
  'JUMP',
  'JUMP_IF_ZERO',
  'PRINT',
  'HALT',
]);

function stripComments(line: string): string {
  // Support ;, #, or // comments
  let cutIndex = line.length;
  for (const marker of [';', '#', '//']) {
    const idx = line.indexOf(marker);
    if (idx !== -1 && idx < cutIndex) {
      cutIndex = idx;
    }
  }
  return line.slice(0, cutIndex).trim();
}

export class BytecodeParser {
  public static parse(source: string): ParseResult {
    const rawLines = source.split(/\r?\n/);
    const labels: Record<string, number> = {};
    const errors: Array<{ lineNumber: number; message: string; rawLine: string }> = [];
    const intermediate: Array<{
      index: number;
      lineNumber: number;
      rawLine: string;
      opcode: OpCode;
      operandRaw?: string;
    }> = [];

    // Pass 1: Extract labels and parse instruction tokens
    for (let i = 0; i < rawLines.length; i++) {
      const lineNumber = i + 1;
      const rawLine = rawLines[i];
      let cleaned = stripComments(rawLine);
      if (!cleaned) continue;

      // Support label declarations: `label:` or `label: OPCODE ...`
      while (true) {
        const labelMatch = cleaned.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:(.*)$/);
        if (!labelMatch) break;
        const labelName = labelMatch[1];
        if (labels[labelName] !== undefined) {
          errors.push({
            lineNumber,
            message: `Duplicate label '${labelName}'`,
            rawLine,
          });
        } else {
          labels[labelName] = intermediate.length;
        }
        cleaned = labelMatch[2].trim();
        if (!cleaned) break;
      }

      if (!cleaned) continue;

      const tokens = cleaned.split(/\s+/);
      const opUpper = tokens[0].toUpperCase() as OpCode;

      if (!ALL_OPCODES.has(opUpper)) {
        errors.push({
          lineNumber,
          message: `Unknown instruction '${tokens[0]}'`,
          rawLine,
        });
        continue;
      }

      if (ZERO_ARG_OPCODES.has(opUpper)) {
        if (tokens.length > 1) {
          errors.push({
            lineNumber,
            message: `Instruction '${opUpper}' takes no operands, found '${tokens.slice(1).join(' ')}'`,
            rawLine,
          });
          continue;
        }
        intermediate.push({
          index: intermediate.length,
          lineNumber,
          rawLine,
          opcode: opUpper,
        });
      } else {
        if (tokens.length !== 2) {
          errors.push({
            lineNumber,
            message: `Instruction '${opUpper}' requires exactly 1 operand`,
            rawLine,
          });
          continue;
        }
        intermediate.push({
          index: intermediate.length,
          lineNumber,
          rawLine,
          opcode: opUpper,
          operandRaw: tokens[1],
        });
      }
    }

    // Pass 2: Validate operands & resolve jump targets
    const instructions: ParsedInstruction[] = [];

    for (const item of intermediate) {
      const { opcode, operandRaw, lineNumber, rawLine, index } = item;

      if (opcode === 'PUSH') {
        if (operandRaw?.toLowerCase() === 'null') {
          instructions.push({ index, lineNumber, rawLine, opcode, operand: 'null' });
        } else {
          const num = Number(operandRaw);
          if (!Number.isFinite(num)) {
            errors.push({
              lineNumber,
              message: `PUSH requires a numeric value or 'null', got '${operandRaw}'`,
              rawLine,
            });
            continue;
          }
          instructions.push({ index, lineNumber, rawLine, opcode, operand: num });
        }
      } else if (opcode === 'ALLOC') {
        const size = Number(operandRaw);
        if (!Number.isInteger(size) || size <= 0) {
          errors.push({
            lineNumber,
            message: `ALLOC requires a positive integer byte size, got '${operandRaw}'`,
            rawLine,
          });
          continue;
        }
        instructions.push({ index, lineNumber, rawLine, opcode, operand: size });
      } else if (opcode === 'JUMP' || opcode === 'JUMP_IF_ZERO') {
        const rawTarget = operandRaw!;
        if (/^-?\d+$/.test(rawTarget)) {
          const targetIdx = Number(rawTarget);
          if (targetIdx < 0 || targetIdx > intermediate.length) {
            errors.push({
              lineNumber,
              message: `${opcode} target index ${targetIdx} is out of bounds (0..${intermediate.length})`,
              rawLine,
            });
            continue;
          }
          instructions.push({
            index,
            lineNumber,
            rawLine,
            opcode,
            operand: targetIdx,
            resolvedTarget: targetIdx,
          });
        } else if (labels[rawTarget] !== undefined) {
          instructions.push({
            index,
            lineNumber,
            rawLine,
            opcode,
            operand: rawTarget,
            resolvedTarget: labels[rawTarget],
          });
        } else {
          errors.push({
            lineNumber,
            message: `${opcode} references undefined label '${rawTarget}'`,
            rawLine,
          });
          continue;
        }
      } else if (operandRaw !== undefined) {
        instructions.push({
          index,
          lineNumber,
          rawLine,
          opcode,
          operand: operandRaw,
        });
      } else {
        instructions.push({
          index,
          lineNumber,
          rawLine,
          opcode,
        });
      }
    }

    return {
      ok: errors.length === 0,
      instructions,
      labels,
      errors,
    };
  }
}
