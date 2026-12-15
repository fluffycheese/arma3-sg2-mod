/**
 * Recursive Arma 3 SQM / SQE parser, serializer, and AST helpers.
 */

import { sanitizeNoEmDash } from './data-tables.mjs';

export function parseSqmDocument(sourceText, fileLabel = 'input.sqm') {
  const src = sourceText;
  const len = src.length;
  let pos = 0;

  function skipTrivia() {
    while (pos < len) {
      const ch = src[pos];
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
        pos += 1;
        continue;
      }
      if (ch === '/' && src[pos + 1] === '/') {
        pos += 2;
        while (pos < len && src[pos] !== '\n') pos += 1;
        continue;
      }
      if (ch === '/' && src[pos + 1] === '*') {
        pos += 2;
        while (pos < len && !(src[pos] === '*' && src[pos + 1] === '/')) pos += 1;
        pos = Math.min(len, pos + 2);
        continue;
      }
      break;
    }
  }

  function locationInfo() {
    const prefix = src.slice(0, pos);
    const lines = prefix.split('\n');
    return `${fileLabel}:${lines.length}:${lines[lines.length - 1].length + 1}`;
  }

  function readQuotedString() {
    if (src[pos] !== '"') {
      throw new Error(`${locationInfo()}: expected opening '"'`);
    }
    let out = '';
    pos += 1;
    while (pos < len) {
      const ch = src[pos];
      if (ch === '"') {
        if (src[pos + 1] === '"') {
          out += '"';
          pos += 2;
          continue;
        }
        pos += 1;
        const saved = pos;
        skipTrivia();
        if (src[pos] === '\\' && src[pos + 1] === 'n') {
          pos += 2;
          skipTrivia();
          if (src[pos] === '"') {
            out += '\n';
            pos += 1;
            continue;
          }
        }
        pos = saved;
        return out;
      }
      out += ch;
      pos += 1;
    }
    throw new Error(`${locationInfo()}: unclosed string literal`);
  }

  function readIdentifier() {
    skipTrivia();
    const start = pos;
    while (pos < len && /[A-Za-z0-9_.]/.test(src[pos])) {
      pos += 1;
    }
    if (pos === start) {
      throw new Error(`${locationInfo()}: expected identifier near "${src.slice(pos, pos + 24)}"`);
    }
    return src.slice(start, pos);
  }

  function readArray() {
    if (src[pos] !== '{') {
      throw new Error(`${locationInfo()}: expected '{' for array`);
    }
    pos += 1;
    const elements = [];
    while (pos < len) {
      skipTrivia();
      if (src[pos] === '}') {
        pos += 1;
        return elements;
      }
      elements.push(readValue());
      skipTrivia();
      if (src[pos] === ',') {
        pos += 1;
      } else if (src[pos] !== '}') {
        throw new Error(`${locationInfo()}: expected ',' or '}' in array near "${src.slice(pos, pos + 20)}"`);
      }
    }
    throw new Error(`${locationInfo()}: unclosed array '{'`);
  }

  function readValue() {
    skipTrivia();
    if (pos >= len) {
      throw new Error(`${locationInfo()}: unexpected EOF reading value`);
    }
    if (src[pos] === '"') {
      return readQuotedString();
    }
    if (src[pos] === '{') {
      return readArray();
    }
    const start = pos;
    while (pos < len && src[pos] !== ';' && src[pos] !== ',' && src[pos] !== '}') {
      pos += 1;
    }
    const raw = src.slice(start, pos).trim();
    if (raw.length === 0) {
      throw new Error(`${locationInfo()}: empty scalar value`);
    }
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) {
      const num = Number(raw);
      if (Number.isFinite(num)) {
        return num;
      }
    }
    return { kind: 'ident', value: raw };
  }

  function readBlock(expectCloseBrace) {
    const entries = [];
    while (pos < len) {
      skipTrivia();
      if (pos >= len) {
        if (expectCloseBrace) {
          throw new Error(`${locationInfo()}: unexpected EOF before '}'`);
        }
        break;
      }
      if (expectCloseBrace && src[pos] === '}') {
        pos += 1;
        return { kind: 'block', entries };
      }

      if (src.startsWith('class', pos) && /[\s{;]/.test(src[pos + 5] ?? '')) {
        pos += 5;
        const name = readIdentifier();
        skipTrivia();
        if (src[pos] === '{') {
          pos += 1;
          const block = readBlock(true);
          skipTrivia();
          if (src[pos] === ';') pos += 1;
          entries.push({ kind: 'class', name, block });
          continue;
        }
        if (src[pos] === ';') {
          pos += 1;
          entries.push({ kind: 'forward', name });
          continue;
        }
        throw new Error(`${locationInfo()}: expected '{' or ';' after class ${name}`);
      }

      const key = readIdentifier();
      skipTrivia();
      let isArray = false;
      if (src[pos] === '[' && src[pos + 1] === ']') {
        isArray = true;
        pos += 2;
        skipTrivia();
      }
      if (src[pos] !== '=') {
        throw new Error(`${locationInfo()}: expected '=' after property "${key}"`);
      }
      pos += 1;
      const value = readValue();
      skipTrivia();
      if (src[pos] === ';') {
        pos += 1;
      }
      entries.push({ kind: 'prop', key, isArray, value });
    }
    return { kind: 'block', entries };
  }

  return readBlock(false);
}

