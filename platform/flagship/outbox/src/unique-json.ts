/**
 * Check a size-limited JSON export or acknowledgement without retaining
 * conflicting values. JSON.parse discards earlier occurrences of a key.
 * In valid JSON each colon outside a string introduces one object member.
 * A duplicate, even with a different escape spelling, strictly reduces the
 * number of members in the parsed tree. Repeated keys in different records
 * are counted separately. Arrays contribute their children but no keys.
 */
export function parseUniqueJson(source: string): unknown {
  const value: unknown = JSON.parse(source);
  let members = 0;
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    if (quoted && source[i] === "\\") i++;
    else if (source[i] === '"') quoted = !quoted;
    else if (!quoted && source[i] === ":") members++;
  }

  const remaining: unknown[] = [value];
  while (remaining.length) {
    const current = remaining.pop();
    if (current === null || typeof current !== "object") continue;
    const children = Object.values(current);
    if (!Array.isArray(current)) members -= children.length;
    for (const child of children) {
      if (child !== null && typeof child === "object") remaining.push(child);
    }
  }
  if (members !== 0) throw new Error("ambiguous_json");
  return value;
}