function serializeSqmString(text) {
  const clean = sanitizeNoEmDash(text);
  if (clean.includes('\n')) {
    return clean
      .split('\n')
      .map((part) => `"${part.replace(/"/g, '""')}"`)
      .join(' \\n ');
  }
  return `"${clean.replace(/"/g, '""')}"`;
}

function serializeSqmArray(arr, indentLevel) {
  if (arr.length === 0) {
    return '{}';
  }
  const allStrings = arr.every((el) => typeof el === 'string');
  if (allStrings) {
    const tab = '\t'.repeat(indentLevel);
    const childTab = '\t'.repeat(indentLevel + 1);
    const items = arr.map((el) => `${childTab}${serializeSqmString(el)}`);
    return `\n${tab}{\n${items.join(',\n')}\n${tab}}`;
  }
  const allPrimitives = arr.every(
    (el) => typeof el === 'number' || typeof el === 'string' || (el && el.kind === 'ident'),
  );
  if (allPrimitives) {
    const serialized = arr.map((el) => serializeSqmScalar(el));
    return `{${serialized.join(',')}}`;
  }
  const tab = '\t'.repeat(indentLevel);
  const childTab = '\t'.repeat(indentLevel + 1);
  const lines = arr.map((el) =>
    Array.isArray(el)
      ? `${childTab}${serializeSqmArray(el, indentLevel + 1)}`
      : `${childTab}${serializeSqmScalar(el)}`,
  );
  return `\n${tab}{\n${lines.join(',\n')}\n${tab}}`;
}

function serializeSqmScalar(val) {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : '0';
  }
  if (typeof val === 'string') {
    return serializeSqmString(val);
  }
  if (val && typeof val === 'object' && val.kind === 'ident') {
    return sanitizeNoEmDash(val.value);
  }
  return serializeSqmString(String(val ?? ''));
}

export function serializeSqmDocument(block, indentLevel = 0) {
  const tab = '\t'.repeat(indentLevel);
  const lines = [];

  for (const entry of block.entries) {
    if (entry.kind === 'forward') {
      lines.push(`${tab}class ${entry.name};`);
      continue;
    }
    if (entry.kind === 'class') {
      lines.push(`${tab}class ${entry.name}`);
      lines.push(`${tab}{`);
      if (entry.block.entries.length > 0) {
        lines.push(serializeSqmDocument(entry.block, indentLevel + 1));
      }
      lines.push(`${tab}};`);
      continue;
    }
    if (entry.kind === 'prop') {
      const lhs = entry.isArray ? `${entry.key}[]` : entry.key;
      const rhs = Array.isArray(entry.value)
        ? serializeSqmArray(entry.value, indentLevel)
        : serializeSqmScalar(entry.value);
      lines.push(`${tab}${lhs}=${rhs};`);
    }
  }

  return lines.join('\n');
}

// ============================================================================
// AST Helpers & Builders
// ============================================================================

export function getProp(block, key) {
  return block.entries.find((e) => e.kind === 'prop' && e.key === key)?.value;
}

export function setProp(block, key, value, isArray = false) {
  const existing = block.entries.find((e) => e.kind === 'prop' && e.key === key);
  if (existing) {
    existing.value = value;
    existing.isArray = isArray;
  } else {
    block.entries.push({ kind: 'prop', key, isArray, value });
  }
}

export function getClass(block, name) {
  return block.entries.find((e) => e.kind === 'class' && e.name === name)?.block;
}

export function setClass(block, name, childBlock) {
  const existing = block.entries.find((e) => e.kind === 'class' && e.name === name);
  if (existing) {
    existing.block = childBlock;
  } else {
    block.entries.push({ kind: 'class', name, block: childBlock });
  }
}

export function prop(key, value, isArray = false) {
  return { kind: 'prop', key, isArray, value };
}

export function cls(name, entries) {
  return { kind: 'class', name, block: { kind: 'block', entries } };
}

export function makeBlock(entries) {
  return { kind: 'block', entries };
}

export function getEntityItems(containerBlock) {
  if (!containerBlock) return [];
  return containerBlock.entries
    .filter((e) => e.kind === 'class' && /^Item\d+$/.test(e.name))
    .map((e) => e.block);
}

export function setEntityItems(containerBlock, itemBlocks) {
  containerBlock.entries = containerBlock.entries.filter(
    (e) =>
      !(e.kind === 'prop' && e.key === 'items') &&
      !(e.kind === 'class' && /^Item\d+$/.test(e.name)),
  );
  containerBlock.entries.unshift(prop('items', itemBlocks.length));
  itemBlocks.forEach((itemBlock, idx) => {
    containerBlock.entries.push({ kind: 'class', name: `Item${idx}`, block: itemBlock });
  });
}

export function cloneAst(node) {
  return structuredClone(node);
}
