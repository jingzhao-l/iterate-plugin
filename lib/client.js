/* iterate-plugin client source-digest: b9ca4fa9f702495ecb66fb1d4c9e3bfe5a63f64b8270706685eb3583ecebef4d */
window.__ModuleLoader__.load({ id: "iterate-plugin", factory: (require) => {
var module = { exports: {} };
var exports = module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.ts
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);

// lib/parse.js
var SEVERITY_ORDER = ["critical", "high", "medium", "low"];
var SEVERITY_LABEL = {
  critical: "CRIT",
  high: "HIGH",
  medium: "MED",
  low: "LOW"
};
var SEVERITY_COLOR = {
  critical: "#ef4444",
  high: "#f97316",
  // medium is used both for dots/fills and as TEXT (stat numbers, table
  // headers); #eab308 is illegible as text on light backgrounds (~1.6:1).
  // amber-600 (#d97706) ~3.2:1 — still short of AA; go darker for legibility.
  medium: "#b45309",
  low: "#6b7280"
};
function safeGet(o, key) {
  try {
    return o[key];
  } catch {
    return void 0;
  }
}
function safeKeys(o) {
  try {
    return Object.keys(o);
  } catch {
    return [];
  }
}
function coerceJsonNode(v) {
  if (typeof v !== "string") return v;
  const t2 = v.trim();
  if (!t2.startsWith("{") && !t2.startsWith("[")) return v;
  try {
    return JSON.parse(t2);
  } catch {
    return v;
  }
}
function scanSessionForResume(obj, seen, maxDepth = 20) {
  if (maxDepth <= 0) return 0;
  if (!obj || typeof obj !== "object") return 0;
  const s = seen || /* @__PURE__ */ new Set();
  if (s.has(obj)) return 0;
  s.add(obj);
  let best = 0;
  const direct = (
    /** @type {Record<string, unknown>} */
    obj
  );
  if (safeGet(direct, "type") === "resume") {
    const data = (
      /** @type {Record<string, unknown>} */
      safeGet(direct, "data") || {}
    );
    if (typeof safeGet(data, "resumeCount") === "number" && safeGet(data, "resumeCount") > best) {
      best = safeGet(data, "resumeCount");
    }
  }
  const directEntry = safeGet(direct, "entry");
  if (directEntry && typeof directEntry === "object") {
    const entry = (
      /** @type {Record<string, unknown>} */
      directEntry
    );
    if (safeGet(entry, "type") === "resume") {
      const data = (
        /** @type {Record<string, unknown>} */
        safeGet(entry, "data") || {}
      );
      if (typeof safeGet(data, "resumeCount") === "number" && safeGet(data, "resumeCount") > best) {
        best = safeGet(data, "resumeCount");
      }
    }
  }
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = scanSessionForResume(item, s, maxDepth - 1);
      if (found > best) best = found;
    }
    return best;
  }
  for (const key of safeKeys(direct)) {
    const val = safeGet(direct, key);
    if (val && typeof val === "object") {
      const found = scanSessionForResume(val, s, maxDepth - 1);
      if (found > best) best = found;
    }
  }
  return best;
}
function countSessionImages(session) {
  if (!session || typeof session !== "object") return 0;
  const ids = /* @__PURE__ */ new Set();
  const consumed = /* @__PURE__ */ new Set();
  let count2 = 0;
  const walk = (obj, depth) => {
    if (depth <= 0 || !obj || typeof obj !== "object") return;
    if (seen.has(obj) || consumed.has(obj)) return;
    seen.add(obj);
    const o = (
      /** @type {Record<string, unknown>} */
      obj
    );
    let ref = null;
    if (safeGet(o, "type") === "image" && safeGet(o, "attachment") && typeof safeGet(o, "attachment") === "object") {
      ref = /** @type {Record<string, unknown>} */
      safeGet(o, "attachment");
    }
    if (!ref && typeof safeGet(o, "mediaType") === "string" && String(safeGet(o, "mediaType")).startsWith("image/")) {
      ref = o;
    }
    if (ref) {
      const id = typeof safeGet(ref, "attachmentId") === "string" ? safeGet(ref, "attachmentId") : null;
      if (id) {
        if (!ids.has(id)) {
          ids.add(id);
          count2 += 1;
        }
      } else {
        count2 += 1;
      }
      consumed.add(ref);
    }
    if (Array.isArray(obj)) {
      for (const item of obj) walk(item, depth - 1);
      return;
    }
    for (const key of safeKeys(o)) {
      const val = safeGet(o, key);
      if (val && typeof val === "object") walk(val, depth - 1);
    }
  };
  const seen = /* @__PURE__ */ new Set();
  walk(session, 12);
  return count2;
}
function isReviewReport(obj) {
  if (!obj || typeof obj !== "object") return false;
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  const convergence = safeGet(o, "convergence");
  if (!convergence || typeof convergence !== "object" || Array.isArray(convergence)) return false;
  return Array.isArray(safeGet(o, "findings")) && Array.isArray(safeGet(o, "rounds"));
}
function findReportInObject(obj, seen, maxDepth = 20) {
  if (maxDepth <= 0) return null;
  if (!obj || typeof obj !== "object") return null;
  const s = seen || /* @__PURE__ */ new Set();
  if (s.has(obj)) return null;
  s.add(obj);
  if (isReviewReport(obj)) return (
    /** @type {Record<string, unknown>} */
    obj
  );
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findReportInObject(item, s, maxDepth - 1);
      if (found) return found;
    }
    return null;
  }
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  for (const key of safeKeys(o)) {
    const val = safeGet(o, key);
    if (val && typeof val === "object") {
      const found = findReportInObject(val, s, maxDepth - 1);
      if (found) return found;
    }
  }
  return null;
}
function scanSessionForReport(session) {
  if (!session || typeof session !== "object") return null;
  const s = (
    /** @type {Record<string, unknown>} */
    session
  );
  const toolCalls = safeGet(s, "toolCalls");
  if (Array.isArray(toolCalls)) {
    const calls = (
      /** @type {Array<Record<string, unknown>>} */
      toolCalls
    );
    for (let i = calls.length - 1; i >= 0; i--) {
      const call = calls[i];
      if (!call) continue;
      if (safeGet(call, "tool") === "iterate_review" || String(safeGet(call, "tool") ?? "").endsWith("iterate_review")) {
        const result = coerceJsonNode(safeGet(call, "result"));
        if (result && typeof result === "object") {
          const r = (
            /** @type {Record<string, unknown>} */
            result
          );
          const report = safeGet(r, "report");
          if (isReviewReport(report)) return report;
          const found = findReportInObject(result);
          if (found) return found;
        }
      }
    }
  }
  const messages = safeGet(s, "messages");
  if (Array.isArray(messages)) {
    const msgs = (
      /** @type {Array<Record<string, unknown>>} */
      messages
    );
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i];
      const msgCalls = msg && Array.isArray(safeGet(msg, "tool_calls")) ? safeGet(msg, "tool_calls") : null;
      if (!msg || !msgCalls) continue;
      const calls = (
        /** @type {Array<Record<string, unknown>>} */
        msgCalls
      );
      for (let j = calls.length - 1; j >= 0; j--) {
        const call = calls[j];
        if (!call) continue;
        const callName = String(safeGet(call, "name") ?? safeGet(call, "tool") ?? "");
        if (callName === "iterate_review" || callName.endsWith("iterate_review")) {
          for (const key of ["result", "response", "message"]) {
            const node = coerceJsonNode(safeGet(call, key));
            if (!node || typeof node !== "object") continue;
            const r = (
              /** @type {Record<string, unknown>} */
              node
            );
            const report = safeGet(r, "report");
            if (isReviewReport(report)) return report;
            const found = findReportInObject(node);
            if (found) return found;
          }
        }
        const fn = safeGet(call, "function");
        if (fn && typeof fn === "object") {
          const f = (
            /** @type {Record<string, unknown>} */
            fn
          );
          if (String(safeGet(f, "name") ?? "").endsWith("iterate_review")) {
            try {
              const args = JSON.parse(String(safeGet(f, "arguments") ?? "{}"));
              const found = findReportInObject(args);
              if (found) return found;
            } catch {
            }
          }
        }
      }
    }
  }
  return null;
}
function isTranscriptManifest(obj) {
  if (!obj || typeof obj !== "object") return false;
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  return typeof safeGet(o, "version") === "number" && Array.isArray(safeGet(o, "rounds")) && Array.isArray(safeGet(o, "convergence"));
}
function attachLive(manifest, source) {
  if (!manifest || typeof manifest !== "object") return manifest;
  const live = source && typeof source === "object" ? safeGet(source, "live") : void 0;
  if (!Array.isArray(live)) return manifest;
  const m = (
    /** @type {Record<string, unknown>} */
    manifest
  );
  if (safeGet(m, "live") !== void 0) return manifest;
  const copy = (
    /** @type {Record<string, unknown>} */
    {}
  );
  for (const k of safeKeys(m)) copy[k] = safeGet(m, k);
  copy.live = live;
  return copy;
}
function extractTranscript(obj, seen, depth) {
  if (depth === void 0) depth = 0;
  if (depth > 20) return null;
  if (typeof obj === "string") {
    try {
      const parsed = JSON.parse(obj);
      return extractTranscript(parsed, seen, depth + 1);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== "object") return null;
  if (!seen) seen = /* @__PURE__ */ new Set();
  if (seen.has(obj)) return null;
  seen.add(obj);
  if (isTranscriptManifest(obj)) return (
    /** @type {Record<string, unknown>} */
    obj
  );
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  if (safeGet(o, "operation") === "capture") {
    const t2 = safeGet(o, "transcript");
    if (t2 && typeof t2 === "object" && isTranscriptManifest(t2)) {
      return attachLive(
        /** @type {Record<string, unknown>} */
        t2,
        o
      );
    }
  }
  for (const key of ["message", "result", "content"]) {
    const val = safeGet(o, key);
    if (val !== void 0) {
      if (Array.isArray(val)) {
        for (const item of val) {
          const found = extractTranscript(item, seen, depth + 1);
          if (found) return attachLive(found, o);
        }
      } else {
        const found = extractTranscript(val, seen, depth + 1);
        if (found) return attachLive(found, o);
      }
    }
  }
  return attachLive(findTranscriptInObject(o), o);
}
function findTranscriptInObject(obj, seen, maxDepth = 20) {
  if (maxDepth <= 0) return null;
  if (!obj || typeof obj !== "object") return null;
  const s = seen || /* @__PURE__ */ new Set();
  if (s.has(obj)) return null;
  s.add(obj);
  if (isTranscriptManifest(obj)) return (
    /** @type {Record<string, unknown>} */
    obj
  );
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findTranscriptInObject(item, s, maxDepth - 1);
      if (found) return found;
    }
    return null;
  }
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  for (const key of safeKeys(o)) {
    const val = safeGet(o, key);
    if (val && typeof val === "object") {
      const found = findTranscriptInObject(val, s, maxDepth - 1);
      if (found) return found;
    }
  }
  return null;
}
function scanSessionForTranscript(session) {
  if (!session || typeof session !== "object") return null;
  const s = (
    /** @type {Record<string, unknown>} */
    session
  );
  const toolCalls = safeGet(s, "toolCalls");
  if (Array.isArray(toolCalls)) {
    const calls = (
      /** @type {Array<Record<string, unknown>>} */
      toolCalls
    );
    for (let i = calls.length - 1; i >= 0; i--) {
      const call = calls[i];
      if (!call) continue;
      const tool = String(safeGet(call, "tool") ?? "");
      if (tool !== "iterate_transcript" && !tool.endsWith("iterate_transcript")) continue;
      const found = extractTranscript(safeGet(call, "result")) || extractTranscript(safeGet(call, "message"));
      if (found) return found;
    }
  }
  const messages = safeGet(s, "messages");
  if (Array.isArray(messages)) {
    const msgs = (
      /** @type {Array<Record<string, unknown>>} */
      messages
    );
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i];
      if (!msg) continue;
      const calls = safeGet(msg, "tool_calls");
      if (Array.isArray(calls)) {
        const callList = (
          /** @type {Array<Record<string, unknown>>} */
          calls
        );
        for (let j = callList.length - 1; j >= 0; j--) {
          const call = callList[j];
          if (!call) continue;
          const fn = safeGet(call, "function");
          const candidates = [
            // Result surface first: `{ name|tool, result }` message tool calls
            // (the same shape scanSessionForQualityGate already accepts).
            safeGet(call, "result"),
            safeGet(call, "response"),
            safeGet(call, "message"),
            safeGet(call, "arguments"),
            fn && typeof fn === "object" ? safeGet(
              /** @type {Record<string, unknown>} */
              fn,
              "arguments"
            ) : void 0
          ];
          for (const args of candidates) {
            if (args === void 0 || args === null) continue;
            const found2 = extractTranscript(args);
            if (found2) return found2;
          }
        }
      }
      const found = extractTranscript(safeGet(msg, "content"));
      if (found) return found;
    }
  }
  const loose = findFirstInObject(session, isTranscriptManifest);
  return loose ? (
    /** @type {Record<string, unknown>} */
    loose
  ) : null;
}
function normalizeValidations(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (
    const v of
    /** @type {unknown[]} */
    raw
  ) {
    if (!v || typeof v !== "object") continue;
    const rec = (
      /** @type {Record<string, unknown>} */
      v
    );
    const roundRaw = Number(rec.round);
    const exitRaw = rec.exitCode;
    const command = typeof rec.command === "string" ? rec.command : String(rec.command ?? "");
    if (!command) continue;
    const rejectReason = typeof rec.rejectReason === "string" ? rec.rejectReason : "";
    out.push({
      round: Number.isFinite(roundRaw) && roundRaw > 0 ? Math.floor(roundRaw) : 0,
      command,
      exitCode: typeof exitRaw === "number" && Number.isFinite(exitRaw) ? exitRaw : null,
      allowed: rec.allowed === true,
      ...rejectReason ? { rejectReason } : {}
    });
  }
  return out;
}
var MAX_EVIDENCE_CHARS = 6e3;
var MAX_VALIDATION_OUTPUT_CHARS = 4e3;
function capEvidenceText(text, max = MAX_EVIDENCE_CHARS) {
  if (typeof text !== "string" || text.length === 0) return "";
  if (text.length <= max) return text;
  return `${text.slice(0, max)}
\u2026 (truncated, ${text.length - max} more chars)`;
}
function capOutputTail(text, max = MAX_VALIDATION_OUTPUT_CHARS) {
  if (typeof text !== "string" || text.length === 0) return "";
  if (text.length <= max) return text;
  return `\u2026 (truncated, showing last ${max} of ${text.length} chars)
${text.slice(-max)}`;
}
function renderHunksText(hunks) {
  if (!Array.isArray(hunks)) return "";
  const parts = [];
  for (const h of hunks) {
    if (!h || typeof h !== "object") continue;
    const rec = (
      /** @type {Record<string, unknown>} */
      h
    );
    const content = typeof rec.content === "string" ? rec.content : "";
    const oldStart = Number(rec.oldStart);
    const oldLines = Number(rec.oldLines);
    const newStart = Number(rec.newStart);
    const newLines = Number(rec.newLines);
    const at = Number.isFinite(oldStart) && Number.isFinite(oldLines) && Number.isFinite(newStart) && Number.isFinite(newLines) ? `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@` : "@@";
    parts.push(`${at}
${content}`);
  }
  return capEvidenceText(parts.join("\n\n"));
}
function parseDiffLines(text) {
  if (typeof text !== "string" || text.length === 0) return [];
  const out = [];
  for (const line of text.split("\n")) {
    let kind = "context";
    if (line.startsWith("@@")) kind = "hunk";
    else if (line.startsWith("+++") || line.startsWith("---")) kind = "meta";
    else if (line.startsWith("\\")) kind = "meta";
    else if (line.startsWith("+")) kind = "add";
    else if (line.startsWith("-")) kind = "del";
    out.push({ kind, text: line });
  }
  return out;
}
function isValidationOutput(o) {
  if (!o || typeof o !== "object") return false;
  return typeof safeGet(o, "command") === "string" && typeof safeGet(o, "allowed") === "boolean" && (typeof safeGet(o, "stdout") === "string" || typeof safeGet(o, "stderr") === "string");
}
function normalizeValidationOutput(o) {
  const exitRaw = safeGet(o, "exitCode");
  const durationRaw = Number(safeGet(o, "durationMs"));
  const rejectReason = typeof safeGet(o, "rejectReason") === "string" ? String(safeGet(o, "rejectReason")) : "";
  return {
    command: typeof safeGet(o, "command") === "string" ? String(safeGet(o, "command")) : "",
    exitCode: typeof exitRaw === "number" && Number.isFinite(exitRaw) ? exitRaw : null,
    allowed: safeGet(o, "allowed") === true,
    stdout: capOutputTail(safeGet(o, "stdout")),
    stderr: capOutputTail(safeGet(o, "stderr")),
    timedOut: safeGet(o, "timedOut") === true,
    canceled: safeGet(o, "canceled") === true,
    durationMs: Number.isFinite(durationRaw) && durationRaw >= 0 ? Math.floor(durationRaw) : 0,
    truncated: safeGet(o, "truncated") === true,
    ...rejectReason ? { rejectReason } : {}
  };
}
function isDiffResult(o) {
  if (!o || typeof o !== "object") return false;
  return safeGet(o, "ok") === true && typeof safeGet(o, "file") === "string" && String(safeGet(o, "file")).length > 0 && (typeof safeGet(o, "diffText") === "string" || Array.isArray(safeGet(o, "diff")));
}
function forEachToolResultNode(session, toolName, visit) {
  if (!session || typeof session !== "object") return;
  const s = (
    /** @type {Record<string, unknown>} */
    session
  );
  const matches = (name2) => name2 === toolName || name2.endsWith(toolName);
  const toolCalls = safeGet(s, "toolCalls");
  if (Array.isArray(toolCalls)) {
    for (
      const call of
      /** @type {unknown[]} */
      toolCalls
    ) {
      if (!call || typeof call !== "object") continue;
      const rec = (
        /** @type {Record<string, unknown>} */
        call
      );
      const tool = String(safeGet(rec, "tool") ?? "");
      if (!matches(tool)) continue;
      const result = safeGet(rec, "result");
      if (result !== void 0 && result !== null) visit(result);
      const message = safeGet(rec, "message");
      if (message !== void 0 && message !== null) visit(message);
    }
  }
  const messages = safeGet(s, "messages");
  if (Array.isArray(messages)) {
    for (
      const msg of
      /** @type {unknown[]} */
      messages
    ) {
      if (!msg || typeof msg !== "object") continue;
      const m = (
        /** @type {Record<string, unknown>} */
        msg
      );
      const calls = safeGet(m, "tool_calls");
      if (Array.isArray(calls)) {
        for (
          const call of
          /** @type {unknown[]} */
          calls
        ) {
          if (!call || typeof call !== "object") continue;
          const rec = (
            /** @type {Record<string, unknown>} */
            call
          );
          const name2 = String(safeGet(rec, "name") ?? safeGet(rec, "tool") ?? "");
          if (!matches(name2)) continue;
          const result = safeGet(rec, "result") ?? safeGet(rec, "response") ?? safeGet(rec, "message");
          if (result !== void 0 && result !== null) visit(result);
        }
      }
      const content = safeGet(m, "content");
      if (content !== void 0 && content !== null) visit(content);
    }
  }
}
function collectSessionValidationOutputs(session) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  try {
    forEachToolResultNode(session, "iterate_validate", (node) => {
      const payload = findFirstInObject(node, (o) => isValidationOutput(o));
      if (!payload || seen.has(payload)) return;
      seen.add(payload);
      out.push(normalizeValidationOutput(payload));
    });
  } catch {
    return [];
  }
  return out.slice(-20);
}
function mapValidationOutputsByCommand(session) {
  const out = {};
  for (const row of collectSessionValidationOutputs(session)) {
    if (!row.command) continue;
    Object.defineProperty(out, row.command, { value: row, enumerable: true, configurable: true, writable: true });
  }
  return out;
}
function collectSessionDiffs(session) {
  const out = {};
  try {
    forEachToolResultNode(session, "iterate_diff", (node) => {
      const payload = findFirstInObject(node, (o) => isDiffResult(o));
      if (!payload) return;
      const file = typeof safeGet(payload, "file") === "string" ? String(safeGet(payload, "file")) : "";
      if (!file) return;
      const text = typeof safeGet(payload, "diffText") === "string" && String(safeGet(payload, "diffText")).length > 0 ? capEvidenceText(String(safeGet(payload, "diffText"))) : renderHunksText(safeGet(payload, "diff"));
      if (!text) return;
      Object.defineProperty(out, file, { value: text, enumerable: true, configurable: true, writable: true });
    });
  } catch {
    return {};
  }
  return out;
}
function normalizeTranscript(manifest) {
  const src = manifest && typeof manifest === "object" ? (
    /** @type {Record<string, unknown>} */
    manifest
  ) : {};
  const asNum = (v) => typeof v === "number" ? v : 0;
  const asStr = (v) => typeof v === "string" ? v : "";
  const asBool = (v) => v === true;
  const asCount = (v) => typeof v === "number" ? v : 0;
  const asArray2 = (v) => Array.isArray(v) ? (
    /** @type {Array<Record<string, unknown>>} */
    v
  ) : [];
  const rounds = asArray2(safeGet(src, "rounds")).map((r) => ({
    round: asNum(safeGet(r, "round")),
    threads: asArray2(safeGet(r, "threads")).map((t2) => ({
      dimension: asStr(safeGet(t2, "dimension")),
      attempt: asNum(safeGet(t2, "attempt")),
      messages: asArray2(safeGet(t2, "messages")).map((m) => typeof m === "string" ? m : ""),
      readFiles: asArray2(safeGet(t2, "readFiles")).map((f) => typeof f === "string" ? f : ""),
      findings: asArray2(safeGet(t2, "findings")).map((f) => ({ ...f }))
    }))
  }));
  const cp = safeGet(src, "checkpoint");
  const checkpoint = cp && typeof cp === "object" ? {
    mode: asStr(safeGet(cp, "mode")),
    round: asNum(safeGet(cp, "round")),
    maxRounds: asNum(safeGet(cp, "maxRounds")),
    fixedCount: asNum(safeGet(cp, "fixedCount")),
    resumeCount: asNum(safeGet(cp, "resumeCount")),
    updatedAt: asStr(safeGet(cp, "updatedAt"))
  } : null;
  const ng = safeGet(src, "nudge");
  const nudge = ng && typeof ng === "object" ? { timestamp: asStr(safeGet(ng, "timestamp")), text: asStr(safeGet(ng, "text")) } : null;
  const ap = safeGet(src, "approval");
  const tm = safeGet(src, "taskMode");
  return {
    version: asNum(safeGet(src, "version")),
    project: asStr(safeGet(src, "project")),
    updatedAt: asStr(safeGet(src, "updatedAt")),
    active: asBool(safeGet(src, "active")),
    mode: asStr(safeGet(src, "mode")) || null,
    // v3.0: harness task_mode (code/iterate), tolerated when absent.
    taskMode: tm === "code" || tm === "iterate" ? tm : null,
    goal: asStr(safeGet(src, "goal")),
    phases: asArray2(safeGet(src, "phases")).map((p) => typeof p === "string" ? p : ""),
    round: asNum(safeGet(src, "round")),
    maxRounds: asNum(safeGet(src, "maxRounds")),
    // v3.5: why a FINISHED run stopped (converged / max_rounds_reached /
    // aborted_by_validation / aborted_by_config). Required for the
    // observatory badge to render the stop reason instead of a bare "已结束".
    stoppedReason: src.stoppedReason === null || src.stoppedReason === void 0 ? null : asStr(safeGet(src, "stoppedReason")) || null,
    rounds,
    convergence: asArray2(safeGet(src, "convergence")).map((n) => asCount(n)),
    findings: asArray2(safeGet(src, "findings")).map((f) => ({ ...f })),
    fixes: asArray2(safeGet(src, "fixes")).map((f) => ({
      ...f,
      // v3.20: bound the diff a hostile/hand-edited manifest can carry. The
      // renderer classifies lines itself; this only guarantees a string.
      ...typeof safeGet(f, "diff") === "string" && String(safeGet(f, "diff")).length > 0 ? { diff: capEvidenceText(String(safeGet(f, "diff"))) } : { diff: void 0 }
    })),
    live: asArray2(safeGet(src, "live")).map((e) => ({
      ts: typeof safeGet(e, "ts") === "number" ? String(safeGet(e, "ts")) : asStr(safeGet(e, "ts")),
      type: asStr(safeGet(e, "type")),
      tool: asStr(safeGet(e, "tool")),
      target: asStr(safeGet(e, "target"))
    })),
    checkpoint,
    timeline: asArray2(safeGet(src, "timeline")).map((t2) => ({ ...t2 })),
    // #6: per-round validation rows (command / exitCode / allowed), captured
    // by the workflow and persisted through `iterate_transcript capture`.
    validations: normalizeValidations(safeGet(src, "validations")),
    nudge,
    approval: ap && typeof ap === "object" ? { active: asBool(safeGet(ap, "active")), policy: asStr(safeGet(ap, "policy")) || "ask" } : { active: false, policy: "ask" }
  };
}
var DEFENSE_EVENT_TYPES = ["precondition_failed", "rollback", "invariant_violated", "assumption_falsified"];
function isQualityGateSnapshot(obj) {
  if (!obj || typeof obj !== "object") return false;
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  const status = safeGet(o, "overallStatus");
  return (status === "pass" || status === "fail" || status === "pending") && typeof safeGet(o, "overallScore") === "number" && Array.isArray(safeGet(o, "dimensions"));
}
function isExperienceBankResult(obj) {
  if (!obj || typeof obj !== "object") return false;
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  const entry = safeGet(o, "entry");
  return Array.isArray(safeGet(o, "entries")) && typeof safeGet(o, "count") === "number" || !!entry && typeof entry === "object" && typeof safeGet(o, "operation") === "string";
}
function isDefenseEventsResult(obj) {
  if (!obj || typeof obj !== "object") return false;
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  const counts = safeGet(o, "counts");
  return Array.isArray(safeGet(o, "events")) && typeof safeGet(o, "count") === "number" || !!counts && typeof counts === "object" && typeof safeGet(o, "operation") === "string";
}
function findFirstInObject(obj, predicate, seen, maxDepth = 20) {
  if (maxDepth <= 0) return null;
  if (typeof obj === "string") {
    const parsed = coerceJsonNode(obj);
    if (parsed === obj) return null;
    return findFirstInObject(parsed, predicate, seen, maxDepth - 1);
  }
  if (!obj || typeof obj !== "object") return null;
  const s = seen || /* @__PURE__ */ new Set();
  if (s.has(obj)) return null;
  s.add(obj);
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findFirstInObject(item, predicate, s, maxDepth - 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof obj === "object") {
    const o = (
      /** @type {Record<string, unknown>} */
      obj
    );
    if (predicate(o)) return o;
    for (const key of safeKeys(o)) {
      const val = safeGet(o, key);
      if (val && typeof val === "object") {
        const found = findFirstInObject(val, predicate, s, maxDepth - 1);
        if (found) return found;
      }
    }
  }
  return null;
}
function findQualityGateInObject(obj) {
  return findFirstInObject(obj, (o) => isQualityGateSnapshot(o));
}
function findExperienceResultInObject(obj) {
  return findFirstInObject(obj, (o) => isExperienceBankResult(o));
}
function findDefenseResultInObject(obj) {
  return findFirstInObject(obj, (o) => isDefenseEventsResult(o));
}
function latestToolResultNode(session, toolName, find) {
  if (!session || typeof session !== "object") return null;
  const s = (
    /** @type {Record<string, unknown>} */
    session
  );
  const toolCalls = safeGet(s, "toolCalls");
  if (Array.isArray(toolCalls)) {
    const calls = (
      /** @type {Array<Record<string, unknown>>} */
      toolCalls
    );
    for (let i = calls.length - 1; i >= 0; i--) {
      const call = calls[i];
      if (!call) continue;
      const tool = String(safeGet(call, "tool") ?? "");
      if (tool !== toolName && !tool.endsWith(toolName)) continue;
      const result = safeGet(call, "result");
      if (result !== void 0 && result !== null && find(result)) return result;
      const message = safeGet(call, "message");
      if (message !== void 0 && message !== null && find(message)) return message;
    }
  }
  const messages = safeGet(s, "messages");
  if (Array.isArray(messages)) {
    const msgs = (
      /** @type {Array<Record<string, unknown>>} */
      messages
    );
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i];
      if (!msg) continue;
      const calls = safeGet(msg, "tool_calls");
      if (!Array.isArray(calls)) continue;
      const callList = (
        /** @type {Array<Record<string, unknown>>} */
        calls
      );
      for (let j = callList.length - 1; j >= 0; j--) {
        const call = callList[j];
        if (!call) continue;
        const name2 = String(safeGet(call, "name") ?? safeGet(call, "tool") ?? "");
        if (name2 !== toolName && !name2.endsWith(toolName)) continue;
        const result = safeGet(call, "result") ?? safeGet(call, "response") ?? safeGet(call, "message");
        if (result !== void 0 && result !== null && find(result)) return result;
      }
    }
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i];
      if (!msg) continue;
      const content = safeGet(msg, "content");
      if (content === void 0 || content === null) continue;
      if (find(content)) return content;
    }
  }
  return null;
}
function normalizeQualityGateSnapshot(raw) {
  const src = raw && typeof raw === "object" ? (
    /** @type {Record<string, unknown>} */
    raw
  ) : {};
  const asNum = (v) => typeof v === "number" && Number.isFinite(v) ? v : 0;
  const asStr = (v) => typeof v === "string" ? v : "";
  const status = safeGet(src, "overallStatus");
  const dims = Array.isArray(safeGet(src, "dimensions")) ? safeGet(src, "dimensions") : [];
  return {
    timestamp: asStr(safeGet(src, "timestamp")),
    overallStatus: status === "pass" || status === "fail" || status === "pending" ? status : "pending",
    overallScore: asNum(safeGet(src, "overallScore")),
    verificationPassRate: asNum(safeGet(src, "verificationPassRate")),
    totalChecks: asNum(safeGet(src, "totalChecks")),
    passedChecks: asNum(safeGet(src, "passedChecks")),
    failedChecks: asNum(safeGet(src, "failedChecks")),
    failReason: asStr(safeGet(src, "failReason")) || null,
    totalFindings: asNum(safeGet(src, "totalFindings")),
    criticalCount: asNum(safeGet(src, "criticalCount")),
    highCount: asNum(safeGet(src, "highCount")),
    mediumCount: asNum(safeGet(src, "mediumCount")),
    lowCount: asNum(safeGet(src, "lowCount")),
    dimensions: (
      /** @type {unknown[]} */
      dims.map((d) => {
        const rec = (
          /** @type {Record<string, unknown>} */
          d && typeof d === "object" ? d : {}
        );
        const dimStatus = safeGet(rec, "status");
        return {
          dimension: asStr(safeGet(rec, "dimension")),
          convergenceRate: asNum(safeGet(rec, "convergenceRate")),
          findingsCount: asNum(safeGet(rec, "findingsCount")),
          fixedCount: asNum(safeGet(rec, "fixedCount")),
          score: asNum(safeGet(rec, "score")),
          status: dimStatus === "pass" || dimStatus === "warn" || dimStatus === "fail" ? dimStatus : "warn"
        };
      })
    )
  };
}
function scanSessionForQualityGate(session) {
  const node = latestToolResultNode(session, "iterate_quality_gate", findQualityGateInObject);
  if (node !== null) {
    const found = findQualityGateInObject(node);
    if (found) return normalizeQualityGateSnapshot(found);
  }
  const loose = findFirstInObject(session, isQualityGateSnapshot);
  return loose ? normalizeQualityGateSnapshot(loose) : null;
}
function normalizeExperienceEntry(e) {
  const rec = (
    /** @type {Record<string, unknown>} */
    e && typeof e === "object" ? e : {}
  );
  const asNum = (v) => typeof v === "number" && Number.isFinite(v) ? v : 0;
  const asStr = (v) => typeof v === "string" ? v : "";
  const asArr = (v) => Array.isArray(v) ? (
    /** @type {unknown[]} */
    v
  ) : [];
  return {
    id: asStr(safeGet(rec, "id")),
    timestamp: asStr(safeGet(rec, "timestamp")),
    dimension: asStr(safeGet(rec, "dimension")),
    pattern: asStr(safeGet(rec, "pattern")),
    description: asStr(safeGet(rec, "description")),
    verifiedFix: asStr(safeGet(rec, "verifiedFix")),
    findingSummary: asStr(safeGet(rec, "findingSummary")),
    severity: asStr(safeGet(rec, "severity")),
    hitCount: asNum(safeGet(rec, "hitCount")),
    lastHitAt: asStr(safeGet(rec, "lastHitAt")) || null,
    files: asArr(safeGet(rec, "files")).map((f) => typeof f === "string" ? f : ""),
    tags: asArr(safeGet(rec, "tags")).map((t2) => typeof t2 === "string" ? t2 : "")
  };
}
function normalizeExperienceBankResult(raw) {
  const src = raw && typeof raw === "object" ? (
    /** @type {Record<string, unknown>} */
    raw
  ) : {};
  const asNum = (v) => typeof v === "number" && Number.isFinite(v) ? v : 0;
  const asStr = (v) => typeof v === "string" ? v : "";
  const entry = safeGet(src, "entry");
  const rawEntries = Array.isArray(safeGet(src, "entries")) ? (
    /** @type {unknown[]} */
    safeGet(src, "entries")
  ) : entry && typeof entry === "object" ? [entry] : [];
  return {
    operation: asStr(safeGet(src, "operation")),
    count: asNum(safeGet(src, "count")),
    totalHits: asNum(safeGet(src, "totalHits")),
    added: safeGet(src, "added") === true,
    entries: rawEntries.map((e) => normalizeExperienceEntry(e))
  };
}
function scanSessionForExperienceBank(session) {
  const node = latestToolResultNode(session, "iterate_experience", findExperienceResultInObject);
  if (node !== null) {
    const found = findExperienceResultInObject(node);
    if (found) return normalizeExperienceBankResult(found);
  }
  const loose = findFirstInObject(session, isExperienceBankResult);
  return loose ? normalizeExperienceBankResult(loose) : null;
}
function isExperienceMatchResult(obj) {
  if (!obj || typeof obj !== "object") return false;
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  return safeGet(o, "operation") === "match" && Array.isArray(safeGet(o, "matches")) && typeof safeGet(o, "count") === "number";
}
function findExperienceMatchInObject(obj) {
  return findFirstInObject(obj, (o) => isExperienceMatchResult(o));
}
function normalizeExperienceMatchResult(raw) {
  const src = raw && typeof raw === "object" ? (
    /** @type {Record<string, unknown>} */
    raw
  ) : {};
  const asNum = (v) => typeof v === "number" && Number.isFinite(v) ? v : 0;
  const asStr = (v) => typeof v === "string" ? v : "";
  const asArr = (v) => Array.isArray(v) ? (
    /** @type {unknown[]} */
    v
  ) : [];
  const rawMatches = Array.isArray(safeGet(src, "matches")) ? (
    /** @type {unknown[]} */
    safeGet(src, "matches")
  ) : [];
  return {
    operation: "match",
    count: asNum(safeGet(src, "count")),
    considered: asNum(safeGet(src, "considered")),
    findings: asNum(safeGet(src, "findings")),
    totalHits: asNum(safeGet(src, "totalHits")),
    matches: rawMatches.map((m) => {
      const rec = (
        /** @type {Record<string, unknown>} */
        m && typeof m === "object" ? m : {}
      );
      return {
        findingIndex: asNum(safeGet(rec, "findingIndex")),
        score: Math.max(0, Math.min(100, asNum(safeGet(rec, "score")))),
        reasons: asArr(safeGet(rec, "reasons")).map((r) => typeof r === "string" ? r : ""),
        matchedFields: asArr(safeGet(rec, "matchedFields")).map((f) => typeof f === "string" ? f : ""),
        entry: normalizeExperienceEntry(safeGet(rec, "entry"))
      };
    })
  };
}
function scanSessionForExperienceMatch(session) {
  const node = latestToolResultNode(session, "iterate_experience", findExperienceMatchInObject);
  if (node !== null) {
    const found = findExperienceMatchInObject(node);
    if (found) return normalizeExperienceMatchResult(found);
  }
  const loose = findFirstInObject(session, isExperienceMatchResult);
  return loose ? normalizeExperienceMatchResult(loose) : null;
}
function normalizeDefenseEventsResult(raw) {
  const src = raw && typeof raw === "object" ? (
    /** @type {Record<string, unknown>} */
    raw
  ) : {};
  const asNum = (v) => typeof v === "number" && Number.isFinite(v) ? v : 0;
  const asStr = (v) => typeof v === "string" ? v : "";
  const countsRaw = safeGet(src, "counts") && typeof safeGet(src, "counts") === "object" ? (
    /** @type {Record<string, unknown>} */
    safeGet(src, "counts")
  ) : {};
  const counts = (
    /** @type {Record<string, number>} */
    {}
  );
  for (const type of DEFENSE_EVENT_TYPES) {
    const n = safeGet(countsRaw, type);
    counts[type] = typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : 0;
  }
  const event = safeGet(src, "event");
  const rawEvents = Array.isArray(safeGet(src, "events")) ? (
    /** @type {unknown[]} */
    safeGet(src, "events")
  ) : event && typeof event === "object" ? [event] : [];
  return {
    operation: asStr(safeGet(src, "operation")),
    count: asNum(safeGet(src, "count")),
    language: asStr(safeGet(src, "language")),
    counts,
    events: rawEvents.map((e) => {
      const rec = (
        /** @type {Record<string, unknown>} */
        e && typeof e === "object" ? e : {}
      );
      return {
        id: asStr(safeGet(rec, "id")),
        timestamp: asStr(safeGet(rec, "timestamp")),
        round: asNum(safeGet(rec, "round")),
        type: asStr(safeGet(rec, "type")),
        description: asStr(safeGet(rec, "description")),
        defense: asStr(safeGet(rec, "defense")),
        outcome: asStr(safeGet(rec, "outcome")),
        file: asStr(safeGet(rec, "file")) || null,
        line: asNum(safeGet(rec, "line")) || null,
        severity: asStr(safeGet(rec, "severity"))
      };
    })
  };
}
function scanSessionForDefenseEvents(session) {
  const node = latestToolResultNode(session, "iterate_defense_events", findDefenseResultInObject);
  if (node !== null) {
    const found = findDefenseResultInObject(node);
    if (found) return normalizeDefenseEventsResult(found);
  }
  const loose = findFirstInObject(session, isDefenseEventsResult);
  return loose ? normalizeDefenseEventsResult(loose) : null;
}
function isPreflightReport(obj) {
  if (!obj || typeof obj !== "object") return false;
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  const ready = safeGet(o, "ready");
  const checks = safeGet(o, "checks");
  const blocking = safeGet(o, "blocking");
  const warnings = safeGet(o, "warnings");
  return typeof ready === "boolean" && Array.isArray(checks) && (typeof blocking === "number" || typeof warnings === "number");
}
function findPreflightReportInObject(obj) {
  return findFirstInObject(obj, (o) => isPreflightReport(o));
}
function normalizePreflightReport(raw) {
  const src = raw && typeof raw === "object" ? (
    /** @type {Record<string, unknown>} */
    raw
  ) : {};
  const asNum = (v) => typeof v === "number" && Number.isFinite(v) ? v : 0;
  const asStr = (v) => typeof v === "string" ? v : "";
  const checks = Array.isArray(safeGet(src, "checks")) ? safeGet(src, "checks") : [];
  return {
    ok: safeGet(src, "ok") !== false,
    ready: safeGet(src, "ready") === true,
    blocking: asNum(safeGet(src, "blocking")),
    warnings: asNum(safeGet(src, "warnings")),
    error: asStr(safeGet(src, "error")) || null,
    checks: (
      /** @type {unknown[]} */
      checks.map((c) => {
        const rec = (
          /** @type {Record<string, unknown>} */
          c && typeof c === "object" ? c : {}
        );
        const status = safeGet(rec, "status");
        const detail = safeGet(rec, "detail");
        return {
          id: asStr(safeGet(rec, "id")),
          status: status === "pass" || status === "warn" || status === "fail" ? status : "warn",
          detail: detail && typeof detail === "object" ? detail : {}
        };
      })
    )
  };
}
function scanSessionForPreflight(session) {
  const node = latestToolResultNode(session, "iterate_preflight", findPreflightReportInObject);
  if (node !== null) {
    const found = findPreflightReportInObject(node);
    if (found) return normalizePreflightReport(found);
  }
  const loose = findFirstInObject(session, isPreflightReport);
  return loose ? normalizePreflightReport(loose) : null;
}
var TREND_OPERATIONS = ["list", "record", "remove", "clear"];
function isTrendSummary(obj) {
  if (!obj || typeof obj !== "object") return false;
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  return Array.isArray(safeGet(o, "runs")) && (safeGet(o, "schema") === "iterate-trend/1" || typeof safeGet(o, "count") === "number");
}
function isTrendResult(obj) {
  if (!obj || typeof obj !== "object") return false;
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  const op = safeGet(o, "operation");
  if (typeof op !== "string" || TREND_OPERATIONS.indexOf(op) < 0) return false;
  const summary = safeGet(o, "summary");
  if (summary && typeof summary === "object") return true;
  return typeof safeGet(o, "markdown") === "string" || typeof safeGet(o, "error") === "string";
}
function findTrendInObject(obj) {
  return findFirstInObject(obj, (o) => isTrendSummary(o)) || findFirstInObject(obj, (o) => isTrendResult(o));
}
function extractTrendSummary(node) {
  if (!node || typeof node !== "object") return null;
  const o = (
    /** @type {Record<string, unknown>} */
    node
  );
  const summary = safeGet(o, "summary");
  if (summary && typeof summary === "object" && Array.isArray(safeGet(summary, "runs"))) {
    return (
      /** @type {Record<string, unknown>} */
      summary
    );
  }
  if (Array.isArray(safeGet(o, "runs"))) return o;
  return null;
}
function scanSessionForTrend(session) {
  const node = latestToolResultNode(session, "iterate_trend", findTrendInObject);
  if (node !== null) {
    const found = findTrendInObject(node) ?? node;
    const summary = extractTrendSummary(found);
    if (summary) return summary;
  }
  const loose = findTrendInObject(session);
  return loose ? extractTrendSummary(loose) : null;
}
function isRunSummary(obj) {
  if (!obj || typeof obj !== "object") return false;
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  const final = safeGet(o, "finalReport");
  return !!final && typeof final === "object" && (safeGet(final, "verdict") === "approved" || safeGet(final, "verdict") === "needs_revision");
}
function findRunSummaryInObject(obj, seen, maxDepth = 20) {
  if (maxDepth <= 0) return null;
  if (!obj || typeof obj !== "object") return null;
  const s = seen || /* @__PURE__ */ new Set();
  if (s.has(obj)) return null;
  s.add(obj);
  if (isRunSummary(obj)) return (
    /** @type {Record<string, unknown>} */
    obj
  );
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findRunSummaryInObject(item, s, maxDepth - 1);
      if (found) return found;
    }
    return null;
  }
  const o = (
    /** @type {Record<string, unknown>} */
    obj
  );
  for (const key of safeKeys(o)) {
    const val = safeGet(o, key);
    if (val && typeof val === "object") {
      const found = findRunSummaryInObject(val, s, maxDepth - 1);
      if (found) return found;
    }
  }
  return null;
}
function scanSessionForRunSummary(session) {
  if (!session || typeof session !== "object") return null;
  const s = (
    /** @type {Record<string, unknown>} */
    session
  );
  const toolCalls = safeGet(s, "toolCalls");
  if (Array.isArray(toolCalls)) {
    const calls = (
      /** @type {Array<Record<string, unknown>>} */
      toolCalls
    );
    for (let i = calls.length - 1; i >= 0; i--) {
      const call = calls[i];
      if (!call) continue;
      if (safeGet(call, "tool") === "workflow" || String(safeGet(call, "tool") ?? "").endsWith("workflow")) {
        const found = findRunSummaryInObject(safeGet(call, "result"), void 0, 24);
        if (found) return found;
      }
    }
  }
  const messages = safeGet(s, "messages");
  if (Array.isArray(messages)) {
    const msgs = (
      /** @type {Array<Record<string, unknown>>} */
      messages
    );
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i];
      if (!msg) continue;
      const found = findRunSummaryInObject(safeGet(msg, "content"));
      if (found) return found;
    }
  }
  return null;
}
function extractVerdict(runSummary) {
  if (!isRunSummary(runSummary)) return null;
  const o = (
    /** @type {Record<string, unknown>} */
    runSummary
  );
  const final = (
    /** @type {Record<string, unknown>} */
    safeGet(o, "finalReport")
  );
  const meta = safeGet(final, "metaReview") && typeof safeGet(final, "metaReview") === "object" ? (
    /** @type {Record<string, unknown>} */
    safeGet(final, "metaReview")
  ) : {};
  const issues = Array.isArray(safeGet(meta, "issues")) ? safeGet(meta, "issues") : [];
  const roundsVal = safeGet(o, "rounds");
  const totalRounds = typeof roundsVal === "number" ? roundsVal : Array.isArray(roundsVal) ? roundsVal.length : 0;
  return {
    verdict: safeGet(final, "verdict") === "needs_revision" ? "needs_revision" : "approved",
    reportIssues: issues.length,
    checksRun: typeof safeGet(meta, "checksRun") === "number" ? safeGet(meta, "checksRun") : 0,
    converged: safeGet(o, "converged") === true,
    totalRounds,
    totalFindings: typeof safeGet(o, "totalFindings") === "number" ? safeGet(o, "totalFindings") : 0
  };
}
function normalizeReport(report) {
  const convergence = (
    /** @type {Record<string, unknown>} */
    report.convergence ?? {}
  );
  const rounds = (
    /** @type {Array<unknown>} */
    Array.isArray(report.rounds) ? report.rounds : []
  );
  const findings = (
    /** @type {Array<Record<string, unknown>>} */
    Array.isArray(report.findings) ? report.findings : []
  );
  const totalRounds = typeof convergence.totalRounds === "number" ? convergence.totalRounds : rounds.length;
  const explicitReason = typeof convergence.stoppedReason === "string" && convergence.stoppedReason.trim() ? convergence.stoppedReason : null;
  const normalizedConvergence = {
    totalRounds,
    findingsByRound: Array.isArray(convergence.findingsByRound) ? convergence.findingsByRound : rounds.map((r) => {
      const rr = (
        /** @type {Record<string, unknown>} */
        r
      );
      return Array.isArray(rr?.findings) ? rr.findings.length : 0;
    }),
    converged: convergence.converged === true,
    stoppedReason: explicitReason ?? (convergence.converged === true ? "converged" : rounds.length >= totalRounds ? "max_rounds_reached" : null)
  };
  let summary = report.summary;
  if (!summary || typeof summary !== "object") {
    summary = computeSummaryFromFindings(findings);
  } else {
    const s = (
      /** @type {Record<string, unknown>} */
      summary
    );
    const computed = computeSummaryFromFindings(findings);
    summary = {
      totalFindings: typeof s.totalFindings === "number" ? s.totalFindings : findings.length,
      critical: typeof s.critical === "number" ? s.critical : computed.critical,
      high: typeof s.high === "number" ? s.high : computed.high,
      medium: typeof s.medium === "number" ? s.medium : computed.medium,
      low: typeof s.low === "number" ? s.low : computed.low,
      byDimension: s.byDimension && typeof s.byDimension === "object" ? s.byDimension : computed.byDimension,
      ...typeof s.fixedCount === "number" ? { fixedCount: s.fixedCount } : {}
    };
  }
  return {
    mode: report.mode ?? "dry-run",
    goal: report.goal ?? "",
    dimensions: Array.isArray(report.dimensions) ? report.dimensions : [],
    maxReviewRounds: report.maxReviewRounds ?? totalRounds,
    rounds,
    findings,
    convergence: normalizedConvergence,
    summary
  };
}
function computeSummaryFromFindings(findings) {
  const list = Array.isArray(findings) ? findings : [];
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  const byDimension = /* @__PURE__ */ Object.create(null);
  for (const f of list) {
    if (!f || typeof f !== "object") continue;
    const sev = String(f.severity ?? "low");
    if (Object.prototype.hasOwnProperty.call(counts, sev)) counts[sev]++;
    const dim = String(f.dimension ?? "unknown");
    byDimension[dim] = (byDimension[dim] ?? 0) + 1;
  }
  return {
    totalFindings: list.length,
    critical: counts.critical,
    high: counts.high,
    medium: counts.medium,
    low: counts.low,
    byDimension
  };
}
function computeConvergenceProgress(report) {
  const convergence = (
    /** @type {Record<string, unknown>} */
    report.convergence ?? {}
  );
  const totalRounds = typeof convergence.totalRounds === "number" ? convergence.totalRounds : 1;
  const currentRounds = currentRoundNumber(report);
  if (!(totalRounds > 0)) return 0;
  return Math.min(100, Math.round(currentRounds / totalRounds * 100));
}
function currentRoundNumber(report) {
  const rounds = (
    /** @type {Array<Record<string, unknown>>} */
    Array.isArray(report.rounds) ? report.rounds : []
  );
  let max = 0;
  for (const r of rounds) {
    if (!r || typeof r !== "object") continue;
    const n = Number(r.round);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return rounds.length > 0 && max === 0 ? rounds.length : max;
}
function getCurrentRound(report) {
  return currentRoundNumber(report);
}
function getTotalRounds(report) {
  const convergence = (
    /** @type {Record<string, unknown>} */
    report.convergence ?? {}
  );
  return typeof convergence.totalRounds === "number" ? convergence.totalRounds : 1;
}
function severityStats(report) {
  const findings = (
    /** @type {Array<Record<string, unknown>>} */
    Array.isArray(report.findings) ? report.findings : []
  );
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) {
    if (!f || typeof f !== "object") continue;
    const sev = String(f.severity ?? "low");
    if (Object.prototype.hasOwnProperty.call(counts, sev)) counts[sev]++;
  }
  return counts;
}
function groupByDimension(report) {
  const findings = (
    /** @type {Array<Record<string, unknown>>} */
    Array.isArray(report.findings) ? report.findings : []
  );
  const groups = /* @__PURE__ */ Object.create(null);
  for (const f of findings) {
    if (!f || typeof f !== "object") continue;
    const dim = String(f.dimension ?? "unknown");
    if (!Object.prototype.hasOwnProperty.call(groups, dim)) groups[dim] = [];
    groups[dim].push(f);
  }
  return groups;
}
var TRIAGE_VERDICTS = (
  /** @type {const} */
  ["keep", "skip", "ignore"]
);
function buildTriageState(report) {
  const findings = (
    /** @type {Array<unknown>} */
    Array.isArray(report.findings) ? report.findings : []
  );
  const state = {};
  for (let i = 0; i < findings.length; i++) {
    state[String(i)] = "keep";
  }
  return state;
}
function hashReport(report) {
  const findings = (
    /** @type {Array<Record<string, unknown>>} */
    Array.isArray(report.findings) ? report.findings : []
  );
  let h = 2166136261;
  const mix = (s) => {
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
  };
  mix(`${String(report.mode ?? "")}|`);
  for (const f of findings) {
    if (!f || typeof f !== "object") continue;
    mix(`${String(f.file ?? "")}|${typeof f.line === "number" ? f.line : 0}|${String(f.dimension ?? "")}|${String(f.summary ?? "")}
`);
  }
  return `iterate-triage-${h.toString(36)}`;
}
function toKnownIntentionalYaml(entries) {
  if (!entries || entries.length === 0) return "";
  const lines = ["known_intentional:"];
  for (const e of entries) {
    lines.push(`  - file: ${JSON.stringify(e.file)}`);
    if (e.line !== void 0 && e.line > 0) {
      lines.push(`    line: ${e.line}`);
    }
    lines.push(`    dimension: ${JSON.stringify(e.dimension)}`);
    lines.push(`    reason: ${JSON.stringify(e.reason)}`);
  }
  return lines.join("\n");
}
function buildApplyInstruction(entries) {
  if (!entries || entries.length === 0) return "";
  const payload = JSON.stringify(
    {
      operation: "apply",
      entries: entries.map((e) => ({
        file: e.file,
        ...e.line !== void 0 ? { line: e.line } : {},
        dimension: e.dimension,
        reason: e.reason
      }))
    },
    null,
    2
  );
  return `\u8BF7\u8C03\u7528 \`iterate_triage\` \u5E94\u7528\u4E0B\u9762\u7684 known_intentional \u6761\u76EE\uFF08\u7C98\u8D34\u540E\u7531\u6A21\u578B\u8C03\u7528 \`iterate_triage\` \u7684 \`operation: "apply"\` \u5199\u5165\u914D\u7F6E\uFF1A\u81EA\u52A8\u53BB\u91CD\u3001\u5199\u5165\u524D\u5907\u4EFD\u3001\u5931\u8D25\u81EA\u52A8\u56DE\u6EDA\uFF09\uFF1A

\`\`\`json
${payload}
\`\`\`

\u5199\u5165\u5B8C\u6210\u540E\u8BF7\u590D\u5236\u9762\u677F\u7684\u300C\u56DE\u8BFB\u5DF2\u5199\u5165\u6761\u76EE\u300D\u6307\u4EE4\uFF08\`iterate_triage\` \`operation: "list"\`\uFF09\u6838\u5BF9\u7ED3\u679C\u3002`;
}
function buildTriageReadbackInstruction() {
  return `\u8BF7\u8C03\u7528 \`iterate_triage\` \u56DE\u8BFB\u5F53\u524D\u5DF2\u5199\u5165\u914D\u7F6E\u7684 known_intentional \u6761\u76EE\uFF0C\u5E76\u628A\u6BCF\u6761\u7684 file / line / dimension / reason \u539F\u6837\u5217\u51FA\u6765\u4F9B\u6211\u6838\u5BF9\uFF1A

\`\`\`json
${JSON.stringify({ operation: "list" }, null, 2)}
\`\`\``;
}
function buildRemoveInstruction(entries) {
  if (!entries || entries.length === 0) return "";
  const payload = JSON.stringify(
    {
      operation: "remove",
      entries: entries.map((e) => ({
        file: e.file,
        ...e.line !== void 0 ? { line: e.line } : {},
        dimension: e.dimension
      }))
    },
    null,
    2
  );
  return `\u8BF7\u8C03\u7528 \`iterate_triage\` \u64A4\u9500\u4E0B\u9762\u7684 known_intentional \u6761\u76EE\uFF08\u7C98\u8D34\u540E\u7531\u6A21\u578B\u8C03\u7528 \`iterate_triage\` \u7684 \`operation: "remove"\` \u4ECE\u914D\u7F6E\u5220\u9664\uFF1A\u4EC5\u6309 file / dimension / line \u5339\u914D\uFF0C\u5199\u5165\u524D\u5907\u4EFD\u3001\u5931\u8D25\u81EA\u52A8\u56DE\u6EDA\uFF09\uFF1A

\`\`\`json
${payload}
\`\`\`

\u64A4\u9500\u5B8C\u6210\u540E\u8BF7\u590D\u5236\u9762\u677F\u7684\u300C\u56DE\u8BFB\u5DF2\u5199\u5165\u6761\u76EE\u300D\u6307\u4EE4\uFF08\`iterate_triage\` \`operation: "list"\`\uFF09\u6838\u5BF9\u7ED3\u679C\u3002`;
}
function buildClearInstruction() {
  return `\u8BF7\u8C03\u7528 \`iterate_triage\` \u6E05\u7A7A\u5F53\u524D\u914D\u7F6E\u91CC\u5168\u90E8 known_intentional \u6761\u76EE\uFF08\`operation: "clear"\`\uFF0C\u4EC5\u6E05\u7A7A\u8BE5\u5217\u8868\uFF0C\u914D\u7F6E\u5176\u4F59\u5B57\u6BB5\u4E0D\u52A8\uFF1B\u5199\u5165\u524D\u5907\u4EFD\u3001\u5931\u8D25\u81EA\u52A8\u56DE\u6EDA\uFF09\uFF0C\u5B8C\u6210\u540E\u7528 \`iterate_triage\` \`operation: "list"\` \u6838\u5BF9\u5217\u8868\u5DF2\u4E3A\u7A7A\uFF1A

\`\`\`json
${JSON.stringify({ operation: "clear" }, null, 2)}
\`\`\``;
}
function collectIgnoredEntries(triageState, findings) {
  const list = Array.isArray(findings) ? findings : [];
  const entries = [];
  for (const [idx, verdict] of Object.entries(triageState)) {
    if (verdict !== "ignore") continue;
    const finding = list[Number(idx)];
    if (!finding) continue;
    entries.push({
      file: String(finding.file ?? ""),
      ...typeof finding.line === "number" && finding.line > 0 ? { line: finding.line } : {},
      dimension: String(finding.dimension ?? ""),
      reason: String(finding.summary ?? "")
    });
  }
  return entries;
}
function buildTriageExport(triageState, findings, lang = "zh") {
  const list = Array.isArray(findings) ? findings : [];
  if (list.length === 0) return "";
  const state = triageState && typeof triageState === "object" && !Array.isArray(triageState) ? triageState : {};
  const en = lang === "en";
  const labels = en ? { keep: "fix", skip: "skip", ignore: "known intentional" } : { keep: "\u4FEE\u590D", skip: "\u8DF3\u8FC7", ignore: "\u5DF2\u77E5\u6709\u610F" };
  const counts = { keep: 0, skip: 0, ignore: 0 };
  const escapeCell = (value) => String(value ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
  const rows = [];
  for (let i = 0; i < list.length; i++) {
    const raw = list[i];
    const finding = raw && typeof raw === "object" ? raw : {};
    const rawVerdict = state[String(i)];
    const verdict = TRIAGE_VERDICTS.includes(rawVerdict) ? rawVerdict : "keep";
    counts[verdict]++;
    const file = String(finding.file ?? "").trim() || "?";
    const line = typeof finding.line === "number" && finding.line > 0 ? `:${finding.line}` : "";
    const dimension = String(finding.dimension ?? "").trim() || "\u2014";
    const severity = String(finding.severity ?? "").trim() || "low";
    const summary = escapeCell(finding.summary ?? "") || "\u2014";
    rows.push(
      `| ${i + 1} | ${labels[verdict]} (${verdict}) | ${escapeCell(`${file}${line}`)} | ${escapeCell(dimension)} | ${escapeCell(severity)} | ${summary} |`
    );
  }
  const header = en ? [
    "# Triage report",
    "",
    `Total ${list.length}: fix (keep) ${counts.keep} \xB7 skip (skip) ${counts.skip} \xB7 known intentional (ignore) ${counts.ignore}`,
    "",
    "| # | Verdict | File | Dimension | Severity | Summary |",
    "| --- | --- | --- | --- | --- | --- |"
  ] : [
    "# \u5206\u8BCA\u62A5\u544A",
    "",
    `\u5171 ${list.length} \u9879\uFF1A\u4FEE\u590D (keep) ${counts.keep} \xB7 \u8DF3\u8FC7 (skip) ${counts.skip} \xB7 \u5DF2\u77E5\u6709\u610F (ignore) ${counts.ignore}`,
    "",
    "| # | \u5224\u5B9A | \u6587\u4EF6 | \u7EF4\u5EA6 | \u4E25\u91CD\u5EA6 | \u6458\u8981 |",
    "| --- | --- | --- | --- | --- | --- |"
  ];
  return [...header, ...rows].join("\n");
}
var CONTENT_PLACEHOLDER = "<\u7531\u6A21\u578B\u586B\u5199\uFF1A\u4FEE\u590D\u540E\u7684\u5B8C\u6574\u6587\u4EF6\u5185\u5BB9>";
var ROUND_PLACEHOLDER = "<\u7531\u6A21\u578B\u586B\u5199\uFF1A\u5F53\u524D\u8FED\u4EE3\u8F6E\u6B21\uFF08\u22651 \u7684\u6574\u6570\uFF09>";
var START_INSTRUCTION_FULL = '\u5F00\u59CB\u4E00\u6B21\u5B8C\u6574\u8FED\u4EE3\uFF08\u5BA1\u67E5 \u2192 \u4FEE\u590D \u2192 \u9A8C\u8BC1 \u2192 \u590D\u76D8\uFF09\uFF1A\u8BF7\u8C03\u7528 `workflow` \u5DE5\u5177\u8FD0\u884C iterate \u5DE5\u4F5C\u6D41\uFF0Cmode: "normal"\uFF0C\u6309\u7CFB\u7EDF\u63D0\u793A\u7684 Iterate Workflow \u6267\u884C plan \u2192 \u591A\u7EBF\u7A0B\u5E76\u884C\u8BC4\u5BA1 \u2192 \u5206\u8BCA \u2192 \u539F\u5B50\u4FEE\u590D \u2192 \u6BCF\u8F6E\u9A8C\u8BC1 \u2192 \u5FAA\u73AF\u76F4\u81F3\u6536\u655B\u6216\u8FBE\u5230 max_rounds \u2192 \u7EC8\u62A5\u5E76 `iterate_transcript` capture\u3002\u5F00\u8DD1\u524D\u5148 `iterate_config({operation:"read"})` \u68C0\u67E5 validation.commands\uFF1A\u82E5\u4E3A\u7A7A\uFF0C\u5148\u505C\u4E0B\u6765\u63D0\u793A\u6211\u7528 `iterate_config` \u5199\u5165\u9A8C\u8BC1\u547D\u4EE4\uFF0C\u5426\u5219\u672C\u8F6E\u8FED\u4EE3\u4E0D\u53D7\u4EFB\u4F55\u6D4B\u8BD5\u4FDD\u62A4\u3002';
var START_INSTRUCTION_REVIEW_ONLY = '\u5F00\u59CB\u4E00\u6B21\u4EC5\u8BC4\u5BA1\uFF08dry-run\uFF0C\u4E0D\u4FEE\u6539\u4EFB\u4F55\u6587\u4EF6\uFF09\uFF1A\u8BF7\u8C03\u7528 `workflow` \u5DE5\u5177\u8FD0\u884C iterate \u5DE5\u4F5C\u6D41\uFF0Cmode: "dry-run"\uFF0C\u6309\u7CFB\u7EDF\u63D0\u793A\u7684 Iterate Workflow \u6267\u884C plan \u2192 \u591A\u7EBF\u7A0B\u5E76\u884C\u8BC4\u5BA1 \u2192 \u5206\u8BCA \u2192 `iterate_review aggregate` / `meta-review` \u7EC8\u62A5\u5E76 `iterate_transcript` capture\uFF1B\u5168\u7A0B\u4E0D\u8981\u8C03\u7528 `iterate_fix` / `iterate_rollback`\u3002';
var START_INSTRUCTIONS = {
  full: START_INSTRUCTION_FULL,
  reviewOnly: START_INSTRUCTION_REVIEW_ONLY
};
function buildScopedReviewInstruction(scope) {
  const hasFile = scope && typeof scope.file === "string" && scope.file.length > 0;
  const hasDir = !hasFile && scope && typeof scope.dir === "string" && scope.dir.length > 0;
  if (!hasFile && !hasDir) return "";
  const subject = hasFile ? `\u6587\u4EF6 \`${scope.file}\`${typeof scope.line === "number" && scope.line > 0 ? `\uFF08\u7B2C ${scope.line} \u884C\uFF09` : ""}` : `\u76EE\u5F55 \`${scope.dir}\``;
  return `\u5F00\u59CB\u4E00\u6B21\u4EC5\u8BC4\u5BA1\uFF08dry-run\uFF0C\u4E0D\u4FEE\u6539\u4EFB\u4F55\u6587\u4EF6\uFF09\uFF0C\u5BA1\u67E5\u8303\u56F4\u9650\u5B9A\u5728${subject}\uFF1A\u8BF7\u8C03\u7528 \`workflow\` \u5DE5\u5177\u8FD0\u884C iterate \u5DE5\u4F5C\u6D41\uFF0Cmode: "dry-run"\uFF0C\u6309\u7CFB\u7EDF\u63D0\u793A\u7684 Iterate Workflow \u6267\u884C plan \u2192 \u8BC4\u5BA1 \u2192 \u5206\u8BCA \u2192 \`iterate_review aggregate\` / \`meta-review\` \u7EC8\u62A5\u5E76 \`iterate_transcript\` capture\uFF1B\u8BC4\u5BA1\u65F6\u628A\u8303\u56F4\u9650\u5B9A\u5728${subject}\uFF0C\u5176\u4F59\u6587\u4EF6\u4EC5\u4F5C\u4E0A\u4E0B\u6587\u3001\u4E0D\u5F97\u7ED9\u51FA\u4FEE\u590D\u3002\u5168\u7A0B\u4E0D\u8981\u8C03\u7528 \`iterate_fix\` / \`iterate_rollback\`\u3002`;
}
function fixFindingPayload(finding) {
  const f = finding && typeof finding === "object" ? finding : {};
  const file = String(f.file ?? "");
  return {
    file,
    ...typeof f.line === "number" && f.line > 0 ? { line: f.line } : {},
    dimension: String(f.dimension ?? ""),
    severity: String(f.severity ?? ""),
    summary: String(f.summary ?? ""),
    ...f.failure_scenario ? { failure_scenario: String(f.failure_scenario) } : {},
    ...f.suggested_fix ? { suggested_fix: String(f.suggested_fix) } : {}
  };
}
function buildFixInstruction(finding, opts) {
  const payload = fixFindingPayload(finding);
  if (!payload.file) return "";
  const round = opts && Number.isInteger(opts.round) ? opts.round : null;
  const call = {
    file: payload.file,
    content: CONTENT_PLACEHOLDER,
    finding: payload,
    round: round !== null ? round : ROUND_PLACEHOLDER
  };
  return [
    "\u8BF7\u4FEE\u590D\u4E0B\u9762\u8FD9\u4E00\u4E2A finding\u3002`iterate_fix` \u4E00\u6B21\u53EA\u63A5\u53D7\u4E00\u4E2A finding\uFF0C\u4E14 file / content / finding / round \u56DB\u4E2A\u53C2\u6570\u5168\u90E8\u5FC5\u586B\uFF1A",
    `\u6B65\u9AA4 1\uFF1A\u8BFB\u53D6 \`${payload.file}\`\uFF0C\u6309 finding \u751F\u6210\u4FEE\u590D\u540E\u7684\u3010\u5B8C\u6574\u6587\u4EF6\u5185\u5BB9\u3011\uFF08content \u5360\u4F4D\u5FC5\u987B\u6362\u6210\u771F\u5B9E\u6587\u4EF6\u5185\u5BB9\uFF09\u3002`,
    `\u6B65\u9AA4 2\uFF1A\u8C03\u7528 \`iterate_fix\`\uFF0C\u628A content \u4E0E round \u586B\u6210\u771F\u5B9E\u503C${round !== null ? `\uFF08\u672C\u8F6E round = ${round}\uFF09` : ""}\uFF1A`,
    "```json",
    JSON.stringify(call, null, 2),
    "```",
    '\u9700\u8981\u8D85\u8FC7 atomic \u884C\u6570\u4E0A\u9650\u65F6\uFF0C\u53E6\u52A0 "force": true\u3002'
  ].join("\n");
}
function buildAssignFixesInstruction(findings) {
  const list = (Array.isArray(findings) ? findings : []).filter((f) => f && typeof f === "object");
  if (list.length === 0) return "";
  const payload = list.map((f) => fixFindingPayload(f)).filter((p) => p.file);
  if (payload.length === 0) return "";
  return [
    `\u8BF7\u4FEE\u590D\u4E0B\u9762\u8FD9 ${payload.length} \u4E2A findings\u3002\u6CE8\u610F\uFF1A\`iterate_fix\` \u6BCF\u6B21\u53EA\u5904\u7406\u3010\u4E00\u4E2A\u3011finding\uFF08\u6CA1\u6709\u6570\u7EC4\u5165\u53C2\uFF09\uFF0C\u8BF7\u9010\u4E2A\u8C03\u7528 iterate_fix\u2014\u2014\u4E00\u6B21\u4E00\u4E2A finding\uFF0C\u5904\u7406\u5B8C\u4E00\u4E2A\u518D\u53D1\u8D77\u4E0B\u4E00\u4E2A\uFF0C\u7EDD\u4E0D\u8981\u628A\u6574\u6279\u6570\u7EC4\u5F53\u4F5C\u53C2\u6570\u4F20\u5165\u3002`,
    "\u6BCF\u4E2A finding \u90FD\u8D70\u540C\u6837\u7684\u4E24\u6B65\uFF1A\u2460 \u8BFB\u53D6\u6587\u4EF6\u751F\u6210\u4FEE\u590D\u540E\u7684\u5B8C\u6574 content\uFF1B\u2461 \u8C03\u7528 iterate_fix\uFF08file / content / finding / round \u5FC5\u586B\uFF0Ccontent \u4E0E round \u7531\u4F60\u586B\u5199\uFF09\u3002",
    "\u5F85\u4FEE\u590D\u6E05\u5355\uFF1A",
    "```json",
    JSON.stringify(payload, null, 2),
    "```"
  ].join("\n");
}
function buildArchitecturalFixInstruction(findings) {
  const list = (Array.isArray(findings) ? findings : []).filter((f) => f && typeof f === "object");
  const lines = [
    '\u8BF7\u6279\u51C6\u5E76\u6267\u884C\u67B6\u6784\u578B\u4FEE\u590D\uFF08\u5141\u8BB8\u8D85\u8FC7 atomic \u884C\u6570\u4E0A\u9650\uFF09\uFF1A\u5BF9\u6BCF\u4E2A\u67B6\u6784\u578B finding \u9010\u4E2A\u8C03\u7528 `iterate_fix`\uFF0C\u4E00\u6B21\u4E00\u4E2A finding\uFF0C\u5E76\u663E\u5F0F\u8BBE\u7F6E `"force": true`\uFF1B',
    "file / content / finding / round \u56DB\u4E2A\u5FC5\u586B\u53C2\u6570\u4E00\u4E2A\u90FD\u4E0D\u80FD\u5C11\uFF08content = \u4FEE\u590D\u540E\u7684\u5B8C\u6574\u6587\u4EF6\u5185\u5BB9\uFF0Cround = \u5F53\u524D\u8FED\u4EE3\u8F6E\u6B21\uFF0C\u4E24\u8005\u7531\u4F60\u586B\u5199\uFF09\u3002"
  ];
  if (list.length > 0) {
    lines.push("\u672C\u9879\u76EE\u5269\u4F59\u67B6\u6784\u578B finding\uFF1A", "```json", JSON.stringify(list.map((f) => fixFindingPayload(f)), null, 2), "```");
  }
  return lines.join("\n");
}
function buildCheckpointResumeInstruction() {
  return `\u8BF7\u8C03\u7528 \`iterate_checkpoint\` \u4ECE\u65AD\u70B9\u6062\u590D\u8FED\u4EE3\uFF08\u52A0\u8F7D\u65AD\u70B9\u5E76\u628A resumeCount +1\uFF09\uFF1A

\`\`\`json
${JSON.stringify({ operation: "resume" }, null, 2)}
\`\`\``;
}
function buildCheckpointClearInstruction() {
  return `\u8BF7\u8C03\u7528 \`iterate_checkpoint\` \u6E05\u9664\u5F53\u524D\u65AD\u70B9\uFF1A

\`\`\`json
${JSON.stringify({ operation: "clear" }, null, 2)}
\`\`\``;
}
function buildQualityGateQueryInstruction() {
  return `\u8BF7\u8C03\u7528 \`iterate_quality_gate\` \u67E5\u8BE2\u5F53\u524D\u8D28\u91CF\u95E8\u7981\u72B6\u6001\uFF08\u8BFB\u53D6\u78C1\u76D8\u4E0A\u6301\u4E45\u5316\u7684\u8BC1\u4E66\uFF09\uFF1A

\`\`\`json
${JSON.stringify({ operation: "read" }, null, 2)}
\`\`\``;
}
function buildQualityGateClearInstruction() {
  return `\u8BF7\u8C03\u7528 \`iterate_quality_gate\` \u6E05\u9664\u5F53\u524D\u8D28\u91CF\u95E8\u7981\u8BC1\u4E66\uFF1A

\`\`\`json
${JSON.stringify({ operation: "clear" }, null, 2)}
\`\`\``;
}
function buildQualityGateComputeInstruction(input) {
  const src = input && typeof input === "object" ? input : {};
  const cleanStr = (v) => typeof v === "string" && v.length > 0;
  const dimensions = Array.isArray(src.dimensions) ? src.dimensions.filter((d) => typeof d === "string" && d.length > 0) : [];
  const findings = Array.isArray(src.findings) ? src.findings.filter((f) => f && typeof f === "object" && cleanStr(f.dimension) && cleanStr(f.file)).map((f) => ({
    dimension: f.dimension,
    severity: typeof f.severity === "string" && f.severity ? f.severity : "medium",
    file: f.file,
    ...typeof f.line === "number" && Number.isFinite(f.line) && f.line > 0 ? { line: f.line } : {}
  })) : [];
  const validationResults = Array.isArray(src.validationResults) ? src.validationResults.filter((v) => v && typeof v === "object" && cleanStr(v.command) && typeof v.exitCode === "number" && Number.isFinite(v.exitCode)).map((v) => ({ command: v.command, exitCode: v.exitCode })) : [];
  const findingsByRound = {};
  if (src.findingsByRound && typeof src.findingsByRound === "object" && !Array.isArray(src.findingsByRound)) {
    for (const [dim, series] of Object.entries(src.findingsByRound)) {
      const clean = Array.isArray(series) ? series.filter((n) => typeof n === "number" && Number.isFinite(n) && n >= 0) : [];
      if (clean.length > 0) findingsByRound[dim] = clean;
    }
  }
  const fixedByDimension = {};
  if (src.fixedByDimension && typeof src.fixedByDimension === "object" && !Array.isArray(src.fixedByDimension)) {
    for (const [dim, n] of Object.entries(src.fixedByDimension)) {
      if (typeof n === "number" && Number.isFinite(n) && n >= 0) fixedByDimension[dim] = n;
    }
  }
  const payload = { operation: "compute" };
  if (dimensions.length > 0) payload.dimensions = dimensions;
  if (findings.length > 0) payload.findings = findings;
  if (validationResults.length > 0) payload.validationResults = validationResults;
  if (Object.keys(findingsByRound).length > 0) payload.findingsByRound = findingsByRound;
  if (Object.keys(fixedByDimension).length > 0) payload.fixedByDimension = fixedByDimension;
  return `\u8BF7\u8C03\u7528 \`iterate_quality_gate\` \u91CD\u7B97\u8D28\u91CF\u95E8\u7981\u8BC1\u4E66\uFF08\u4ECE\u5F53\u524D\u4F1A\u8BDD\u63A8\u5BFC\u7EF4\u5EA6/\u53D1\u73B0/\u9A8C\u8BC1\u7ED3\u679C\u5E76\u6301\u4E45\u5316\uFF09\uFF1A

\`\`\`json
${JSON.stringify(payload, null, 2)}
\`\`\``;
}
function deriveQualityGateComputeInput(manifest, qualityGate) {
  const m = manifest && typeof manifest === "object" ? manifest : {};
  const asArray2 = (v) => Array.isArray(v) ? v : [];
  const dims = [];
  for (const r of asArray2(m.rounds)) {
    for (const t2 of asArray2(r && r.threads)) {
      const d = t2 && typeof t2.dimension === "string" ? t2.dimension : "";
      if (d && !dims.includes(d)) dims.push(d);
    }
  }
  if (dims.length === 0 && qualityGate && Array.isArray(qualityGate.dimensions)) {
    for (const d of qualityGate.dimensions) {
      const name2 = d && typeof d.dimension === "string" ? d.dimension : "";
      if (name2 && !dims.includes(name2)) dims.push(name2);
    }
  }
  const findings = [];
  for (const f of asArray2(m.findings)) {
    if (!f || typeof f !== "object") continue;
    if (typeof f.dimension !== "string" || !f.dimension) continue;
    if (typeof f.file !== "string" || !f.file) continue;
    findings.push({
      dimension: f.dimension,
      severity: typeof f.severity === "string" && f.severity ? f.severity : "medium",
      file: f.file,
      ...typeof f.line === "number" && Number.isFinite(f.line) && f.line > 0 ? { line: f.line } : {}
    });
  }
  const validationResults = [];
  for (const v of asArray2(m.validations)) {
    if (!v || typeof v !== "object") continue;
    if (typeof v.command !== "string" || !v.command) continue;
    if (typeof v.exitCode !== "number" || !Number.isFinite(v.exitCode)) continue;
    validationResults.push({ command: v.command, exitCode: v.exitCode });
  }
  const rounds = asArray2(m.rounds);
  const allDims = dims.slice();
  for (const r of rounds) {
    for (const t2 of asArray2(r && r.threads)) {
      const d = t2 && typeof t2.dimension === "string" ? t2.dimension : "";
      if (d && !allDims.includes(d)) allDims.push(d);
    }
  }
  const byRound = {};
  for (const d of allDims) {
    byRound[d] = [];
  }
  for (const r of rounds) {
    for (const d of allDims) {
      let n = 0;
      for (const t2 of asArray2(r && r.threads)) {
        if (!t2 || t2.dimension !== d) continue;
        for (const f of asArray2(t2 && t2.findings)) {
          if (f && typeof f === "object" && typeof f.dimension === "string" && f.dimension === d) n += 1;
        }
      }
      byRound[d].push(n);
    }
  }
  const fixedByDimension = {};
  const findingsIndex = findings;
  for (const fx of asArray2(m.fixes)) {
    if (!fx || typeof fx !== "object" || fx.success !== true) continue;
    const file = typeof fx.file === "string" ? fx.file : "";
    if (!file) continue;
    let dim = "";
    for (const f of findingsIndex) {
      if (f.file !== file) continue;
      if (typeof f.line === "number" && typeof fx.line === "number" && f.line !== fx.line) continue;
      dim = f.dimension;
      break;
    }
    if (!dim) continue;
    fixedByDimension[dim] = (fixedByDimension[dim] || 0) + 1;
  }
  return {
    dimensions: dims,
    findings,
    validationResults,
    findingsByRound: byRound,
    fixedByDimension
  };
}
function buildPreflightInstruction() {
  return `\u8BF7\u8C03\u7528 \`iterate_preflight\` \u8FD0\u884C\u5F00\u8DD1\u524D\u9884\u68C0\uFF08\u53EA\u8BFB\uFF1A\u6821\u9A8C validation.commands\u3001git\u3001\u810F\u5DE5\u4F5C\u533A\u3001\u9648\u65E7\u8D28\u91CF\u95E8\u7981\u4E0E\u4E2D\u65AD\u65AD\u70B9\uFF09\uFF1A

\`\`\`json
${JSON.stringify({}, null, 2)}
\`\`\``;
}
function buildValidationApplyInstruction(commands) {
  const list = Array.isArray(commands) ? commands.filter((c) => typeof c === "string" && c.length > 0) : [];
  const payload = {
    operation: "write",
    updates: { validation: { commands: { default: list } } }
  };
  return `\u8BF7\u8C03\u7528 \`iterate_config\` \u628A\u68C0\u6D4B\u5230\u7684\u9A8C\u8BC1\u547D\u4EE4\u5199\u5165 \`validation.commands.default\`\uFF08\u4F1A\u5148\u5907\u4EFD\u914D\u7F6E\uFF09\uFF1A

\`\`\`json
${JSON.stringify(payload, null, 2)}
\`\`\``;
}
function buildRollbackInstruction(id) {
  return `\u8BF7\u8C03\u7528 \`iterate_rollback\` \u56DE\u6EDA\u4EE5\u4E0B\u4FEE\u590D\uFF1A

\`\`\`json
${JSON.stringify({ id: String(id || "") }, null, 2)}
\`\`\``;
}
function buildDiffInstruction(file) {
  const path = typeof file === "string" ? file.trim() : "";
  const payload = path ? { file: path } : {};
  return `\u8BF7\u8C03\u7528 \`iterate_diff\` \u8BFB\u53D6${path ? ` \`${path}\` ` : "\u6240\u6709\u5DF2\u4FEE\u590D\u6587\u4EF6\u7684"}\u5DEE\u5F02\uFF0C\u5E76\u628A\u5B8C\u6574\u8FD4\u56DE\u7ED3\u679C\u56DE\u663E\u5230\u4F1A\u8BDD\u91CC\uFF1A

\`\`\`json
${JSON.stringify(payload, null, 2)}
\`\`\``;
}
function buildExperienceListInstruction() {
  return `\u8BF7\u8C03\u7528 \`iterate_experience\` \u5217\u51FA\u7ECF\u9A8C\u94F6\u884C\u4E2D\u7684\u6240\u6709\u7ECF\u9A8C\uFF0C\u5E76\u628A\u5B8C\u6574\u8FD4\u56DE\u7ED3\u679C\u56DE\u663E\u5230\u4F1A\u8BDD\u91CC\uFF1A

\`\`\`json
${JSON.stringify({ operation: "list" }, null, 2)}
\`\`\``;
}
function buildExperienceMatchInstruction(findings) {
  const list = Array.isArray(findings) ? findings : [];
  return `\u8BF7\u8C03\u7528 \`iterate_experience\` \u7684 match \u64CD\u4F5C\uFF0C\u628A\u5F53\u524D\u8BC4\u5BA1\u53D1\u73B0\u4E0E\u7ECF\u9A8C\u94F6\u884C\u4E2D\u7684\u5386\u53F2\u7ECF\u9A8C\u9010\u6761\u5339\u914D\uFF08\u6309\u76F8\u4F3C\u5EA6\u8BC4\u5206\u6392\u5E8F\uFF09\uFF0C\u5E76\u628A\u5B8C\u6574\u8FD4\u56DE\u7ED3\u679C\u56DE\u663E\u5230\u4F1A\u8BDD\u91CC\uFF1A

\`\`\`json
${JSON.stringify({ operation: "match", findings: list }, null, 2)}
\`\`\``;
}
function buildDefenseEventsListInstruction() {
  return `\u8BF7\u8C03\u7528 \`iterate_defense_events\` \u5217\u51FA\u5168\u90E8\u9632\u5FA1\u4E8B\u4EF6\uFF0C\u5E76\u628A\u5B8C\u6574\u8FD4\u56DE\u7ED3\u679C\u56DE\u663E\u5230\u4F1A\u8BDD\u91CC\uFF1A

\`\`\`json
${JSON.stringify({ operation: "list" }, null, 2)}
\`\`\``;
}
function buildTrendListInstruction() {
  return `\u8BF7\u8C03\u7528 \`iterate_trend\` \u8BFB\u53D6\u8DE8\u4F1A\u8BDD\u8D28\u91CF\u8D8B\u52BF\uFF08\u5386\u53F2\u5F52\u6863\u5728 \`.iterate/runs.json\`\uFF0C\u6BCF\u4E2A dsh \u4F1A\u8BDD\u4E00\u4E2A\u70B9\uFF09\uFF0C\u5E76\u628A\u5B8C\u6574\u8FD4\u56DE\u7ED3\u679C\u56DE\u663E\u5230\u4F1A\u8BDD\u91CC\uFF1A

\`\`\`json
${JSON.stringify({ operation: "list", limit: 20 }, null, 2)}
\`\`\``;
}
function buildTrendRecordInstruction() {
  return `\u8BF7\u8C03\u7528 \`iterate_trend\` \u628A\u5F53\u524D transcript + \u8D28\u91CF\u95E8\u7981\u5F52\u6863\u4E3A\u4E00\u4E2A\u8DE8\u4F1A\u8BDD\u8D8B\u52BF\u70B9\uFF0C\u5E76\u628A\u8FD4\u56DE\u7ED3\u679C\u56DE\u663E\u5230\u4F1A\u8BDD\u91CC\uFF1A

\`\`\`json
${JSON.stringify({ operation: "record" }, null, 2)}
\`\`\``;
}
function buildTrendRemoveInstruction(runId) {
  const id = typeof runId === "string" ? runId.trim() : "";
  const payload = id ? { operation: "remove", runId: id } : { operation: "list", limit: 20 };
  return `\u8BF7\u8C03\u7528 \`iterate_trend\` \u5220\u9664\u4E00\u6761\u5F52\u6863\u8FD0\u884C${id ? `\uFF08\`${id}\`\uFF09` : ""}\uFF0C\u5E76\u628A\u8FD4\u56DE\u7ED3\u679C\u56DE\u663E\u5230\u4F1A\u8BDD\u91CC\uFF1A

\`\`\`json
${JSON.stringify(payload, null, 2)}
\`\`\``;
}
function buildDiskSnapshotInstruction() {
  const lines = [
    "\u8BF7\u4ECE\u78C1\u76D8\u62C9\u53D6 iterate \u5FEB\u7167\uFF1A\u9010\u4E2A\u8C03\u7528\u4E0B\u9762\u7684\u53EA\u8BFB\u5DE5\u5177\uFF0C\u5E76\u628A\u6BCF\u4E2A\u5DE5\u5177\u7684\u3010\u5B8C\u6574\u8FD4\u56DE\u7ED3\u679C\u3011\u539F\u6837\u56DE\u663E\u5230\u4F1A\u8BDD\u91CC\uFF08\u4E0D\u8981\u53EA\u7ED9\u6458\u8981\u2014\u2014\u63D2\u4EF6\u9762\u677F\u9760\u8FD9\u4E9B\u56DE\u663E\u586B\u5145\uFF09\uFF1A"
  ];
  DISK_SNAPSHOT_SOURCES.forEach((s, i) => {
    lines.push(`${i + 1}. \`${s.tool}\`\uFF08${s.label}\uFF09\uFF1A${JSON.stringify(s.args)}`);
  });
  lines.push("\u56DE\u663E\u540E\uFF0C\u89C2\u6D4B\u53F0\u5B9E\u65F6\u6D41 / F2 \u8DE8\u8F6E\u5BF9\u6BD4 / F5 \u65AD\u70B9 / F8 \u8D28\u91CF\u95E8\u7981 / F9 \u7ECF\u9A8C\u94F6\u884C / F10 \u9632\u5FA1\u4E8B\u4EF6 / F12 \u8DE8\u4F1A\u8BDD\u8D8B\u52BF\u4F1A\u81EA\u52A8\u8BFB\u53D6\u8FD9\u4E9B\u7ED3\u679C\u3002");
  return lines.join("\n");
}
var DISK_SNAPSHOT_SOURCES = [
  { tool: "iterate_status", args: {}, label: "\u8FD0\u884C\u72B6\u6001\u6C47\u603B" },
  { tool: "iterate_transcript", args: { operation: "read" }, label: "transcript \u89C2\u6D4B\u6E05\u5355" },
  { tool: "iterate_quality_gate", args: { operation: "read" }, label: "\u8D28\u91CF\u95E8\u7981\u8BC1\u4E66" },
  { tool: "iterate_experience", args: { operation: "list" }, label: "\u7ECF\u9A8C\u94F6\u884C" },
  { tool: "iterate_defense_events", args: { operation: "list" }, label: "\u9632\u5FA1\u4E8B\u4EF6\u6D41" },
  { tool: "iterate_trend", args: { operation: "list", limit: 20 }, label: "\u8DE8\u4F1A\u8BDD\u8D28\u91CF\u8D8B\u52BF" },
  { tool: "iterate_history", args: {}, label: "\u51B3\u7B56\u65E5\u5FD7\u4E0E\u4FEE\u590D\u6CE8\u518C\u8868\uFF08\u8DE8\u8F6E/\u8DE8\u4F1A\u8BDD\u5BF9\u6BD4\uFF09" }
];
function toolCalledInSession(session, toolName) {
  if (!session || typeof session !== "object" || typeof toolName !== "string" || !toolName) return false;
  const s = (
    /** @type {Record<string, unknown>} */
    session
  );
  const toolCalls = safeGet(s, "toolCalls");
  if (Array.isArray(toolCalls)) {
    for (
      const call of
      /** @type {unknown[]} */
      toolCalls
    ) {
      if (!call || typeof call !== "object") continue;
      const t2 = String(safeGet(
        /** @type {Record<string, unknown>} */
        call,
        "tool"
      ) ?? "");
      if (t2 === toolName || t2.endsWith(toolName)) return true;
    }
  }
  const messages = safeGet(s, "messages");
  if (Array.isArray(messages)) {
    for (
      const msg of
      /** @type {unknown[]} */
      messages
    ) {
      if (!msg || typeof msg !== "object") continue;
      const calls = safeGet(
        /** @type {Record<string, unknown>} */
        msg,
        "tool_calls"
      );
      if (!Array.isArray(calls)) continue;
      for (
        const call of
        /** @type {unknown[]} */
        calls
      ) {
        if (!call || typeof call !== "object") continue;
        const c = (
          /** @type {Record<string, unknown>} */
          call
        );
        const name2 = String(safeGet(c, "name") ?? safeGet(c, "tool") ?? "");
        if (name2 === toolName || name2.endsWith(toolName)) return true;
        const fn = safeGet(c, "function");
        if (fn && typeof fn === "object" && String(safeGet(
          /** @type {Record<string, unknown>} */
          fn,
          "name"
        ) ?? "") === toolName) {
          return true;
        }
      }
    }
  }
  return false;
}
function diskEmptyStateText(pulled, topic, lang = "zh") {
  const subject = topic || (lang === "en" ? "data" : "\u6570\u636E");
  if (lang === "en") {
    return pulled ? `Pulled from disk: ${subject} has no records yet (the disk is empty).` : `Not pulled from disk yet: ${subject} lives under the project's .iterate/ \u2014 copy the "Pull disk snapshot" instruction back into the session and it will fill in.`;
  }
  return pulled ? `\u5DF2\u4ECE\u78C1\u76D8\u62C9\u53D6\uFF1A${subject}\u6682\u65E0\u8BB0\u5F55\uFF08\u78C1\u76D8\u65E0\u6570\u636E\uFF09\u3002` : `\u5C1A\u672A\u4ECE\u78C1\u76D8\u62C9\u53D6${subject}\uFF1A\u6570\u636E\u5B58\u653E\u5728\u9879\u76EE .iterate/ \u4E0B\uFF0C\u70B9\u300C\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u300D\u590D\u5236\u6307\u4EE4\u53D1\u56DE\u4F1A\u8BDD\u5373\u53EF\u56DE\u586B\u3002`;
}
function normalizeFindingFilter(filter) {
  const f = filter && typeof filter === "object" ? filter : {};
  const severities = Array.isArray(f.severities) ? f.severities.filter((s) => SEVERITY_ORDER.includes(String(s))) : [];
  const dimensions = Array.isArray(f.dimensions) ? f.dimensions.filter((d) => typeof d === "string" && d.length > 0) : [];
  const search = typeof f.search === "string" ? f.search.trim().toLowerCase() : "";
  return { severities, dimensions, search };
}
function findingMatches(finding, filter) {
  if (!finding || typeof finding !== "object") return false;
  const f = normalizeFindingFilter(filter);
  const sev = String(finding.severity ?? "low");
  if (f.severities.length > 0 && !f.severities.includes(sev)) return false;
  const dim = String(finding.dimension ?? "");
  if (f.dimensions.length > 0 && !f.dimensions.includes(dim)) return false;
  if (f.search) {
    const haystack = [
      String(finding.file ?? ""),
      String(finding.summary ?? ""),
      String(finding.dimension ?? ""),
      String(finding.suggested_fix ?? "")
    ].join(" ").toLowerCase();
    if (haystack.indexOf(f.search) < 0) return false;
  }
  return true;
}
function filterFindingsWithIndices(findings, filter) {
  const f = normalizeFindingFilter(filter);
  const list = Array.isArray(findings) ? findings : [];
  const filtered = [];
  const indices = [];
  for (let i = 0; i < list.length; i++) {
    if (findingMatches(list[i], f)) {
      filtered.push(list[i]);
      indices.push(i);
    }
  }
  return { filtered, indices };
}
function buildFilterOptions(findings) {
  const list = Array.isArray(findings) ? findings : [];
  const severities = SEVERITY_ORDER.map((value) => ({ value, count: 0 }));
  const dimCounts = {};
  for (const f of list) {
    if (!f || typeof f !== "object") continue;
    const sev = String(f.severity ?? "low");
    const sv = severities.find((s) => s.value === sev);
    if (sv) sv.count++;
    const dim = String(f.dimension ?? "unknown");
    dimCounts[dim] = (dimCounts[dim] ?? 0) + 1;
  }
  return {
    severities: severities.map((s) => ({ ...s })),
    dimensions: Object.keys(dimCounts).map((value) => ({ value, count: dimCounts[value] }))
  };
}
function countVerdicts(triageState) {
  const counts = { keep: 0, skip: 0, ignore: 0 };
  for (const v of Object.values(triageState ?? {})) {
    if (v === "keep" || v === "skip" || v === "ignore") counts[v]++;
  }
  return counts;
}
function batchSetVerdict(triageState, indices, verdict) {
  if (!TRIAGE_VERDICTS.includes(verdict)) return triageState;
  if (!Array.isArray(indices) || indices.length === 0) return triageState;
  const next = { ...triageState };
  for (const idx of indices) {
    if (typeof idx === "number" && Number.isInteger(idx) && idx >= 0) {
      next[String(idx)] = verdict;
    }
  }
  return next;
}
function setAllVerdicts(triageState, verdict, indices) {
  const targets = Array.isArray(indices) ? indices : Object.keys(triageState ?? {}).map(Number);
  return batchSetVerdict(triageState, targets, verdict);
}
function buildRoundHistory(report) {
  const rounds = Array.isArray(report.rounds) ? report.rounds : [];
  return rounds.map((r) => {
    if (!r || typeof r !== "object") return { round: 0, count: 0, critical: 0, high: 0, medium: 0, low: 0 };
    const rr = (
      /** @type {Record<string, unknown>} */
      r
    );
    const findings = Array.isArray(rr.findings) ? rr.findings : [];
    const sev = severityStats({ findings });
    return {
      round: typeof rr.round === "number" ? rr.round : 0,
      count: findings.length,
      critical: sev.critical,
      high: sev.high,
      medium: sev.medium,
      low: sev.low
    };
  });
}
function buildFindingTrend(report) {
  const conv = (
    /** @type {Record<string, unknown>} */
    report.convergence ?? {}
  );
  if (Array.isArray(conv.findingsByRound)) {
    return conv.findingsByRound.map((n, i) => ({ round: i + 1, count: typeof n === "number" ? n : 0 }));
  }
  return buildRoundHistory(report).map((h) => ({ round: h.round, count: h.count }));
}
function computeTrendMetrics(report) {
  const conv = (
    /** @type {Record<string, unknown>} */
    report.convergence ?? {}
  );
  const points = buildFindingTrend(report);
  const total = points.reduce((sum, p) => sum + p.count, 0);
  const firstRound = points.length > 0 ? points[0].count : 0;
  const lastRound = points.length > 0 ? points[points.length - 1].count : 0;
  const reductionPercent = firstRound > 0 ? Math.round((firstRound - lastRound) / firstRound * 100) : 0;
  return {
    points,
    total,
    firstRound,
    lastRound,
    reductionPercent,
    converged: conv.converged === true
  };
}
function trendMax(points) {
  let max = 1;
  for (const p of Array.isArray(points) ? points : []) {
    if (typeof p.count === "number" && p.count > max) max = p.count;
  }
  return max;
}
function stoppedReasonLabel(reason, lang = "zh") {
  const zh = {
    converged: "\u5DF2\u7ED3\u675F \xB7 \u5DF2\u6536\u655B\uFF08\u65E0\u65B0\u53D1\u73B0\uFF09",
    max_rounds_reached: "\u5DF2\u7ED3\u675F \xB7 \u8FBE\u5230\u8F6E\u6570\u4E0A\u9650",
    aborted_by_validation: "\u5DF2\u7ED3\u675F \xB7 \u9A8C\u8BC1\u5931\u8D25\u540E\u56DE\u6EDA\u505C\u6B62",
    aborted_by_config: "\u5DF2\u7ED3\u675F \xB7 \u9A8C\u8BC1\u547D\u4EE4\u4E0D\u5728\u767D\u540D\u5355\uFF08\u914D\u7F6E\u9700\u4FEE\u590D\uFF09",
    inconclusive: "\u5DF2\u7ED3\u675F \xB7 \u8F6E\u6B21\u7ED3\u8BBA\u4E0D\u660E\uFF08\u5BA1\u67E5\u8F93\u51FA\u65E0\u6548\uFF09",
    schema_invalid: "\u5DF2\u7ED3\u675F \xB7 \u5BA1\u67E5\u8F93\u51FA\u8FDE\u7EED schema \u6821\u9A8C\u5931\u8D25",
    no_usable_reviewer_output: "\u5DF2\u7ED3\u675F \xB7 \u65E0\u53EF\u7528\u5BA1\u67E5\u8F93\u51FA"
  };
  const en = {
    converged: "Done \xB7 converged (no new findings)",
    max_rounds_reached: "Done \xB7 reached the round limit",
    aborted_by_validation: "Done \xB7 rolled back after a validation failure",
    aborted_by_config: "Done \xB7 validation command not allow-listed (config needs fixing)",
    inconclusive: "Done \xB7 inconclusive rounds (invalid review output)",
    schema_invalid: "Done \xB7 repeated schema validation failures in review output",
    no_usable_reviewer_output: "Done \xB7 no usable review output"
  };
  const table = lang === "en" ? en : zh;
  if (typeof reason === "string" && Object.hasOwn(table, reason)) return table[reason];
  const text = typeof reason === "string" && reason !== "" ? reason : "";
  if (lang === "en") return text ? `Done \xB7 ${text}` : "Done";
  return text ? `\u5DF2\u7ED3\u675F \xB7 ${text}` : "\u5DF2\u7ED3\u675F";
}
function buildCompletionSummary(report, lang = "zh") {
  const conv = (
    /** @type {Record<string, unknown>} */
    report.convergence ?? {}
  );
  const rounds = getCurrentRound(report);
  const total = getTotalRounds(report);
  const stats = severityStats(report);
  const converged = conv.converged === true;
  const totalFindings = stats.critical + stats.high + stats.medium + stats.low;
  const stopped = typeof conv.stoppedReason === "string" ? conv.stoppedReason : typeof report.stoppedReason === "string" ? report.stoppedReason : "";
  const reason = stopped ? completionReason(stopped, lang, total) : converged ? lang === "en" ? "converged" : "\u5DF2\u6536\u655B" : lang === "en" ? `reached the round limit ${total}` : `\u5DF2\u8FBE\u6700\u5927\u8F6E\u6570 ${total}`;
  if (lang === "en") {
    return `iterate review complete \xB7 ${rounds}/${total} rounds \xB7 ${totalFindings} findings \xB7 ${reason}`;
  }
  return `iterate \u8BC4\u5BA1\u5B8C\u6210 \xB7 ${rounds}/${total} \u8F6E \xB7 ${totalFindings} \u9879\u53D1\u73B0 \xB7 ${reason}`;
}
function completionReason(reason, lang, total) {
  const zh = {
    converged: "\u5DF2\u6536\u655B",
    max_rounds_reached: `\u5DF2\u8FBE\u6700\u5927\u8F6E\u6570 ${total}`,
    aborted_by_validation: "\u9A8C\u8BC1\u5931\u8D25\u540E\u56DE\u6EDA",
    aborted_by_config: "\u9A8C\u8BC1\u547D\u4EE4\u672A\u5728\u767D\u540D\u5355",
    inconclusive: "\u8F6E\u6B21\u7ED3\u8BBA\u4E0D\u660E",
    schema_invalid: "\u5BA1\u67E5\u8F93\u51FA schema \u6821\u9A8C\u5931\u8D25",
    no_usable_reviewer_output: "\u65E0\u53EF\u7528\u5BA1\u67E5\u8F93\u51FA"
  };
  const en = {
    converged: "converged",
    max_rounds_reached: `reached the round limit ${total}`,
    aborted_by_validation: "rolled back after a validation failure",
    aborted_by_config: "validation command not allow-listed",
    inconclusive: "inconclusive rounds",
    schema_invalid: "review output failed schema validation",
    no_usable_reviewer_output: "no usable review output"
  };
  const table = lang === "en" ? en : zh;
  return Object.hasOwn(table, reason) ? table[reason] : reason;
}
var CONFIG_EDIT_FIELDS = [
  {
    key: "goal",
    label: { zh: "\u76EE\u6807", en: "Goal" },
    hint: { zh: "\u4E00\u53E5\u8BDD\u63CF\u8FF0\u672C\u6B21\u8FED\u4EE3\u76EE\u6807\uFF08\u5B57\u7B26\u4E32\uFF09", en: "One-sentence description of this iteration's goal (a string)" }
  },
  {
    key: "dimensions",
    label: { zh: "\u5BA1\u67E5\u7EF4\u5EA6", en: "Review dimensions" },
    hint: { zh: '\u6570\u7EC4\uFF0C\u5982 ["correctness","security"]', en: 'Array, e.g. ["correctness","security"]' }
  },
  {
    key: "max_rounds",
    label: { zh: "\u6700\u5927\u8F6E\u6570", en: "Max rounds" },
    hint: { zh: "\u6B63\u6574\u6570", en: "Positive integer" }
  },
  {
    key: "review.scope",
    label: { zh: "\u5BA1\u67E5\u8303\u56F4", en: "Review scope" },
    hint: { zh: '"full" \u6216 "changed-only"', en: '"full" or "changed-only"' }
  },
  {
    key: "reasoning_effort",
    label: { zh: "\u5BA1\u67E5\u63A8\u7406\u5F3A\u5EA6", en: "Review reasoning effort" },
    hint: { zh: '"low" / "medium" / "high"\uFF0C\u7F3A\u7701\u8DDF\u968F\u6A21\u578B\u9ED8\u8BA4', en: '"low" / "medium" / "high"; omitted = follow the model default' }
  },
  {
    key: "validation.commands",
    label: { zh: "\u9A8C\u8BC1\u547D\u4EE4", en: "Validation commands" },
    hint: {
      zh: '\u6570\u7EC4\uFF0C\u6BCF\u9879\u662F\u4E00\u6761\u767D\u540D\u5355\u547D\u4EE4\u5B57\u7B26\u4E32\uFF0C\u5982 ["npm test","npm run lint"]\uFF1B\u6BCF\u8F6E\u9A8C\u8BC1\u9010\u6761\u6267\u884C\u3002\u7559\u7A7A\u6570\u7EC4 = \u4E0D\u9A8C\u8BC1\uFF08\u672C\u8F6E\u8FED\u4EE3\u4E0D\u53D7\u4EFB\u4F55\u6D4B\u8BD5\u4FDD\u62A4\uFF09',
      en: 'Array of allow-listed command strings, e.g. ["npm test","npm run lint"]; run one by one every round. An empty array = no verification (this iteration runs with no test protection)'
    }
  },
  {
    key: "language",
    label: { zh: "\u754C\u9762\u8BED\u8A00", en: "Interface language" },
    hint: {
      zh: '"zh" \u6216 "en"\uFF08\u9ED8\u8BA4 "en"\uFF09\uFF1A\u63A7\u5236\u5BA1\u6279\u7406\u7531\u3001\u9632\u5FA1\u4E8B\u4EF6\u6807\u7B7E\u7B49\u9762\u5411\u4EBA\u6587\u6848\u7684\u8BED\u8A00',
      en: '"zh" or "en" (default "en"): language of human-facing copy such as approval rationales and defense-event labels'
    }
  },
  {
    key: "personalization.known_intentional",
    label: { zh: "\u5DF2\u77E5\u6709\u610F\u95EE\u9898", en: "Known intentional issues" },
    hint: {
      zh: "\u6570\u7EC4\uFF0C\u6BCF\u9879 {file, line?, dimension, reason}\uFF1B\u547D\u4E2D\u6761\u76EE\u5728\u8BC4\u5BA1\u4E2D\u88AB\u8DF3\u8FC7\u3002\u53EF\u7528\u5206\u8BCA\u9762\u677F\u7684\u300C\u56DE\u8BFB\u5DF2\u5199\u5165\u6761\u76EE\u300D\u6838\u5BF9",
      en: `Array of {file, line?, dimension, reason}; findings hitting an entry are skipped in review. Verify via the triage panel's "read back written entries"`
    }
  },
  {
    key: "atomic.max_lines",
    label: { zh: "\u539F\u5B50\u4FEE\u590D\u4E0A\u9650\u884C\u6570", en: "Atomic fix line cap" },
    hint: { zh: "\u6B63\u6574\u6570", en: "Positive integer" }
  },
  {
    key: "git.push_per_round",
    label: { zh: "\u6BCF\u8F6E\u63A8\u9001", en: "Push per round" },
    hint: { zh: "true / false", en: "true / false" }
  }
];
function buildConfigEditGuide() {
  const lines = [
    "iterate \u914D\u7F6E\u7F16\u8F91\u6307\u5F15",
    "---------------------",
    "\u914D\u7F6E\u6587\u4EF6\uFF1A\u9879\u76EE\u6839\u76EE\u5F55 iterate.config.yaml\u3002",
    "",
    "\u26A0 \u672A\u914D\u7F6E validation.commands \u65F6\u8FED\u4EE3\u4E0D\u88AB\u4FDD\u62A4\uFF1A\u8BE5\u8F6E\u4F1A\u76F4\u63A5\u4E2D\u6B62\uFF08fail-closed\uFF09\uFF0C",
    "  \u7A7A\u9A8C\u8BC1\u7ED3\u679C/\u9A8C\u8BC1\u672A\u6267\u884C\u7EDD\u4E0D\u5F53\u4F5C\u201C\u9A8C\u8BC1\u901A\u8FC7\u201D\uFF0C\u8FD0\u884C\u4EE5 converged_unverified /",
    "  aborted_by_config \u6536\u5C3E\u800C\u4E0D\u662F plain converged\u3002\u7B2C\u4E00\u6B21\u542F\u52A8\u8FED\u4EE3\u524D\uFF0C",
    "  \u8BF7\u5148\u7ED9 validation.commands \u914D\u4E0A\u81F3\u5C11\u4E00\u6761\u771F\u5B9E\u547D\u4EE4\uFF08\u5982 npm test\uFF09\u3002",
    "",
    "\u53EF\u7F16\u8F91\u5B57\u6BB5\uFF1A",
    ...CONFIG_EDIT_FIELDS.map((f) => `- ${f.key}\uFF08${f.label.zh}\uFF09\uFF1A${f.hint.zh}`),
    "",
    "\u8BA9\u6A21\u578B\u5E2E\u4F60\u6539\uFF1A",
    '1. \u8C03\u7528 iterate_config({ operation: "read" }) \u67E5\u770B\u5F53\u524D\u914D\u7F6E\uFF1B',
    "2. \u8BF4\u660E\u60F3\u6539\u7684\u5B57\u6BB5\uFF0C\u4F8B\u5982\u300C\u628A max_rounds \u6539\u6210 5\uFF0Cvalidation.commands \u52A0\u4E0A npm test\u300D\uFF1B",
    '3. \u6A21\u578B\u4F1A\u8C03\u7528 iterate_config({ operation: "write", updates: {...} }) \u5199\u5165\uFF0C\u5199\u5165\u524D\u81EA\u52A8\u5907\u4EFD\uFF0C\u5931\u8D25\u81EA\u52A8\u56DE\u6EDA\u3002',
    "",
    "\u4E5F\u53EF\u4EE5\u7528\u8BBE\u7F6E\u9875\u7684\u201C\u9009\u5B57\u6BB5 \u2192 \u751F\u6210\u5199\u5165\u6307\u4EE4\u201D\u76F4\u63A5\u590D\u5236\u7B2C 3 \u6B65\u7684\u6307\u4EE4\u7C98\u8D34\u7ED9\u6A21\u578B\u3002"
  ];
  return lines.join("\n");
}
function buildConfigEditInstruction(desiredChanges) {
  const payload = JSON.stringify({ operation: "write", updates: desiredChanges }, null, 2);
  return `\u8BF7\u8C03\u7528 \`iterate_config\` \u5199\u5165\u4EE5\u4E0B\u914D\u7F6E\u66F4\u65B0\uFF1A

\`\`\`json
${payload}
\`\`\``;
}
var CONFIG_VALUE_PLACEHOLDER = "<\u7531\u6A21\u578B\u586B\u5199\uFF1A\u8BE5\u5B57\u6BB5\u7684\u65B0\u503C>";
function configFieldByKey(key) {
  if (typeof key !== "string" || !key) return null;
  return CONFIG_EDIT_FIELDS.find((f) => f.key === key) ?? null;
}
function buildConfigFieldInstruction(key, value) {
  const field = configFieldByKey(key);
  const label = field ? field.label.zh : key;
  const hint = field ? field.hint.zh : "\u89C1 iterate.config.yaml";
  const updates = { [key]: value === void 0 ? CONFIG_VALUE_PLACEHOLDER : value };
  const payload = buildConfigEditInstruction(updates);
  return [
    `\u914D\u7F6E\u5B57\u6BB5 \xB7 ${label}\uFF08${key}\uFF09`,
    `\u5B57\u6BB5\u8BF4\u660E\uFF1A${hint}`,
    "",
    payload,
    "",
    '\u5199\u5165\u524D\u8BF7\u5148 `operation: "read"` \u5C55\u793A\u5F53\u524D\u503C\uFF1B\u5199\u5165\u7531\u5DE5\u5177\u81EA\u52A8\u5907\u4EFD\uFF0C\u5931\u8D25\u81EA\u52A8\u56DE\u6EDA\u3002'
  ].join("\n");
}
function buildConfigReadInstruction() {
  return `\u8BF7\u8C03\u7528 \`iterate_config\` \u56DE\u8BFB\u5F53\u524D\u751F\u6548\u914D\u7F6E\uFF0C\u5E76\u628A\u5B8C\u6574\u7ED3\u679C\uFF08\u542B config \u5B57\u6BB5\uFF09\u539F\u6837\u56DE\u663E\uFF0C\u4F9B\u6211\u6838\u5BF9\u754C\u9762\u4E0A\u5C55\u793A\u7684\u5F53\u524D\u503C\uFF1A

\`\`\`json
${JSON.stringify({ operation: "read" }, null, 2)}
\`\`\``;
}
var CONFIG_TOP_LEVEL_KEYS = [...new Set(CONFIG_EDIT_FIELDS.map((f) => f.key.split(".")[0]))];
function isEffectiveConfig(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const rec = (
    /** @type {Record<string, unknown>} */
    v
  );
  let hits = 0;
  for (const key of CONFIG_TOP_LEVEL_KEYS) {
    if (Object.hasOwn(rec, key)) hits += 1;
    if (hits >= 3) return true;
  }
  return false;
}
function findConfigInResult(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const rec = (
    /** @type {Record<string, unknown>} */
    v
  );
  const cfg = safeGet(rec, "config");
  if (isEffectiveConfig(cfg)) return (
    /** @type {Record<string, unknown>} */
    cfg
  );
  return isEffectiveConfig(v) ? rec : null;
}
function scanSessionForConfigRead(session) {
  const node = latestToolResultNode(session, "iterate_config", findConfigInResult);
  if (node !== null) {
    const cfg = findConfigInResult(node);
    if (cfg) return cfg;
  }
  const loose = findFirstInObject(session, isEffectiveConfig);
  return loose ? (
    /** @type {Record<string, unknown>} */
    loose
  ) : null;
}
function configValueByPath(config, key) {
  if (!config || typeof config !== "object" || typeof key !== "string" || !key) {
    return { resolved: false, value: void 0 };
  }
  let node = (
    /** @type {unknown} */
    config
  );
  for (const part of key.split(".")) {
    if (!node || typeof node !== "object" || Array.isArray(node)) return { resolved: false, value: void 0 };
    const rec = (
      /** @type {Record<string, unknown>} */
      node
    );
    if (!Object.hasOwn(rec, part)) return { resolved: false, value: void 0 };
    node = rec[part];
  }
  return { resolved: true, value: node };
}
var VERDICT_SHORTCUTS = {
  y: "keep",
  Y: "keep",
  n: "skip",
  N: "skip",
  a: "ignore",
  A: "ignore"
};
function keyToVerdict(key) {
  const verdict = VERDICT_SHORTCUTS[key];
  return verdict !== void 0 && TRIAGE_VERDICTS.includes(verdict) ? verdict : null;
}
function allVerdictKeys(triageState) {
  const state = triageState && typeof triageState === "object" ? triageState : {};
  return Object.keys(state).map(Number).filter((n) => Number.isInteger(n) && n >= 0).sort((a, b) => a - b);
}
var RUNTIME_ARTIFACTS = [
  {
    key: "decision-log.jsonl",
    label: "\u51B3\u7B56\u65E5\u5FD7",
    hint: "\u8FFD\u52A0\u5F0F JSONL\uFF0C\u8BB0\u5F55\u6BCF\u8F6E plan / review / fix / revert / validation \u51B3\u7B56"
  },
  {
    key: "checkpoint.json",
    label: "\u8FED\u4EE3\u65AD\u70B9",
    hint: "\u957F\u8FED\u4EE3\u7684\u8FDB\u5EA6\u5FEB\u7167\uFF0C\u4E2D\u65AD\u540E\u53EF\u6062\u590D\uFF08iterate_checkpoint\uFF09"
  },
  {
    key: "fixes/registry.json",
    label: "\u4FEE\u590D\u6CE8\u518C\u8868",
    hint: "\u6BCF\u4E2A\u539F\u5B50\u4FEE\u590D\u7684 id / diff / \u5907\u4EFD\u8DEF\u5F84\uFF08iterate_fix / iterate_diff\uFF09"
  },
  {
    key: "fixes/*.bak",
    label: "\u4FEE\u590D\u5907\u4EFD",
    hint: "\u6BCF\u6B21\u4FEE\u590D\u524D\u7684\u539F\u6587\u4EF6\u5907\u4EFD\uFF0C\u56DE\u6EDA\u4F9D\u8D56\uFF08iterate_rollback\uFF09"
  }
];
function buildRuntimeStatusGuide() {
  const lines = [
    "iterate \u8FD0\u884C\u65F6\u72B6\u6001\u6982\u89C8",
    "----------------------",
    "\u6240\u6709\u8FD0\u884C\u65F6\u4EA7\u7269\u4F4D\u4E8E\u9879\u76EE\u6839\u76EE\u5F55 .iterate/ \u4E0B\uFF1A",
    "",
    ...RUNTIME_ARTIFACTS.map((a) => `- ${a.key}\uFF08${a.label}\uFF09\uFF1A${a.hint}`),
    "",
    "\u67E5\u770B\u72B6\u6001\uFF1A\u8BA9\u6A21\u578B\u8C03\u7528 iterate_status\uFF08\u6C47\u603B\uFF09\u6216 iterate_history\uFF08\u660E\u7EC6\uFF09\u3002",
    "\u6E05\u7406\u72B6\u6001\uFF1A\u8BA9\u6A21\u578B\u8C03\u7528 iterate_prune\uFF08\u9ED8\u8BA4 dry-run\uFF0C\u53EA\u62A5\u544A\u4E0D\u5220\u9664\uFF0C\u663E\u5F0F dryRun:false \u624D\u771F\u6B63\u6E05\u7406\uFF09\u3002",
    '\u91CD\u7F6E\u72B6\u6001\uFF1A\u4E2D\u65AD\u540E\u91CD\u65B0\u5F00\u59CB\u524D\uFF0C\u53EF\u5206\u522B\u8BA9\u6A21\u578B\u8C03\u7528 iterate_checkpoint(operation:"clear")\u3001',
    '  iterate_quality_gate(operation:"clear")\u3001iterate_defense_events(operation:"clear")',
    "  \u6E05\u9664\u9648\u65E7\u65AD\u70B9\u3001\u8D28\u91CF\u95E8\u7981\u8BC1\u4E66\u4E0E\u9632\u5FA1\u4E8B\u4EF6\u6D41\u3002"
  ];
  return lines.join("\n");
}
function filterLiveEntries(entries, type) {
  const list = Array.isArray(entries) ? entries : [];
  const t2 = typeof type === "string" ? type.trim() : "";
  if (!t2) return list.slice();
  return list.filter((e) => e && typeof e === "object" && String(e.type ?? "") === t2);
}
function filterTimelineEntries(entries, opts) {
  const list = Array.isArray(entries) ? entries : [];
  const o = opts && typeof opts === "object" ? opts : {};
  const type = typeof o.type === "string" ? o.type : "";
  const round = typeof o.round === "string" ? o.round : "";
  const q = typeof o.search === "string" ? o.search.trim().toLowerCase() : "";
  const filtered = list.filter((t2) => {
    if (!t2 || typeof t2 !== "object") return false;
    if (type && String(t2.type ?? "") !== type) return false;
    if (round && String(t2.round ?? "") !== round) return false;
    if (q) {
      let dataText = "";
      try {
        dataText = JSON.stringify(t2.data ?? {});
      } catch {
        dataText = t2.data === void 0 ? "{}" : String(t2.data);
      }
      const hay = [String(t2.type ?? ""), String(t2.round ?? ""), dataText].join(" ").toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  });
  return filtered.slice().sort((a, b) => String(b.timestamp ?? "").localeCompare(String(a.timestamp ?? "")));
}
function serializeObservatoryExport(manifest, live, extra) {
  const payload = {
    exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
    manifest: manifest && typeof manifest === "object" ? manifest : null,
    live: Array.isArray(live) ? live : [],
    ...pickExportExtras(extra)
  };
  try {
    return JSON.stringify(payload, null, 2);
  } catch {
    return JSON.stringify({ exportedAt: payload.exportedAt, manifest: null, live: [] }, null, 2);
  }
}
var EXPORT_EXTRA_KEYS = ["qualityGate", "experienceBank", "defenseEvents", "report"];
function pickExportExtras(extra) {
  const out = {};
  if (!extra || typeof extra !== "object") return out;
  for (const key of EXPORT_EXTRA_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(extra, key)) continue;
    const value = extra[key];
    if (value === void 0) continue;
    out[key] = value;
  }
  return out;
}
function buildRoundComparison(report, validations, fixes) {
  const rounds = /* @__PURE__ */ new Map();
  const rowsFor = (round) => {
    const n = Number(round);
    const key = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    if (!rounds.has(key)) {
      rounds.set(key, { round: key, findings: 0, fixed: 0, severities: /* @__PURE__ */ Object.create(null), validations: [] });
    }
    return rounds.get(key);
  };
  const list = report && Array.isArray(report.findings) ? report.findings : [];
  for (const f of list) {
    if (!f || typeof f !== "object") continue;
    const row = rowsFor(f.round);
    row.findings += 1;
    const sev = typeof f.severity === "string" && f.severity ? f.severity : "unknown";
    row.severities[sev] = (row.severities[sev] || 0) + 1;
  }
  const fixList = Array.isArray(fixes) ? fixes : [];
  for (const fx of fixList) {
    if (!fx || typeof fx !== "object") continue;
    if (
      /** @type {Record<string, unknown>} */
      fx.success !== true
    ) continue;
    rowsFor(
      /** @type {Record<string, unknown>} */
      fx.round
    ).fixed += 1;
  }
  const vals = Array.isArray(validations) ? validations : [];
  for (const v of vals) {
    if (!v || typeof v !== "object") continue;
    const row = rowsFor(v.round);
    row.validations.push({
      command: typeof v.command === "string" ? v.command : "",
      exitCode: typeof v.exitCode === "number" ? v.exitCode : null,
      allowed: v.allowed === true
    });
  }
  return [...rounds.values()].filter((r) => r.round > 0).sort((a, b) => a.round - b.round).map((r) => ({ ...r, severities: { ...r.severities } }));
}
function dashboardRunState(transcript) {
  const t2 = transcript && typeof transcript === "object" ? transcript : null;
  if (!t2) return { state: "empty", round: 0, phase: "", stoppedReason: "" };
  const rawRound = Number(t2.round);
  const round = Number.isFinite(rawRound) && rawRound > 0 ? Math.floor(rawRound) : 1;
  const stoppedReason = typeof t2.stoppedReason === "string" ? t2.stoppedReason.trim() : "";
  return {
    state: t2.active === true ? "running" : "done",
    round,
    phase: latestPhase(t2.phases),
    stoppedReason
  };
}
function latestPhase(phases) {
  const list = Array.isArray(phases) ? phases : [];
  let latest = "";
  for (const p of list) {
    if (typeof p === "string" && p.trim()) latest = p.trim();
  }
  return latest;
}
function composerHintState(session) {
  if (!session || typeof session !== "object") return null;
  const rawTranscript = scanSessionForTranscript(session);
  if (rawTranscript) {
    const transcript = normalizeTranscript(rawTranscript);
    const runState = dashboardRunState(transcript);
    if (runState.state === "running") {
      return { kind: "running", round: runState.round, phase: runState.phase };
    }
    if (runState.state === "done") {
      return { kind: "done", round: runState.round, reason: runState.stoppedReason };
    }
  }
  const rawReport = scanSessionForReport(session);
  if (rawReport) {
    const report = normalizeReport(rawReport);
    const round = getCurrentRound(report);
    const total = getTotalRounds(report);
    const stats = severityStats(report);
    const findings = stats.critical + stats.high + stats.medium + stats.low;
    const converged = report.convergence?.converged === true;
    return converged ? { kind: "converged", round, total, findings } : { kind: "active", round, findings };
  }
  return null;
}
var CALL_ID_KEYS = ["callId", "call_id", "toolCallId", "tool_call_id", "id"];
function hasCallId(o, callId) {
  for (const key of CALL_ID_KEYS) {
    if (safeGet(o, key) === callId) return true;
  }
  return false;
}
function toolNameOfCall(o) {
  const name2 = safeGet(o, "tool") ?? safeGet(o, "name") ?? safeGet(o, "toolName");
  return typeof name2 === "string" ? name2 : "";
}
function payloadOfCall(o) {
  for (const key of ["result", "response", "output", "message", "content"]) {
    const v = safeGet(o, key);
    if (v !== void 0 && v !== null) return v;
  }
  const err = safeGet(o, "error");
  if (typeof err === "string" && err.trim()) return { error: err };
  return null;
}
function unwrapToolResult(raw, depth = 0) {
  if (depth > 3) return null;
  const v = coerceJsonNode(raw);
  if (Array.isArray(v)) {
    const texts = [];
    for (const block of v) {
      if (block && typeof block === "object") {
        const text = safeGet(
          /** @type {Record<string, unknown>} */
          block,
          "text"
        );
        if (typeof text === "string") texts.push(text);
      }
    }
    return texts.length > 0 ? unwrapToolResult(texts.join("\n"), depth + 1) : null;
  }
  if (v && typeof v === "object") {
    const content = safeGet(
      /** @type {Record<string, unknown>} */
      v,
      "content"
    );
    if (Array.isArray(content)) {
      const looksLikeResult = ["ok", "report", "snapshot", "operation", "ready", "allowed", "exitCode", "error", "count", "entries"].some((k) => safeGet(
        /** @type {Record<string, unknown>} */
        v,
        k
      ) !== void 0);
      if (!looksLikeResult) return unwrapToolResult(content, depth + 1);
    }
    return v;
  }
  return null;
}
function findToolCallResultById(session, callId) {
  if (!session || typeof session !== "object") return null;
  if (typeof callId !== "string" || !callId) return null;
  const s = (
    /** @type {Record<string, unknown>} */
    session
  );
  const toolCalls = safeGet(s, "toolCalls");
  if (Array.isArray(toolCalls)) {
    const calls = (
      /** @type {Array<Record<string, unknown>>} */
      toolCalls
    );
    for (let i = calls.length - 1; i >= 0; i--) {
      const call = calls[i];
      if (!call || typeof call !== "object") continue;
      if (!hasCallId(call, callId)) continue;
      const result = payloadOfCall(call);
      if (result !== null) return { tool: toolNameOfCall(call), result };
    }
  }
  const messages = safeGet(s, "messages");
  if (Array.isArray(messages)) {
    const msgs = (
      /** @type {Array<Record<string, unknown>>} */
      messages
    );
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i];
      if (!msg || typeof msg !== "object") continue;
      if (!hasCallId(msg, callId)) continue;
      const result = payloadOfCall(msg);
      if (result !== null) return { tool: toolNameOfCall(msg), result };
    }
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i];
      if (!msg || typeof msg !== "object") continue;
      const calls = safeGet(msg, "tool_calls");
      if (!Array.isArray(calls)) continue;
      const callList = (
        /** @type {Array<Record<string, unknown>>} */
        calls
      );
      for (let j = callList.length - 1; j >= 0; j--) {
        const call = callList[j];
        if (!call || typeof call !== "object") continue;
        if (!hasCallId(call, callId)) continue;
        const result = payloadOfCall(call);
        if (result !== null) return { tool: toolNameOfCall(call), result };
      }
    }
  }
  const found = findFirstInObject(
    s,
    (o) => hasCallId(o, callId) && payloadOfCall(o) !== null,
    void 0,
    20
  );
  if (found) return { tool: toolNameOfCall(found), result: payloadOfCall(found) };
  return null;
}
function annotationToolKey(toolName) {
  if (typeof toolName !== "string" || !toolName) return "";
  if (toolName.endsWith("iterate_quality_gate")) return "gate";
  if (toolName.endsWith("iterate_review")) return "review";
  if (toolName.endsWith("iterate_validate")) return "validate";
  if (toolName.endsWith("iterate_preflight")) return "preflight";
  if (toolName.endsWith("iterate_fix")) return "fix";
  if (toolName.endsWith("iterate_rollback")) return "rollback";
  if (toolName.endsWith("iterate_triage")) return "triage";
  return "";
}
function resultString(v) {
  return typeof v === "string" ? v : "";
}
function resultNumber(v, fallback = 0) {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}
function deriveToolCallAnnotation(toolName, rawResult) {
  const tool = annotationToolKey(toolName);
  if (!tool) return null;
  const payload = unwrapToolResult(rawResult);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const o = (
    /** @type {Record<string, unknown>} */
    payload
  );
  const err = resultString(safeGet(o, "error")).trim();
  const errorOf = () => ({ kind: "error", tone: "bad", tool, message: err });
  if (tool === "review") {
    if (err) return errorOf();
    let report = null;
    const direct = safeGet(o, "report");
    if (isReviewReport(direct)) report = direct;
    if (!report) {
      const finalReport = safeGet(o, "finalReport");
      if (isReviewReport(finalReport)) report = finalReport;
    }
    if (!report && isReviewReport(o)) report = o;
    if (!report) report = findReportInObject(o);
    if (report) {
      const norm = normalizeReport(report);
      const counts = severityStats(norm);
      const total = counts.critical + counts.high + counts.medium + counts.low;
      const highPlus = counts.critical + counts.high;
      const converged = norm.convergence?.converged === true;
      return {
        kind: "review",
        tone: total === 0 ? "ok" : highPlus > 0 ? "bad" : "warn",
        critical: counts.critical,
        high: counts.high,
        medium: counts.medium,
        low: counts.low,
        total,
        converged,
        round: getCurrentRound(norm),
        totalRounds: getTotalRounds(norm)
      };
    }
    if (safeGet(o, "operation") === "plan") return { kind: "review-plan", tone: "info" };
    return null;
  }
  if (tool === "gate") {
    if (err) return errorOf();
    let snap = null;
    if (isQualityGateSnapshot(o)) snap = o;
    if (!snap) {
      const s1 = safeGet(o, "snapshot");
      if (isQualityGateSnapshot(s1)) snap = s1;
    }
    if (!snap) snap = findFirstInObject(o, (x) => isQualityGateSnapshot(x));
    if (snap) {
      const n = normalizeQualityGateSnapshot(snap);
      const status = n.overallStatus;
      return {
        kind: "gate",
        tone: status === "pass" ? "ok" : status === "fail" ? "bad" : "warn",
        status,
        score: n.overallScore,
        failedChecks: n.failedChecks,
        totalChecks: n.totalChecks,
        verificationPassRate: n.verificationPassRate,
        failReason: resultString(n.failReason)
      };
    }
    if (safeGet(o, "operation") === "clear") return { kind: "gate-clear", tone: "info" };
    return null;
  }
  if (tool === "validate") {
    const allowed = safeGet(o, "allowed");
    const exitCode = safeGet(o, "exitCode");
    if (allowed === false) {
      const reason = resultString(safeGet(o, "rejectReason")) || err;
      return {
        kind: "validate",
        tone: "bad",
        allowed: false,
        ok: false,
        exitCode: resultNumber(exitCode, -1),
        timedOut: false,
        canceled: false,
        command: resultString(safeGet(o, "command")),
        durationMs: resultNumber(safeGet(o, "durationMs")),
        truncated: false,
        reason
      };
    }
    if (allowed === true && typeof exitCode === "number" && Number.isFinite(exitCode)) {
      const timedOut = safeGet(o, "timedOut") === true;
      const canceled = safeGet(o, "canceled") === true;
      const ok = exitCode === 0 && !timedOut && !canceled;
      return {
        kind: "validate",
        tone: ok ? "ok" : "bad",
        allowed: true,
        ok,
        exitCode,
        timedOut,
        canceled,
        command: resultString(safeGet(o, "command")),
        durationMs: resultNumber(safeGet(o, "durationMs")),
        truncated: safeGet(o, "truncated") === true,
        reason: ""
      };
    }
    if (err) return errorOf();
    return null;
  }
  if (tool === "preflight") {
    if (err) return errorOf();
    if (isPreflightReport(o)) {
      const n = normalizePreflightReport(o);
      return {
        kind: "preflight",
        tone: n.ready === true ? "ok" : "bad",
        ready: n.ready === true,
        blocking: n.blocking,
        warnings: n.warnings,
        checks: n.checks.length
      };
    }
    return null;
  }
  if (tool === "fix") {
    const ok = safeGet(o, "ok");
    if (ok === false || err && ok !== true) return errorOf();
    if (ok === true) {
      const warning = resultString(safeGet(o, "warning"));
      return {
        kind: "fix",
        tone: "ok",
        file: resultString(safeGet(o, "file")),
        added: resultNumber(safeGet(o, "linesAdded")),
        removed: resultNumber(safeGet(o, "linesRemoved")),
        diffSummary: resultString(safeGet(o, "diffSummary")),
        warning
      };
    }
    return null;
  }
  if (tool === "rollback") {
    const ok = safeGet(o, "ok");
    if (err || ok === false) return errorOf();
    if (ok === true) {
      let file = "";
      const rec = safeGet(o, "record");
      if (rec && typeof rec === "object") {
        const r = (
          /** @type {Record<string, unknown>} */
          rec
        );
        const finding = safeGet(r, "finding");
        if (finding && typeof finding === "object") {
          file = resultString(safeGet(
            /** @type {Record<string, unknown>} */
            finding,
            "file"
          ));
        }
        if (!file) file = resultString(safeGet(r, "file"));
      }
      return { kind: "rollback", tone: "warn", ok: true, file };
    }
    return null;
  }
  if (tool === "triage") {
    if (err) return errorOf();
    const op = resultString(safeGet(o, "operation"));
    if (op === "apply") return { kind: "triage", tone: "ok", op, count: resultNumber(safeGet(o, "added")) };
    if (op === "remove") return { kind: "triage", tone: "info", op, count: resultNumber(safeGet(o, "removed")) };
    if (op === "clear") {
      const cleared = safeGet(o, "cleared");
      return { kind: "triage", tone: "info", op, count: resultNumber(cleared !== void 0 ? cleared : safeGet(o, "count")) };
    }
    if (op === "list") {
      const entries = safeGet(o, "entries");
      return { kind: "triage", tone: "info", op, count: Array.isArray(entries) ? entries.length : resultNumber(safeGet(o, "count")) };
    }
    return null;
  }
  return null;
}
function toolCallAnnotationFromSession(session, callId, toolName) {
  const hit = findToolCallResultById(session, callId);
  if (!hit) return null;
  const name2 = typeof toolName === "string" && toolName ? toolName : hit.tool;
  return deriveToolCallAnnotation(name2, hit.result);
}
function toolCallAnnotationFromSessions(sessions, callId, toolName) {
  if (!Array.isArray(sessions)) return null;
  for (const session of sessions) {
    const ann = toolCallAnnotationFromSession(session, callId, toolName);
    if (ann) return ann;
  }
  return null;
}

// src/report-render.ts
var SEVERITY_ORDER2 = ["critical", "high", "medium", "low"];
var REPORT_LABELS = {
  en: {
    title: "iterate run report",
    project: "Project",
    goal: "Goal",
    mode: "Mode",
    status: "Status",
    round: "Round",
    updated: "Updated",
    converged: "converged",
    running: "running",
    stopped: "stopped",
    qualityGate: "Quality gate",
    overall: "Overall",
    verification: "Verification",
    dimension: "Dimension",
    qstatus: "Status",
    score: "Score",
    findingsCount: "Findings",
    fixed: "Fixed",
    convergence: "Convergence",
    findings: "Findings",
    severity: "Severity",
    location: "Location",
    summary: "Summary",
    defensiveType: "Type",
    none: "_none_",
    fixes: "Fixes",
    file: "File",
    delta: "\u0394",
    result: "Result",
    applied: "applied",
    failed: "failed",
    validations: "Validations",
    command: "Command",
    exit: "Exit",
    allowed: "Allowed",
    yes: "yes",
    no: "no",
    defenseEvents: "Defense events",
    experienceBank: "Experience bank",
    hits: "hits",
    entries: "entries",
    generatedAt: "Generated at",
    notRecorded: "not recorded",
    failureScenario: "Failure scenario",
    suggestedFix: "Suggested fix",
    empty: "No records",
    fixesApplied: "Fixes applied",
    validationsPassed: "Validations passed",
    severityMix: "Severity mix",
    perRound: "Findings per round"
  },
  zh: {
    title: "iterate \u8FD0\u884C\u62A5\u544A",
    project: "\u9879\u76EE",
    goal: "\u76EE\u6807",
    mode: "\u6A21\u5F0F",
    status: "\u72B6\u6001",
    round: "\u8F6E\u6B21",
    updated: "\u66F4\u65B0\u65F6\u95F4",
    converged: "\u5DF2\u6536\u655B",
    running: "\u8FD0\u884C\u4E2D",
    stopped: "\u5DF2\u7ED3\u675F",
    qualityGate: "\u8D28\u91CF\u95E8\u7981",
    overall: "\u603B\u4F53",
    verification: "\u9A8C\u8BC1",
    dimension: "\u7EF4\u5EA6",
    qstatus: "\u72B6\u6001",
    score: "\u5F97\u5206",
    findingsCount: "\u53D1\u73B0\u6570",
    fixed: "\u5DF2\u4FEE\u590D",
    convergence: "\u6536\u655B\u7387",
    findings: "\u53D1\u73B0",
    severity: "\u4E25\u91CD\u5EA6",
    location: "\u4F4D\u7F6E",
    summary: "\u6458\u8981",
    defensiveType: "\u7C7B\u578B",
    none: "\u65E0",
    fixes: "\u4FEE\u590D",
    file: "\u6587\u4EF6",
    delta: "\u53D8\u66F4",
    result: "\u7ED3\u679C",
    applied: "\u6210\u529F",
    failed: "\u5931\u8D25",
    validations: "\u9A8C\u8BC1",
    command: "\u547D\u4EE4",
    exit: "\u9000\u51FA\u7801",
    allowed: "\u5DF2\u6388\u6743",
    yes: "\u662F",
    no: "\u5426",
    defenseEvents: "\u9632\u5FA1\u4E8B\u4EF6",
    experienceBank: "\u7ECF\u9A8C\u94F6\u884C",
    hits: "\u547D\u4E2D",
    entries: "\u6761\u76EE",
    generatedAt: "\u751F\u6210\u65F6\u95F4",
    notRecorded: "\u672A\u8BB0\u5F55",
    failureScenario: "\u5931\u8D25\u573A\u666F",
    suggestedFix: "\u5EFA\u8BAE\u4FEE\u590D",
    empty: "\u6682\u65E0\u8BB0\u5F55",
    fixesApplied: "\u5DF2\u5E94\u7528\u4FEE\u590D",
    validationsPassed: "\u9A8C\u8BC1\u901A\u8FC7",
    severityMix: "\u4E25\u91CD\u5EA6\u5206\u5E03",
    perRound: "\u6BCF\u8F6E\u53D1\u73B0\u6570"
  }
};
function reportLabels(lang) {
  return lang === "en" ? REPORT_LABELS.en : REPORT_LABELS.zh;
}
function get(source, key) {
  if (!source || typeof source !== "object") return void 0;
  try {
    return source[key];
  } catch {
    return void 0;
  }
}
function asString(value) {
  return typeof value === "string" ? value : "";
}
function asNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
function asInt(value) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}
function asArray(value) {
  return Array.isArray(value) ? value : [];
}
function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function mdCell(value) {
  const s = value === null || value === void 0 ? "" : String(value);
  return s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}
function findingSeverity(f) {
  const s = get(f, "severity");
  return typeof s === "string" && SEVERITY_ORDER2.includes(s) ? s : "low";
}
function sarifUri(file) {
  const s = typeof file === "string" ? file.trim() : "";
  if (!s) return "";
  return s.replace(/\\/g, "/").replace(/^\.\//, "");
}
function sarifLevel(severity) {
  if (severity === "critical" || severity === "high") return "error";
  if (severity === "medium") return "warning";
  return "note";
}
function buildRunReportData(manifest, extra) {
  const src = asObject(manifest) ?? {};
  const ex = asObject(extra);
  const qg = asObject(get(ex, "qualityGate"));
  const bank = asObject(get(ex, "experienceBank"));
  const defense = asObject(get(ex, "defenseEvents"));
  const findings = asArray(get(src, "findings")).map((f) => ({
    dimension: asString(get(f, "dimension")),
    file: asString(get(f, "file")),
    line: asInt(get(f, "line")),
    severity: findingSeverity(f),
    summary: asString(get(f, "summary")),
    failureScenario: asString(get(f, "failure_scenario")),
    suggestedFix: asString(get(f, "suggested_fix")),
    isAtomic: get(f, "is_atomic") === true,
    acknowledged: get(f, "acknowledged") === true
  }));
  findings.sort(
    (a, b) => SEVERITY_ORDER2.indexOf(a.severity) - SEVERITY_ORDER2.indexOf(b.severity)
  );
  const fixes = asArray(get(src, "fixes")).map((f) => ({
    round: asNumber(get(f, "round")),
    file: asString(get(f, "file")),
    summary: asString(get(f, "summary")),
    linesAdded: asNumber(get(f, "linesAdded")),
    linesRemoved: asNumber(get(f, "linesRemoved")),
    success: get(f, "success") !== false
  }));
  const validations = asArray(get(src, "validations")).map((v) => ({
    round: asNumber(get(v, "round")),
    command: asString(get(v, "command")),
    exitCode: typeof get(v, "exitCode") === "number" ? asInt(get(v, "exitCode")) : null,
    allowed: get(v, "allowed") === true,
    rejectReason: asString(get(v, "rejectReason"))
  }));
  const severityCounts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) {
    const key = f.severity;
    if (key in severityCounts) severityCounts[key] += 1;
  }
  const mode = get(src, "mode");
  const taskMode = get(src, "taskMode");
  const stoppedReason = get(src, "stoppedReason");
  return {
    project: asString(get(src, "project")),
    goal: asString(get(src, "goal")),
    mode: mode === "normal" || mode === "dry-run" ? mode : null,
    taskMode: taskMode === "code" || taskMode === "iterate" ? taskMode : null,
    round: asNumber(get(src, "round")),
    maxRounds: asNumber(get(src, "maxRounds")),
    // An ABSENT `active` means "no run / unknown", not "running": a missing or
    // empty transcript used to render a live, pulsing run at round 0. The
    // transcript builder always writes an explicit boolean, so a strict `true`
    // only ever loses the phantom run, never a real one.
    active: get(src, "active") === true,
    stoppedReason: typeof stoppedReason === "string" && stoppedReason ? stoppedReason : null,
    updatedAt: asString(get(src, "updatedAt")),
    convergence: asArray(get(src, "convergence")).filter(
      (n) => typeof n === "number" && Number.isFinite(n) && n >= 0
    ),
    findings,
    severityCounts,
    fixes,
    validations,
    qualityGate: qg,
    experienceBank: bank,
    defenseEvents: defense
  };
}
function reportStatus(data, labels) {
  if (data.active === true) return labels.running;
  if (data.stoppedReason) return `${labels.stopped} \xB7 ${data.stoppedReason}`;
  return labels.stopped;
}
function renderRunReportMarkdown(manifest, extra, opts) {
  const data = buildRunReportData(manifest, extra);
  const o = opts ?? {};
  const labels = reportLabels(o.lang === "en" ? "en" : "zh");
  const when = o.now && o.now ? o.now : (/* @__PURE__ */ new Date()).toISOString();
  const lines = [];
  lines.push(`# ${labels.title}`);
  lines.push("");
  lines.push(`- **${labels.project}**: \`${mdCell(data.project || labels.notRecorded)}\``);
  if (data.goal) lines.push(`- **${labels.goal}**: ${mdCell(data.goal)}`);
  lines.push(
    `- **${labels.mode}**: ${mdCell(data.mode || labels.notRecorded)}${data.taskMode ? ` \xB7 task_mode: ${data.taskMode}` : ""}`
  );
  const roundText = data.maxRounds > 0 ? `${data.round}/${data.maxRounds}` : String(data.round);
  lines.push(`- **${labels.round}**: ${mdCell(roundText)} \xB7 **${labels.status}**: ${mdCell(reportStatus(data, labels))}`);
  lines.push(`- **${labels.updated}**: ${mdCell(data.updatedAt || when)}`);
  lines.push(`- **${labels.generatedAt}**: ${mdCell(when)}`);
  lines.push("");
  const qg = data.qualityGate;
  if (qg) {
    lines.push(`## ${labels.qualityGate}`);
    lines.push("");
    const status = typeof qg.overallStatus === "string" ? qg.overallStatus.toUpperCase() : "PENDING";
    lines.push(`- **${labels.overall}**: ${mdCell(status)} (${labels.score} ${asNumber(qg.overallScore)})`);
    lines.push(
      `- **${labels.verification}**: ${asNumber(qg.passedChecks)}/${asNumber(qg.totalChecks)} (${asNumber(qg.verificationPassRate)}%)`
    );
    if (typeof qg.failReason === "string" && qg.failReason) {
      lines.push(`- ${labels.status}: ${mdCell(qg.failReason)}`);
    }
    lines.push("");
    const dims = asArray(qg.dimensions);
    if (dims.length > 0) {
      lines.push(
        `| ${labels.dimension} | ${labels.qstatus} | ${labels.score} | ${labels.findingsCount} | ${labels.fixed} | ${labels.convergence} |`
      );
      lines.push("| --- | --- | --- | --- | --- | --- |");
      for (const d of dims) {
        lines.push(
          `| ${mdCell(get(d, "dimension"))} | ${mdCell(get(d, "status"))} | ${mdCell(get(d, "score"))} | ${mdCell(get(d, "findingsCount"))} | ${mdCell(get(d, "fixedCount"))} | ${mdCell(get(d, "convergenceRate"))}% |`
        );
      }
      lines.push("");
    }
  }
  lines.push(`## ${labels.findings} (${data.findings.length})`);
  lines.push("");
  if (data.findings.length === 0) {
    lines.push(labels.none);
  } else {
    lines.push(`| ${labels.severity} | ${labels.dimension} | ${labels.location} | ${labels.summary} |`);
    lines.push("| --- | --- | --- | --- |");
    for (const f of data.findings) {
      const loc = f.file ? `${f.file}${f.line > 0 ? `:${f.line}` : ""}` : "";
      lines.push(`| ${mdCell(f.severity)} | ${mdCell(f.dimension)} | ${mdCell(loc)} | ${mdCell(f.summary)} |`);
    }
  }
  lines.push("");
  lines.push(`## ${labels.fixes} (${data.fixes.length})`);
  lines.push("");
  if (data.fixes.length === 0) {
    lines.push(labels.none);
  } else {
    lines.push(`| # | ${labels.file} | ${labels.delta} | ${labels.result} | ${labels.summary} |`);
    lines.push("| --- | --- | --- | --- | --- |");
    for (const f of data.fixes) {
      lines.push(
        `| ${mdCell(f.round)} | ${mdCell(f.file)} | ${mdCell(`+${f.linesAdded}/-${f.linesRemoved}`)} | ${f.success ? labels.applied : labels.failed} | ${mdCell(f.summary)} |`
      );
    }
  }
  lines.push("");
  if (data.validations.length > 0) {
    lines.push(`## ${labels.validations}`);
    lines.push("");
    lines.push(`| # | ${labels.command} | ${labels.exit} | ${labels.allowed} |`);
    lines.push("| --- | --- | --- | --- |");
    for (const v of data.validations) {
      lines.push(
        `| ${mdCell(v.round)} | \`${mdCell(v.command)}\` | ${v.exitCode === null ? "\u2014" : mdCell(v.exitCode)} | ${v.allowed ? labels.yes : labels.no} |`
      );
    }
    lines.push("");
  }
  const deEvents = asArray(get(data.defenseEvents, "events"));
  if (deEvents.length > 0) {
    lines.push(`## ${labels.defenseEvents} (${deEvents.length})`);
    lines.push("");
    lines.push(`| ${labels.severity} | ${labels.defensiveType} | ${labels.round} | ${labels.summary} |`);
    lines.push("| --- | --- | --- | --- |");
    for (const e of deEvents) {
      lines.push(
        `| ${mdCell(get(e, "severity"))} | ${mdCell(get(e, "type"))} | ${mdCell(get(e, "round"))} | ${mdCell(get(e, "description") || get(e, "outcome"))} |`
      );
    }
    lines.push("");
  }
  const entries = asArray(get(data.experienceBank, "entries"));
  if (entries.length > 0) {
    const totalHits = asNumber(get(data.experienceBank, "totalHits"));
    lines.push(`## ${labels.experienceBank} (${entries.length} ${labels.entries}, ${totalHits} ${labels.hits})`);
    lines.push("");
    for (const e of entries) {
      lines.push(
        `- **[${mdCell(get(e, "id"))}]** ${mdCell(get(e, "pattern"))} \u2014 ${mdCell(get(e, "description"))} (${labels.hits}: ${mdCell(get(e, "hitCount"))})`
      );
    }
    lines.push("");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}
function escHtml(value) {
  const s = value === null || value === void 0 ? "" : String(value);
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function severityClass(value) {
  const s = typeof value === "string" ? value : "";
  return SEVERITY_ORDER2.includes(s) ? s : "low";
}
var HTML_REPORT_CSS = `
:root{color-scheme:light dark;--bg:#f6f7f9;--surface:#ffffff;--surface-2:#f0f2f5;--text:#18202c;--muted:#5b6675;--border:#dde2e9;--accent:#2f6fed;--critical:#c62828;--high:#d95a00;--medium:#a67c00;--low:#3d7a4a;--pass:#1f7a3d;--fail:#c62828;--warn:#a67c00;--shadow:0 1px 2px rgba(16,24,40,.06),0 4px 14px rgba(16,24,40,.05)}
@media (prefers-color-scheme:dark){:root{--bg:#10141a;--surface:#181e27;--surface-2:#1f2732;--text:#e7ecf2;--muted:#9aa7b8;--border:#2c3644;--accent:#6ea0ff;--critical:#ff6b6b;--high:#ff9a45;--medium:#e6c14a;--low:#6fce8b;--pass:#5ecf85;--fail:#ff6b6b;--warn:#e6c14a;--shadow:none}}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{background:var(--bg);color:var(--text);font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
main.report{max-width:1060px;margin:0 auto;padding:32px 24px 48px}
header.hero{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:26px 28px;box-shadow:var(--shadow)}
.eyebrow{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600}
h1{font-size:26px;line-height:1.25;margin:8px 0 6px;letter-spacing:-.01em}
h2{font-size:16px;margin:0 0 14px;letter-spacing:-.005em;display:flex;align-items:baseline;gap:8px}
h2 .count{color:var(--muted);font-weight:500;font-size:13px}
.goal{margin:0 0 14px;color:var(--muted);max-width:78ch;white-space:pre-wrap;overflow-wrap:anywhere}
.badges{display:flex;flex-wrap:wrap;gap:8px}
.badge{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--border);background:var(--surface-2);border-radius:999px;padding:3px 11px;font-size:12px;font-weight:600;max-width:100%;overflow-wrap:anywhere}
.badge.running{color:var(--accent);border-color:color-mix(in srgb,var(--accent) 35%,var(--border))}
.badge.pass{color:var(--pass);border-color:color-mix(in srgb,var(--pass) 35%,var(--border))}
.badge.fail{color:var(--fail);border-color:color-mix(in srgb,var(--fail) 35%,var(--border))}
.badge.warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 35%,var(--border))}
section.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:22px 24px;margin-top:18px;box-shadow:var(--shadow)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.metric{background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:12px 14px;min-width:0}
.metric .k{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);font-weight:600}
.metric .v{font-size:21px;font-weight:700;margin-top:3px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.metric .sub{font-size:12px;color:var(--muted);margin-top:2px}
.meta-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px 22px;margin:0;padding:0;list-style:none}
.meta-list li{display:flex;gap:8px;flex-wrap:wrap;min-width:0}
.meta-list .k{color:var(--muted);flex:none}
.meta-list .v{overflow-wrap:anywhere;min-width:0}
.chart{display:flex;flex-direction:column;gap:7px}
.chart-row{display:grid;grid-template-columns:56px 1fr 42px;align-items:center;gap:10px;font-size:12px}
.chart-row .lbl{color:var(--muted);font-variant-numeric:tabular-nums}
.chart-row .track{height:12px;border-radius:6px;background:var(--surface-2);overflow:hidden}
.chart-row .bar{height:100%;border-radius:6px;background:var(--accent);min-width:2px}
.chart-row .val{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
.table-wrap{overflow-x:auto;border:1px solid var(--border);border-radius:10px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;vertical-align:top;padding:9px 11px;border-bottom:1px solid var(--border);overflow-wrap:anywhere}
th{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);background:var(--surface-2);font-weight:600;white-space:nowrap}
tr:last-child td{border-bottom:none}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}
.pill{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;letter-spacing:.02em;text-transform:lowercase;border:1px solid transparent;white-space:nowrap}
.sev-critical{color:var(--critical);background:color-mix(in srgb,var(--critical) 12%,transparent);border-color:color-mix(in srgb,var(--critical) 35%,transparent)}
.sev-high{color:var(--high);background:color-mix(in srgb,var(--high) 12%,transparent);border-color:color-mix(in srgb,var(--high) 35%,transparent)}
.sev-medium{color:var(--medium);background:color-mix(in srgb,var(--medium) 14%,transparent);border-color:color-mix(in srgb,var(--medium) 35%,transparent)}
.sev-low{color:var(--low);background:color-mix(in srgb,var(--low) 12%,transparent);border-color:color-mix(in srgb,var(--low) 35%,transparent)}
.ok{color:var(--pass)}.bad{color:var(--fail)}
.sub{color:var(--muted);font-size:12px;margin-top:3px;white-space:pre-wrap}
.fixline{color:var(--muted);font-size:12px;margin-top:3px}
.fixline b{color:var(--text);font-weight:600}
.empty{color:var(--muted);font-style:italic}
ul.entries{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px}
ul.entries li{border:1px solid var(--border);border-radius:9px;padding:9px 12px;overflow-wrap:anywhere}
ul.entries .id{font-weight:700;margin-right:6px}
ul.entries .hits{color:var(--muted);font-size:12px;margin-left:8px}
footer{margin-top:20px;color:var(--muted);font-size:12px;text-align:center}
@media (max-width:640px){main.report{padding:16px 12px 32px}header.hero,section.card{padding:16px 14px;border-radius:12px}h1{font-size:21px}}
@media print{body{background:#fff}main.report{max-width:none;padding:0}header.hero,section.card{box-shadow:none;break-inside:avoid}section.card{margin-top:12px}}
`.trim();
function renderRunReportHtml(manifest, extra, opts) {
  const data = buildRunReportData(manifest, extra);
  const o = opts ?? {};
  const lang = o.lang === "en" ? "en" : "zh";
  const labels = reportLabels(lang);
  const when = o.now && o.now ? o.now : (/* @__PURE__ */ new Date()).toISOString();
  const htmlLang = lang === "zh" ? "zh-CN" : "en";
  const projectText = data.project || labels.notRecorded;
  const modeText = data.mode || labels.notRecorded;
  const roundText = data.maxRounds > 0 ? `${data.round}/${data.maxRounds}` : String(data.round);
  const statusText = reportStatus(data, labels);
  const totalFindings = data.findings.length;
  const fixesApplied = data.fixes.filter((f) => f.success).length;
  const fixesFailed = data.fixes.length - fixesApplied;
  const validationPassed = data.validations.filter((v) => v.exitCode === 0).length;
  const validationTotal = data.validations.length;
  const qg = data.qualityGate;
  const qgStatusRaw = qg && typeof qg.overallStatus === "string" ? qg.overallStatus.toLowerCase() : "";
  const qgStatusText = qgStatusRaw ? qgStatusRaw.toUpperCase() : "PENDING";
  const qgClass = qgStatusRaw === "pass" ? "pass" : qgStatusRaw === "fail" ? "fail" : "warn";
  const qgScore = qg ? asNumber(qg.overallScore) : null;
  const entries = asArray(get(data.experienceBank, "entries"));
  const totalHits = asNumber(get(data.experienceBank, "totalHits"));
  const defenseEvents = asArray(get(data.defenseEvents, "events"));
  const out = [];
  out.push("<!DOCTYPE html>");
  out.push(`<html lang="${htmlLang}">`);
  out.push("<head>");
  out.push('<meta charset="utf-8">');
  out.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  out.push('<meta name="generator" content="iterate-plugin">');
  out.push(`<title>${escHtml(`${labels.title} \xB7 ${projectText}`)}</title>`);
  out.push(`<style>${HTML_REPORT_CSS}</style>`);
  out.push("</head>");
  out.push("<body>");
  out.push('<main class="report">');
  out.push('<header class="hero">');
  out.push(`<div class="eyebrow">iterate-plugin${o.toolVersion ? ` \xB7 v${escHtml(o.toolVersion)}` : ""} \xB7 ${escHtml(labels.generatedAt)}: ${escHtml(when)}</div>`);
  out.push(`<h1>${escHtml(labels.title)}</h1>`);
  if (data.goal) out.push(`<p class="goal">${escHtml(data.goal)}</p>`);
  out.push('<div class="badges">');
  out.push(`<span class="badge ${data.active ? "running" : ""}">${escHtml(statusText)}</span>`);
  out.push(`<span class="badge">${escHtml(labels.mode)}: ${escHtml(modeText)}${data.taskMode ? ` \xB7 task_mode: ${escHtml(data.taskMode)}` : ""}</span>`);
  out.push(`<span class="badge">${escHtml(labels.round)}: ${escHtml(roundText)}</span>`);
  if (qg) out.push(`<span class="badge ${qgClass}">${escHtml(labels.qualityGate)}: ${escHtml(qgStatusText)}</span>`);
  out.push("</div>");
  out.push("</header>");
  out.push('<section class="card">');
  out.push('<div class="grid">');
  out.push(
    `<div class="metric"><div class="k">${escHtml(labels.findings)}</div><div class="v">${totalFindings}</div><div class="sub">${escHtml(labels.severityMix)}: C ${data.severityCounts.critical} \xB7 H ${data.severityCounts.high} \xB7 M ${data.severityCounts.medium} \xB7 L ${data.severityCounts.low}</div></div>`
  );
  out.push(
    `<div class="metric"><div class="k">${escHtml(labels.fixesApplied)}</div><div class="v">${fixesApplied}/${data.fixes.length}</div><div class="sub">${escHtml(labels.failed)}: ${fixesFailed}</div></div>`
  );
  out.push(
    `<div class="metric"><div class="k">${escHtml(labels.validationsPassed)}</div><div class="v">${validationTotal > 0 ? `${validationPassed}/${validationTotal}` : "\u2014"}</div><div class="sub">${escHtml(labels.verification)}: ${qg ? `${asNumber(qg.passedChecks)}/${asNumber(qg.totalChecks)} (${asNumber(qg.verificationPassRate)}%)` : escHtml(labels.notRecorded)}</div></div>`
  );
  out.push(
    `<div class="metric"><div class="k">${escHtml(labels.qualityGate)}</div><div class="v ${qg ? qgClass === "pass" ? "ok" : qgClass === "fail" ? "bad" : "" : ""}">${qg ? escHtml(qgStatusText) : "\u2014"}</div><div class="sub">${escHtml(labels.score)}: ${qgScore === null ? "\u2014" : qgScore}</div></div>`
  );
  out.push(
    `<div class="metric"><div class="k">${escHtml(labels.experienceBank)}</div><div class="v">${entries.length}</div><div class="sub">${escHtml(labels.entries)} \xB7 ${totalHits} ${escHtml(labels.hits)}</div></div>`
  );
  out.push("</div>");
  out.push("</section>");
  if (data.convergence.length > 0) {
    const maxValue = Math.max(1, ...data.convergence);
    out.push('<section class="card">');
    out.push(`<h2>${escHtml(labels.convergence)} <span class="count">${escHtml(labels.perRound)}</span></h2>`);
    out.push('<div class="chart">');
    data.convergence.forEach((value, index) => {
      const pct = Math.max(0, Math.min(100, Math.round(value / maxValue * 100)));
      out.push(
        `<div class="chart-row"><span class="lbl">#${index + 1}</span><span class="track"><span class="bar" style="width:${pct}%"></span></span><span class="val">${value}</span></div>`
      );
    });
    out.push("</div>");
    out.push("</section>");
  }
  if (qg) {
    out.push('<section class="card">');
    out.push(`<h2>${escHtml(labels.qualityGate)}</h2>`);
    out.push('<ul class="meta-list">');
    out.push(`<li><span class="k">${escHtml(labels.overall)}</span><span class="v">${escHtml(qgStatusText)} \xB7 ${escHtml(labels.score)} ${qgScore ?? 0}</span></li>`);
    out.push(
      `<li><span class="k">${escHtml(labels.verification)}</span><span class="v">${asNumber(qg.passedChecks)}/${asNumber(qg.totalChecks)} (${asNumber(qg.verificationPassRate)}%)</span></li>`
    );
    if (typeof qg.failReason === "string" && qg.failReason) {
      out.push(`<li><span class="k">${escHtml(labels.status)}</span><span class="v">${escHtml(qg.failReason)}</span></li>`);
    }
    out.push("</ul>");
    const dims = asArray(qg.dimensions);
    if (dims.length > 0) {
      out.push('<div class="table-wrap" style="margin-top:14px"><table>');
      out.push(
        `<thead><tr><th>${escHtml(labels.dimension)}</th><th>${escHtml(labels.qstatus)}</th><th class="num">${escHtml(labels.score)}</th><th class="num">${escHtml(labels.findingsCount)}</th><th class="num">${escHtml(labels.fixed)}</th><th class="num">${escHtml(labels.convergence)}</th></tr></thead>`
      );
      out.push("<tbody>");
      for (const d of dims) {
        const dimStatus = asString(get(d, "status")).toLowerCase();
        const dimClass = dimStatus === "pass" ? "ok" : dimStatus === "fail" ? "bad" : "";
        out.push(
          `<tr><td>${escHtml(get(d, "dimension"))}</td><td class="${dimClass}">${escHtml(dimStatus)}</td><td class="num">${escHtml(get(d, "score"))}</td><td class="num">${escHtml(get(d, "findingsCount"))}</td><td class="num">${escHtml(get(d, "fixedCount"))}</td><td class="num">${escHtml(get(d, "convergenceRate"))}%</td></tr>`
        );
      }
      out.push("</tbody></table></div>");
    }
    out.push("</section>");
  }
  out.push('<section class="card">');
  out.push(`<h2>${escHtml(labels.findings)} <span class="count">${totalFindings}</span></h2>`);
  if (totalFindings === 0) {
    out.push(`<p class="empty">${escHtml(labels.empty)}</p>`);
  } else {
    out.push('<div class="table-wrap"><table>');
    out.push(
      `<thead><tr><th>${escHtml(labels.severity)}</th><th>${escHtml(labels.dimension)}</th><th>${escHtml(labels.location)}</th><th>${escHtml(labels.summary)}</th></tr></thead>`
    );
    out.push("<tbody>");
    for (const f of data.findings) {
      const loc = f.file ? `${f.file}${f.line > 0 ? `:${f.line}` : ""}` : "\u2014";
      const detail = (f.failureScenario ? `<div class="sub">${escHtml(labels.failureScenario)}: ${escHtml(f.failureScenario)}</div>` : "") + (f.suggestedFix ? `<div class="fixline"><b>${escHtml(labels.suggestedFix)}:</b> ${escHtml(f.suggestedFix)}</div>` : "");
      out.push(
        `<tr><td><span class="pill sev-${severityClass(f.severity)}">${escHtml(f.severity)}</span></td><td>${escHtml(f.dimension)}</td><td class="mono">${escHtml(loc)}</td><td>${escHtml(f.summary)}${detail}</td></tr>`
      );
    }
    out.push("</tbody></table></div>");
  }
  out.push("</section>");
  out.push('<section class="card">');
  out.push(`<h2>${escHtml(labels.fixes)} <span class="count">${data.fixes.length}</span></h2>`);
  if (data.fixes.length === 0) {
    out.push(`<p class="empty">${escHtml(labels.empty)}</p>`);
  } else {
    out.push('<div class="table-wrap"><table>');
    out.push(
      `<thead><tr><th class="num">#</th><th>${escHtml(labels.file)}</th><th class="num">${escHtml(labels.delta)}</th><th>${escHtml(labels.result)}</th><th>${escHtml(labels.summary)}</th></tr></thead>`
    );
    out.push("<tbody>");
    for (const f of data.fixes) {
      out.push(
        `<tr><td class="num">${f.round}</td><td class="mono">${escHtml(f.file)}</td><td class="num">+${f.linesAdded}/-${f.linesRemoved}</td><td class="${f.success ? "ok" : "bad"}">${escHtml(f.success ? labels.applied : labels.failed)}</td><td>${escHtml(f.summary)}</td></tr>`
      );
    }
    out.push("</tbody></table></div>");
  }
  out.push("</section>");
  if (data.validations.length > 0) {
    out.push('<section class="card">');
    out.push(`<h2>${escHtml(labels.validations)} <span class="count">${data.validations.length}</span></h2>`);
    out.push('<div class="table-wrap"><table>');
    out.push(
      `<thead><tr><th class="num">#</th><th>${escHtml(labels.command)}</th><th class="num">${escHtml(labels.exit)}</th><th>${escHtml(labels.allowed)}</th><th>${escHtml(labels.status)}</th></tr></thead>`
    );
    out.push("<tbody>");
    for (const v of data.validations) {
      const exitClass = v.exitCode === null ? "" : v.exitCode === 0 ? "ok" : "bad";
      const note = v.rejectReason || "";
      out.push(
        `<tr><td class="num">${v.round}</td><td class="mono">${escHtml(v.command)}</td><td class="num ${exitClass}">${v.exitCode === null ? "\u2014" : v.exitCode}</td><td>${escHtml(v.allowed ? labels.yes : labels.no)}</td><td>${escHtml(note || "\u2014")}</td></tr>`
      );
    }
    out.push("</tbody></table></div>");
    out.push("</section>");
  }
  if (defenseEvents.length > 0) {
    out.push('<section class="card">');
    out.push(`<h2>${escHtml(labels.defenseEvents)} <span class="count">${defenseEvents.length}</span></h2>`);
    out.push('<div class="table-wrap"><table>');
    out.push(
      `<thead><tr><th>${escHtml(labels.severity)}</th><th>${escHtml(labels.defensiveType)}</th><th class="num">${escHtml(labels.round)}</th><th>${escHtml(labels.summary)}</th></tr></thead>`
    );
    out.push("<tbody>");
    for (const e of defenseEvents) {
      const evSeverity = asString(get(e, "severity"));
      const desc = asString(get(e, "description")) || asString(get(e, "outcome"));
      out.push(
        `<tr><td><span class="pill sev-${severityClass(evSeverity)}">${escHtml(evSeverity || "low")}</span></td><td>${escHtml(get(e, "type"))}</td><td class="num">${escHtml(get(e, "round"))}</td><td>${escHtml(desc)}</td></tr>`
      );
    }
    out.push("</tbody></table></div>");
    out.push("</section>");
  }
  if (entries.length > 0) {
    out.push('<section class="card">');
    out.push(
      `<h2>${escHtml(labels.experienceBank)} <span class="count">${entries.length} ${escHtml(labels.entries)} \xB7 ${totalHits} ${escHtml(labels.hits)}</span></h2>`
    );
    out.push('<ul class="entries">');
    for (const e of entries) {
      out.push(
        `<li><span class="id">[${escHtml(get(e, "id"))}]</span>${escHtml(get(e, "pattern"))} \u2014 ${escHtml(get(e, "description"))}<span class="hits">${escHtml(labels.hits)}: ${escHtml(get(e, "hitCount"))}</span></li>`
      );
    }
    out.push("</ul>");
    out.push("</section>");
  }
  out.push(`<footer>${escHtml(labels.generatedBy ?? "iterate-plugin")} \xB7 ${escHtml(labels.generatedAt)}: ${escHtml(when)}</footer>`);
  out.push("</main>");
  out.push("</body>");
  out.push("</html>");
  return out.join("\n") + "\n";
}
function renderRunReportSarif(manifest, extra, opts) {
  const data = buildRunReportData(manifest, extra);
  const o = opts ?? {};
  const rules = [];
  const seenRules = /* @__PURE__ */ new Set();
  for (const f of data.findings) {
    const id = f.dimension || "review";
    if (seenRules.has(id)) continue;
    seenRules.add(id);
    rules.push({
      id,
      name: id,
      shortDescription: { text: `${id} review dimension` },
      defaultConfiguration: { level: "warning" }
    });
  }
  const results = data.findings.map((f) => {
    const result = {
      ruleId: f.dimension || "review",
      level: sarifLevel(f.severity),
      message: { text: f.summary || `${f.severity} finding` },
      properties: {
        severity: f.severity,
        atomic: f.isAtomic,
        acknowledged: f.acknowledged
      }
    };
    const uri = sarifUri(f.file);
    if (uri) {
      result.locations = [
        {
          physicalLocation: {
            artifactLocation: { uri },
            ...f.line > 0 ? { region: { startLine: f.line } } : {}
          }
        }
      ];
    }
    if (f.suggestedFix) result.fixes = [{ description: { text: f.suggestedFix } }];
    return result;
  });
  const failedValidations = data.validations.filter((v) => v.exitCode !== null && v.exitCode !== 0).length;
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "iterate-plugin",
            informationUri: o.informationUri && o.informationUri ? o.informationUri : "https://github.com/jingzhao-l/iterate-plugin",
            ...o.toolVersion ? { version: o.toolVersion } : {},
            rules
          }
        },
        invocations: [
          {
            executionSuccessful: failedValidations === 0 && data.qualityGate?.overallStatus !== "fail",
            ...data.updatedAt ? { startTimeUtc: data.updatedAt } : {},
            properties: {
              mode: data.mode,
              taskMode: data.taskMode,
              round: data.round,
              maxRounds: data.maxRounds,
              stoppedReason: data.stoppedReason,
              qualityStatus: data.qualityGate ? data.qualityGate.overallStatus ?? null : null,
              convergence: data.convergence,
              findingsBySeverity: data.severityCounts
            }
          }
        ],
        results
      }
    ]
  };
}
function renderRunReportJson(manifest, extra) {
  const data = buildRunReportData(manifest, extra);
  return {
    $schema: "iterate-run-report/1",
    project: data.project,
    goal: data.goal,
    mode: data.mode,
    taskMode: data.taskMode,
    round: data.round,
    maxRounds: data.maxRounds,
    active: data.active,
    stoppedReason: data.stoppedReason,
    updatedAt: data.updatedAt,
    convergence: data.convergence,
    severityCounts: data.severityCounts,
    findings: data.findings,
    fixes: data.fixes,
    validations: data.validations,
    qualityGate: data.qualityGate,
    experienceBank: data.experienceBank,
    defenseEvents: data.defenseEvents
  };
}
function runReportFilename(format, opts) {
  const ext = format === "sarif" ? "sarif" : format === "json" ? "json" : format === "html" ? "html" : "md";
  const stamp = opts?.now && opts.now ? opts.now.replace(/[:.]/g, "-") : (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
  return `iterate-report-${stamp}.${ext}`;
}

// src/trend-model.ts
var TREND_SCHEMA = "iterate-trend/1";
var TREND_RUN_SCHEMA = "iterate-trend-run/1";
var MAX_TREND_RUNS = 200;
var TREND_SERIES_LIMIT = 12;
function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function get2(value, key) {
  if (!value || typeof value !== "object") return void 0;
  try {
    return value[key];
  } catch {
    return void 0;
  }
}
function str(value) {
  return typeof value === "string" ? value : "";
}
function int(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== "number" || !Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.floor(value)));
}
function num(value, min, max) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, value));
}
function oneOf(value, allowed) {
  return typeof value === "string" && allowed.includes(value) ? value : null;
}
function trendTimeOf(iso) {
  if (typeof iso !== "string" || !iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}
function normalizeTrendRunPoint(raw) {
  if (!isObject(raw)) return null;
  const sessionIdRaw = str(get2(raw, "sessionId")).trim();
  const runId = str(get2(raw, "runId")).trim() || (sessionIdRaw ? `session:${sessionIdRaw}` : "");
  if (!runId) return null;
  const recordedAt = str(get2(raw, "recordedAt"));
  if (!recordedAt) return null;
  const findingsRaw = get2(raw, "findings");
  const total = int(get2(findingsRaw, "total"));
  const critical = int(get2(findingsRaw, "critical"));
  const high = int(get2(findingsRaw, "high"));
  const medium = int(get2(findingsRaw, "medium"));
  const low = int(get2(findingsRaw, "low"));
  const gateRaw = get2(raw, "gate");
  const status = oneOf(get2(gateRaw, "status"), ["pass", "fail", "pending"]);
  const gateScore = num(get2(gateRaw, "score"), 0, 100);
  const passRate = num(get2(gateRaw, "verificationPassRate"), 0, 100);
  const dimensionsRaw = get2(gateRaw, "dimensions");
  const dimensions = [];
  const seenDims = /* @__PURE__ */ new Set();
  if (Array.isArray(dimensionsRaw)) {
    for (const d of dimensionsRaw) {
      if (!isObject(d)) continue;
      const dimension = str(get2(d, "dimension")).trim();
      if (!dimension || seenDims.has(dimension)) continue;
      seenDims.add(dimension);
      dimensions.push({
        dimension: dimension.slice(0, 120),
        score: num(get2(d, "score"), 0, 100) ?? 0,
        status: oneOf(get2(d, "status"), ["pass", "warn", "fail"]) ?? "warn",
        convergenceRate: num(get2(d, "convergenceRate"), 0, 100) ?? 0
      });
      if (dimensions.length >= 50) break;
    }
  }
  const convergenceRaw = get2(raw, "convergence");
  const convergence = [];
  if (Array.isArray(convergenceRaw)) {
    for (const n of convergenceRaw) {
      if (typeof n !== "number" || !Number.isFinite(n) || n < 0) continue;
      convergence.push(Math.floor(n));
      if (convergence.length >= 1e3) break;
    }
  }
  return {
    schema: TREND_RUN_SCHEMA,
    runId: runId.slice(0, 200),
    sessionId: sessionIdRaw || (runId.startsWith("session:") ? runId.slice(8) : null),
    recordedAt,
    project: str(get2(raw, "project")).slice(0, 2e3),
    goal: str(get2(raw, "goal")).slice(0, 2e3),
    mode: oneOf(get2(raw, "mode"), ["dry-run", "normal"]),
    taskMode: oneOf(get2(raw, "taskMode"), ["code", "iterate"]),
    round: int(get2(raw, "round"), 0, 1e3),
    maxRounds: int(get2(raw, "maxRounds"), 0, 1e3),
    active: get2(raw, "active") === true,
    stoppedReason: str(get2(raw, "stoppedReason")).slice(0, 120) || null,
    findings: {
      total: Math.max(total, critical + high + medium + low),
      critical,
      high,
      medium,
      low
    },
    fixedCount: int(get2(raw, "fixedCount"), 0, 1e5),
    gate: {
      status,
      score: gateScore,
      verificationPassRate: passRate,
      dimensions
    },
    convergence
  };
}
function normalizeTrendRuns(raw) {
  const listRaw = Array.isArray(raw) ? raw : get2(raw, "runs");
  if (!Array.isArray(listRaw)) return [];
  const byId2 = /* @__PURE__ */ new Map();
  for (const entry of listRaw) {
    const point = normalizeTrendRunPoint(entry);
    if (!point) continue;
    const existing = byId2.get(point.runId);
    if (!existing || trendTimeOf(point.recordedAt) >= trendTimeOf(existing.recordedAt)) {
      byId2.set(point.runId, point);
    }
  }
  return Array.from(byId2.values()).sort((a, b) => {
    const ta = trendTimeOf(a.recordedAt);
    const tb = trendTimeOf(b.recordedAt);
    if (ta !== tb) return ta - tb;
    return a.runId < b.runId ? -1 : a.runId > b.runId ? 1 : 0;
  });
}
function deltaOf(latest, previous, metric2) {
  if (!latest || !previous) return null;
  let a = null;
  let b = null;
  switch (metric2) {
    case "gateScore":
      a = latest.gate.score;
      b = previous.gate.score;
      break;
    case "verificationPassRate":
      a = latest.gate.verificationPassRate;
      b = previous.gate.verificationPassRate;
      break;
    case "critical":
      a = latest.findings.critical;
      b = previous.findings.critical;
      break;
    case "findings":
      a = latest.findings.total;
      b = previous.findings.total;
      break;
    case "rounds":
      a = latest.round;
      b = previous.round;
      break;
  }
  if (a === null || b === null) return null;
  const delta = Math.round((a - b) * 100) / 100;
  return delta === 0 ? null : { metric: metric2, delta };
}
var HIGHER_IS_WORSE = /* @__PURE__ */ new Set(["critical", "findings", "rounds"]);
var HIGHER_IS_BETTER = /* @__PURE__ */ new Set(["gateScore", "verificationPassRate"]);
function isRegression(delta) {
  if (HIGHER_IS_WORSE.has(delta.metric)) return delta.delta > 0;
  if (HIGHER_IS_BETTER.has(delta.metric)) return delta.delta < 0;
  return false;
}
function computeTrendSummary(rawRuns, opts = {}) {
  const ascending = normalizeTrendRuns(rawRuns);
  const limit = int(opts.limit, 1, 50);
  const newestFirst = ascending.slice(-limit).reverse();
  const latest = ascending.length > 0 ? ascending[ascending.length - 1] : null;
  const previous = ascending.length > 1 ? ascending[ascending.length - 2] : null;
  const metrics = ["gateScore", "verificationPassRate", "critical", "findings", "rounds"];
  const deltas = [];
  for (const metric2 of metrics) {
    const d = deltaOf(latest, previous, metric2);
    if (d) deltas.push(d);
  }
  const regressions = deltas.filter(isRegression);
  const improvements = deltas.filter((d) => !isRegression(d));
  const weakDimensions = [];
  if (latest) {
    for (const dim of latest.gate.dimensions) {
      if (dim.status === "pass") continue;
      let streak = 0;
      let runs = 0;
      for (let i = ascending.length - 1; i >= 0 && runs < 5; i -= 1) {
        const point = ascending[i];
        const match = point.gate.dimensions.find((d) => d.dimension === dim.dimension);
        if (!match) break;
        if (match.status === "pass") break;
        runs += 1;
        if (streak === runs - 1) streak += 1;
      }
      weakDimensions.push({
        dimension: dim.dimension,
        status: dim.status,
        score: dim.score,
        streak,
        runs
      });
    }
    weakDimensions.sort((a, b) => b.streak - a.streak || a.score - b.score || a.dimension.localeCompare(b.dimension));
  }
  const seriesPoints = ascending.slice(-TREND_SERIES_LIMIT);
  const series = {
    runIds: seriesPoints.map((p) => p.runId),
    gateScores: seriesPoints.map((p) => p.gate.score),
    critical: seriesPoints.map((p) => p.findings.critical),
    findings: seriesPoints.map((p) => p.findings.total),
    verificationPassRates: seriesPoints.map((p) => p.gate.verificationPassRate)
  };
  const finished = ascending.filter((p) => p.round > 0 && !p.active);
  const avgRounds = finished.length > 0 ? Math.round(finished.reduce((sum, p) => sum + p.round, 0) / finished.length * 10) / 10 : null;
  let convergenceDirection = null;
  if (latest && previous && latest.round > 0 && previous.round > 0) {
    convergenceDirection = latest.round < previous.round ? "faster" : latest.round > previous.round ? "slower" : "flat";
  }
  return {
    schema: TREND_SCHEMA,
    count: ascending.length,
    runs: newestFirst,
    latest,
    previous,
    deltas,
    regressions,
    improvements,
    weakDimensions,
    series,
    avgRounds,
    convergenceDirection
  };
}
function normalizeTrendSummary(raw) {
  const runsRaw = get2(raw, "runs");
  const summary = computeTrendSummary(Array.isArray(runsRaw) ? runsRaw : raw, { limit: 50 });
  const declared = int(get2(raw, "count"), 0, MAX_TREND_RUNS);
  if (declared > summary.count) summary.count = declared;
  if (declared > 0 && summary.latest === null) {
    const latest = normalizeTrendRunPoint(get2(raw, "latest"));
    if (latest) summary.latest = latest;
  }
  return summary;
}
var LABELS = {
  zh: {
    title: "\u8DE8\u4F1A\u8BDD\u8D28\u91CF\u8D8B\u52BF",
    empty: "\u5C1A\u65E0\u5F52\u6863\u8FD0\u884C\uFF1A\u8FD0\u884C\u7ED3\u675F\u540E `iterate_transcript capture` \u4F1A\u81EA\u52A8\u5F52\u6863\uFF1B\u4E5F\u53EF\u8C03\u7528 `iterate_trend record`\u3002",
    runs: "\u5DF2\u5F52\u6863\u4F1A\u8BDD",
    latest: "\u6700\u65B0\u4F1A\u8BDD",
    vsPrevious: "\u5BF9\u6BD4\u4E0A\u6B21",
    noPrevious: "\u53EA\u6709\u4E00\u4E2A\u5F52\u6863\u4F1A\u8BDD\uFF0C\u6682\u65E0\u5BF9\u6BD4",
    regressions: "\u56DE\u5F52",
    improvements: "\u6539\u5584",
    sticky: "\u987D\u56FA\u7EF4\u5EA6",
    none: "\u65E0",
    avgRounds: "\u5E73\u5747\u8F6E\u6B21",
    speed: "\u6536\u655B\u901F\u5EA6",
    faster: "\u66F4\u5FEB",
    slower: "\u66F4\u6162",
    flat: "\u6301\u5E73",
    time: "\u65F6\u95F4",
    goal: "\u76EE\u6807",
    mode: "\u6A21\u5F0F",
    rounds: "\u8F6E\u6B21",
    findings: "\u53D1\u73B0",
    critical: "critical",
    fixed: "\u4FEE\u590D",
    gate: "\u95E8\u7981",
    passRate: "\u9A8C\u8BC1\u901A\u8FC7\u7387",
    score: "\u5F97\u5206",
    yes: "\u662F",
    no: "\u5426",
    noValue: "\u2014"
  },
  en: {
    title: "Cross-session quality trend",
    empty: "No archived sessions yet: `iterate_transcript capture` archives automatically after a run, or call `iterate_trend record`.",
    runs: "Archived sessions",
    latest: "Latest session",
    vsPrevious: "vs previous",
    noPrevious: "Only one archived session; nothing to compare yet",
    regressions: "Regressions",
    improvements: "Improvements",
    sticky: "Sticky dimensions",
    none: "none",
    avgRounds: "Average rounds",
    speed: "Convergence speed",
    faster: "faster",
    slower: "slower",
    flat: "flat",
    time: "Time",
    goal: "Goal",
    mode: "Mode",
    rounds: "Rounds",
    findings: "Findings",
    critical: "critical",
    fixed: "Fixes",
    gate: "Gate",
    passRate: "Validation pass rate",
    score: "score",
    yes: "yes",
    no: "no",
    noValue: "\u2014"
  }
};
function trendMetricLabel(metric2, lang = "zh") {
  const zh = {
    gateScore: "\u95E8\u7981\u5F97\u5206",
    verificationPassRate: "\u9A8C\u8BC1\u901A\u8FC7\u7387",
    critical: "critical \u6570",
    findings: "\u53D1\u73B0\u6570",
    rounds: "\u8F6E\u6B21"
  };
  const en = {
    gateScore: "Gate score",
    verificationPassRate: "Validation pass rate",
    critical: "critical count",
    findings: "Findings",
    rounds: "Rounds"
  };
  return (lang === "en" ? en : zh)[metric2];
}
function signed(n) {
  if (n === 0) return "0";
  return n > 0 ? `+${n}` : `\u2212${Math.abs(n)}`;
}
function shortTime(iso) {
  const ms = trendTimeOf(iso);
  if (!ms) return iso.slice(0, 16) || "\u2014";
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}
function renderTrendMarkdown(summary, lang = "zh") {
  const L = LABELS[lang];
  const out = [];
  out.push(`## ${L.title}`);
  out.push("");
  if (!summary.latest) {
    out.push(`_${L.empty}_`);
    return out.join("\n");
  }
  const latest = summary.latest;
  const gateText = latest.gate.status ? `${latest.gate.status.toUpperCase()}${latest.gate.score !== null ? ` (${latest.gate.score})` : ""}` : L.noValue;
  out.push(`- ${L.runs}: ${summary.count}`);
  out.push(
    `- ${L.latest}: ${shortTime(latest.recordedAt)} \xB7 ${latest.mode ?? L.noValue} \xB7 ${L.rounds} ${latest.round}/${latest.maxRounds || L.noValue} \xB7 ${L.findings} ${latest.findings.total} (critical ${latest.findings.critical}) \xB7 ${L.gate} ${gateText}`
  );
  if (summary.deltas.length > 0) {
    const parts = summary.deltas.map((d) => `${trendMetricLabel(d.metric, lang)} ${signed(d.delta)}`);
    out.push(`- ${L.vsPrevious}: ${parts.join(" \xB7 ")}`);
  } else {
    out.push(`- ${L.vsPrevious}: ${L.noPrevious}`);
  }
  if (summary.regressions.length > 0) {
    out.push(
      `- **${L.regressions}**: ${summary.regressions.map((d) => `${trendMetricLabel(d.metric, lang)} ${signed(d.delta)}`).join(" \xB7 ")}`
    );
  }
  if (summary.weakDimensions.length > 0) {
    out.push(
      `- **${L.sticky}**: ${summary.weakDimensions.map((d) => `${d.dimension} (${d.status}, ${d.streak}\xD7)`).join(" \xB7 ")}`
    );
  }
  if (summary.avgRounds !== null) out.push(`- ${L.avgRounds}: ${summary.avgRounds}`);
  if (summary.convergenceDirection) out.push(`- ${L.speed}: ${L[summary.convergenceDirection]}`);
  out.push("");
  out.push(
    `| ${L.time} | ${L.mode} | ${L.goal} | ${L.rounds} | ${L.findings} | ${L.critical} | ${L.fixed} | ${L.gate} | ${L.passRate} |`
  );
  out.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  const rows = summary.runs.length > 0 ? summary.runs : [latest];
  for (const run of rows) {
    const mode = run.mode ?? L.noValue;
    const goal = (run.goal || L.noValue).replace(/\|/g, "\\|").slice(0, 80);
    const gate = run.gate.status ? `${run.gate.status.toUpperCase()}${run.gate.score !== null ? ` ${run.gate.score}` : ""}` : L.noValue;
    const passRate = run.gate.verificationPassRate !== null ? `${run.gate.verificationPassRate}%` : L.noValue;
    out.push(
      `| ${shortTime(run.recordedAt)} | ${mode} | ${goal} | ${run.round} | ${run.findings.total} | ${run.findings.critical} | ${run.fixedCount} | ${gate} | ${passRate} |`
    );
  }
  return out.join("\n");
}

// src/client/i18n.ts
var LANG_STORAGE_KEY = "iterate-ui-lang";
var LANG_NAMES = {
  zh: "\u7B80\u4F53\u4E2D\u6587",
  en: "English"
};
var EN = {
  // ── run state / dashboard ────────────────────────────────────────────────
  \u8FD0\u884C\u4E2D: "Running",
  \u5DF2\u7ED3\u675F: "Finished",
  "Round {a0}\uFF1A{a1} \u9879": "Round {a0}: {a1} findings",
  "\u5404\u8F6E\u53D1\u73B0\u6570\u91CF\u8D8B\u52BF\uFF1A{a0}": "Findings per round: {a0}",
  \u5B8C\u6574\u8FED\u4EE3: "Full iteration",
  "\u590D\u5236\u542F\u52A8\u6307\u4EE4\uFF1A\u5B8C\u6574\u300C\u5BA1\u67E5 \u2192 \u4FEE\u590D \u2192 \u9A8C\u8BC1 \u2192 \u590D\u76D8\u300D\u95ED\u73AF\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\u5373\u53EF\uFF09": 'Copy the start instruction: the full "review \u2192 fix \u2192 validate \u2192 debrief" loop (paste it to the model)',
  \u4EC5\u8BC4\u5BA1: "Review only",
  "\u590D\u5236\u542F\u52A8\u6307\u4EE4\uFF1A\u53EA\u5BA1\u67E5\u4E0D\u4FEE\u6539\uFF08dry-run\uFF09\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\u5373\u53EF\uFF09": "Copy the start instruction: review without changing anything (dry-run) \u2014 paste it to the model",
  "\u7B2C {a0} \u8F6E\u8FDB\u884C\u4E2D{a1}\u2014\u2014\u9996\u8F6E\u6C47\u603B\u62A5\u544A\u843D\u5730\u540E\uFF0C\u8FD9\u91CC\u4F1A\u663E\u793A\u6536\u655B\u8FDB\u5EA6\u4E0E\u53D1\u73B0\u7EDF\u8BA1\u3002": "Round {a0} in progress{a1} \u2014 convergence progress and finding stats appear here once the first aggregated report lands.",
  " \xB7 \u9636\u6BB5\u300C{a0}\u300D": ' \xB7 phase "{a0}"',
  "\u4E0A\u6B21\u8FED\u4EE3\u5728\u7B2C {a0} \u8F6E\u540E\u505C\u6B62{a1}\uFF0C\u4F46\u6CA1\u6709\u53EF\u5C55\u793A\u7684\u6C47\u603B\u62A5\u544A\u3002": "The last iteration stopped at round {a0}{a1}, but there is no report to show.",
  "\u8FD0\u884C\u4E00\u6B21\u8BC4\u5BA1\u540E\uFF0C\u8FD9\u91CC\u4F1A\u663E\u793A\u6536\u655B\u8FDB\u5EA6\u4E0E\u53D1\u73B0\u7EDF\u8BA1\u3002": "Run a review and convergence progress and finding stats will show up here.",
  \u672C\u6B21\u8FED\u4EE3\u4ECE\u4E0A\u4E00\u6B21\u4E2D\u65AD\u7684\u65AD\u70B9\u7EE7\u7EED\u6267\u884C: "This run resumed from the previous interrupted checkpoint",
  // ── v3.21 composer hint / session run indicator (dsh 0.2.3-alpha.1) ──────
  "\u8F93\u5165\u6D88\u606F \xB7 iterate \u7B2C {a0} \u8F6E \xB7 {a1} \u2014 F8 \u8D28\u91CF\u9762\u677F \xB7 F9 \u7ECF\u9A8C\u5E93": "Type a message \xB7 iterate round {a0} \xB7 {a1} \u2014 F8 quality panel \xB7 F9 experience bank",
  "\u8F93\u5165\u6D88\u606F \xB7 iterate \u5DF2\u505C\u6B62{a0} \xB7 \u7B2C {b0} \u8F6E \u2014 F8 \u8D28\u91CF\u9762\u677F \xB7 F9 \u7ECF\u9A8C\u5E93": "Type a message \xB7 iterate stopped{a0} \xB7 round {b0} \u2014 F8 quality panel \xB7 F9 experience bank",
  "\u8F93\u5165\u6D88\u606F \xB7 iterate \u5DF2\u6536\u655B \xB7 {a0}/{b0} \u8F6E \xB7 {c0} \u9879\u53D1\u73B0 \u2014 F8 \u8D28\u91CF\u9762\u677F": "Type a message \xB7 iterate converged \xB7 {a0}/{b0} rounds \xB7 {c0} findings \u2014 F8 quality panel",
  "\u8F93\u5165\u6D88\u606F \xB7 iterate \u7B2C {a0} \u8F6E \xB7 {b0} \u9879\u53D1\u73B0 \u2014 F8 \u8D28\u91CF\u9762\u677F \xB7 F9 \u7ECF\u9A8C\u5E93": "Type a message \xB7 iterate round {a0} \xB7 {b0} findings \u2014 F8 quality panel \xB7 F9 experience bank",
  "iterate \u8FD0\u884C\u4E2D \xB7 \u7B2C {a0} \u8F6E": "iterate running \xB7 round {a0}",
  "iterate \u5DF2\u6536\u655B": "iterate converged",
  "iterate \u8FDB\u884C\u4E2D": "iterate in progress",
  "\u5DF2\u4E2D\u65AD\u6062\u590D \xD7{a0}": "Resumed \xD7{a0}",
  "\u4F1A\u8BDD\u4E2D\u68C0\u6D4B\u5230\u7528\u6237\u9644\u5E26\u7684\u56FE\u7247\uFF0C\u8BC4\u5BA1\u5C06\u4F5C\u4E3A\u89C6\u89C9\u8BC1\u636E\u53C2\u8003": "Images attached by the user were detected in this session; the review treats them as visual evidence",
  "\u9644\u4EF6\u56FE\u7247 {a0}": "Attached images {a0}",
  "\u5F53\u524D\u5904\u4E8E\u300C{a0}\u300D\u9636\u6BB5\uFF08\u8FD0\u884C\u4E2D\uFF09": 'Currently in the "{a0}" phase (running)',
  "\u6700\u8FD1\u4E00\u6B21\u6267\u884C\u505C\u7559\u5728\u300C{a0}\u300D\u9636\u6BB5\uFF08\u5DF2\u7ED3\u675F\uFF09": 'The last run stopped in the "{a0}" phase (finished)',
  "\u4EE3\u7801\u6A21\u5F0F\uFF1A\u76F4\u63A5\u4FEE\u6539\u6587\u4EF6": "Code mode: edits files directly",
  "\u8FED\u4EE3\u6A21\u5F0F\uFF1A\u5BA1\u67E5-\u4FEE\u590D\u5FAA\u73AF": "Iterate mode: review \u2192 fix loop",
  "+{a0} \u66F4\u591A": "+{a0} more",
  "\u672C\u8F6E\u5DF2\u5E94\u7528\u7684\u539F\u5B50\u4FEE\u590D\u6570\uFF08\u6B63\u5E38\u6A21\u5F0F\uFF09": "Atomic fixes applied this round (normal mode)",
  "\u5BA1\u67E5\u5DF2\u6536\u655B\uFF1A\u6700\u540E\u4E00\u8F6E\u672A\u53D1\u73B0\u65B0\u95EE\u9898": "Review converged: the final round found nothing new",
  "\u2713 \u5DF2\u6536\u655B": "\u2713 Converged",
  "\u9996\u8F6E {a0} \u2192 \u672B\u8F6E {a1} \u9879\uFF0C\u964D\u5E45 {a2}%{a3}": "Round {a0} \u2192 round {a1} findings, down {a2}%{a3}",
  "\uFF0C\u5DF2\u6536\u655B": ", converged",
  "Iterate \xB7 \u6536\u655B\u7EDF\u8BA1": "Iterate \xB7 Convergence stats",
  \u6536\u8D77\u5386\u53F2: "Collapse history",
  "\u5386\u53F2 / \u8D8B\u52BF": "History / trend",
  \u8F6E\u6B21: "Round",
  \u53D1\u73B0: "Findings",
  \u8BF7\u7EE7\u7EED\u6267\u884C\u4E0B\u4E00\u8F6E\u8FED\u4EE3\u5BA1\u67E5: "Please continue with the next review round",
  "\u8BF7\u56DE\u6EDA\u4E0A\u4E00\u8F6E\u8FED\u4EE3\u7684\u4FEE\u590D\uFF1A\u8C03\u7528 `iterate_history` \u67E5\u770B\u672C\u8F6E fix id\uFF0C\u518D\u7528 `iterate_rollback` \u9010\u4E2A\u64A4\u9500\u8FD9\u4E9B\u4FEE\u590D": "Please roll back the fixes from the last round: call `iterate_history` for this round\u2019s fix ids, then `iterate_rollback` to undo them one by one",
  "y \u4FEE\u590D": "y fix",
  "\u4FDD\u7559\u8BE5 finding\uFF0C\u8FDB\u5165\u4FEE\u590D": "Keep this finding and move it to fixing",
  "n \u8DF3\u8FC7": "n skip",
  "\u8DF3\u8FC7\u8BE5 finding": "Skip this finding",
  "a \u5DF2\u77E5\u6709\u610F": "a known-intentional",
  "\u6807\u8BB0\u4E3A\u5DF2\u77E5\u6709\u610F\u5E76\u5199\u5165 known_intentional": "Mark as known-intentional and write it into known_intentional",
  // ── triage panel ─────────────────────────────────────────────────────────
  "Iterate \xB7 Findings \u5206\u8BCA ({a0}/{a1})": "Iterate \xB7 Findings triage ({a0}/{a1})",
  "y=\u4FEE\u590D \xB7 n=\u8DF3\u8FC7 \xB7 a=\u5DF2\u77E5\u6709\u610F \xB7 \u2191/\u2193 \u9009\u62E9": "y=fix \xB7 n=skip \xB7 a=known-intentional \xB7 \u2191/\u2193 to move",
  \u6309\u4E25\u91CD\u5EA6\u7B5B\u9009: "Filter by severity",
  \u5168\u90E8\u4E25\u91CD\u5EA6: "All severities",
  \u6309\u7EF4\u5EA6\u7B5B\u9009: "Filter by dimension",
  \u5168\u90E8\u7EF4\u5EA6: "All dimensions",
  "\u641C\u7D22\u6587\u4EF6 / \u6458\u8981\u2026": "Search file / summary\u2026",
  \u641C\u7D22\u6587\u4EF6\u6216\u6458\u8981: "Search file or summary",
  "\u6E05\u9664\u7B5B\u9009\uFF08\u663E\u793A {a0}\uFF09": "Clear filters (showing {a0})",
  "\u5171 {a0} \u9879": "{a0} in total",
  "\u6279\u91CF\u4F5C\u7528\u4E8E\uFF1A": "Batch applies to:",
  "\u6279\u91CF\u6309\u94AE\u4EC5\u4F5C\u7528\u4E8E\u5F53\u524D\u7B5B\u9009\u53EF\u89C1\u7684 findings": "Batch buttons only apply to the findings visible under the current filter",
  "\u53EF\u89C1 {a0}": "Visible {a0}",
  "\u6279\u91CF\u6309\u94AE\u4F5C\u7528\u4E8E\u5168\u90E8 findings": "Batch buttons apply to every finding",
  "\u5168\u90E8 {a0}": "All {a0}",
  "\u6279\u91CF\u8BBE\u4E3A y\uFF1A\u4FEE\u590D": "Batch set to y: fix",
  "\u628A\u5F53\u524D\u8303\u56F4\u5185\u5168\u90E8 finding \u8BBE\u4E3A y\uFF08\u4FEE\u590D\uFF09": "Set every in-scope finding to y (fix)",
  "\u6279\u91CF\u8BBE\u4E3A n\uFF1A\u8DF3\u8FC7": "Batch set to n: skip",
  "\u628A\u5F53\u524D\u8303\u56F4\u5185\u5168\u90E8 finding \u8BBE\u4E3A n\uFF08\u8DF3\u8FC7\uFF09": "Set every in-scope finding to n (skip)",
  "\u6279\u91CF\u8BBE\u4E3A a\uFF1A\u5DF2\u77E5\u6709\u610F": "Batch set to a: known-intentional",
  "\u628A\u5F53\u524D\u8303\u56F4\u5185\u5168\u90E8 finding \u8BBE\u4E3A a\uFF08\u5DF2\u77E5\u6709\u610F\uFF09": "Set every in-scope finding to a (known-intentional)",
  "\u5206\u8BCA findings \u5217\u8868": "Findings triage list",
  "\u628A\u6240\u6709\u5224\u5B9A\u6062\u590D\u4E3A\u9ED8\u8BA4 y\uFF08\u4FEE\u590D\uFF09": "Reset every verdict to the default y (fix)",
  \u91CD\u7F6E: "Reset",
  "y {a0} \xB7 n {a1} \xB7 a {a2} \xB7 \u5F85\u5199\u56DE known_intentional\uFF1A{a3} \u6761": "y {a0} \xB7 n {a1} \xB7 a {a2} \xB7 pending known_intentional write-back: {a3}",
  "\u5F53\u524D\u6CA1\u6709\u6807\u8BB0\u4E3A\u300C\u5DF2\u77E5\u6709\u610F\u300D\u7684 finding": "No finding is marked known-intentional yet",
  "\u590D\u5236\u5E94\u7528\u6307\u4EE4\uFF1A\u7C98\u8D34\u540E\u6A21\u578B\u4F1A\u8C03\u7528 iterate_triage apply\uFF08\u6821\u9A8C\u3001\u53BB\u91CD\u3001\u5199\u5165\u524D\u5907\u4EFD\u3001\u5931\u8D25\u81EA\u52A8\u56DE\u6EDA\uFF09": "Copy the apply instruction: once pasted, the model calls iterate_triage apply (validates, dedupes, backs up before writing, rolls back on failure)",
  "\u751F\u6210\u5E94\u7528\u6307\u4EE4{a0}": "Generate apply instruction{a0}",
  "\u53EA\u590D\u5236 known_intentional YAML \u7247\u6BB5\uFF08\u9700\u81EA\u884C\u7C98\u5230 iterate.config.yaml \u7684 personalization.known_intentional \u4E0B\uFF09": "Copy only the known_intentional YAML fragment (you must paste it under personalization.known_intentional in iterate.config.yaml yourself)",
  "\u4EC5\u590D\u5236 YAML \u7247\u6BB5": "Copy YAML fragment only",
  "\u590D\u5236 iterate_triage list \u6307\u4EE4\uFF0C\u6838\u5BF9\u5DF2\u7ECF\u5199\u5165\u7684 known_intentional \u6761\u76EE\uFF08\u5199\u56DE\u95ED\u73AF\u786E\u8BA4\uFF09": "Copy the iterate_triage list instruction to check which known_intentional entries actually landed (write-back \u2192 readback)",
  \u56DE\u8BFB\u5DF2\u5199\u5165\u6761\u76EE: "Read back written entries",
  "\u5DF2\u590D\u5236\u5E94\u7528\u6307\u4EE4\u2014\u2014\u7C98\u8D34\u56DE\u4F1A\u8BDD\uFF0C\u6A21\u578B\u5C06\u8C03\u7528 iterate_triage apply \u5E76\u56DE\u62A5\u5199\u5165\u6761\u6570\u3002": "Apply instruction copied \u2014 paste it back into the chat and the model will call iterate_triage apply and report how many entries were written.",
  "\u5DF2\u590D\u5236\u56DE\u8BFB\u6307\u4EE4\u2014\u2014\u7C98\u8D34\u56DE\u4F1A\u8BDD\u53EF\u5217\u51FA\u5F53\u524D\u5DF2\u5199\u5165\u7684 known_intentional\u3002": "Readback instruction copied \u2014 paste it back to list the known_intentional entries currently written.",
  "\u5F53\u524D\u6CA1\u6709\u6807\u8BB0\u4E3A\u300C\u5DF2\u77E5\u6709\u610F\u300D\u7684 finding \u53EF\u64A4\u9500": "No finding is marked known-intentional to un-mark",
  "\u590D\u5236\u64A4\u9500\u6307\u4EE4\uFF1A\u7C98\u8D34\u540E\u6A21\u578B\u4F1A\u8C03\u7528 iterate_triage remove\uFF0C\u6309 file/dimension/line \u64A4\u9500\u8FD9\u4E9B known_intentional \u6761\u76EE\uFF08\u5199\u5165\u524D\u5907\u4EFD\u3001\u5931\u8D25\u81EA\u52A8\u56DE\u6EDA\uFF09": "Copy the remove instruction: once pasted, the model calls iterate_triage remove, un-marking these known_intentional entries by file/dimension/line (backs up before writing, rolls back on failure)",
  \u64A4\u9500\u5DF2\u6807\u8BB0\u6761\u76EE: "Un-mark flagged entries",
  "\u590D\u5236\u6E05\u7A7A\u6307\u4EE4\uFF1A\u7C98\u8D34\u540E\u6A21\u578B\u4F1A\u8C03\u7528 iterate_triage clear\uFF0C\u6E05\u7A7A\u5168\u90E8 known_intentional \u6761\u76EE\uFF08\u4EC5\u8BE5\u5217\u8868\uFF0C\u914D\u7F6E\u5176\u4F59\u5B57\u6BB5\u4E0D\u52A8\uFF09": "Copy the clear instruction: once pasted, the model calls iterate_triage clear, resetting the whole known_intentional list (that list only; the rest of the config is untouched)",
  \u6E05\u7A7A\u5168\u90E8\u6761\u76EE: "Clear all entries",
  "\u5DF2\u590D\u5236\u64A4\u9500\u6307\u4EE4\u2014\u2014\u7C98\u8D34\u56DE\u4F1A\u8BDD\uFF0C\u6A21\u578B\u5C06\u8C03\u7528 iterate_triage remove \u5E76\u6309 file/dimension/line \u64A4\u9500\u8FD9\u4E9B\u6761\u76EE\u3002": "Remove instruction copied \u2014 paste it back into the chat and the model will call iterate_triage remove and un-mark these entries by file/dimension/line.",
  "\u5DF2\u590D\u5236\u6E05\u7A7A\u6307\u4EE4\u2014\u2014\u7C98\u8D34\u56DE\u4F1A\u8BDD\uFF0C\u6A21\u578B\u5C06\u8C03\u7528 iterate_triage clear \u6E05\u7A7A\u5168\u90E8 known_intentional \u6761\u76EE\u3002": "Clear instruction copied \u2014 paste it back into the chat and the model will call iterate_triage clear and reset the whole known_intentional list.",
  "\u5F53\u524D\u6CA1\u6709\u53EF\u5BFC\u51FA\u7684 finding": "No finding to export yet",
  "\u590D\u5236\u5206\u8BCA\u62A5\u544A Markdown\uFF1A\u5305\u542B\u5168\u90E8 keep / skip / ignore \u5224\u5B9A\u4E0E\u6458\u8981": "Copy the triage report as Markdown, including every keep / skip / ignore verdict and summary",
  \u5BFC\u51FA\u5206\u8BCA\u7ED3\u679C: "Export triage",
  "\u5DF2\u590D\u5236\u5206\u8BCA\u62A5\u544A\u2014\u2014\u5305\u542B\u5168\u90E8 keep / skip / ignore \u5224\u5B9A\u4E0E\u6458\u8981\u3002": "Triage report copied \u2014 includes every keep / skip / ignore verdict and its summary.",
  // ── command actions ──────────────────────────────────────────────────────
  \u6307\u6325\u64CD\u4F5C: "Command actions",
  "\u6279\u51C6\u67B6\u6784\u4FEE\u590D\uFF08\u590D\u5236\u6307\u4EE4\u6587\u672C\uFF1Aiterate_fix force:true\uFF0C\u542B\u5168\u90E8\u5FC5\u586B\u53C2\u6570\uFF09": "Approve the architectural fix (copies the instruction text: iterate_fix with force:true and every required argument)",
  \u6279\u51C6\u67B6\u6784\u4FEE\u590D: "Approve architectural fix",
  \u89E6\u53D1\u65B0\u4E00\u8F6E\u8FED\u4EE3\u5BA1\u67E5: "Trigger the next review round",
  \u89E6\u53D1\u65B0\u4E00\u8F6E: "New round",
  "\u5F53\u524D\u8303\u56F4\u5185\u6CA1\u6709\u5224\u5B9A\u4E3A y\uFF08\u4FEE\u590D\uFF09\u7684 finding\u2014\u2014n \u8DF3\u8FC7 / a \u5DF2\u77E5\u6709\u610F\u4E0D\u4F1A\u88AB\u6307\u6D3E": "No finding in scope is marked y (fix) \u2014 n (skip) and a (known-intentional) findings are not assigned",
  "\u6307\u6D3E\u5168\u90E8 {a0} \u4E2A\u5224\u5B9A\u4E3A y\uFF08\u4FEE\u590D\uFF09\u7684 findings\uFF08\u8DF3\u8FC7 n \u4E0E\u5DF2\u77E5\u6709\u610F a \u4E0D\u6307\u6D3E\uFF0C\u9010\u4E2A iterate_fix\uFF09": "Assign all {a0} findings marked y (fix) \u2014 skip n and known-intentional a are left out, one iterate_fix each",
  "\u6307\u6D3E\u5F53\u524D\u53EF\u89C1 {a0} \u4E2A\u5224\u5B9A\u4E3A y\uFF08\u4FEE\u590D\uFF09\u7684 findings\uFF08\u8DF3\u8FC7 n \u4E0E\u5DF2\u77E5\u6709\u610F a \u4E0D\u6307\u6D3E\uFF0C\u9010\u4E2A iterate_fix\uFF09": "Assign the {a0} visible findings marked y (fix) \u2014 skip n and known-intentional a are left out, one iterate_fix each",
  \u6307\u6D3E\u4FEE\u590D: "Assign fixes",
  \u56DE\u6EDA\u5230\u4E0A\u4E00\u4E2A\u68C0\u67E5\u70B9: "Roll back to the previous checkpoint",
  \u56DE\u6EDA\u68C0\u67E5\u70B9: "Rollback to checkpoint",
  // ── verdict banner / stats card ──────────────────────────────────────────
  \u62A5\u544A\u5DF2\u6279\u51C6: "Report approved",
  \u62A5\u544A\u9700\u4FEE\u8BA2: "Report needs revision",
  \u9879\u53D1\u73B0: " findings",
  \u8F6E: " rounds",
  \u9879\u5BA1\u67E5: " reviews",
  \u62A5\u544A\u901A\u8FC7\u5168\u90E8\u4E00\u81F4\u6027\u68C0\u67E5: "The report passed every consistency check",
  \u5904\u62A5\u544A\u7F3A\u9677: " report defects found",
  \u5DF2\u6536\u655B: "Converged",
  \u672A\u6536\u655B: "Not converged",
  "Round {a0} \u5B8C\u6210 \xB7 \u5DF2\u6536\u655B": "Round {a0} complete \xB7 converged",
  "Round {a0} \u5B8C\u6210": "Round {a0} complete",
  // ── settings ─────────────────────────────────────────────────────────────
  "\u5DF2\u6E05\u9664 {a0} \u6761": "Cleared {a0}",
  \u518D\u6B21\u70B9\u51FB\u4EE5\u786E\u8BA4\u6E05\u9664\u5168\u90E8\u5224\u5B9A: "Click again to confirm clearing every verdict",
  "\u6E05\u9664\u6240\u6709\u5206\u8BCA\u5224\u5B9A\u8BB0\u5F55\uFF08\u9700\u8981\u4E8C\u6B21\u786E\u8BA4\uFF09": "Clear every triage verdict (requires a second click)",
  "\u786E\u8BA4\u6E05\u9664\uFF1F": "Confirm clear?",
  \u6E05\u9664\u5206\u8BCA: "Clear triage",
  \u8FED\u4EE3\u4E3B\u9898: "Iterate theme",
  "\u542F\u7528\u6696\u7425\u73C0\u914D\u8272\u7684 iterate \u4E13\u5C5E\u76AE\u80A4\uFF0C\u8986\u76D6 dsh \u9ED8\u8BA4\u4E3B\u9898\u4EE4\u724C\u3002": "Enables the warm-amber iterate skin, overriding the default dsh theme tokens.",
  \u5DF2\u542F\u7528: "Enabled",
  \u5DF2\u5173\u95ED: "Off",
  "\u5F00\u5173 iterate \u4E3B\u9898": "Toggle the iterate theme",
  \u5206\u8BCA\u6301\u4E45\u5316: "Triage persistence",
  "y / n / a \u5224\u5B9A\u4FDD\u5B58\u5728\u672C\u5730\u6D4F\u89C8\u5668\uFF08localStorage\uFF09\uFF0C\u5237\u65B0\u4F1A\u8BDD\u540E\u4ECD\u4FDD\u7559\u3002": "y / n / a verdicts are stored in your browser (localStorage) and survive a session refresh.",
  \u672C\u5730\u4FDD\u5B58: "Stored locally",
  \u914D\u7F6E\u7BA1\u7406: "Configuration",
  "\u76EE\u6807 / \u7EF4\u5EA6 / \u6700\u5927\u8F6E\u6570 / validation.commands \u5199\u5728\u9879\u76EE\u7684 iterate.config.yaml\uFF0C\u590D\u5236\u6307\u5F15\u53EF\u8BA9\u6A21\u578B\u6309\u9700\u8C03\u6574\u3002": "Goal / dimensions / max rounds / validation.commands live in the project\u2019s iterate.config.yaml; copy the guide to let the model adjust them on demand.",
  \u590D\u5236\u6307\u5F15: "Copy guide",
  \u6536\u8D77: "Collapse",
  \u5C55\u5F00: "Expand",
  \u9009\u62E9\u8981\u4FEE\u6539\u7684\u914D\u7F6E\u5B57\u6BB5: "Pick the config field to edit",
  "\u751F\u6210\u5E76\u590D\u5236\u8BE5\u5B57\u6BB5\u7684 iterate_config \u5199\u5165\u6307\u4EE4\uFF08\u5199\u5165\u524D\u81EA\u52A8\u5907\u4EFD\u3001\u5931\u8D25\u81EA\u52A8\u56DE\u6EDA\uFF09": "Build and copy the iterate_config write instruction for this field (backs up first, rolls back on failure)",
  \u751F\u6210\u5199\u5165\u6307\u4EE4: "Build write instruction",
  "\u526A\u8D34\u677F\u88AB\u62D2\u7EDD\u2014\u2014\u6307\u4EE4\u5DF2\u5C55\u793A\u5728\u4E0B\u65B9\uFF0C\u8BF7\u624B\u52A8\u590D\u5236\u3002": "The clipboard write was refused \u2014 the instruction is shown below, copy it manually.",
  "\u5199\u5165\u6307\u4EE4\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\uFF09": "Write instruction (paste to the model)",
  "\u5C1A\u672A\u56DE\u8BFB\u5F53\u524D\u914D\u7F6E\u2014\u2014\u70B9\u300C\u56DE\u8BFB\u5F53\u524D\u914D\u7F6E\u300D\u590D\u5236\u6307\u4EE4\u53D1\u7ED9\u6A21\u578B\uFF0C\u56DE\u663E\u540E\u5373\u53EF\u5728\u6B64\u770B\u5230\u5F53\u524D\u503C\u3002": "No config read back yet \u2014 press \u201CRead back current config\u201D, send the instruction to the model, and the current value shows up here.",
  "\u5F53\u524D\u503C {a0}\uFF1A{a1}": "Current value for {a0}: {a1}",
  "\u56DE\u8BFB\u7ED3\u679C\u4E2D\u6CA1\u6709 {a0}\uFF08\u8BE5\u5B57\u6BB5\u53EF\u80FD\u5C1A\u672A\u5199\u5165\u914D\u7F6E\u6587\u4EF6\uFF09\u3002": "The read-back does not contain {a0} (it may not have been written to the config file yet).",
  '\u590D\u5236\u56DE\u8BFB\u6307\u4EE4\uFF1A\u8BA9\u6A21\u578B\u8C03\u7528 iterate_config(operation:"read") \u5E76\u56DE\u663E\u7ED3\u679C': 'Copy the read-back instruction: have the model call iterate_config(operation:"read") and echo the result',
  \u56DE\u8BFB\u5F53\u524D\u914D\u7F6E: "Read back current config",
  "\u56DE\u8BFB\u6307\u4EE4\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\uFF09": "Read-back instruction (paste to the model)",
  \u590D\u5236: "Copy",
  "iterate.config.yaml \u53EF\u7F16\u8F91\u5B57\u6BB5": "Editable iterate.config.yaml fields",
  "\u4E2D\u6587\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\u7684\u5951\u7EA6\u6587\u6848\uFF09": "Chinese (contract text to paste to the model)",
  \u72B6\u6001\u6982\u89C8: "Runtime status",
  "\u67E5\u770B\u8FD0\u884C\u65F6\u4EA7\u7269\u5E03\u5C40\u4E0E\u6E05\u7406\u6307\u5F15\u3002iterate_status / iterate_history / iterate_prune \u5DE5\u5177\u7528\u4E8E\u67E5\u770B\u548C\u7BA1\u7406\u3002": "The runtime artifact layout and cleanup guide. Use iterate_status / iterate_history / iterate_prune to inspect and manage them.",
  \u62C9\u53D6\u78C1\u76D8\u5FEB\u7167: "Pull disk snapshot",
  \u8FD0\u884C\u65F6\u5E03\u5C40\u4E0E\u6E05\u7406: "Runtime layout & cleanup",
  "\u4E3A\u6BCF\u6B21\u4EE3\u7801\u8BC4\u5BA1\u751F\u6210 Review \u62A5\u544A\u4E0E\u4EA4\u4E92\u5F0F\u5206\u8BCA\u89C6\u56FE\uFF0C\u4E13\u6CE8 AI \u81EA\u6211\u5BA1\u67E5\u4E0E\u4FEE\u6B63\u3002": "Generates a review report and an interactive triage view for every code review, focused on AI self-review and correction.",
  \u5C31\u7EEA: "Ready",
  "iterate \u8BBE\u7F6E": "iterate settings",
  "\u526A\u8D34\u677F\u5199\u5165\u88AB\u62D2\u7EDD\uFF0C\u590D\u5236\u672A\u751F\u6548\u2014\u2014\u8BF7\u5C55\u5F00\u5BF9\u5E94\u533A\u5757\u624B\u52A8\u9009\u4E2D\u6587\u672C\u590D\u5236\u3002": "The clipboard write was refused, so nothing was copied \u2014 expand the section and copy the text manually.",
  "\u754C\u9762\u8BED\u8A00": "Interface language",
  "\u9762\u677F\u6587\u6848\u7684\u663E\u793A\u8BED\u8A00\uFF1B\u590D\u5236\u7ED9\u6A21\u578B\u7684\u6307\u4EE4\u4FDD\u6301\u4E2D\u6587\uFF0C\u4E0E SKILL.md \u7684\u5DE5\u4F5C\u6D41\u5951\u7EA6\u4E00\u81F4\u3002": "The language of the panel copy. Instructions copied for the model stay Chinese \u2014 they mirror the SKILL.md workflow contract.",
  "\u5207\u6362\u754C\u9762\u8BED\u8A00": "Switch the interface language",
  // ── observatory shell / live feed ────────────────────────────────────────
  "{a0} \u9875 \xB7 \u6309 1-9/0 \u5207 Fn\u3001- \u56DE\u5B9E\u65F6\u6D41": "{a0} tabs \xB7 keys 1-9/0 switch Fn, - returns to the live feed",
  "\u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4\uFF1A\u8BA9\u6A21\u578B\u9010\u4E2A\u8C03\u7528 {a0} \u5E76\u56DE\u663E\u5B8C\u6574\u7ED3\u679C": "Copy the disk-snapshot instruction: have the model call {a0} and echo the full results",
  "iterate \u89C2\u6D4B\u53F0": "iterate observatory",
  "\u6682\u65E0\u8FD0\u884C\u65F6\u89C2\u6D4B\u6570\u636E \xB7 {a0}": "No runtime observations yet \xB7 {a0}",
  "\u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4\uFF1A\u78C1\u76D8\u4E0A\u53EF\u80FD\u5DF2\u6709\u5386\u53F2\u4EA7\u7269\uFF0C\u56DE\u663E\u8FDB\u4F1A\u8BDD\u540E\u89C2\u6D4B\u53F0\u5373\u53EF\u586B\u5145": "Copy the disk-snapshot instruction: older artifacts may already be on disk; once echoed back into the chat the observatory fills up",
  "\u5B9E\u65F6\u6D3B\u52A8\u6D41\u4EC5\u5728\u8FD0\u884C\u671F\u95F4\u8BB0\u5F55\uFF0C\u5F53\u524D\u5DF2\u5B8C\u6210\u3002": "The live activity stream is only recorded while a run is active; this run has finished.",
  \u67E5\u770B\u5BA1\u67E5\u7EBF\u7A0B: "View review threads",
  \u67E5\u770B\u53D1\u73B0: "View findings",
  \u6682\u65E0\u5B9E\u65F6\u6D3B\u52A8: "No live activity yet",
  \u5B9E\u65F6\u6D3B\u52A8: "Live activity",
  \u6309\u6D3B\u52A8\u7C7B\u578B\u7B5B\u9009: "Filter by activity type",
  \u5168\u90E8\u6D3B\u52A8: "All activity",
  \u65E0\u5339\u914D\u7684\u5B9E\u65F6\u6D3B\u52A8: "No matching live activity",
  \u590D\u5236\u672A\u6210\u529F: "Copy failed",
  "\u526A\u8D34\u677F\u5199\u5165\u88AB\u62D2\u7EDD\uFF0C\u8BF7\u624B\u52A8\u9009\u4E2D\u4E0B\u65B9\u6307\u4EE4\u590D\u5236": "The clipboard write was refused \u2014 select the instruction below and copy it manually",
  \u5173\u95ED\u590D\u5236\u5931\u8D25\u63D0\u793A: "Dismiss the copy-failure notice",
  \u5173\u95ED: "Dismiss",
  "\u5C06\u89C2\u6D4B\u53F0\u5168\u90E8\u6570\u636E\u5BFC\u51FA\u4E3A JSON\uFF08\u4F18\u5148\u4E0B\u8F7D\uFF0C\u5931\u8D25\u5219\u590D\u5236\uFF09": "Export every observatory panel as JSON (downloads first, falls back to copying)",
  \u5DF2\u5BFC\u51FA: "Exported",
  "\u5BFC\u51FA JSON": "Export JSON",
  "\u5BFC\u51FA\u62A5\u544A": "Export report",
  "\u5BFC\u51FA\u53EF\u7C98\u8D34\u8FDB PR \u7684 Markdown \u8FD0\u884C\u62A5\u544A\uFF08\u4F18\u5148\u4E0B\u8F7D\uFF0C\u5931\u8D25\u5219\u590D\u5236\uFF09": "Export a PR-pasteable Markdown run report (download first, copy on failure)",
  "\u5BFC\u51FA SARIF": "Export SARIF",
  "\u5BFC\u51FA SARIF 2.1.0\uFF08\u4F9B CI / GitHub Code Scanning \u6D88\u8D39\uFF09": "Export SARIF 2.1.0 for CI / GitHub Code Scanning",
  "\u5BFC\u51FA JSON \u62A5\u544A": "Export JSON report",
  "\u5BFC\u51FA\u5B8C\u6574\u8FD0\u884C\u6A21\u578B\u7684 JSON\uFF08\u4F9B CI \u4EEA\u8868\u76D8 / PR \u673A\u5668\u4EBA\u6D88\u8D39\uFF0C\u65E0\u635F\u683C\u5F0F\uFF09": "Export the complete run model as JSON (lossless, for CI dashboards / PR bots)",
  "\u5BFC\u51FA HTML \u62A5\u544A": "Export HTML report",
  "\u5BFC\u51FA\u81EA\u5305\u542B\u7684\u5355\u6587\u4EF6 HTML \u8FD0\u884C\u62A5\u544A\uFF08\u5185\u8054\u6837\u5F0F\u3001\u65E0\u811A\u672C\uFF0C\u79BB\u7EBF\u6D4F\u89C8\u5668\u53EF\u76F4\u63A5\u6253\u5F00\uFF09": "Export a self-contained single-file HTML run report (inline styles, no scripts, opens offline in any browser)",
  "\u89C2\u6D4B\u53F0\u9875\u7B7E\uFF08\u5FEB\u6377\u952E 1-9 / 0 / -\uFF09": "Observatory tabs (keys 1-9 / 0 / -)",
  "{a0}\uFF08\u6309 {a1} \u5207\u6362\uFF09": "{a0} (press {a1})",
  "{a0}\uFF08\u6309 - \u5207\u6362\uFF09": "{a0} (press -)",
  // ── F1 review threads ────────────────────────────────────────────────────
  \u6682\u65E0\u5BA1\u67E5\u7EBF\u7A0B: "No review threads yet",
  \u5BA1\u67E5\u7EBF\u7A0B: "Review threads",
  \u5C55\u5F00\u5168\u90E8\u7EBF\u7A0B: "Expand all threads",
  \u5168\u90E8\u5C55\u5F00: "Expand all",
  \u6536\u8D77\u5168\u90E8\u7EBF\u7A0B: "Collapse all threads",
  \u5168\u90E8\u6536\u8D77: "Collapse all",
  "{a0} \xB7 {a1} \u8F6E": "{a0} \xB7 {a1} rounds",
  \u81EA\u7531\u5207\u6362: "Mixed",
  \u672C\u8F6E\u65E0\u7EBF\u7A0B: "No threads in this round",
  \u672A\u547D\u540D\u7EF4\u5EA6: "Unnamed dimension",
  \u6536\u8D77\u7EBF\u7A0B: "Collapse thread",
  \u5C55\u5F00\u7EBF\u7A0B: "Expand thread",
  \u53D9\u8FF0: "Narration",
  "{a0} \u6761": "{a0}",
  \u65E0\u7EBF\u7D22\u53D9\u8FF0: "No narration recorded",
  \u8BFB\u53D6\u6587\u4EF6: "Files read",
  \u672C\u7EBF\u7A0B\u65E0\u53D1\u73B0: "This thread found nothing",
  "{a0} \u7EBF\u7A0B": "{a0} threads",
  // ── F2 convergence trend ─────────────────────────────────────────────────
  \u6682\u65E0\u6536\u655B\u6570\u636E: "No convergence data yet",
  \u5DF2\u4FEE\u590D: "Fixed",
  \u4E25\u91CD\u5EA6\u5206\u5E03: "Severity mix",
  \u9A8C\u8BC1: "Validation",
  "{a0}/{a1} \u901A\u8FC7{a2}": "{a0}/{a1} passed{a2}",
  "\uFF08\u542B\u5931\u8D25\uFF09": " (failures included)",
  "\u5404\u8F6E\u53D1\u73B0\u6570\u91CF\uFF1A{a0}{a1}": "Findings per round: {a0}{a1}",
  " \xB7 \u5F53\u524D Round {a0}": " \xB7 current round {a0}",
  "\u8DE8\u8F6E\u5BF9\u6BD4\uFF08\u672C\u4F1A\u8BDD\uFF09": "Cross-round comparison (this session)",
  "\u8DE8\u4F1A\u8BDD\u5BF9\u6BD4\uFF1A\u672C\u8868\u53EA\u8986\u76D6\u5F53\u524D\u4F1A\u8BDD\uFF1B\u8981\u8DE8\u4E24\u6B21\u8FED\u4EE3\u5BF9\u6BD4\uFF0C\u7528\u4E0B\u65B9\u300C\u5B58\u4E3A\u5BF9\u6BD4\u57FA\u51C6\u300D\u4FDD\u5B58\u672C\u6B21\u8FD0\u884C\uFF0C\u518D\u4E0E\u4E0B\u4E00\u6B21\u8FED\u4EE3\u5BF9\u6BD4\u3002": 'Cross-session comparison: this table only covers the current session \u2014 to compare two iterations, save this run with "Save as comparison baseline" below, then compare the next iteration against it.',
  \u8DE8\u4F1A\u8BDD\u5BF9\u6BD4: "Cross-session comparison",
  "\u57FA\u51C6\u5DF2\u4FDD\u5B58\uFF1A{a0}": "Baseline saved: {a0}",
  "\u5148\u4FDD\u5B58\u5F53\u524D\u8FD0\u884C\u4E3A\u57FA\u51C6\uFF0C\u518D\u8DD1\u4E0B\u4E00\u6B21\u8FED\u4EE3\u540E\u4E00\u952E\u5BF9\u6BD4": "Save the current run as the baseline, then one-click compare the next iteration against it",
  "\u628A\u5F53\u524D\u8FD0\u884C\u6458\u8981\u4FDD\u5B58\u4E3A\u5BF9\u6BD4\u57FA\u51C6\uFF08\u542B\u8F6E\u6B21/\u53D1\u73B0/\u4FEE\u590D/\u9A8C\u8BC1/\u95E8\u7981\uFF09": "Save the current run summary as the comparison baseline (rounds / findings / fixes / validation / gate)",
  "\u5F53\u524D\u6CA1\u6709\u53EF\u4FDD\u5B58\u7684\u8FD0\u884C\u6570\u636E": "No run data to save yet",
  \u5DF2\u5B58\u4E3A\u57FA\u51C6: "Saved as baseline",
  \u5B58\u4E3A\u5BF9\u6BD4\u57FA\u51C6: "Save as comparison baseline",
  "\u663E\u793A\u6216\u9690\u85CF\u4E0E\u5DF2\u4FDD\u5B58\u57FA\u51C6\u7684\u5BF9\u6BD4\u8868": "Show or hide the comparison against the saved baseline",
  \u6536\u8D77\u5BF9\u6BD4: "Hide comparison",
  \u4E0E\u57FA\u51C6\u5BF9\u6BD4: "Compare with baseline",
  "\u6E05\u9664\u5DF2\u4FDD\u5B58\u7684\u5BF9\u6BD4\u57FA\u51C6": "Clear the saved comparison baseline",
  \u6E05\u9664\u57FA\u51C6: "Clear baseline",
  "\u5F53\u524D\u4F1A\u8BDD\u6CA1\u6709\u8FD0\u884C\u6570\u636E\u53EF\u5BF9\u6BD4": "This session has no run data to compare yet",
  \u6307\u6807: "Metric",
  \u57FA\u51C6: "Baseline",
  \u5F53\u524D: "Current",
  \u53D8\u5316: "Delta",
  \u590D\u5236\u5BF9\u6BD4\u8868: "Copy comparison table",
  "\u590D\u5236\u8DE8\u4F1A\u8BDD\u5BF9\u6BD4\u8868\u4E3A Markdown\uFF08\u53EF\u7C98\u8D34\u8FDB PR / issue / CI \u6CE8\u91CA\uFF09": "Copy the cross-session comparison as a Markdown table (paste into a PR / issue / CI comment)",
  // ── F3 finding locations ─────────────────────────────────────────────────
  \u6682\u65E0\u53D1\u73B0: "No findings",
  "{a0}\uFF08{a1} \u9879\uFF09": "{a0} ({a1} findings)",
  "\u641C\u7D22\u53D1\u73B0\u2026": "Search findings\u2026",
  \u641C\u7D22\u53D1\u73B0: "Search findings",
  \u6E05\u9664\u5168\u90E8\u7B5B\u9009: "Clear all filters",
  \u6E05\u9664\u7B5B\u9009: "Clear filters",
  \u5DF2\u786E\u8BA4: "Acknowledged",
  "\u590D\u5236\u8BE5 finding \u7684\u5EFA\u8BAE\u4FEE\u590D\u6587\u672C": "Copy this finding\u2019s suggested fix text",
  "\u590D\u5236 suggested_fix": "Copy suggested_fix",
  "\u590D\u5236 iterate_triage \u6307\u4EE4\u6587\u672C\uFF08\u6807\u8BB0\u4E3A known_intentional\uFF09": "Copy the iterate_triage instruction text (mark as known_intentional)",
  "\u590D\u5236 iterate_fix \u6307\u4EE4\u6587\u672C": "Copy the iterate_fix instruction text",
  \u590D\u5236\u4FEE\u590D\u6307\u4EE4: "Copy fix instruction",
  \u65E0\u5339\u914D\u7684\u53D1\u73B0: "No matching findings",
  // ── F4 fixes & rollback ──────────────────────────────────────────────────
  \u6682\u65E0\u4FEE\u590D\u8BB0\u5F55: "No fixes recorded yet",
  \u6210\u529F: "Success",
  \u5931\u8D25: "Failed",
  "\u590D\u5236 iterate_rollback \u6307\u4EE4\u6587\u672C": "Copy the iterate_rollback instruction text",
  \u56DE\u6EDA: "Rollback",
  // ── F5 checkpoint ────────────────────────────────────────────────────────
  \u65AD\u70B9: "Checkpoint",
  "\u590D\u5236 iterate_checkpoint resume \u6307\u4EE4\u6587\u672C\uFF08\u52A0\u8F7D\u65AD\u70B9\u5E76\u8BA1\u6570\u4E00\u6B21\u6062\u590D\uFF09": "Copy the iterate_checkpoint resume instruction (loads the checkpoint and counts one resume)",
  \u590D\u5236\u6062\u590D\u6307\u4EE4: "Copy resume instruction",
  "\u590D\u5236 iterate_checkpoint clear \u6307\u4EE4\u6587\u672C\uFF08\u6E05\u9664\u5F53\u524D\u65AD\u70B9\uFF0C\u4F9B\u91CD\u65B0\u5F00\u59CB\uFF09": "Copy the iterate_checkpoint clear instruction (drops the current checkpoint so you can start over)",
  \u6E05\u9664\u65AD\u70B9: "Clear checkpoint",
  // ── F6 run console ───────────────────────────────────────────────────────
  \u8BE2\u95EE\u7528\u6237: "Ask the user",
  \u62D2\u7EDD: "Deny",
  \u76F4\u63A5\u6267\u884C: "Run directly",
  "\u8BF7\u8C03\u7528 `iterate_transcript` \u5199\u5165 nudge \u6307\u4EE4\uFF1A\n\n```json\n{a0}\n```": "Please call `iterate_transcript` to write this nudge instruction:\n\n```json\n{a0}\n```",
  "\u8BF7\u8C03\u7528 `iterate_transcript` \u6E05\u9664\u5F53\u524D nudge\uFF1A\n\n```json\n{a0}\n```": "Please call `iterate_transcript` to clear the current nudge:\n\n```json\n{a0}\n```",
  \u901A\u8FC7: "Passed",
  \u5BFC\u81F4\u4E2D\u6B62: " aborted the run",
  \u9A8C\u8BC1\u7ED3\u679C: "Validation results",
  \u672C\u8F6E\u5C1A\u65E0\u9A8C\u8BC1\u8BB0\u5F55: "No validation was recorded in this round",
  "{a0} \u6761\u547D\u4EE4": "{a0} commands",
  \u56E0\u9A8C\u8BC1\u5931\u8D25\u4E2D\u6B62: "Stopped because validation failed",
  "\u5C1A\u672A\u62C9\u53D6\u9A8C\u8BC1\u7ED3\u679C\uFF1A\u6570\u636E\u5728\u78C1\u76D8 transcript \u91CC\uFF0C\u70B9\u300C\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u300D\u590D\u5236\u6307\u4EE4\u53D1\u56DE\u4F1A\u8BDD\u5373\u53EF\u56DE\u586B\u3002": 'Validation results have not been pulled yet: they live in the transcript on disk \u2014 click "Pull disk snapshot", paste the instruction back into the chat, and this panel fills.',
  \u8FD0\u884C\u63A7\u5236\u53F0: "Run console",
  "\u6279\u51C6\u7B56\u7565\uFF1A{a0}": "Approval policy: {a0}",
  "\u5F53\u524D nudge": "Current nudge",
  "\u590D\u5236\u6E05\u9664 nudge \u6307\u4EE4\uFF08\u5199 text:null\uFF09\uFF0C\u5728\u8FD0\u884C\u63A7\u5236\u53F0\u63D0\u793A\u6E05\u9664\u5DF2\u6301\u4E45\u5316\u7684 nudge": "Copy the clear-nudge instruction (writes text:null) to ask the model to drop the persisted nudge",
  \u5DF2\u590D\u5236\u6E05\u9664\u6307\u4EE4: "Clear instruction copied",
  \u590D\u5236\u6E05\u9664\u6307\u4EE4: "Copy clear instruction",
  "\u8D77\u8349\u4E00\u6761 nudge \u65B9\u5411\u6307\u4EE4\u2026": "Draft a nudge to steer the run\u2026",
  "nudge \u8349\u7A3F": "Nudge draft",
  "\u590D\u5236 iterate_transcript nudge \u6307\u4EE4\u6587\u672C": "Copy the iterate_transcript nudge instruction text",
  "\u590D\u5236 nudge \u6307\u4EE4": "Copy nudge instruction",
  // ── F7 decision timeline ─────────────────────────────────────────────────
  \u6682\u65E0\u65F6\u95F4\u7EBF\u6761\u76EE: "No timeline entries yet",
  \u65F6\u95F4\u7EBF: "Timeline",
  \u6309\u65F6\u95F4\u7EBF\u7C7B\u578B\u7B5B\u9009: "Filter the timeline by type",
  \u5168\u90E8\u7C7B\u578B: "All types",
  \u6309\u8F6E\u6B21\u7B5B\u9009: "Filter by round",
  \u5168\u90E8\u8F6E\u6B21: "All rounds",
  "\u641C\u7D22\u65F6\u95F4\u7EBF\u2026": "Search timeline\u2026",
  \u641C\u7D22\u65F6\u95F4\u7EBF: "Search timeline",
  \u6E05\u9664: "Clear",
  \u65E0\u5339\u914D\u7684\u65F6\u95F4\u7EBF\u6761\u76EE: "No matching timeline entries",
  // ── F8 quality gate ──────────────────────────────────────────────────────
  \u8D28\u91CF\u95E8\u7981: "Quality gate",
  "\u590D\u5236 iterate_quality_gate \u67E5\u8BE2\u6307\u4EE4\uFF08\u542B JSON \u53C2\u6570\uFF09": "Copy the iterate_quality_gate query instruction (JSON arguments included)",
  \u67E5\u8BE2\u95E8\u7981: "Query gate",
  "\u590D\u5236 iterate_quality_gate clear \u6307\u4EE4\u6587\u672C\uFF08\u91CD\u7F6E\u9648\u65E7\u7684 FAIL \u8BC1\u4E66\uFF09": "Copy the iterate_quality_gate clear instruction (resets a stale FAIL certificate)",
  \u6E05\u9664\u95E8\u7981: "Clear gate",
  \u91CD\u7B97\u95E8\u7981: "Recompute gate",
  "\u590D\u5236 iterate_quality_gate compute \u6307\u4EE4\uFF1A\u4ECE\u5F53\u524D\u4F1A\u8BDD\u63A8\u5BFC\u7EF4\u5EA6/\u53D1\u73B0/\u9A8C\u8BC1\u7ED3\u679C\uFF0C\u4E00\u952E\u91CD\u7B97\u5E76\u6301\u4E45\u5316\u95E8\u7981\u8BC1\u4E66": "Copy the iterate_quality_gate compute instruction: derive dimensions / findings / validation results from this session and recompute + persist the gate certificate",
  "\u5F53\u524D\u4F1A\u8BDD\u6CA1\u6709\u53EF\u91CD\u7B97\u7684\u95E8\u7981\u6570\u636E\uFF08\u9700\u5148\u6709\u5BA1\u67E5/\u9A8C\u8BC1\u7ED3\u679C\uFF09": "No gate data in this session to recompute (need review / validation results first)",
  "\u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4\uFF1A\u8BA9\u6A21\u578B\u56DE\u663E .iterate/ \u4E0B\u7684\u95E8\u7981\u3001\u7ECF\u9A8C\u3001\u9632\u5FA1\u4E8B\u4EF6\u4E0E transcript": "Copy the disk-snapshot instruction: have the model echo the gate, experience, defense events and transcript artifacts under .iterate/",
  \u8D28\u91CF\u95E8\u7981\u89C6\u56FE: "Quality gate view",
  \u8D28\u91CF\u95E8\u7981\u8BC1\u4E66: "Quality gate certificate",
  "\u8D28\u91CF\u95E8\u7981\u663E\u793A\u5404\u7EF4\u5EA6\u6536\u655B\u5EA6\u3001\u9A8C\u8BC1\u901A\u8FC7\u7387\u548C\u6574\u4F53 PASS/FAIL \u72B6\u6001\u3002": "The quality gate shows per-dimension convergence, the validation pass rate and the overall PASS/FAIL state.",
  \u590D\u5236\u67E5\u8BE2\u6307\u4EE4: "Copy query instruction",
  \u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4: "Copy disk-snapshot instruction",
  "\u6574\u4F53\u8BC4\u5206 {a0} \xB7 \u9A8C\u8BC1 {a1}/{a2} \xB7 \u901A\u8FC7\u7387 {a3}%": "Overall score {a0} \xB7 validation {a1}/{a2} \xB7 pass rate {a3}%",
  "{a0} \xB7 \u6536\u655B {a1}% \xB7 \u8BC4\u5206 {a2}": "{a0} \xB7 convergence {a1}% \xB7 score {a2}",
  "\u8BC4\u5206 {a0} \xB7 \u53D1\u73B0 {a1} \xB7 \u5DF2\u4FEE\u590D {a2}": "Score {a0} \xB7 findings {a1} \xB7 fixed {a2}",
  "\u5931\u8D25\u539F\u56E0\uFF1A{a0}": "Failure reason: {a0}",
  // ── F9 experience bank ───────────────────────────────────────────────────
  "\u8BF7\u8C03\u7528 `iterate_experience` \u641C\u7D22\u7ECF\u9A8C\uFF1A\n\n```json\n{a0}\n```": "Please call `iterate_experience` to search the experience bank:\n\n```json\n{a0}\n```",
  "\u8BF7\u8C03\u7528 `iterate_experience` \u91C7\u7EB3\u7ECF\u9A8C\u5E76\u5E94\u7528\u5DF2\u9A8C\u8BC1\u4FEE\u6CD5\uFF1A\n\n```json\n{a0}\n```": "Please call `iterate_experience` to adopt this entry and apply its verified fix:\n\n```json\n{a0}\n```",
  "\u547D\u4E2D {a0} \u6B21": "Hit {a0} times",
  "\u590D\u5236\u91C7\u7EB3\u6307\u4EE4\uFF08\u67E5\u8BE2\u8BE5\u7ECF\u9A8C\u5E76\u5E94\u7528\u5230\u5F53\u524D\u4E0A\u4E0B\u6587\uFF09": "Copy the adopt instruction (queries this entry and applies it to the current context)",
  \u91C7\u7EB3: "Adopt",
  \u7ECF\u9A8C\u94F6\u884C: "Experience bank",
  "\u4F1A\u8BDD\u5185 {a0} \u6761": "{a0} in this session",
  "\u590D\u5236\u5217\u51FA\u7ECF\u9A8C\u6307\u4EE4\uFF08\u542B JSON \u53C2\u6570\uFF09": "Copy the list-experience instruction (JSON arguments included)",
  \u5217\u51FA\u7ECF\u9A8C: "List experiences",
  "\u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4\uFF1A\u628A .iterate/ \u4E0B\u7684\u7ECF\u9A8C\u94F6\u884C\u7B49\u4EA7\u7269\u56DE\u663E\u8FDB\u4F1A\u8BDD": "Copy the disk-snapshot instruction: echo the experience bank and other .iterate/ artifacts back into the chat",
  "\u641C\u7D22\u7ECF\u9A8C\u6A21\u5F0F\u2026": "Search experience patterns\u2026",
  \u641C\u7D22\u7ECF\u9A8C: "Search experiences",
  \u590D\u5236\u641C\u7D22\u6307\u4EE4: "Copy search instruction",
  \u641C\u7D22: "Search",
  "\u6CA1\u6709\u5339\u914D\u300C": "No experience matches \u201C",
  "\u300D\u7684\u7ECF\u9A8C": "\u201D",
  "\u4E5F\u53EF\u70B9\u300C\u5217\u51FA\u7ECF\u9A8C\u300D\u67E5\u8BE2\u78C1\u76D8\u4E0A\u7684\u5168\u90E8\u5386\u53F2\u7ECF\u9A8C\u3002": 'You can also click "List experiences" to query every historical entry on disk.',
  \u5339\u914D\u5F53\u524D\u53D1\u73B0: "Match current findings",
  "\u590D\u5236\u5339\u914D\u6307\u4EE4\uFF1A\u628A\u5F53\u524D\u8BC4\u5BA1\u53D1\u73B0\u4E0E\u7ECF\u9A8C\u5E93\u5386\u53F2\u7ECF\u9A8C\u9010\u6761\u6BD4\u5BF9\u8BC4\u5206": "Copy the match instruction: rank experience-bank entries against the current review findings",
  "\u5F53\u524D transcript \u6CA1\u6709\u53EF\u5339\u914D\u7684\u53D1\u73B0": "The current transcript has no findings to match",
  \u5339\u914D\u7ED3\u679C: "Match results",
  "{a0} \u6761\uFF08\u6BD4\u8F83 {a1} \u6761\u7ECF\u9A8C\u3001{a2} \u4E2A\u53D1\u73B0\uFF09": "{a0} matches (compared {a1} entries against {a2} findings)",
  "\u672A\u5339\u914D\u5230\u76F8\u4F3C\u7684\u5386\u53F2\u7ECF\u9A8C\uFF08\u5DF2\u6BD4\u8F83 {a0} \u6761\u7ECF\u9A8C\u3001{a1} \u4E2A\u53D1\u73B0\uFF09\u3002": "No similar historical experiences matched (compared {a0} entries against {a1} findings).",
  "\u8BC4\u5206 {a0}": "Score {a0}",
  "\u53D1\u73B0 #{a0}": "Finding #{a0}",
  "\u7406\u7531\uFF1A{a0}": "Reasons: {a0}",
  // ── F10 defense events ───────────────────────────────────────────────────
  "\u8BF7\u8C03\u7528 `iterate_defense_events` \u67E5\u8BE2\u9632\u5FA1\u4E8B\u4EF6\uFF1A\n\n```json\n{a0}\n```": "Please call `iterate_defense_events` to query defense events:\n\n```json\n{a0}\n```",
  \u524D\u7F6E\u6821\u9A8C\u5931\u8D25: "Precondition failed",
  \u4E0D\u53D8\u91CF\u8FDD\u53CD: "Invariant violated",
  \u5047\u8BBE\u88AB\u8BC1\u4F2A: "Assumption falsified",
  \u9632\u5FA1\u4E8B\u4EF6: "Defense events",
  "\u4F1A\u8BDD\u5185 {a0} \u6761 / \u7D2F\u8BA1 {a1}": "{a0} in this session / {a1} total",
  "\u590D\u5236\u5217\u51FA\u9632\u5FA1\u4E8B\u4EF6\u6307\u4EE4\uFF08\u542B JSON \u53C2\u6570\uFF09": "Copy the list-defense-events instruction (JSON arguments included)",
  \u5217\u51FA\u4E8B\u4EF6: "List events",
  "\u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4\uFF1A\u628A .iterate/ \u4E0B\u7684\u9632\u5FA1\u4E8B\u4EF6\u6D41\u56DE\u663E\u8FDB\u4F1A\u8BDD": "Copy the disk-snapshot instruction: echo the defense event stream under .iterate/ back into the chat",
  "\u8BF7\u8C03\u7528 `iterate_defense_events` \u67E5\u8BE2\u4E8B\u4EF6\u7EDF\u8BA1\uFF1A\n\n```json\n{a0}\n```": "Please call `iterate_defense_events` for the event counts:\n\n```json\n{a0}\n```",
  "\u590D\u5236\u7EDF\u8BA1\u6307\u4EE4\uFF08\u542B JSON \u53C2\u6570\uFF09": "Copy the counts instruction (JSON arguments included)",
  \u7EDF\u8BA1: "Counts",
  "\u8BF7\u8C03\u7528 `iterate_defense_events` \u6E05\u9664\u9632\u5FA1\u4E8B\u4EF6\u6D41\uFF1A\n\n```json\n{a0}\n```": "Please call `iterate_defense_events` to clear the defense event stream:\n\n```json\n{a0}\n```",
  "\u590D\u5236 iterate_defense_events clear \u6307\u4EE4\u6587\u672C\uFF08\u91CD\u7F6E\u9648\u65E7\u4E8B\u4EF6\u6D41\uFF09": "Copy the iterate_defense_events clear instruction (resets a stale event stream)",
  \u6E05\u9664\u4E8B\u4EF6: "Clear events",
  \u9632\u5FA1\u4E8B\u4EF6\u6D41: "Defense event stream",
  "\u9632\u5FA1\u4E8B\u4EF6\u5305\u62EC\uFF1A\u524D\u7F6E\u6821\u9A8C\u5931\u8D25\u3001\u56DE\u6EDA\u3001\u4E0D\u53D8\u91CF\u8FDD\u53CD\u3001\u5047\u8BBE\u88AB\u8BC1\u4F2A\u3002": "Defense events cover failed preconditions, rollbacks, violated invariants and falsified assumptions.",
  \u6309\u4E8B\u4EF6\u7C7B\u578B\u7B5B\u9009: "Filter by event type",
  \u6E05\u9664\u7C7B\u578B\u7B5B\u9009: "Clear type filter",
  "\u9632\u7EBF\uFF1A{a0}": "Defense: {a0}",
  \u6CA1\u6709\u5339\u914D\u8BE5\u7C7B\u578B\u7684\u9632\u5FA1\u4E8B\u4EF6: "No defense events of this type",
  // ── F11 preflight ────────────────────────────────────────────────────────
  \u5F00\u8DD1\u9884\u68C0: "Preflight",
  \u5F85\u9884\u68C0: "Not run yet",
  \u672A\u5C31\u7EEA: "Not ready",
  "\u590D\u5236 iterate_preflight \u9884\u68C0\u6307\u4EE4\uFF08\u542B JSON \u53C2\u6570\uFF09": "Copy the iterate_preflight readiness instruction (JSON arguments included)",
  \u8FD0\u884C\u9884\u68C0: "Run preflight",
  \u5F00\u8DD1\u9884\u68C0\u6E05\u5355: "Preflight checklist",
  \u9884\u68C0\u7ED3\u679C: "Preflight result",
  "\u5F00\u8DD1\u524D\u5148\u9884\u68C0\uFF1A\u786E\u8BA4\u9A8C\u8BC1\u547D\u4EE4\u3001Git\u3001\u5DE5\u4F5C\u533A\u3001\u9648\u65E7\u95E8\u7981\u4E0E\u4E2D\u65AD\u65AD\u70B9\u90FD\u5DF2\u5C31\u7EEA\uFF0C\u907F\u514D\u5F00\u8DD1\u540E\u624D\u53D1\u73B0\u73AF\u5883\u95EE\u9898\u3002": "Run preflight first: confirm validation commands, git, the working tree, a stale gate and an interrupted checkpoint are ready, so you do not discover an environment problem mid-run.",
  \u590D\u5236\u9884\u68C0\u6307\u4EE4: "Copy preflight instruction",
  \u9A8C\u8BC1\u547D\u4EE4: "Validation commands",
  "\u5DF2\u914D\u7F6E {a0} \u6761\u9A8C\u8BC1\u547D\u4EE4": "{a0} validation command(s) configured",
  "\u672A\u914D\u7F6E validation.commands\uFF08\u963B\u65AD\u9879\uFF09\u2014\u2014 \u68C0\u6D4B\u5230 {a0} \u9879\u76EE\uFF0C\u5EFA\u8BAE\uFF1A{a1}": "validation.commands is not configured (blocking) \u2014 detected {a0} project; suggested: {a1}",
  "\u672A\u914D\u7F6E validation.commands \u2014\u2014 \u672C\u8F6E\u65E0\u6CD5\u8BC1\u660E\u4FEE\u590D\uFF0C\u5C5E\u963B\u65AD\u9879": "validation.commands is not configured \u2014 the run cannot prove fixes (blocking)",
  "Git \u4ED3\u5E93": "Git repository",
  "\u5DF2\u68C0\u6D4B\u5230 Git \u4ED3\u5E93": "Git repository detected",
  "\u4E0D\u662F Git \u4ED3\u5E93 \u2014\u2014 changed-only \u8303\u56F4\u4E0E iterate_diff \u9700\u8981\u5B83": "Not a git repository \u2014 changed-only scope and iterate_diff need one",
  \u5DE5\u4F5C\u533A: "Working tree",
  "\u672A\u63D0\u4EA4\u6539\u52A8\uFF1A\u672A\u77E5": "Uncommitted changes: unknown",
  "{a0} \u4E2A\u672A\u63D0\u4EA4/\u672A\u8DDF\u8E2A\u6587\u4EF6 \u2014\u2014 \u5EFA\u8BAE\u5148 commit \u6216 stash": "{a0} uncommitted/untracked file(s) \u2014 commit or stash first",
  \u5DE5\u4F5C\u533A\u5E72\u51C0: "Working tree clean",
  \u9648\u65E7\u95E8\u7981: "Stale gate",
  "\u78C1\u76D8\u4E0A\u6B8B\u7559 FAIL \u8D28\u91CF\u95E8\u7981 \u2014\u2014 \u5F00\u65B0\u8F6E\u524D\u5148\u6E05\u9664": "A stale FAIL quality gate is persisted \u2014 clear it before a fresh run",
  "\u8D28\u91CF\u95E8\u7981\uFF1A{a0}": "Quality gate: {a0}",
  \u65E0\u6301\u4E45\u5316\u8D28\u91CF\u95E8\u7981: "No persisted quality gate",
  \u4E2D\u65AD\u65AD\u70B9: "Interrupted checkpoint",
  "\u5B58\u5728\u4E2D\u65AD\u65AD\u70B9\uFF08\u5DF2\u6062\u590D {a0} \u6B21\uFF09\u2014\u2014 \u6062\u590D\u6216\u6E05\u9664\u540E\u518D\u5F00\u8DD1": "An interrupted checkpoint is waiting (resumed {a0}x) \u2014 resume or clear it first",
  \u65E0\u4E2D\u65AD\u65AD\u70B9: "No interrupted checkpoint",
  \u914D\u7F6E\u9A8C\u8BC1\u547D\u4EE4: "Configure validation",
  \u5E94\u7528\u5EFA\u8BAE: "Apply suggestion",
  \u6062\u590D\u65AD\u70B9: "Resume checkpoint",
  "\u963B\u65AD {a0} \xB7 \u8B66\u544A {a1}": "Blocking {a0} \xB7 warnings {a1}",
  "\u9884\u68C0\u5931\u8D25\uFF1A{a0}": "Preflight failed: {a0}",
  "\u9884\u68C0\u53EA\u8BFB\uFF0C\u4E0D\u4F1A\u4FEE\u6539\u914D\u7F6E\u6216\u6587\u4EF6\u3002": "Preflight is read-only; it never modifies config or files.",
  // ── copy feedback ────────────────────────────────────────────────────────
  \u5DF2\u590D\u5236: "Copied",
  \u590D\u5236\u5931\u8D25: "Copy failed",
  // ── v3.19: `iterate-report` chat fence card ──────────────────────────────
  \u8FED\u4EE3\u8FD0\u884C\u62A5\u544A: "Iterate run report",
  \u8D28\u91CF\u95F8\u95E8\u62A5\u544A: "Quality gate report",
  \u8D28\u91CF\u95F8\u95E8: "Quality gate",
  \u5DF2\u8FBE\u5230\u8F6E\u6B21\u4E0A\u9650: "Max rounds reached",
  \u9A8C\u8BC1\u4E2D\u6B62: "Aborted by validation",
  \u5DF2\u505C\u6B62: "Stopped",
  \u672A\u8BA1\u7B97: "Not computed",
  "\u53E6\u6709 {a0} \u9879\u53D1\u73B0": "{a0} more findings",
  "\u9A8C\u8BC1 {a0}%": "Verification {a0}%",
  \u603B\u5206: "Score",
  \u9A8C\u8BC1\u901A\u8FC7\u7387: "Verification rate",
  \u68C0\u67E5\u9879: "Checks",
  "\u672C\u6B21\u8FD0\u884C\u672A\u53D1\u73B0\u65B0\u95EE\u9898": "No findings in this run",
  "\u590D\u5236 Markdown": "Copy Markdown",
  "\u590D\u5236 JSON": "Copy JSON",
  \u6253\u5F00\u6307\u6325\u4E2D\u5FC3: "Open command center",
  \u6253\u5F00\u5B9E\u65F6\u8D28\u91CF\u6307\u6325\u4E2D\u5FC3: "Open the live quality command center",
  \u524D\u7F6E\u6761\u4EF6\u5931\u8D25: "Precondition failed",
  \u4E0D\u53D8\u91CF\u88AB\u7834\u574F: "Invariant violated",
  \u5047\u8BBE\u88AB\u63A8\u7FFB: "Assumption falsified",
  "\u65E0\u6CD5\u89E3\u6790 iterate-report \u8D1F\u8F7D\uFF1A{a0}": "Could not parse the iterate-report payload: {a0}",
  "\u672A\u8BC6\u522B\u7684 iterate \u8D1F\u8F7D\uFF08\u5DF2\u56DE\u9000\u4E3A\u666E\u901A\u4EE3\u7801\u5757\uFF09": "Unrecognized iterate payload (falling back to the plain code block)",
  \u590D\u5236\u804A\u5929\u5361\u7247: "Copy chat card",
  "\u590D\u5236 ```iterate-report \u4EE3\u7801\u5757\uFF1A\u7C98\u8D34\u5230\u56DE\u590D\u91CC\uFF0CChat \u4F1A\u6E32\u67D3\u6210\u53EF\u4EA4\u4E92\u8FD0\u884C\u5361\u7247\uFF08\u6307\u6807 / \u8D28\u91CF\u95F8\u95E8 / \u53D1\u73B0 / \u590D\u5236\u6309\u94AE\uFF09": "Copy the ```iterate-report block: paste it into a reply and Chat renders an interactive run card (metrics / quality gate / findings / copy actions)",
  // v3.20 — evidence viewers (F4 inline diff, F6 command output)
  "\u5C55\u5F00/\u6536\u8D77\u8BE5\u4FEE\u590D\u7684\u9010\u884C\u5DEE\u5F02": "Show/hide the per-line diff of this fix",
  \u6536\u8D77\u5DEE\u5F02: "Hide diff",
  \u67E5\u770B\u5DEE\u5F02: "Show diff",
  "\u590D\u5236 iterate_diff \u6307\u4EE4\u6587\u672C\uFF08\u8BFB\u53D6\u8BE5\u6587\u4EF6\u7684\u5B8C\u6574\u5DEE\u5F02\uFF09": "Copy the iterate_diff instruction (reads the full diff for this file)",
  \u62C9\u53D6\u5DEE\u5F02: "Pull diff",
  "\u590D\u5236\u7EDF\u4E00\u5DEE\u5F02\u6587\u672C\uFF08\u53EF\u7C98\u8D34\u8FDB PR / issue\uFF09": "Copy the unified diff text (paste into a PR / issue)",
  "\u590D\u5236 diff": "Copy diff",
  \u5DF2\u8BB0\u5F55\u7684\u5DEE\u5F02: "Diff recorded with the fix",
  "\u53D6\u81EA\u672C\u4F1A\u8BDD\u7684 iterate_diff \u7ED3\u679C": "From an iterate_diff result in this session",
  "\u5C55\u5F00/\u6536\u8D77\u8BE5\u547D\u4EE4\u7684 stdout / stderr": "Show/hide this command's stdout / stderr",
  \u6536\u8D77\u8F93\u51FA: "Hide output",
  \u67E5\u770B\u8F93\u51FA: "Show output",
  \u65E0\u8F93\u51FA: "No output",
  "\u672C\u4F1A\u8BDD\u8FD8\u6CA1\u6709\u8BE5\u547D\u4EE4\u7684\u8F93\u51FA\uFF08\u8DD1\u4E00\u6B21 iterate_validate \u5373\u53EF\u56DE\u586B\uFF09": "No output for this command in the session yet (run iterate_validate to backfill it)",
  \u8D85\u65F6: "Timed out",
  \u5DF2\u53D6\u6D88: "Cancelled",
  \u8F93\u51FA\u88AB\u622A\u65AD: "Output truncated",
  "\u590D\u5236\u8BE5\u547D\u4EE4\u7684\u5B8C\u6574\u8F93\u51FA\uFF08\u53EF\u7C98\u8D34\u8FDB PR / issue\uFF09": "Copy this command's full output (paste into a PR / issue)",
  \u590D\u5236\u8F93\u51FA: "Copy output",
  \u8BE5\u547D\u4EE4\u6CA1\u6709\u4EA7\u751F\u8F93\u51FA: "This command produced no output",
  "{a0} \u6761\u53EF\u67E5\u770B\u8F93\u51FA": "{a0} with viewable output",
  // v3.23 — cross-session quality trend (F12)
  "\u8DE8\u4F1A\u8BDD\u8D28\u91CF\u8D8B\u52BF": "Cross-session quality trend",
  "{a0} \u4E2A\u4F1A\u8BDD": "{a0} sessions",
  "\u590D\u5236 iterate_trend list \u6307\u4EE4\uFF08\u542B JSON \u53C2\u6570\uFF09": "Copy the iterate_trend list instruction (with its JSON arguments)",
  \u5237\u65B0\u8D8B\u52BF: "Refresh trend",
  "\u590D\u5236 iterate_trend record \u6307\u4EE4\uFF0C\u628A\u5F53\u524D\u8FD0\u884C\u5F52\u6863\u4E3A\u4E00\u4E2A\u8D8B\u52BF\u70B9": "Copy the iterate_trend record instruction to archive the current run as one trend point",
  \u5F52\u6863\u5F53\u524D\u8FD0\u884C: "Archive current run",
  "\u590D\u5236\u8D8B\u52BF Markdown \u8868\u683C\uFF08\u53EF\u7C98\u8D34\u8FDB PR / issue\uFF09": "Copy the trend Markdown table (paste into a PR / issue)",
  "\u8DE8\u4F1A\u8BDD\u8D8B\u52BF\u5F52\u6863": "Cross-session trend archive",
  "\u6BCF\u4E2A dsh \u4F1A\u8BDD\u5728 iterate_transcript capture \u540E\u4F1A\u81EA\u52A8\u5F52\u6863\u4E00\u4E2A\u70B9\uFF1B\u5148\u8DD1\u4E00\u8F6E\u518D\u770B\u8D8B\u52BF\u3002": "Each dsh session archives one point after iterate_transcript capture; finish a run first, then check the trend.",
  "\u8D8B\u52BF\u6309 dsh \u4F1A\u8BDD\u5F52\u6863\uFF08.iterate/runs.json\uFF09\uFF0C\u5BF9\u6BD4\u6700\u65B0\u4E0E\u4E0A\u4E00\u6B21\u4F1A\u8BDD\u7684\u95E8\u7981\u5F97\u5206\u3001\u9A8C\u8BC1\u901A\u8FC7\u7387\u3001\u53D1\u73B0\u6570\u4E0E\u8F6E\u6B21\uFF0C\u5E76\u6807\u51FA\u8DE8\u4F1A\u8BDD\u6301\u7EED\u5931\u8D25\u7684\u987D\u56FA\u7EF4\u5EA6\u3002": "The trend archives one point per dsh session (.iterate/runs.json): it compares the latest session with the previous one on gate score, validation pass rate, findings and rounds, and flags dimensions that keep failing across sessions.",
  "\u590D\u5236\u8D8B\u52BF\u6307\u4EE4": "Copy trend instruction",
  \u6700\u65B0\u4F1A\u8BDD: "Latest session",
  \u4FEE\u590D\u6570: "Fixes",
  \u5BF9\u6BD4\u4E0A\u6B21: "vs previous",
  "\u53EA\u6709\u4E00\u4E2A\u5F52\u6863\u4F1A\u8BDD\uFF0C\u6682\u65E0\u5BF9\u6BD4": "Only one archived session; nothing to compare yet",
  \u56DE\u5F52: "Regressions",
  \u987D\u56FA\u7EF4\u5EA6: "Sticky dimensions",
  "\u8FDE\u7EED {a0} \u6B21\u672A\u901A\u8FC7": "failed {a0} runs in a row",
  "\u95E8\u7981\u5F97\u5206\u8D8B\u52BF": "Gate score trend",
  "\u95E8\u7981\u5F97\u5206\u8D8B\u52BF\uFF08\u6700\u8FD1 {a0} \u4E2A\u4F1A\u8BDD\uFF09": "Gate score trend (last {a0} sessions)",
  \u4F1A\u8BDD\u8D8B\u52BF\u8868: "Session trend table",
  "\u663E\u793A\u6700\u8FD1 {a0} / {a1}": "Showing latest {a0} / {a1}",
  \u65F6\u95F4: "Time",
  \u6A21\u5F0F: "Mode",
  \u76EE\u6807: "Goal",
  \u95E8\u7981: "Gate",
  "\u590D\u5236\u79FB\u9664\u8BE5\u5F52\u6863\u4F1A\u8BDD\u7684\u6307\u4EE4": "Copy the instruction to remove this archived session",
  \u79FB\u9664: "Remove",
  // v3.27 — inline tool-call verdict annotations (tool.call.annotation slot)
  \u5BA1\u67E5\u5931\u8D25: "Review failed",
  \u95E8\u7981\u5931\u8D25: "Gate failed",
  \u9A8C\u8BC1\u5931\u8D25: "Validation failed",
  \u9884\u68C0\u5931\u8D25: "Preflight failed",
  \u4FEE\u590D\u5931\u8D25: "Fix failed",
  \u56DE\u6EDA\u5931\u8D25: "Rollback failed",
  \u5206\u8BCA\u5931\u8D25: "Triage failed",
  "\u5BA1\u67E5 \xB7 \u8BA1\u5212\u5DF2\u751F\u6210": "Review \xB7 plan ready",
  "\u5BA1\u67E5\u8BA1\u5212\u5DF2\u751F\u6210\uFF0C\u7B49\u5F85\u8BC4\u5BA1\u5B50\u667A\u80FD\u4F53\u6267\u884C": "Review plan generated; waiting for reviewer subagents to run",
  "\u5BA1\u67E5\u62A5\u544A\uFF1A{a0} \u9879\u53D1\u73B0\uFF08\u4E25\u91CD {b0} \xB7 \u9AD8 {c0} \xB7 \u4E2D {d0} \xB7 \u4F4E {e0}\uFF09": "Review report: {a0} findings (critical {b0} \xB7 high {c0} \xB7 medium {d0} \xB7 low {e0})",
  "\u5BA1\u67E5 \xB7 \u65E0\u53D1\u73B0": "Review \xB7 no findings",
  "\u5BA1\u67E5 \xB7 {a0} \u53D1\u73B0 \xB7 \u9AD8\u5371 {b0}": "Review \xB7 {a0} findings \xB7 {b0} high+",
  "\u5BA1\u67E5 \xB7 {a0} \u53D1\u73B0": "Review \xB7 {a0} findings",
  "\u8D28\u91CF\u95E8\u7981 {a0} \xB7 \u5F97\u5206 {a1} \xB7 \u5931\u8D25\u68C0\u67E5 {a2} \u9879": "Quality gate {a0} \xB7 score {a1} \xB7 {a2} failed checks",
  "\u95E8\u7981 {a0} \xB7 {a1}": "Gate {a0} \xB7 {a1}",
  \u95E8\u7981\u5DF2\u6E05\u9664: "Gate cleared",
  "\u8D28\u91CF\u95E8\u7981\u8BC1\u4E66\u5DF2\u6E05\u9664\uFF0C\u4E0B\u6B21\u8FED\u4EE3\u5C06\u91CD\u65B0\u8BA1\u7B97": "Quality gate certificate cleared; the next iteration will recompute it",
  \u9A8C\u8BC1\u547D\u4EE4\u88AB\u62D2: "Validation command rejected",
  "\u9A8C\u8BC1\u547D\u4EE4\u88AB\u62D2\uFF1A{a0}": "Validation command rejected: {a0}",
  "\u9A8C\u8BC1 {a0}\uFF1Aexit {b0}\uFF0C\u8017\u65F6 {c0} ms": "Validate {a0}: exit {b0}, {c0} ms",
  "\u9A8C\u8BC1\u9000\u51FA\u7801 {a0}\uFF0C\u8017\u65F6 {b0} ms": "Validation exit code {a0}, {b0} ms",
  "\u9A8C\u8BC1\u901A\u8FC7 \xB7 exit {a0}": "Validation passed \xB7 exit {a0}",
  \u9A8C\u8BC1\u8D85\u65F6: "Validation timed out",
  \u9A8C\u8BC1\u5DF2\u53D6\u6D88: "Validation cancelled",
  "\u9A8C\u8BC1\u5931\u8D25 \xB7 exit {a0}": "Validation failed \xB7 exit {a0}",
  "\u5F00\u8DD1\u9884\u68C0\uFF1A\u963B\u65AD {a0} \u9879\uFF0C\u8B66\u544A {a1} \u9879": "Preflight: {a0} blockers, {a1} warnings",
  "\u9884\u68C0\u5C31\u7EEA \xB7 \u8B66\u544A {a0}": "Preflight ready \xB7 {a0} warnings",
  "\u9884\u68C0 \xB7 {a0} \u9879\u963B\u65AD": "Preflight \xB7 {a0} blockers",
  "\u5DF2\u4FEE\u590D {a0}\uFF08+{b0}/-{c0}\uFF09": "Fixed {a0} (+{b0}/-{c0})",
  "\u5DF2\u4FEE\u590D\uFF08+{a0}/-{b0}\uFF09": "Fixed (+{a0}/-{b0})",
  "\u5DF2\u56DE\u6EDA {a0}": "Rolled back {a0}",
  \u5DF2\u56DE\u6EDA: "Rolled back",
  "\u5206\u8BCA\u5DF2\u5199\u5165 \xB7 +{a0}": "Triage applied \xB7 +{a0}",
  "\u5206\u8BCA\u5DF2\u79FB\u9664 \xB7 -{a0}": "Triage removed \xB7 -{a0}",
  "\u5206\u8BCA\u5DF2\u6E05\u7A7A \xB7 {a0} \u6761": "Triage cleared \xB7 {a0} entries",
  "\u5206\u8BCA\u6E05\u5355 \xB7 {a0} \u6761": "Triage list \xB7 {a0} entries"
};
var current = "zh";
var storage = null;
var listeners = /* @__PURE__ */ new Set();
function getLang() {
  return current;
}
function setLang(next, persist = true) {
  if (next !== current) {
    current = next;
    if (persist) {
      try {
        storage?.set(LANG_STORAGE_KEY, next);
      } catch {
      }
    }
    for (const listener of [...listeners]) {
      try {
        listener(next);
      } catch {
      }
    }
  }
}
function subscribeLang(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function configureLangStorage(next) {
  storage = next;
}
function detectLang(stored, navigatorLanguage) {
  if (stored === "en" || stored === "zh") return stored;
  return /^zh\b/i.test(navigatorLanguage ?? "") ? "zh" : "en";
}
function t(key) {
  return current === "en" ? EN[key] ?? key : key;
}
function tf(template, params = {}) {
  const translated = current === "en" ? EN[template] ?? template : template;
  return translated.replace(
    /\{([A-Za-z0-9_]+)\}/g,
    (whole, name2) => Object.prototype.hasOwnProperty.call(params, name2) ? String(params[name2]) : whole
  );
}

// src/client/lang.ts
var React = require("react");
function useLang() {
  const [lang, set] = React.useState(getLang());
  React.useEffect(() => subscribeLang(set), []);
  return lang;
}

// src/client/fence.ts
var React2 = require("react");
var FENCE_LANG = "iterate-report";
var FENCE_SLOT = "conversation.chat.markdown.fence";
var FENCE_LAYER_ID = "iterate-plugin/fence/iterate-report";
var RUN_REPORT_SCHEMA = "iterate-run-report/1";
var SEVERITY_ORDER3 = ["critical", "high", "medium", "low"];
function asRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function asList(value) {
  return Array.isArray(value) ? value : [];
}
function str2(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}
function count(value) {
  const n = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}
function optionalNumber(value) {
  const n = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
}
function coerceFenceSeverity(value) {
  const s = str2(value).toLowerCase();
  return SEVERITY_ORDER3.includes(s) ? s : "low";
}
function severityRank(severity) {
  return SEVERITY_ORDER3.indexOf(severity);
}
function normalizeFinding(value) {
  const f = asRecord(value);
  if (f === null) return null;
  const summary = str2(f.summary);
  const file = str2(f.file);
  if (summary === "" && file === "") return null;
  const line = optionalNumber(f.line);
  return {
    severity: coerceFenceSeverity(f.severity),
    file,
    line: line !== null && line > 0 ? Math.floor(line) : null,
    summary
  };
}
function normalizeFenceGate(value) {
  const g = asRecord(value);
  if (g === null) return null;
  const status = str2(g.overallStatus);
  const score = optionalNumber(g.overallScore);
  const dimensions = asList(g.dimensions);
  const totalChecks = optionalNumber(g.totalChecks);
  const passedChecks = optionalNumber(g.passedChecks);
  if (status === "" && score === null && dimensions.length === 0 && totalChecks === null && optionalNumber(g.verificationPassRate) === null) {
    return null;
  }
  return {
    status,
    score,
    verificationPassRate: optionalNumber(g.verificationPassRate),
    totalChecks: totalChecks === null ? null : Math.floor(totalChecks),
    passedChecks: passedChecks === null ? null : Math.floor(passedChecks),
    failReason: typeof g.failReason === "string" && g.failReason !== "" ? g.failReason : null,
    dimensions: dimensions.map((value2) => asRecord(value2)).filter((d) => d !== null).map((d) => ({
      dimension: str2(d.dimension),
      score: optionalNumber(d.score),
      status: str2(d.status),
      findings: count(d.findingsCount),
      fixed: count(d.fixedCount)
    })).filter((d) => d.dimension !== "")
  };
}
function normalizeFenceRunReport(value) {
  const o = asRecord(value);
  if (o === null) return null;
  const findings = asList(o.findings);
  const tagged = str2(o.$schema) === RUN_REPORT_SCHEMA;
  const shaped = Array.isArray(o.findings) && (Array.isArray(o.convergence) || asRecord(o.severityCounts) !== null);
  if (!tagged && !shaped) return null;
  const normalized = findings.map((f) => normalizeFinding(f)).filter((f) => f !== null).sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
  const declared = asRecord(o.severityCounts);
  const counted = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of normalized) counted[f.severity] += 1;
  const severityCounts = declared === null ? counted : {
    critical: count(declared.critical),
    high: count(declared.high),
    medium: count(declared.medium),
    low: count(declared.low)
  };
  const fixes = asList(o.fixes);
  const validations = asList(o.validations);
  const defense = asRecord(o.defenseEvents);
  const defenseCounts = asRecord(defense?.counts);
  return {
    project: str2(o.project),
    goal: str2(o.goal),
    mode: str2(o.mode),
    taskMode: typeof o.taskMode === "string" && o.taskMode !== "" ? o.taskMode : null,
    round: count(o.round),
    maxRounds: count(o.maxRounds),
    active: o.active === true,
    stoppedReason: typeof o.stoppedReason === "string" && o.stoppedReason !== "" ? o.stoppedReason : null,
    convergence: asList(o.convergence).map((n) => optionalNumber(n)).filter((n) => n !== null),
    severityCounts,
    totalFindings: normalized.length > 0 ? normalized.length : severityCounts.critical + severityCounts.high + severityCounts.medium + severityCounts.low,
    fixesTotal: fixes.length,
    fixesApplied: fixes.filter((f) => asRecord(f)?.success === true).length,
    validationsTotal: validations.length,
    validationsPassed: validations.filter((v) => asRecord(v)?.allowed === true).length,
    gate: normalizeFenceGate(o.qualityGate),
    findings: normalized,
    defenseTypes: defenseCounts === null ? [] : Object.entries(defenseCounts).map(([type, n]) => ({ type, count: count(n) })).filter((e) => e.count > 0).sort((a, b) => b.count - a.count || a.type.localeCompare(b.type))
  };
}
function parseIterateFence(code) {
  if (typeof code !== "string") return { kind: "invalid", error: "payload is not text" };
  const trimmed = code.trim();
  if (trimmed === "") return { kind: "invalid", error: "empty payload" };
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return { kind: "invalid", error: err instanceof Error ? err.message : String(err) };
  }
  const report = normalizeFenceRunReport(parsed);
  if (report !== null) return { kind: "run-report", report };
  const gate = normalizeFenceGate(parsed);
  if (gate !== null) return { kind: "quality-gate", gate };
  return { kind: "unknown" };
}
function fenceVerdict(report) {
  if (report.active) return "running";
  switch (report.stoppedReason) {
    case "converged":
      return "converged";
    case "max_rounds_reached":
      return "max-rounds";
    case "aborted_by_validation":
      return "validation-aborted";
    default:
      return "stopped";
  }
}
function verdictLabel(verdict) {
  switch (verdict) {
    case "converged":
      return t("\u5DF2\u6536\u655B");
    case "running":
      return t("\u8FD0\u884C\u4E2D");
    case "max-rounds":
      return t("\u5DF2\u8FBE\u5230\u8F6E\u6B21\u4E0A\u9650");
    case "validation-aborted":
      return t("\u9A8C\u8BC1\u4E2D\u6B62");
    default:
      return t("\u5DF2\u505C\u6B62");
  }
}
function defenseTypeLabel(type) {
  const labels = {
    precondition_failed: t("\u524D\u7F6E\u6761\u4EF6\u5931\u8D25"),
    rollback: t("\u56DE\u6EDA"),
    invariant_violated: t("\u4E0D\u53D8\u91CF\u88AB\u7834\u574F"),
    assumption_falsified: t("\u5047\u8BBE\u88AB\u63A8\u7FFB")
  };
  return labels[type] ?? type;
}
function mdCell2(value) {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}
function severityMix(counts) {
  const parts = SEVERITY_ORDER3.filter((key) => counts[key] > 0).map((key) => `${key} ${counts[key]}`);
  return parts.length > 0 ? parts.join(" \xB7 ") : "0";
}
var MD_LABELS = {
  runTitle: { zh: "\u8FED\u4EE3\u8FD0\u884C\u62A5\u544A", en: "Iterate run report" },
  gateTitle: { zh: "\u8D28\u91CF\u95F8\u95E8", en: "Quality gate" },
  status: { zh: "\u72B6\u6001", en: "Status" },
  rounds: { zh: "\u8F6E\u6B21", en: "Rounds" },
  findings: { zh: "\u53D1\u73B0", en: "Findings" },
  fixes: { zh: "\u4FEE\u590D", en: "Fixes" },
  validations: { zh: "\u9A8C\u8BC1", en: "Validations" },
  score: { zh: "\u603B\u5206", en: "Score" },
  rate: { zh: "\u9A8C\u8BC1\u901A\u8FC7\u7387", en: "Verification pass rate" },
  checks: { zh: "\u68C0\u67E5\u9879", en: "Checks" },
  fail: { zh: "\u5931\u8D25\u539F\u56E0", en: "Failure" },
  dims: { zh: "\u7EF4\u5EA6", en: "Dimensions" },
  goal: { zh: "\u76EE\u6807", en: "Goal" },
  severity: { zh: "\u4E25\u91CD\u5EA6", en: "Severity" },
  location: { zh: "\u4F4D\u7F6E", en: "Location" },
  summary: { zh: "\u6458\u8981", en: "Summary" },
  dimHeader: { zh: "| \u7EF4\u5EA6 | \u5206\u6570 | \u72B6\u6001 | \u53D1\u73B0 | \u5DF2\u4FEE\u590D |", en: "| Dimension | Score | Status | Findings | Fixed |" },
  findingHeader: { zh: "| \u4E25\u91CD\u5EA6 | \u4F4D\u7F6E | \u6458\u8981 |", en: "| Severity | Location | Summary |" },
  moreNote: { zh: "\u53E6\u6709 {a0} \u9879\u672A\u5217\u51FA\uFF1B\u5B8C\u6574\u5217\u8868\u89C1 JSON \u62A5\u544A\u3002", en: "{a0} more not listed; see the JSON report for the complete list." },
  noFindings: { zh: "\u672C\u8F6E\u672A\u53D1\u73B0\u65B0\u95EE\u9898\u3002", en: "No findings in this run." }
};
var VERDICT_LABELS = {
  converged: { zh: "\u5DF2\u6536\u655B", en: "converged" },
  running: { zh: "\u8FD0\u884C\u4E2D", en: "running" },
  "max-rounds": { zh: "\u5DF2\u8FBE\u5230\u8F6E\u6B21\u4E0A\u9650", en: "max rounds reached" },
  "validation-aborted": { zh: "\u9A8C\u8BC1\u4E2D\u6B62", en: "aborted by validation" },
  stopped: { zh: "\u5DF2\u505C\u6B62", en: "stopped" }
};
function mdLabel(key, lang) {
  const pair = MD_LABELS[key];
  if (!pair) return key;
  return lang === "zh" ? pair.zh : pair.en;
}
var FENCE_MARKDOWN_FINDING_LIMIT = 20;
function buildFenceMarkdown(parsed, lang) {
  if (parsed.kind === "invalid") return "";
  if (parsed.kind === "unknown") return "";
  if (parsed.kind === "quality-gate") {
    const gate = parsed.gate;
    const lines2 = [
      `## ${mdLabel("gateTitle", lang)}`,
      "",
      `- ${mdLabel("status", lang)}: ${gate.status || "\u2014"}`,
      `- ${mdLabel("score", lang)}: ${gate.score === null ? "\u2014" : String(gate.score)}`,
      `- ${mdLabel("rate", lang)}: ${gate.verificationPassRate === null ? "\u2014" : `${gate.verificationPassRate}%`}`,
      `- ${mdLabel("checks", lang)}: ${gate.passedChecks ?? 0}/${gate.totalChecks ?? 0}`
    ];
    if (gate.failReason !== null) lines2.push(`- ${mdLabel("fail", lang)}: ${gate.failReason}`);
    if (gate.dimensions.length > 0) {
      lines2.push("", `### ${mdLabel("dims", lang)}`, "", mdLabel("dimHeader", lang), "| --- | --- | --- | --- | --- |");
      for (const d of gate.dimensions) {
        lines2.push(`| ${mdCell2(d.dimension)} | ${d.score === null ? "\u2014" : d.score} | ${d.status || "\u2014"} | ${d.findings} | ${d.fixed} |`);
      }
    }
    return `${lines2.join("\n")}
`;
  }
  const r = parsed.report;
  const verdict = lang === "zh" ? VERDICT_LABELS[fenceVerdict(r)].zh : VERDICT_LABELS[fenceVerdict(r)].en;
  const lines = [
    `## ${mdLabel("runTitle", lang)}${r.project ? ` \u2014 ${r.project}` : ""}`,
    "",
    `- ${mdLabel("status", lang)}: ${verdict}`,
    `- ${mdLabel("rounds", lang)}: ${r.round}/${r.maxRounds || "\u2014"}`,
    `- ${mdLabel("findings", lang)}: ${r.totalFindings}${r.totalFindings > 0 ? ` (${severityMix(r.severityCounts)})` : ""}`,
    `- ${mdLabel("fixes", lang)}: ${r.fixesApplied}/${r.fixesTotal}`,
    `- ${mdLabel("validations", lang)}: ${r.validationsPassed}/${r.validationsTotal}`
  ];
  if (r.gate !== null) {
    lines.push(`- ${mdLabel("gateTitle", lang)}: ${r.gate.status || "\u2014"}${r.gate.score === null ? "" : ` (${r.gate.score})`}`);
  }
  if (r.goal !== "") lines.push(`- ${mdLabel("goal", lang)}: ${r.goal}`);
  if (r.findings.length > 0) {
    lines.push("", `### ${mdLabel("findings", lang)}`, "", mdLabel("findingHeader", lang), "| --- | --- | --- |");
    for (const f of r.findings.slice(0, FENCE_MARKDOWN_FINDING_LIMIT)) {
      const location = f.file === "" ? "\u2014" : f.line === null ? f.file : `${f.file}:${f.line}`;
      lines.push(`| ${f.severity} | ${mdCell2(location)} | ${mdCell2(f.summary || "\u2014")} |`);
    }
    if (r.findings.length > FENCE_MARKDOWN_FINDING_LIMIT) {
      lines.push("", `> ${mdLabel("moreNote", lang).replace("{a0}", String(r.findings.length - FENCE_MARKDOWN_FINDING_LIMIT))}`);
    }
  } else {
    lines.push("", mdLabel("noFindings", lang));
  }
  return `${lines.join("\n")}
`;
}
function toIterateFence(payload) {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
  return `\`\`\`${FENCE_LANG}
${String(body).trimEnd()}
\`\`\`
`;
}
var FINDINGS_PREVIEW_LIMIT = 3;
function verdictTone(verdict) {
  if (verdict === "converged") return "ok";
  if (verdict === "running" || verdict === "stopped") return "muted";
  return "warn";
}
function gateTone(status) {
  const s = status.toLowerCase();
  if (s === "pass" || s === "passed" || s === "ok") return "pass";
  if (s === "warn" || s === "warning") return "warn";
  if (s === "fail" || s === "failed" || s === "error") return "fail";
  return "pending";
}
function metric(label, value, key) {
  return React2.createElement(
    "span",
    { className: "iterate-fence-metric", key },
    React2.createElement("span", { className: "iterate-fence-metric-label" }, label),
    React2.createElement("b", { className: "iterate-fence-metric-value" }, value)
  );
}
function findingsBlock(findings) {
  if (findings.length === 0) return null;
  const rows = findings.slice(0, FINDINGS_PREVIEW_LIMIT);
  return React2.createElement(
    "div",
    { className: "iterate-fence-findings" },
    ...rows.map((f, i) => React2.createElement(
      "div",
      { className: "iterate-fence-finding", key: `f-${i}` },
      React2.createElement("span", { className: "iterate-fence-sev", "data-sev": f.severity }, f.severity),
      React2.createElement(
        "span",
        { className: "iterate-fence-loc" },
        f.file === "" ? "\u2014" : f.line === null ? f.file : `${f.file}:${f.line}`
      ),
      React2.createElement("span", { className: "iterate-fence-summary" }, f.summary)
    )),
    findings.length > rows.length ? React2.createElement(
      "div",
      { className: "iterate-fence-more" },
      tf("\u53E6\u6709 {a0} \u9879\u53D1\u73B0", { a0: findings.length - rows.length })
    ) : null
  );
}
function gateBlock(gate) {
  const tone = gateTone(gate.status);
  const dims = gate.dimensions.slice(0, 4);
  return React2.createElement(
    "div",
    { className: "iterate-fence-gate" },
    React2.createElement(
      "div",
      { className: "iterate-fence-gate-head" },
      React2.createElement("span", { className: "iterate-fence-gate-label" }, t("\u8D28\u91CF\u95F8\u95E8")),
      React2.createElement("span", { className: "iterate-fence-gate-status", "data-status": tone }, gate.status || t("\u672A\u8BA1\u7B97")),
      gate.score === null ? null : React2.createElement("span", { className: "iterate-fence-metric-value" }, String(gate.score)),
      gate.verificationPassRate === null ? null : React2.createElement("span", { className: "iterate-fence-gate-meta" }, tf("\u9A8C\u8BC1 {a0}%", { a0: gate.verificationPassRate }))
    ),
    gate.failReason === null ? null : React2.createElement("div", { className: "iterate-fence-gate-fail" }, gate.failReason),
    dims.length === 0 ? null : React2.createElement(
      "div",
      { className: "iterate-fence-dims" },
      ...dims.map((d, i) => React2.createElement(
        "span",
        { className: "iterate-fence-dim", key: `d-${i}` },
        React2.createElement("span", { className: "iterate-fence-dim-name" }, d.dimension),
        React2.createElement(
          "span",
          { className: "iterate-fence-dim-score", "data-status": gateTone(d.status) },
          d.score === null ? d.status || "\u2014" : String(Math.round(d.score))
        )
      ))
    )
  );
}
function ActionBar(props) {
  const { parsed, raw, deps } = props;
  const lang = useLang();
  const dispatchOpen = () => {
    deps.openObservatory("live");
  };
  return React2.createElement(
    "div",
    { className: "iterate-fence-actions" },
    React2.createElement(FenceCopyButton, {
      label: t("\u590D\u5236 Markdown"),
      className: "iterate-fence-btn",
      text: () => buildFenceMarkdown(parsed, lang) || "",
      copyText: deps.copyText,
      key: "md"
    }),
    React2.createElement(FenceCopyButton, {
      label: t("\u590D\u5236 JSON"),
      className: "iterate-fence-btn",
      text: () => raw,
      copyText: deps.copyText,
      key: "json"
    }),
    React2.createElement("button", {
      type: "button",
      className: "iterate-fence-btn",
      onClick: dispatchOpen,
      title: t("\u6253\u5F00\u5B9E\u65F6\u8D28\u91CF\u6307\u6325\u4E2D\u5FC3"),
      key: "open"
    }, t("\u6253\u5F00\u6307\u6325\u4E2D\u5FC3"))
  );
}
function FenceCopyButton(props) {
  const [state, setState] = React2.useState("idle");
  const timer = React2.useRef(null);
  React2.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const onClick = () => {
    props.copyText(props.text()).then((ok) => {
      setState(ok ? "ok" : "fail");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), 1600);
    }).catch(() => {
      setState("fail");
    });
  };
  const label = state === "ok" ? t("\u5DF2\u590D\u5236") : state === "fail" ? t("\u590D\u5236\u5931\u8D25") : props.label;
  return React2.createElement("button", {
    type: "button",
    className: props.className,
    "data-copied": state === "ok" ? "" : void 0,
    "data-failed": state === "fail" ? "" : void 0,
    onClick,
    title: props.label
  }, label);
}
function RunCard(props) {
  const { report, parsed, raw, compact, deps } = props;
  const verdict = fenceVerdict(report);
  const defense = report.defenseTypes.length === 0 ? null : React2.createElement(
    "div",
    { className: "iterate-fence-defense" },
    ...report.defenseTypes.slice(0, 3).map((d, i) => React2.createElement("span", {
      className: "iterate-defense-badge",
      "data-type": d.type,
      key: `def-${i}`
    }, `${defenseTypeLabel(d.type)} ${d.count}`))
  );
  return React2.createElement(
    "div",
    { className: "iterate-fence", "data-kind": "run-report", "data-verdict": verdict },
    React2.createElement(
      "div",
      { className: "iterate-fence-head" },
      React2.createElement("span", { className: "iterate-fence-title" }, t("\u8FED\u4EE3\u8FD0\u884C\u62A5\u544A")),
      React2.createElement("span", { className: "iterate-fence-verdict", "data-tone": verdictTone(verdict) }, verdictLabel(verdict)),
      report.project === "" ? null : React2.createElement("span", { className: "iterate-fence-project", title: report.project }, report.project),
      report.mode === "" ? null : React2.createElement("span", { className: "iterate-fence-mode" }, report.mode)
    ),
    React2.createElement(
      "div",
      { className: "iterate-fence-metrics" },
      metric(t("\u8F6E\u6B21"), `${report.round}/${report.maxRounds || "\u2014"}`, "rounds"),
      metric(t("\u53D1\u73B0"), String(report.totalFindings), "findings"),
      metric(t("\u5DF2\u4FEE\u590D"), `${report.fixesApplied}/${report.fixesTotal}`, "fixes"),
      metric(t("\u9A8C\u8BC1"), `${report.validationsPassed}/${report.validationsTotal}`, "validations")
    ),
    report.totalFindings > 0 ? React2.createElement("div", { className: "iterate-fence-mix" }, severityMix(report.severityCounts)) : React2.createElement("div", { className: "iterate-fence-empty" }, t("\u672C\u6B21\u8FD0\u884C\u672A\u53D1\u73B0\u65B0\u95EE\u9898")),
    report.gate === null ? null : gateBlock(report.gate),
    compact ? null : findingsBlock(report.findings),
    defense,
    React2.createElement(ActionBar, { parsed, raw, deps })
  );
}
function GateCard(props) {
  const { gate, parsed, raw, deps } = props;
  return React2.createElement(
    "div",
    { className: "iterate-fence", "data-kind": "quality-gate", "data-verdict": gateTone(gate.status) },
    React2.createElement(
      "div",
      { className: "iterate-fence-head" },
      React2.createElement("span", { className: "iterate-fence-title" }, t("\u8D28\u91CF\u95F8\u95E8\u62A5\u544A")),
      React2.createElement(
        "span",
        { className: "iterate-fence-verdict", "data-tone": gateTone(gate.status) === "pass" ? "ok" : gateTone(gate.status) === "pending" ? "muted" : "warn" },
        gate.status || t("\u672A\u8BA1\u7B97")
      )
    ),
    React2.createElement(
      "div",
      { className: "iterate-fence-metrics" },
      metric(t("\u603B\u5206"), gate.score === null ? "\u2014" : String(gate.score), "score"),
      metric(t("\u9A8C\u8BC1\u901A\u8FC7\u7387"), gate.verificationPassRate === null ? "\u2014" : `${gate.verificationPassRate}%`, "rate"),
      metric(t("\u68C0\u67E5\u9879"), `${gate.passedChecks ?? 0}/${gate.totalChecks ?? 0}`, "checks")
    ),
    gateBlock(gate),
    React2.createElement(ActionBar, { parsed, raw, deps })
  );
}
function FallbackCard(props) {
  return React2.createElement(
    "div",
    { className: "iterate-fence", "data-kind": "fallback" },
    React2.createElement("div", { className: "iterate-fence-warn", role: "status" }, props.message),
    props.children === void 0 || props.children === null ? null : props.children
  );
}
function createReportFenceLayer(deps) {
  return function ReportFenceLayer(props) {
    useLang();
    const children = props.children;
    if (props.streaming === true) return children;
    const parsed = parseIterateFence(props.code);
    if (parsed.kind === "invalid") {
      return React2.createElement(FallbackCard, {
        message: tf("\u65E0\u6CD5\u89E3\u6790 iterate-report \u8D1F\u8F7D\uFF1A{a0}", { a0: parsed.error }),
        children
      });
    }
    if (parsed.kind === "unknown") {
      return React2.createElement(FallbackCard, {
        message: t("\u672A\u8BC6\u522B\u7684 iterate \u8D1F\u8F7D\uFF08\u5DF2\u56DE\u9000\u4E3A\u666E\u901A\u4EE3\u7801\u5757\uFF09"),
        children
      });
    }
    const raw = typeof props.code === "string" ? props.code.trim() : "";
    const compact = typeof props.meta === "string" && /\bcompact\b/i.test(props.meta);
    return parsed.kind === "run-report" ? React2.createElement(RunCard, { report: parsed.report, parsed, raw, compact, deps }) : React2.createElement(GateCard, { gate: parsed.gate, parsed, raw, deps });
  };
}
function registerReportFence(slots, deps) {
  const layer = createReportFenceLayer(deps);
  try {
    slots.inject(FENCE_SLOT, () => {
      try {
        slots.register(
          { name: FENCE_SLOT, key: FENCE_LANG, id: FENCE_LAYER_ID, order: 0 },
          layer
        );
      } catch {
      }
    });
    return true;
  } catch {
    return false;
  }
}

// src/client/user-actions.ts
var USER_ACTIONS = [
  {
    id: "iterate.preflight",
    zh: "\u9884\u68C0",
    en: "Preflight",
    tooltip: (lang) => lang === "zh" ? "\u590D\u5236\u9884\u68C0\u6307\u4EE4\uFF1A\u5F00\u8DD1\u524D\u68C0\u67E5\u9A8C\u8BC1\u547D\u4EE4\u3001Git\u3001\u5DE5\u4F5C\u533A\u3001\u9648\u65E7\u95E8\u7981\u4E0E\u65AD\u70B9\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\u5373\u53EF\uFF09" : "Copy preflight instruction: check validation commands, git, the tree, a stale gate and an interrupted checkpoint before you start (paste to the model)",
    // Shield with a check.
    icon: "M8 1.5 L14 3.5 V7.5 C14 11 11.3 13.4 8 14.8 C4.7 13.4 2 11 2 7.5 V3.5 Z",
    icon2: "M5.4 7.9 L7.2 9.7 L10.9 6.1"
  },
  {
    id: "iterate.recompute-gate",
    zh: "\u590D\u7B97\u95E8\u7981",
    en: "Recompute gate",
    tooltip: (lang) => lang === "zh" ? "\u590D\u5236\u590D\u7B97\u95E8\u7981\u6307\u4EE4\uFF1A\u4ECE\u5F53\u524D\u4F1A\u8BDD\u91CD\u7B97\u5E76\u6301\u4E45\u5316\u8D28\u91CF\u95E8\u7981\u8BC1\u4E66\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\u5373\u53EF\uFF09" : "Copy recompute-gate instruction: recompute and persist the quality-gate certificate from this session (paste to the model)",
    // Circular refresh arrow.
    icon: "M13.2 8 A5.2 5.2 0 1 1 8 2.8",
    icon2: "M8 1.2 L10.6 3.8 L8 6.4"
  },
  {
    id: "iterate.pull",
    zh: "\u62C9\u53D6\u5FEB\u7167",
    en: "Pull snapshot",
    tooltip: (lang) => lang === "zh" ? "\u590D\u5236\u62C9\u53D6\u5FEB\u7167\u6307\u4EE4\uFF1A\u4ECE\u78C1\u76D8\u62C9\u53D6 .iterate \u4EA7\u7269\u5230\u9762\u677F\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\u5373\u53EF\uFF09" : "Copy pull-snapshot instruction: pull the .iterate artifacts from disk into the panels (paste to the model)",
    // Download into a tray.
    icon: "M8 2 V10",
    icon2: "M4.8 6.8 L8 10 L11.2 6.8 M3 13 H13"
  }
];
function instructionForUserAction(id, computeInput) {
  switch (id) {
    case "iterate.preflight":
      return buildPreflightInstruction();
    case "iterate.recompute-gate":
      return buildQualityGateComputeInstruction(computeInput);
    case "iterate.pull":
      return buildDiskSnapshotInstruction();
  }
}

// src/client/session-cache.ts
var current2 = null;
var byId = /* @__PURE__ */ new Map();
var MAX_KEYED_SESSIONS = 64;
function evictOldestKeyed() {
  if (byId.size <= MAX_KEYED_SESSIONS) return;
  const oldest = byId.keys().next();
  if (!oldest.done) byId.delete(oldest.value);
}
var listeners2 = /* @__PURE__ */ new Set();
var version = 0;
function sessionIdOf(session) {
  if (!session || typeof session !== "object") return null;
  const s = session;
  const candidates = [s.sessionId, s.id, s.header, s.session];
  for (const c of candidates) {
    if (typeof c === "string" && c) return c;
    if (c && typeof c === "object") {
      const o = c;
      for (const k of ["sessionId", "id"]) {
        if (typeof o[k] === "string" && o[k]) return o[k];
      }
    }
  }
  return null;
}
function noteSession(session) {
  const id = sessionIdOf(session);
  let changed = false;
  if (id !== null && !Object.is(byId.get(id), session)) {
    byId.set(id, session);
    const before = byId.size;
    evictOldestKeyed();
    changed = true;
    if (byId.size < before) changed = true;
  }
  if (!Object.is(session, current2)) {
    current2 = session;
    changed = true;
  }
  if (!changed) return;
  version += 1;
  for (const listener of [...listeners2]) listener();
}
function primeSession(session) {
  const id = sessionIdOf(session);
  if (id !== null && !Object.is(byId.get(id), session)) {
    byId.set(id, session);
    evictOldestKeyed();
    version += 1;
  }
}
function readSessionVersion() {
  return version;
}
function readCachedSessions() {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  if (current2 !== null) {
    out.push(current2);
    seen.add(current2);
  }
  for (const s of byId.values()) {
    if (!seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}
function readSession() {
  return current2;
}
function readSessionById(id) {
  if (typeof id !== "string" || !id) return null;
  return byId.get(id) ?? null;
}
function subscribeSession(listener) {
  listeners2.add(listener);
  return () => {
    listeners2.delete(listener);
  };
}

// src/client/shortcuts.ts
var OBSERVATORY_SHORTCUT_ID = "iterate.open-observatory";
var DEFAULT_BINDING = { code: "KeyO", modifiers: ["primary", "shift"] };
var DEFAULT_PROFILES = [
  "desktop:macos",
  "desktop:windows",
  "desktop:linux",
  "web:macos",
  "web:windows",
  "web:linux"
];
var OBSERVATORY_DEFAULT_BINDINGS = Object.fromEntries(
  DEFAULT_PROFILES.map((profile) => [profile, DEFAULT_BINDING])
);
function buildObservatoryShortcutCommand(deps) {
  const label = () => deps.lang() === "zh" ? "\u6253\u5F00 iterate \u89C2\u6D4B\u53F0" : "Open iterate observatory";
  return {
    id: OBSERVATORY_SHORTCUT_ID,
    label,
    aliases: [],
    defaults: OBSERVATORY_DEFAULT_BINDINGS,
    regions: ["page", "editable", "terminal"],
    modals: [],
    resolve: () => ({ status: "handled", run: () => deps.openObservatory({}) })
  };
}
function registerIterateShortcuts(service, deps) {
  try {
    const dispose = service.register(buildObservatoryShortcutCommand(deps));
    let done = false;
    return () => {
      if (done) return;
      done = true;
      try {
        dispose();
      } catch {
      }
    };
  } catch (err) {
    if (typeof console !== "undefined" && typeof console.error === "function") {
      console.error("[iterate-ui] keyboard-command registration failed; continuing without it.", err);
    }
    return () => {
    };
  }
}

// src/client/context-menu.ts
var OBS_OPEN_EVENT = "iterate-plugin:open-observatory";
function openObservatory(detail) {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return false;
  try {
    window.dispatchEvent(new CustomEvent(OBS_OPEN_EVENT, { detail: detail ?? {} }));
    return true;
  } catch {
    return false;
  }
}
var LABELS2 = {
  "iterate.open-panel": { zh: "\u6253\u5F00 iterate \u8D28\u91CF\u6307\u6325\u4E2D\u5FC3", en: "Open iterate command center" },
  "iterate.preflight": { zh: "\u590D\u5236\u5F00\u8DD1\u9884\u68C0\u6307\u4EE4", en: "Copy preflight instruction" },
  "iterate.dry-run": { zh: "\u590D\u5236 dry-run \u5BA1\u67E5\u6307\u4EE4", en: "Copy dry-run review instruction" },
  "iterate.resume": { zh: "\u590D\u5236\u65AD\u70B9\u6062\u590D\u6307\u4EE4", en: "Copy checkpoint-resume instruction" },
  "iterate.pull": { zh: "\u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4", en: "Copy disk-snapshot pull instruction" },
  "iterate.review-file": { zh: "\u590D\u5236\u300C\u4EC5\u5BA1\u67E5\u6B64\u6587\u4EF6\u300D\u6307\u4EE4", en: 'Copy "review this file only" instruction' },
  "iterate.review-dir": { zh: "\u590D\u5236\u300C\u4EC5\u5BA1\u67E5\u6B64\u76EE\u5F55\u300D\u6307\u4EE4", en: 'Copy "review this directory only" instruction' }
};
function pick(id, lang) {
  const entry = LABELS2[id];
  if (!entry) return id;
  return lang === "zh" ? entry.zh : entry.en;
}
var COPY_FAILURE = {
  zh: "\u590D\u5236\u5931\u8D25\uFF1A\u526A\u8D34\u677F\u88AB\u62D2\u7EDD\u3002\u8BF7\u6539\u4E3A\u5728\u89C2\u6D4B\u53F0\u9762\u677F\u91CC\u7528\u540C\u4E00\u6307\u4EE4\u7684\u300C\u590D\u5236\u300D\u6309\u94AE\uFF0C\u6216\u624B\u52A8\u9009\u4E2D\u6307\u4EE4\u6587\u672C\u590D\u5236\u3002",
  en: 'Copy failed: clipboard denied. Use the matching "Copy" button in the observatory panel, or select the instruction text manually.'
};
function buildSessionMenuEntries(lang, opts) {
  return [
    { id: "iterate.open-panel", label: pick("iterate.open-panel", lang), openTab: "live" },
    { id: "iterate.preflight", label: pick("iterate.preflight", lang), separatorBefore: true },
    { id: "iterate.dry-run", label: pick("iterate.dry-run", lang) },
    { id: "iterate.resume", label: pick("iterate.resume", lang), disabled: opts?.hasCheckpoint === false },
    { id: "iterate.pull", label: pick("iterate.pull", lang), separatorBefore: true }
  ];
}
function buildFileMenuEntries(lang) {
  return [
    { id: "iterate.review-file", label: pick("iterate.review-file", lang) },
    { id: "iterate.open-panel", label: pick("iterate.open-panel", lang), openTab: "live" }
  ];
}
function buildDirectoryMenuEntries(lang) {
  return [
    { id: "iterate.review-dir", label: pick("iterate.review-dir", lang) },
    { id: "iterate.preflight", label: pick("iterate.preflight", lang), separatorBefore: true },
    { id: "iterate.open-panel", label: pick("iterate.open-panel", lang), openTab: "live" }
  ];
}
function toAction(entry, deps, lang) {
  const action = {
    id: entry.id,
    label: entry.label,
    danger: entry.danger,
    separatorBefore: entry.separatorBefore
  };
  if (entry.disabled) action.disabled = true;
  if (entry.openTab) {
    action.commandId = OBSERVATORY_SHORTCUT_ID;
    action.run = () => {
      deps.openPanel({ tab: entry.openTab });
      deps.notify(lang === "zh" ? "\u5DF2\u6253\u5F00 iterate \u89C2\u6D4B\u53F0\u3002" : "Iterate observatory opened.", true);
    };
    return action;
  }
  if (entry.instruction) {
    const text = entry.instruction;
    const failureLabel = COPY_FAILURE[lang];
    action.failureLabel = failureLabel;
    action.run = async () => {
      const ok = await deps.copy(text);
      if (!ok) throw new Error(failureLabel);
      deps.notify(lang === "zh" ? "\u6307\u4EE4\u5DF2\u590D\u5236\uFF0C\u7C98\u8D34\u7ED9\u6A21\u578B\u5373\u53EF\u3002" : "Instruction copied \u2014 paste it to the model.", true);
    };
  }
  return action;
}
function registerIterateContextMenus(service, deps, instructionByEntry) {
  const unregister = [];
  const register = (target, order, build) => {
    try {
      const dispose = service.register({
        id: `iterate-plugin.${target}`,
        target,
        order,
        resolve: (t2, _signal) => {
          const lang = getLang();
          return build(lang, t2).map((entry) => {
            const full = { ...entry, instruction: entry.instruction ?? instructionByEntry(entry.id) };
            return toAction(full, deps, lang);
          });
        }
      });
      unregister.push(dispose);
    } catch (err) {
      if (typeof console !== "undefined" && typeof console.error === "function") {
        console.error("[iterate-ui] context-menu registration failed for target", target, err);
      }
    }
  };
  register("session", 300, (_lang, t2) => {
    const target = t2;
    return buildSessionMenuEntries(getLang(), { hasCheckpoint: target?.value?.sessionId ? true : void 0 });
  });
  register("file", 300, (_lang, t2) => {
    const target = t2;
    return buildFileMenuEntries(getLang()).map((e) => ({
      ...e,
      instruction: e.id === "iterate.review-file" ? instructionByEntry(`file:${target?.value?.path ?? ""}${typeof target?.value?.line === "number" ? `:${target.value.line}` : ""}`) : e.instruction
    }));
  });
  register("directory", 300, (_lang, t2) => {
    const target = t2;
    return buildDirectoryMenuEntries(getLang()).map((e) => ({
      ...e,
      instruction: e.id === "iterate.review-dir" ? instructionByEntry(`dir:${target?.value?.path ?? ""}`) : e.instruction
    }));
  });
  return () => {
    for (const dispose of unregister.splice(0)) {
      try {
        dispose();
      } catch {
      }
    }
  };
}

// src/client/run-compare.ts
var RUN_BASELINE_VERSION = 1;
var RUN_BASELINE_STORAGE_KEY = "iterate.run-baseline";
function buildRunBaseline(input, savedAt) {
  const convergence = Array.isArray(input.convergence) ? input.convergence : [];
  const findings = (Array.isArray(input.findings) ? input.findings : []).filter(
    (f) => typeof f === "object" && f !== null
  );
  const fixes = (Array.isArray(input.fixes) ? input.fixes : []).filter(
    (f) => typeof f === "object" && f !== null
  );
  const validations = (Array.isArray(input.validations) ? input.validations : []).filter(
    (v) => typeof v === "object" && v !== null
  );
  let criticalHigh = 0;
  for (const f of findings) {
    const sev = String(f && f.severity || "").toLowerCase();
    if (sev === "critical" || sev === "high") criticalHigh += 1;
  }
  let fixed = 0;
  let failedFixes = 0;
  for (const x of fixes) {
    if (x && x.success === true) fixed += 1;
    else if (x && x.success === false) failedFixes += 1;
  }
  let passed = 0;
  for (const v of validations) {
    if (v && v.allowed === true) passed += 1;
  }
  const validationTotal = validations.length;
  const validationPassRate = validationTotal > 0 ? Math.round(passed / validationTotal * 100) : null;
  return {
    version: RUN_BASELINE_VERSION,
    savedAt,
    ...input.project ? { project: input.project } : {},
    ...input.mode ? { mode: input.mode } : {},
    rounds: convergence.length,
    findings: findings.length,
    criticalHigh,
    fixed,
    failedFixes,
    validationPassRate,
    validationTotal,
    qualityGateStatus: input.qualityGateStatus || null,
    qualityGateScore: typeof input.qualityGateScore === "number" ? input.qualityGateScore : null,
    stoppedReason: input.stoppedReason || null,
    convergence
  };
}
function parseRunBaseline(raw) {
  if (!raw) return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const b = parsed;
  if (b.version !== RUN_BASELINE_VERSION) return null;
  if (typeof b.savedAt !== "string" || b.savedAt.length === 0) return null;
  if (typeof b.findings !== "number" || !Number.isFinite(b.findings)) return null;
  const convergence = Array.isArray(b.convergence) ? b.convergence.filter((n) => typeof n === "number" && Number.isFinite(n)) : [];
  return {
    version: RUN_BASELINE_VERSION,
    savedAt: b.savedAt,
    ...typeof b.project === "string" && b.project ? { project: b.project } : {},
    ...typeof b.mode === "string" && b.mode ? { mode: b.mode } : {},
    rounds: typeof b.rounds === "number" && Number.isFinite(b.rounds) ? b.rounds : convergence.length,
    findings: b.findings,
    criticalHigh: typeof b.criticalHigh === "number" && Number.isFinite(b.criticalHigh) ? b.criticalHigh : 0,
    fixed: typeof b.fixed === "number" && Number.isFinite(b.fixed) ? b.fixed : 0,
    failedFixes: typeof b.failedFixes === "number" && Number.isFinite(b.failedFixes) ? b.failedFixes : 0,
    validationPassRate: typeof b.validationPassRate === "number" && Number.isFinite(b.validationPassRate) ? b.validationPassRate : null,
    validationTotal: typeof b.validationTotal === "number" && Number.isFinite(b.validationTotal) ? b.validationTotal : 0,
    qualityGateStatus: typeof b.qualityGateStatus === "string" && b.qualityGateStatus ? b.qualityGateStatus : null,
    qualityGateScore: typeof b.qualityGateScore === "number" && Number.isFinite(b.qualityGateScore) ? b.qualityGateScore : null,
    stoppedReason: typeof b.stoppedReason === "string" && b.stoppedReason ? b.stoppedReason : null,
    convergence
  };
}
function compareRuns(baseline, current3) {
  const num2 = (v) => typeof v === "number" && Number.isFinite(v) ? v : null;
  const rows = [
    { key: "rounds", baseline: num2(baseline.rounds), current: num2(current3.rounds), higherIsBetter: null },
    { key: "findings", baseline: num2(baseline.findings), current: num2(current3.findings), higherIsBetter: false },
    { key: "criticalHigh", baseline: num2(baseline.criticalHigh), current: num2(current3.criticalHigh), higherIsBetter: false },
    { key: "fixed", baseline: num2(baseline.fixed), current: num2(current3.fixed), higherIsBetter: true },
    { key: "failedFixes", baseline: num2(baseline.failedFixes), current: num2(current3.failedFixes), higherIsBetter: false },
    { key: "validationPassRate", baseline: num2(baseline.validationPassRate), current: num2(current3.validationPassRate), higherIsBetter: true },
    { key: "qualityGateScore", baseline: num2(baseline.qualityGateScore), current: num2(current3.qualityGateScore), higherIsBetter: true }
  ];
  return rows;
}
function buildRunCompareMarkdown(rows, labels) {
  const cell = (v) => v === null ? "\u2014" : String(v);
  const header = ["\u6307\u6807", "\u57FA\u51C6", "\u5F53\u524D", "\u53D8\u5316"].map((h) => labels[h] ?? h);
  const lines = [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`
  ];
  for (const row of rows) {
    const delta = row.baseline === null || row.current === null ? "\u2014" : String(row.current - row.baseline);
    lines.push(
      `| ${labels[row.key] ?? row.key} | ${cell(row.baseline)} | ${cell(row.current)} | ${delta} |`
    );
  }
  return lines.join("\n");
}

// src/client/index.ts
var React3 = require("react");
var name = "iterate-plugin";
var inject = ["slots", "theme"];
var PLUGIN_TAG = "iterate-ui";
var TRIAGE_STORAGE_PREFIX = "iterate.triage.";
var THEME_STORAGE_KEY = "iterate.theme.enabled";
var THEME_SOURCE = "iterate";
var ITERATE_TOKENS = {
  "--dsw-alias-bg-base": { light: "#FAF8F5", dark: "#171412" },
  "--dsw-alias-bg-layer-1": { light: "#FFFFFF", dark: "#1F1B17" },
  "--dsw-alias-bg-layer-2": { light: "#F4F1EA", dark: "#27221C" },
  "--dsw-alias-bg-overlay": { light: "rgba(255,255,255,0.96)", dark: "rgba(23,20,18,0.96)" },
  "--dsw-alias-border-l1": { light: "#E8E2D8", dark: "#332C25" },
  "--dsw-alias-border-l2": { light: "#DDD5C9", dark: "#3C342B" },
  "--dsw-alias-brand-primary": { light: "#B45309", dark: "#F59E0B" },
  "--dsw-alias-label-primary": { light: "#1C1917", dark: "#F5F0EA" },
  "--dsw-alias-label-secondary": { light: "#57534E", dark: "#A9A29B" },
  "--dsw-alias-state-error-primary": { light: "#DC2626", dark: "#F87171" },
  "--dsw-alias-state-success-primary": { light: "#15803D", dark: "#4ADE80" },
  "--dsw-alias-state-warn-primary": { light: "#D97706", dark: "#FBBF24" },
  "--dsw-specific-sidebar-fill": { light: "#F5F2EC", dark: "#14110E" }
};
var ITERATE_CSS = `
[data-iterate-root] { box-sizing: border-box; font-family: var(--dsw-font-sans, system-ui, sans-serif); }
[data-iterate-root] * , [data-iterate-root] *::before, [data-iterate-root] *::after { box-sizing: border-box; }

.iterate-dashboard {
  display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 8px 14px; margin: 6px 0;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  font-size: 12px; color: var(--dsw-alias-label-primary);
}
.iterate-round-badge {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 3px 10px; border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);
  color: var(--dsw-alias-brand-primary); font-weight: 600; white-space: nowrap;
}
.iterate-round-badge[data-pulse] { animation: iterate-pulse 700ms ease-out; }
@keyframes iterate-pulse {
  0% { transform: scale(1); box-shadow: 0 0 0 0 color-mix(in srgb, var(--dsw-alias-brand-primary) 60%, transparent); }
  50% { transform: scale(1.12); box-shadow: 0 0 0 6px color-mix(in srgb, var(--dsw-alias-brand-primary) 0%, transparent); }
  100% { transform: scale(1); box-shadow: 0 0 0 0 transparent; }
}
.iterate-progress { flex: 1 1 120px; min-width: 120px; height: 6px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.iterate-progress-fill { height: 100%; border-radius: 999px; background: var(--dsw-alias-brand-primary); transition: width 300ms ease; }
.iterate-metric { display: inline-flex; align-items: center; gap: 5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.iterate-sev-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.iterate-dim-badge {
  padding: 2px 8px; border-radius: 6px;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary); font-size: 11px; white-space: nowrap;
}

.iterate-triage { margin: 10px 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
.iterate-triage-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.iterate-triage-hint { font-size: 11px; font-weight: 400; color: var(--dsw-alias-label-secondary); }
.iterate-finding { padding: 10px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.iterate-finding:last-child { border-bottom: none; }
.iterate-finding-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.iterate-finding-file { font-family: var(--dsw-font-mono, ui-monospace, monospace); color: var(--dsw-alias-label-primary); }
.iterate-finding-summary { margin-top: 4px; font-size: 12px; color: var(--dsw-alias-label-primary); line-height: 1.5; }
.iterate-finding-actions { display: flex; gap: 6px; margin-top: 8px; }
.iterate-vbtn {
  padding: 3px 10px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary);
  font-size: 11px; cursor: pointer;
}
.iterate-vbtn[data-active="keep"] { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); }
.iterate-vbtn[data-active="skip"] { border-color: var(--dsw-alias-state-warn-primary); color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); }
.iterate-vbtn[data-active="ignore"] { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); }
.iterate-triage-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 10px 14px; background: var(--dsw-alias-bg-layer-2); font-size: 11px; color: var(--dsw-alias-label-secondary); }
.iterate-btn {
  padding: 4px 10px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 11px; cursor: pointer;
}
.iterate-btn[data-primary] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.iterate-btn[data-copied] { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); }
.iterate-btn[data-failed], .iterate-cmd[data-failed] { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
.iterate-payload { width: 100%; margin-top: 8px; padding: 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11px; white-space: pre-wrap; }

.iterate-stats { margin: 10px 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 12px 14px; }
.iterate-stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(90px, 1fr)); gap: 8px; margin-top: 8px; }
.iterate-stat { padding: 8px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); text-align: center; }
.iterate-stat-num { font-size: 18px; font-weight: 700; color: var(--dsw-alias-label-primary); }
.iterate-stat-label { font-size: 10px; color: var(--dsw-alias-label-secondary); margin-top: 2px; }

.iterate-capsule {
  position: fixed; bottom: 24px; right: 24px; z-index: 9999;
  padding: 8px 14px; border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary); font-size: 12px; box-shadow: 0 4px 16px rgba(0,0,0,0.15);
  animation: iterate-fadein 200ms ease-out; pointer-events: auto;
}
@keyframes iterate-fadein { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }

.iterate-settings { display: flex; flex-direction: column; gap: 12px; padding: 4px 2px 12px; }
.iterate-settings-title { font-size: 14px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.iterate-settings-desc { font-size: 12px; color: var(--dsw-alias-label-secondary); margin-top: 3px; line-height: 1.5; }
.iterate-chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-secondary); }

/* Filter bar + batch toolbar (triage) */
.iterate-filter { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-secondary); }
.iterate-filter-select { padding: 4px 8px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 11px; }
.iterate-filter-search { padding: 4px 8px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 11px; min-width: 140px; }
.iterate-filter-search::placeholder { color: var(--dsw-alias-label-secondary); }
.iterate-filter-count { margin-left: auto; white-space: nowrap; }
.iterate-filter-chip { padding: 3px 9px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; cursor: pointer; }
@media (hover: hover) { .iterate-filter-chip:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); } }
.iterate-filter-chip[data-active] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); font-weight: 600; }
.iterate-filter-clear { padding: 3px 9px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent); color: var(--dsw-alias-state-warn-primary); background: transparent; font-size: 11px; cursor: pointer; }
@media (hover: hover) { .iterate-filter-clear:hover { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent); } }
.iterate-batch { display: flex; align-items: center; gap: 6px; padding: 8px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-secondary); }
.iterate-batch-label { margin-right: 2px; }
.iterate-batch-btn { padding: 3px 8px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; cursor: pointer; }
@media (hover: hover) { .iterate-batch-btn:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); } }
.iterate-finding[data-selected] { outline: 1px solid var(--dsw-alias-brand-primary); outline-offset: -1px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent); }

/* Trend chart (inline SVG) */
.iterate-trend { display: flex; align-items: flex-end; gap: 3px; height: 26px; padding: 2px 0; }
.iterate-trend-bar { width: 6px; border-radius: 2px 2px 0 0; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 70%, var(--dsw-alias-bg-layer-2)); }
.iterate-trend-bar[data-hot] { background: var(--dsw-alias-brand-primary); }

/* History panel */
.iterate-history { margin: 10px 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
.iterate-history-body { padding: 10px 14px; }
.iterate-history-table { width: 100%; border-collapse: collapse; font-size: 11px; color: var(--dsw-alias-label-primary); }
.iterate-history-table th { text-align: left; font-weight: 600; color: var(--dsw-alias-label-secondary); padding: 4px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.iterate-history-table td { padding: 4px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.iterate-history-table tr:last-child td { border-bottom: none; }
.iterate-history-num { font-weight: 600; }
.iterate-history-trendline { margin-top: 10px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.iterate-completion { margin-top: 8px; padding: 6px 10px; border-radius: 8px; font-size: 11px; }
.iterate-completion[data-ok] { border: 1px solid var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); }
.iterate-completion[data-warn] { border: 1px solid var(--dsw-alias-state-warn-primary); color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent); }
.iterate-capsule[data-ok] { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); }
.iterate-chip[data-ok] { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); }
.iterate-batch-check { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; cursor: pointer; }
.iterate-batch-check input { margin: 0; cursor: pointer; }

/* Meta-review verdict banner (dry-run closing result) */
.iterate-verdict { margin: 10px 0; padding: 10px 14px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 12px; color: var(--dsw-alias-label-primary); }
.iterate-verdict-tag { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-weight: 600; white-space: nowrap; }
.iterate-verdict-tag[data-ok] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent); }
.iterate-verdict-tag[data-warn] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); }
.iterate-verdict-detail { display: inline-flex; align-items: center; gap: 10px; flex-wrap: wrap; color: var(--dsw-alias-label-secondary); }
.iterate-verdict-item { white-space: nowrap; }
.iterate-verdict-item b { color: var(--dsw-alias-label-primary); font-weight: 600; }

/* Settings page redesign: grouped cards + switch + code blocks. */
.iterate-settings { display: flex; flex-direction: column; gap: 14px; padding: 6px 2px 16px; }
.iterate-scard { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 14px 16px; }
.iterate-scard-head { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
.iterate-scard-title { font-size: 14px; font-weight: 650; color: var(--dsw-alias-label-primary); letter-spacing: -0.01em; }
.iterate-scard-desc { font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-secondary); margin-top: 4px; }
.iterate-scard-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

/* Status pill */
.iterate-pill { display: inline-flex; align-items: center; gap: 7px; padding: 3px 11px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent); }
.iterate-pill-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }

/* Interruption / resume + attachment chips (dashboard) */
.iterate-chip-resume { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, transparent); }
.iterate-chip-images { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }
/* Live workflow-phase chip (dashboard) */
.iterate-chip-phase { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 14%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-label-secondary) 26%, transparent); }
.iterate-chip-phase[data-live] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent); }

/* v3.0: task_mode indicator chip */
.iterate-chip-taskmode { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.iterate-chip-taskmode[data-mode="code"] { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }
.iterate-chip-taskmode[data-mode="iterate"] { color: #B45309; background: color-mix(in srgb, #B45309 12%, transparent); border: 1px solid color-mix(in srgb, #B45309 28%, transparent); }

/* v3.0: Quality gate status */
.iterate-gate { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.iterate-gate[data-status="pass"] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent); }
.iterate-gate[data-status="fail"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent); }
.iterate-gate[data-status="pending"] { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-label-secondary) 28%, transparent); }
.iterate-gate[data-status="warn"] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, transparent); }

/* v3.0: Experience bank hit highlight */
.iterate-exp-hit { display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px; border-radius: 6px; background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent); font-size: 11px; color: var(--dsw-alias-state-success-primary); }
.iterate-exp-hit b { font-weight: 600; }

/* v3.0: Defense event type badges */
.iterate-defense-badge { display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.iterate-defense-badge[data-type="precondition_failed"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent); }
.iterate-defense-badge[data-type="rollback"] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, transparent); }
.iterate-defense-badge[data-type="invariant_violated"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent); }
.iterate-defense-badge[data-type="assumption_falsified"] { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }

/* v3.0: Command buttons */
.iterate-cmd { padding: 4px 10px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 11px; cursor: pointer; font-weight: 500; }
@media (hover: hover) { .iterate-cmd:hover { background: var(--dsw-alias-bg-layer-2); } }
.iterate-cmd[data-primary] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.iterate-cmd[data-danger] { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); color: var(--dsw-alias-state-error-primary); }
.iterate-cmd:disabled { opacity: 0.5; cursor: not-allowed; }

/* v3.0: Dimension score bar */
.iterate-dim-score { display: flex; align-items: center; gap: 6px; font-size: 11px; }
.iterate-dim-score-bar { width: 60px; height: 6px; border-radius: 3px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.iterate-dim-score-fill { height: 100%; border-radius: 3px; transition: width 300ms ease; }
.iterate-dim-score-fill[data-status="pass"] { background: var(--dsw-alias-state-success-primary); }
.iterate-dim-score-fill[data-status="warn"] { background: var(--dsw-alias-state-warn-primary); }
.iterate-dim-score-fill[data-status="fail"] { background: var(--dsw-alias-state-error-primary); }

/* Accessibility-switch toggle */
.iterate-switch { position: relative; width: 42px; height: 24px; border-radius: 999px; padding: 0; cursor: pointer; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); transition: background-color 160ms ease, border-color 160ms ease; }
.iterate-switch:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.iterate-switch-knob { position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: var(--dsw-alias-label-secondary); transition: transform 160ms ease, background-color 160ms ease; }
.iterate-switch[data-on] { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.iterate-switch[data-on] .iterate-switch-knob { transform: translateX(18px); background: #FFFFFF; }

/* Shared keyboard focus ring for every iterate interactive control */
.iterate-btn:focus-visible, .iterate-vbtn:focus-visible, .iterate-batch-btn:focus-visible,
.iterate-filter-select:focus-visible, .iterate-filter-search:focus-visible,
.iterate-finding:focus-visible, .iterate-switch:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px;
}

/* Dashboard empty/onboarding state */
.iterate-dashboard-empty { opacity: 0.75; }
.iterate-empty-hint { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.iterate-dashboard-launch { display: inline-flex; align-items: center; gap: 6px; }

/* v3.21: empty-composer inline run hint (dsh 0.2.3-alpha.1 placeholder slot) */
.iterate-composer-hint {
  font-size: 13px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
  white-space: normal;
}

/* v3.21: session panel-toggle run indicator (status dot / \u2713) */
.iterate-session-indicator {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 10px;
  height: 10px;
  font-size: 10px;
  line-height: 1;
  border-radius: 50%;
  color: transparent;
  background: var(--dsw-alias-brand-primary);
  /* Pulse softly while a run is live so the toggle reads as "something is
     happening" without stealing attention. */
  animation: iterate-indicator-pulse 2.4s ease-in-out infinite;
}
.iterate-session-indicator[data-run-state='converged'] {
  color: var(--dsw-alias-state-success-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 18%, transparent);
  animation: none;
}
.iterate-session-indicator[data-run-state='active'] {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, transparent);
  animation: none;
}
@keyframes iterate-indicator-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}
@media (prefers-reduced-motion: reduce) {
  .iterate-session-indicator { animation: none; }
}

/* v3.24: iterate actions on the user message that starts a turn
   (conversation.chat.user-actions). Compact icon buttons matching the host's
   message action row; the tooltip carries the bilingual label. */
.iterate-user-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.iterate-user-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
}
@media (hover: hover) {
  .iterate-user-action:hover {
    background: var(--dsw-alias-background-hover);
    color: var(--dsw-alias-label-primary);
  }
}
.iterate-user-action:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.iterate-user-action[data-copied] {
  color: var(--dsw-alias-state-success-primary);
}
.iterate-user-action[data-copy-error] {
  color: var(--dsw-alias-state-error-primary);
}

/* Convergence-completed progress fill */
.iterate-progress-fill-done { background: var(--dsw-alias-state-success-primary); }

/* Batch scope segmented control */
.iterate-batch-scope { opacity: 0.6; }
.iterate-batch-scope-on { opacity: 1; border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary); }

/* Overflow dimension chip */
.iterate-dim-more { opacity: 0.7; font-style: italic; }

/* Button variants */
.iterate-btn[data-ghost] { background: transparent; }
.iterate-btn[data-danger] { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); color: var(--dsw-alias-state-error-primary); background: transparent; }
@media (hover: hover) { .iterate-btn[data-danger]:hover { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); } }
.iterate-btn[data-confirm] { border-color: var(--dsw-alias-state-error-primary); color: #FFFFFF; background: var(--dsw-alias-state-error-primary); }

/* Collapsible guide / status code blocks */
.iterate-guide { margin-top: 4px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; overflow: hidden; background: var(--dsw-alias-bg-layer-2); }
.iterate-guide-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; background: var(--dsw-alias-bg-layer-2); border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 12px; color: var(--dsw-alias-label-secondary); }
.iterate-guide-body { padding: 12px 14px; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11.5px; line-height: 1.75; white-space: pre-wrap; color: var(--dsw-alias-label-primary); max-height: 260px; overflow: auto; }

/* \u2500\u2500 Runtime observatory panel \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */
.iterate-obs { margin: 6px 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); overflow: hidden; font-size: 12px; color: var(--dsw-alias-label-primary); }
.iterate-obs-head { display: flex; align-items: center; gap: 10px; padding: 8px 14px; cursor: pointer; border-bottom: 1px solid var(--dsw-alias-border-l1); flex-wrap: wrap; }
.iterate-obs-head[data-closed] { border-bottom: none; }
.iterate-obs-title { font-weight: 650; }
.iterate-obs-badge { display: inline-flex; align-items: center; gap: 6px; padding: 2px 10px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); color: var(--dsw-alias-brand-primary); font-size: 11px; font-weight: 600; white-space: nowrap; }
.iterate-obs-badge[data-live] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); }
.iterate-obs-head-meta { margin-left: auto; font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.iterate-obs-tabs { display: flex; gap: 4px; padding: 8px 14px 0; flex-wrap: wrap; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.iterate-obs-tab { padding: 4px 10px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; cursor: pointer; }
.iterate-obs-tab[data-active] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.iterate-obs-body { padding: 12px 14px; max-height: 460px; overflow: auto; }
.iterate-obs-block { border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; overflow: hidden; margin-bottom: 8px; }
.iterate-obs-block:last-child { margin-bottom: 0; }
.iterate-obs-block-head { display: flex; align-items: center; gap: 8px; padding: 7px 10px; background: var(--dsw-alias-bg-layer-2); border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-primary); flex-wrap: wrap; }
.iterate-obs-block-head[data-click] { cursor: pointer; }
.iterate-obs-block-body { padding: 8px 10px; }
.iterate-obs-chip { display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px; border-radius: 6px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
/* Gap #6: validation / gate status colors (pass=green, fail=red). */
.iterate-obs-chip[data-status="pass"], .iterate-obs-badge[data-status="pass"] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent); }
.iterate-obs-chip[data-status="fail"], .iterate-obs-badge[data-status="fail"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent); }
.iterate-obs-row[data-status="fail"] { color: var(--dsw-alias-state-error-primary); }
.iterate-obs-row[data-highlight] { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent); border-radius: 6px; padding-left: 6px; padding-right: 6px; border-bottom-color: transparent; font-weight: 600; }
/* Gap #13: cross-round comparison table. */
.iterate-obs-table { width: 100%; border-collapse: collapse; font-size: 11px; }
.iterate-obs-table th, .iterate-obs-table td { text-align: left; padding: 5px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); white-space: nowrap; }
.iterate-obs-table th { color: var(--dsw-alias-label-secondary); font-weight: 600; }
.iterate-obs-table td { color: var(--dsw-alias-label-primary); }
.iterate-obs-msg { padding: 2px 0; color: var(--dsw-alias-label-secondary); line-height: 1.5; font-size: 11px; word-break: break-word; }
.iterate-obs-file { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 10.5px; color: var(--dsw-alias-label-secondary); word-break: break-all; }
.iterate-obs-bar { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--dsw-alias-label-secondary); flex-wrap: wrap; }
.iterate-obs-bar b { color: var(--dsw-alias-label-primary); font-weight: 600; }
.iterate-obs-mono { font-family: var(--dsw-font-mono, ui-monospace, monospace); }
.iterate-obs-code { padding: 6px 8px; margin-top: 4px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 10.5px; color: var(--dsw-alias-label-secondary); white-space: pre-wrap; word-break: break-all; }
.iterate-obs-input { width: 100%; padding: 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 11px; resize: vertical; }
.iterate-obs-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.iterate-obs-input::placeholder { color: var(--dsw-alias-label-secondary); }
.iterate-obs-empty { font-size: 11px; color: var(--dsw-alias-label-secondary); padding: 8px 0; }
.iterate-obs-row { display: flex; align-items: center; gap: 8px; padding: 5px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-secondary); flex-wrap: wrap; }
.iterate-obs-row:last-child { border-bottom: none; }
.iterate-obs-livebadge { display: inline-flex; align-items: center; gap: 4px; padding: 1px 7px; border-radius: 6px; border: 1px solid currentColor; background: color-mix(in srgb, currentColor 10%, transparent); font-size: 10.5px; font-weight: 600; white-space: nowrap; }

/* v3.20 \u2014 evidence viewers: F4 inline diff + F6 command output. Read-only
   code surfaces, so they stay monospace, scroll vertically, and wrap long
   tokens instead of forcing the panel wide (390px viewport safe). */
.iterate-val-item { border-bottom: 1px solid var(--dsw-alias-border-l1); }
.iterate-val-item:last-child { border-bottom: none; }
.iterate-val-item > .iterate-obs-row { border-bottom: none; }
.iterate-obs-output { margin-top: 6px; }
.iterate-diff-wrap { margin-top: 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; overflow: hidden; }
.iterate-diff-meta { display: flex; align-items: center; gap: 8px; padding: 4px 8px; background: var(--dsw-alias-bg-layer-2); border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 10.5px; color: var(--dsw-alias-label-secondary); flex-wrap: wrap; }
.iterate-diff-stat { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-weight: 600; }
.iterate-diff-stat[data-kind="add"] { color: var(--dsw-alias-state-success-primary); }
.iterate-diff-stat[data-kind="del"] { color: var(--dsw-alias-state-error-primary); }
.iterate-diff {
  margin: 0; padding: 6px 8px; max-height: 320px; overflow: auto;
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 10.5px; line-height: 1.45;
  white-space: normal; tab-size: 2;
}
.iterate-diff-line { display: block; white-space: pre-wrap; overflow-wrap: anywhere; padding: 0 2px; border-left: 2px solid transparent; }
.iterate-diff-line[data-kind="add"] { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border-left-color: var(--dsw-alias-state-success-primary); }
.iterate-diff-line[data-kind="del"] { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); border-left-color: var(--dsw-alias-state-error-primary); }
.iterate-diff-line[data-kind="hunk"] { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); }
.iterate-diff-line[data-kind="meta"] { color: var(--dsw-alias-label-secondary); font-style: italic; }
@media (max-width: 480px) {
  .iterate-diff { max-height: 240px; font-size: 10px; }
  .iterate-diff-meta { gap: 6px; }
}

/* v3.19 \u2014 iterate-report chat fence card (dsh 0.2.2-rc.2 keyed fence slot).
   Renders in the chat flow where the raw JSON fence used to appear. Density is
   tuned for a conversation column: one header row, one metric row, at most
   three findings. Every color is a dsw token (or color-mix of one), so the
   card follows light/dark and custom themes. */
.iterate-fence {
  margin: 6px 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1); padding: 10px 12px;
  font-size: 12px; color: var(--dsw-alias-label-primary); max-width: 100%; overflow: hidden;
}
.iterate-fence-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.iterate-fence-title { font-weight: 650; }
.iterate-fence-project {
  font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11px;
  color: var(--dsw-alias-label-secondary); max-width: 46ch; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap;
}
.iterate-fence-mode { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.iterate-fence-verdict { display: inline-flex; align-items: center; padding: 1px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.iterate-fence-verdict[data-tone="ok"] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 13%, transparent); }
.iterate-fence-verdict[data-tone="warn"] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 13%, transparent); }
.iterate-fence-verdict[data-tone="muted"] { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 13%, transparent); }
.iterate-fence-metrics { display: flex; align-items: baseline; gap: 14px; flex-wrap: wrap; margin-top: 8px; }
.iterate-fence-metric { display: inline-flex; align-items: baseline; gap: 5px; white-space: nowrap; }
.iterate-fence-metric-label { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.iterate-fence-metric-value { font-size: 13px; color: var(--dsw-alias-label-primary); }
.iterate-fence-mix { margin-top: 4px; font-size: 11px; color: var(--dsw-alias-label-secondary); font-family: var(--dsw-font-mono, ui-monospace, monospace); }
.iterate-fence-empty { margin-top: 4px; font-size: 11px; color: var(--dsw-alias-state-success-primary); }
.iterate-fence-gate { margin-top: 8px; padding: 7px 9px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); }
.iterate-fence-gate-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.iterate-fence-gate-label { font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.iterate-fence-gate-status { padding: 1px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 600; }
.iterate-fence-gate-status[data-status="pass"] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 13%, transparent); }
.iterate-fence-gate-status[data-status="warn"] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 13%, transparent); }
.iterate-fence-gate-status[data-status="fail"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 13%, transparent); }
.iterate-fence-gate-status[data-status="pending"] { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 13%, transparent); }
.iterate-fence-gate-meta { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.iterate-fence-gate-fail { margin-top: 4px; font-size: 11px; color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; }
.iterate-fence-dims { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
.iterate-fence-dim { display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1); font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.iterate-fence-dim-score { font-weight: 600; }
.iterate-fence-dim-score[data-status="pass"] { color: var(--dsw-alias-state-success-primary); }
.iterate-fence-dim-score[data-status="warn"] { color: var(--dsw-alias-state-warn-primary); }
.iterate-fence-dim-score[data-status="fail"] { color: var(--dsw-alias-state-error-primary); }
.iterate-fence-findings { margin-top: 8px; display: flex; flex-direction: column; gap: 4px; }
.iterate-fence-finding { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.iterate-fence-sev { flex-shrink: 0; padding: 0 6px; border-radius: 5px; font-size: 10px; font-weight: 700; text-transform: uppercase; }
.iterate-fence-sev[data-sev="critical"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 15%, transparent); }
.iterate-fence-sev[data-sev="high"] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 15%, transparent); }
.iterate-fence-sev[data-sev="medium"] { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, transparent); }
.iterate-fence-sev[data-sev="low"] { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 15%, transparent); }
.iterate-fence-loc { flex-shrink: 0; max-width: 28ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.iterate-fence-summary { min-width: 0; overflow-wrap: anywhere; color: var(--dsw-alias-label-primary); }
.iterate-fence-more { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.iterate-fence-defense { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.iterate-fence-actions { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
.iterate-fence-btn {
  padding: 3px 9px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
  font-size: 11px; cursor: pointer;
}
.iterate-fence-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.iterate-fence-btn[data-copied] { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); }
.iterate-fence-btn[data-failed] { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
.iterate-fence-warn {
  margin-bottom: 6px; padding: 4px 8px; border-radius: 6px; font-size: 11px;
  color: var(--dsw-alias-state-warn-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent);
  overflow-wrap: anywhere;
}
@media (max-width: 480px) {
  .iterate-fence { padding: 8px 10px; }
  .iterate-fence-project { max-width: 100%; }
  .iterate-fence-metrics { gap: 10px; }
  .iterate-fence-actions { gap: 4px; }
}

/* v3.18 \u2014 dsh-responsive-ui compliance (mobile / touch, see .agents/skills/dsh-responsive-ui) */
/* \xA71 minimum viewport: 390 CSS px, no unintended horizontal scroll. A mono JSON
   instruction can carry an unbreakable token; wrap it instead of forcing width. */
.iterate-payload { overflow-wrap: anywhere; }
.iterate-obs-mono, .iterate-obs-code { max-width: 100%; }
@media (max-width: 480px) {
  .iterate-progress { min-width: 0; flex-basis: 100%; }
  .iterate-filter-search { min-width: 0; flex: 1 1 140px; }
  .iterate-obs-head { padding: 8px 10px; }
  .iterate-triage-foot, .iterate-filter { padding: 8px 10px; }
}
/* \xA79 input floor: a coarse pointer must not trip iOS Safari's focus zoom. */
@media (pointer: coarse) {
  .iterate-filter-search, .iterate-filter-select, .iterate-obs-input { font-size: 16px; }
}

/* v3.27 \u2014 inline verdict badge in the tool-call row accessory seat
   (dsh 0.4.1-alpha.1 tool.call.annotation slot). One compact line, never
   taller than the row; truncates instead of forcing the chat column wide. */
.iterate-tool-annotation {
  display: inline-flex; align-items: center; max-width: 260px; height: 18px;
  padding: 0 7px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary);
  font-size: 11px; font-weight: 600; line-height: 16px; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis; vertical-align: middle;
}
.iterate-tool-annotation[data-tone="ok"] {
  color: var(--dsw-alias-state-success-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent);
}
.iterate-tool-annotation[data-tone="warn"] {
  color: var(--dsw-alias-state-warn-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent);
}
.iterate-tool-annotation[data-tone="bad"] {
  color: var(--dsw-alias-state-error-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
}
.iterate-tool-annotation[data-tone="info"] {
  color: var(--dsw-alias-brand-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
}
@media (max-width: 480px) {
  .iterate-tool-annotation { max-width: 160px; }
}
`;
function log(...args) {
  if (typeof console !== "undefined" && typeof console.error === "function") {
    console.error(`[${PLUGIN_TAG}]`, ...args);
  }
}
function createStorage() {
  try {
    const testKey = "__iterate_storage_test__";
    window.localStorage.setItem(testKey, "1");
    window.localStorage.removeItem(testKey);
    return {
      get(key) {
        return window.localStorage.getItem(key);
      },
      set(key, value) {
        window.localStorage.setItem(key, value);
      },
      remove(key) {
        window.localStorage.removeItem(key);
      },
      keys() {
        return Object.keys(window.localStorage);
      }
    };
  } catch {
    const mem = /* @__PURE__ */ new Map();
    return {
      get(key) {
        return mem.has(key) ? mem.get(key) : null;
      },
      set(key, value) {
        mem.set(key, value);
      },
      remove(key) {
        mem.delete(key);
      },
      keys() {
        return [...mem.keys()];
      }
    };
  }
}
function removeStorageByPrefix(prefix) {
  if (!storage2) return 0;
  let removed = 0;
  try {
    for (const key of storage2.keys()) {
      if (key.startsWith(prefix)) {
        storage2.remove(key);
        removed++;
      }
    }
  } catch (err) {
    log("failed to clear storage prefix", prefix, err);
  }
  return removed;
}
function useSessionSnapshot() {
  return React3.useSyncExternalStore(subscribeSession, readSession, readSession);
}
function useSessionById(id) {
  return React3.useSyncExternalStore(
    subscribeSession,
    () => readSessionById(id),
    () => readSessionById(id)
  );
}
function withLang(Component) {
  return function LangScoped(props) {
    useLang();
    return React3.createElement(Component, props);
  };
}
function copyText(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => false
    );
  }
  return Promise.resolve(false);
}
function downloadTextFile(filename, text, mime = "application/json;charset=utf-8") {
  if (typeof document === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") return false;
  try {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 0);
    return true;
  } catch {
    return false;
  }
}
var SEVERITY_KEYS = ["critical", "high", "medium", "low"];
function coerceSeverity(severity) {
  return SEVERITY_KEYS.includes(severity ?? "") ? severity : "low";
}
function severityColor(severity) {
  return SEVERITY_COLOR[coerceSeverity(severity)];
}
function severityLabel(severity) {
  return SEVERITY_LABEL[coerceSeverity(severity)];
}
function formatConfigValue(value) {
  if (typeof value === "string") return value;
  if (value === void 0) return "\u2014";
  if (value === null) return "null";
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
function parenthesize(label) {
  return getLang() === "en" ? ` (${label})` : `\uFF08${label}\uFF09`;
}
function runStatusText(live, manifest) {
  if (live) return t("\u8FD0\u884C\u4E2D");
  const reason = manifest && typeof manifest.stoppedReason === "string" ? manifest.stoppedReason : "";
  return reason ? stoppedReasonLabel(reason, getLang()) : t("\u5DF2\u7ED3\u675F");
}
function readSlots(ctx) {
  if (ctx && ctx.slots && typeof ctx.slots.inject === "function" && typeof ctx.slots.register === "function") {
    return ctx.slots;
  }
  const raw = ctx && typeof ctx.get === "function" ? ctx.get("slots", false) : void 0;
  if (raw && typeof raw.inject === "function" && typeof raw.register === "function") {
    return raw;
  }
  return void 0;
}
function readTheme(ctx) {
  if (ctx && ctx.theme && typeof ctx.theme.overrideTokens === "function") {
    return ctx.theme;
  }
  const raw = ctx && typeof ctx.get === "function" ? ctx.get("theme", false) : void 0;
  if (raw && typeof raw.overrideTokens === "function") {
    return raw;
  }
  return void 0;
}
function readContextMenus(ctx) {
  if (!ctx || typeof ctx.get !== "function") return void 0;
  const raw = ctx.get("contextMenus", false);
  if (!raw || typeof raw !== "object") return void 0;
  const svc = raw;
  if (typeof svc.register !== "function") return void 0;
  if (typeof svc.notify !== "function") return void 0;
  return svc;
}
function readShortcuts(ctx) {
  if (!ctx || typeof ctx.get !== "function") return void 0;
  const raw = ctx.get("shortcuts", false);
  if (!raw || typeof raw !== "object") return void 0;
  const svc = raw;
  if (typeof svc.register !== "function") return void 0;
  return svc;
}
function sessionIdOfSession(session) {
  if (!session || typeof session !== "object") return null;
  const s = session;
  const candidates = [
    s.sessionId,
    s.id,
    s.header,
    s.session
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c) return c;
    if (c && typeof c === "object") {
      const o = c;
      for (const k of ["sessionId", "id"]) {
        if (typeof o[k] === "string" && o[k]) return o[k];
      }
    }
  }
  return null;
}
var slotsSvc = void 0;
var themeSvc = void 0;
var storage2 = null;
var themeDisposer = null;
var themeListener = null;
var themeEnabled = true;
var menuDisposer = null;
var shortcutDisposer = null;
var roundPulseListeners = [];
function emitRoundPulse(round, converged) {
  const payload = { round, converged: converged === true };
  for (const fn of roundPulseListeners.slice()) fn(payload);
}
function applyThemeSkin() {
  if (!themeSvc || typeof themeSvc.overrideTokens !== "function") return;
  clearThemeSkin();
  themeDisposer = themeSvc.overrideTokens(THEME_SOURCE, ITERATE_TOKENS);
}
function clearThemeSkin() {
  if (themeDisposer) {
    try {
      themeDisposer();
    } catch (err) {
      log("theme disposer failed", err);
    }
    themeDisposer = null;
  }
}
function registerThemeListener(ctx) {
  if (typeof ctx.on !== "function") return;
  if (themeListener) {
    try {
      themeListener();
    } catch {
    }
    themeListener = null;
  }
  const off = ctx.on("theme/change", () => {
    if (themeEnabled) applyThemeSkin();
  });
  themeListener = typeof off === "function" ? off : null;
  if (typeof ctx.effect === "function") {
    ctx.effect(() => {
      if (themeListener) {
        try {
          themeListener();
        } catch {
        }
        themeListener = null;
      }
    });
  }
}
function setThemeEnabled(enabled) {
  themeEnabled = enabled;
  if (storage2) storage2.set(THEME_STORAGE_KEY, enabled ? "1" : "0");
  if (enabled) applyThemeSkin();
  else clearThemeSkin();
}
function latestReport(session) {
  if (!session) return null;
  const raw = scanSessionForReport(session) || findReportInObject(session, void 0, 24);
  return raw ? normalizeReport(raw) : null;
}
function TrendChart({ points }) {
  if (!points || points.length === 0) return null;
  const max = trendMax(points);
  const bars = points.map(
    (p) => React3.createElement("div", {
      key: p.round,
      className: "iterate-trend-bar",
      "data-hot": p.count > 0 ? "" : void 0,
      title: tf(`Round {a0}\uFF1A{a1} \u9879`, { a0: p.round, a1: p.count }),
      style: { height: `${Math.max(4, Math.round(p.count / max * 24))}px` }
    })
  );
  const summary = points.map((p) => `Round ${p.round}: ${p.count}`).join(", ");
  return React3.createElement("div", {
    className: "iterate-trend",
    role: "img",
    "aria-label": tf(`\u5404\u8F6E\u53D1\u73B0\u6570\u91CF\u8D8B\u52BF\uFF1A{a0}`, { a0: summary })
  }, ...bars);
}
function StartIterationButton() {
  const [copied, setCopied] = React3.useState(null);
  const [failed, setFailed] = React3.useState(null);
  const timers = React3.useRef([]);
  React3.useEffect(
    () => () => {
      for (const t2 of timers.current) clearTimeout(t2);
      timers.current = [];
    },
    []
  );
  const copy = (key, text) => {
    copyText(text).then((ok) => {
      if (ok) {
        setFailed(null);
        setCopied(key);
        const t2 = window.setTimeout(() => setCopied((cur) => cur === key ? null : cur), 1600);
        timers.current.push(t2);
      } else {
        setCopied(null);
        setFailed(key);
      }
    });
  };
  const btn = (key, label, command, primary, title) => React3.createElement("button", {
    key,
    className: "iterate-cmd",
    "data-primary": primary ? "" : void 0,
    "data-copied": copied === key ? "" : void 0,
    "data-failed": failed === key ? "" : void 0,
    onClick: () => copy(key, command),
    title
  }, copied === key ? t("\u5DF2\u590D\u5236") : failed === key ? t("\u590D\u5236\u5931\u8D25") : label);
  return React3.createElement(
    "span",
    { className: "iterate-dashboard-launch" },
    btn("start-full", t("\u5B8C\u6574\u8FED\u4EE3"), START_INSTRUCTIONS.full, true, t("\u590D\u5236\u542F\u52A8\u6307\u4EE4\uFF1A\u5B8C\u6574\u300C\u5BA1\u67E5 \u2192 \u4FEE\u590D \u2192 \u9A8C\u8BC1 \u2192 \u590D\u76D8\u300D\u95ED\u73AF\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\u5373\u53EF\uFF09")),
    btn("start-review", t("\u4EC5\u8BC4\u5BA1"), START_INSTRUCTIONS.reviewOnly, false, t("\u590D\u5236\u542F\u52A8\u6307\u4EE4\uFF1A\u53EA\u5BA1\u67E5\u4E0D\u4FEE\u6539\uFF08dry-run\uFF09\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\u5373\u53EF\uFF09"))
  );
}
function ConvergenceDashboard(props) {
  const [pulseKey, setPulseKey] = React3.useState(0);
  const session = props && props.session ? props.session : null;
  React3.useEffect(() => {
    noteSession(session);
  }, [session]);
  primeSession(session);
  const report = latestReport(session);
  const pulseSeenRef = React3.useRef(null);
  React3.useEffect(() => {
    if (!report) return;
    const cur = getCurrentRound(report);
    const key = hashReport(report) + ":" + String(cur);
    if (pulseSeenRef.current === null) {
      pulseSeenRef.current = key;
      return;
    }
    if (pulseSeenRef.current === key) return;
    pulseSeenRef.current = key;
    const conv = report.convergence;
    emitRoundPulse(cur, conv?.converged === true);
    setPulseKey((k) => k + 1);
  }, [report && hashReport(report) + ":" + getCurrentRound(report)]);
  if (!report) {
    const runState = dashboardRunState(latestTranscript(session));
    if (runState.state === "running") {
      return React3.createElement(
        "div",
        { "data-iterate-root": "", "data-iterate": "dashboard", "data-run-state": "running", className: "iterate-dashboard iterate-dashboard-empty" },
        React3.createElement("span", { className: "iterate-round-badge", "data-live": "" }, t("\u8FD0\u884C\u4E2D")),
        React3.createElement(
          "span",
          { className: "iterate-empty-hint" },
          tf(`\u7B2C {a0} \u8F6E\u8FDB\u884C\u4E2D{a1}\u2014\u2014\u9996\u8F6E\u6C47\u603B\u62A5\u544A\u843D\u5730\u540E\uFF0C\u8FD9\u91CC\u4F1A\u663E\u793A\u6536\u655B\u8FDB\u5EA6\u4E0E\u53D1\u73B0\u7EDF\u8BA1\u3002`, { a0: String(runState.round), a1: runState.phase ? tf(` \xB7 \u9636\u6BB5\u300C{a0}\u300D`, { a0: runState.phase }) : "" })
        )
        // No start button while a run is active.
      );
    }
    if (runState.state === "done") {
      return React3.createElement(
        "div",
        { "data-iterate-root": "", "data-iterate": "dashboard", "data-run-state": "done", className: "iterate-dashboard iterate-dashboard-empty" },
        React3.createElement("span", { className: "iterate-round-badge" }, t("\u5DF2\u7ED3\u675F")),
        React3.createElement(
          "span",
          { className: "iterate-empty-hint" },
          tf(`\u4E0A\u6B21\u8FED\u4EE3\u5728\u7B2C {a0} \u8F6E\u540E\u505C\u6B62{a1}\uFF0C\u4F46\u6CA1\u6709\u53EF\u5C55\u793A\u7684\u6C47\u603B\u62A5\u544A\u3002`, { a0: String(runState.round), a1: runState.stoppedReason ? parenthesize(stoppedReasonLabel(runState.stoppedReason, getLang())) : "" })
        ),
        React3.createElement(StartIterationButton, null)
      );
    }
    return React3.createElement(
      "div",
      { "data-iterate-root": "", "data-iterate": "dashboard", "data-run-state": "empty", className: "iterate-dashboard iterate-dashboard-empty" },
      React3.createElement("span", { className: "iterate-round-badge" }, "iterate"),
      React3.createElement("span", { className: "iterate-empty-hint" }, t("\u8FD0\u884C\u4E00\u6B21\u8BC4\u5BA1\u540E\uFF0C\u8FD9\u91CC\u4F1A\u663E\u793A\u6536\u655B\u8FDB\u5EA6\u4E0E\u53D1\u73B0\u7EDF\u8BA1\u3002")),
      React3.createElement(StartIterationButton, null)
    );
  }
  const round = getCurrentRound(report);
  const total = getTotalRounds(report);
  const progress = computeConvergenceProgress(report);
  const stats = severityStats(report);
  const dims = groupByDimension(report);
  const trend = computeTrendMetrics(report);
  const resumeCount = scanSessionForResume(session);
  const imageCount = countSessionImages(session);
  const resumeChip = resumeCount > 0 ? React3.createElement("span", {
    className: "iterate-chip-resume",
    key: "resume",
    title: t("\u672C\u6B21\u8FED\u4EE3\u4ECE\u4E0A\u4E00\u6B21\u4E2D\u65AD\u7684\u65AD\u70B9\u7EE7\u7EED\u6267\u884C")
  }, tf(`\u5DF2\u4E2D\u65AD\u6062\u590D \xD7{a0}`, { a0: String(resumeCount) })) : null;
  const imageChip = imageCount > 0 ? React3.createElement("span", {
    className: "iterate-chip-images",
    key: "images",
    title: t("\u4F1A\u8BDD\u4E2D\u68C0\u6D4B\u5230\u7528\u6237\u9644\u5E26\u7684\u56FE\u7247\uFF0C\u8BC4\u5BA1\u5C06\u4F5C\u4E3A\u89C6\u89C9\u8BC1\u636E\u53C2\u8003")
  }, tf(`\u9644\u4EF6\u56FE\u7247 {a0}`, { a0: String(imageCount) })) : null;
  const transcript = latestTranscript(session);
  const phase = transcript ? latestPhase(transcript.phases) : "";
  const liveChip = transcript && phase ? React3.createElement("span", {
    className: "iterate-chip-phase",
    key: "phase",
    "data-live": transcript.active === true ? "" : void 0,
    title: transcript.active === true ? tf(`\u5F53\u524D\u5904\u4E8E\u300C{a0}\u300D\u9636\u6BB5\uFF08\u8FD0\u884C\u4E2D\uFF09`, { a0: phase }) : tf(`\u6700\u8FD1\u4E00\u6B21\u6267\u884C\u505C\u7559\u5728\u300C{a0}\u300D\u9636\u6BB5\uFF08\u5DF2\u7ED3\u675F\uFF09`, { a0: phase })
  }, `${phase} \xB7 ${runStatusText(transcript.active === true, transcript)}`) : null;
  const taskModeTranscript = latestTranscript(session);
  const taskMode = taskModeTranscript?.taskMode;
  const taskModeChip = taskMode ? React3.createElement("span", {
    className: "iterate-chip-taskmode",
    key: "taskmode",
    "data-mode": taskMode,
    title: taskMode === "code" ? t("\u4EE3\u7801\u6A21\u5F0F\uFF1A\u76F4\u63A5\u4FEE\u6539\u6587\u4EF6") : t("\u8FED\u4EE3\u6A21\u5F0F\uFF1A\u5BA1\u67E5-\u4FEE\u590D\u5FAA\u73AF")
  }, taskMode === "code" ? "\u25CF code" : "\u25CF iterate") : null;
  const dimNames = Object.keys(dims);
  const dimBadges = dimNames.slice(0, 6).map(
    (dim) => React3.createElement(
      "span",
      { key: dim, className: "iterate-dim-badge" },
      `${dim} \xB7 ${dims[dim]?.length ?? 0}`
    )
  );
  const overflow = dimNames.length - 6;
  if (overflow > 0) {
    dimBadges.push(
      React3.createElement(
        "span",
        { key: "+more", className: "iterate-dim-badge iterate-dim-more", title: dimNames.slice(6).join(", ") },
        tf(`+{a0} \u66F4\u591A`, { a0: overflow })
      )
    );
  }
  const mode = report.mode;
  const summary = report.summary;
  const isNormal = mode === "normal";
  const fixCount = isNormal && summary && typeof summary.fixedCount === "number" ? summary.fixedCount : null;
  const fixBadge = fixCount !== null ? React3.createElement("span", {
    className: "iterate-metric",
    key: "fixes",
    title: t("\u672C\u8F6E\u5DF2\u5E94\u7528\u7684\u539F\u5B50\u4FEE\u590D\u6570\uFF08\u6B63\u5E38\u6A21\u5F0F\uFF09")
  }, `${String(fixCount)} fixes`) : null;
  const converged = report.convergence && report.convergence.converged === true;
  const convChip = converged ? React3.createElement("span", {
    className: "iterate-chip-resume",
    key: "converged",
    title: t("\u5BA1\u67E5\u5DF2\u6536\u655B\uFF1A\u6700\u540E\u4E00\u8F6E\u672A\u53D1\u73B0\u65B0\u95EE\u9898")
  }, t("\u2713 \u5DF2\u6536\u655B")) : null;
  const sevMetric = (key, label) => React3.createElement(
    "span",
    { className: "iterate-metric", key, title: label },
    React3.createElement("span", { className: "iterate-sev-dot", style: { background: SEVERITY_COLOR[key] } }),
    `${label} ${String(stats[key])}`
  );
  return React3.createElement(
    "div",
    { "data-iterate-root": "", "data-iterate": "dashboard", className: "iterate-dashboard" },
    React3.createElement(
      "span",
      { className: "iterate-round-badge", "data-pulse": pulseKey > 0 ? "" : void 0, key: `round-${round}` },
      `Round ${round} / ${total}`
    ),
    React3.createElement(
      "div",
      { className: "iterate-progress" },
      React3.createElement("div", {
        className: converged ? "iterate-progress-fill iterate-progress-fill-done" : "iterate-progress-fill",
        style: { width: `${progress}%` }
      })
    ),
    convChip,
    sevMetric("critical", "CRIT"),
    sevMetric("high", "HIGH"),
    sevMetric("medium", "MED"),
    sevMetric("low", "LOW"),
    fixBadge,
    resumeChip,
    imageChip,
    liveChip,
    taskModeChip,
    React3.createElement(TrendChart, { points: trend.points }),
    ...dimBadges
  );
}
function StatsCard(props) {
  const report = props.report;
  const [showHistory, setShowHistory] = React3.useState(false);
  const stats = severityStats(report);
  const total = stats.critical + stats.high + stats.medium + stats.low;
  const rows = [
    { label: "Critical", value: stats.critical, color: SEVERITY_COLOR.critical },
    { label: "High", value: stats.high, color: SEVERITY_COLOR.high },
    { label: "Medium", value: stats.medium, color: SEVERITY_COLOR.medium },
    { label: "Low", value: stats.low, color: SEVERITY_COLOR.low }
  ].map(
    (r) => React3.createElement(
      "div",
      { key: r.label, className: "iterate-stat" },
      React3.createElement("div", { className: "iterate-stat-num", style: { color: r.color } }, String(r.value)),
      React3.createElement("div", { className: "iterate-stat-label" }, r.label)
    )
  );
  const history = buildRoundHistory(report);
  const trend = computeTrendMetrics(report);
  const historyRows = history.map(
    (h) => React3.createElement(
      "tr",
      { key: h.round },
      React3.createElement("td", { className: "iterate-history-num" }, `Round ${h.round}`),
      React3.createElement("td", {}, String(h.count)),
      React3.createElement("td", { style: { color: SEVERITY_COLOR.critical } }, String(h.critical)),
      React3.createElement("td", { style: { color: SEVERITY_COLOR.high } }, String(h.high)),
      React3.createElement("td", { style: { color: SEVERITY_COLOR.medium } }, String(h.medium)),
      React3.createElement("td", { style: { color: SEVERITY_COLOR.low } }, String(h.low))
    )
  );
  const trendLine = tf(`\u9996\u8F6E {a0} \u2192 \u672B\u8F6E {a1} \u9879\uFF0C\u964D\u5E45 {a2}%{a3}`, { a0: trend.firstRound, a1: trend.lastRound, a2: trend.reductionPercent, a3: trend.converged ? t("\uFF0C\u5DF2\u6536\u655B") : "" });
  const completion = buildCompletionSummary(report, getLang());
  return React3.createElement(
    "div",
    { "data-iterate-root": "", "data-iterate": "stats", className: "iterate-stats" },
    React3.createElement(
      "div",
      { className: "iterate-triage-head" },
      React3.createElement("span", {}, t("Iterate \xB7 \u6536\u655B\u7EDF\u8BA1")),
      React3.createElement(
        "span",
        { className: "iterate-triage-hint" },
        `Round ${getCurrentRound(report)}/${getTotalRounds(report)} \xB7 ${total} findings \xB7 ${report.convergence && report.convergence.converged ? t("\u5DF2\u6536\u655B") : t("\u672A\u6536\u655B")}`
      )
    ),
    React3.createElement("div", { className: "iterate-stats-grid" }, ...rows),
    React3.createElement("div", { className: "iterate-completion", "data-ok": trend.converged ? "" : void 0, "data-warn": trend.converged ? void 0 : "" }, completion),
    React3.createElement(
      "div",
      { className: "iterate-triage-foot", style: { marginTop: 8, borderRadius: 8 } },
      React3.createElement("span", {}, trendLine),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-primary": showHistory ? "" : void 0,
        onClick: () => setShowHistory((v) => !v)
      }, showHistory ? t("\u6536\u8D77\u5386\u53F2") : t("\u5386\u53F2 / \u8D8B\u52BF"))
    ),
    showHistory ? React3.createElement(
      "div",
      { className: "iterate-history-body" },
      React3.createElement(
        "table",
        { className: "iterate-history-table" },
        React3.createElement(
          "thead",
          {},
          React3.createElement(
            "tr",
            {},
            React3.createElement("th", {}, t("\u8F6E\u6B21")),
            React3.createElement("th", {}, t("\u53D1\u73B0")),
            React3.createElement("th", { style: { color: SEVERITY_COLOR.critical } }, "CRIT"),
            React3.createElement("th", { style: { color: SEVERITY_COLOR.high } }, "HIGH"),
            React3.createElement("th", { style: { color: SEVERITY_COLOR.medium } }, "MED"),
            React3.createElement("th", { style: { color: SEVERITY_COLOR.low } }, "LOW")
          )
        ),
        React3.createElement("tbody", {}, ...historyRows)
      ),
      React3.createElement(
        "div",
        { className: "iterate-history-trendline" },
        React3.createElement(TrendChart, { points: trend.points })
      )
    ) : null
  );
}
function TriagePanel(props) {
  const report = props.report;
  const findings = report.findings || [];
  const storageKey = TRIAGE_STORAGE_PREFIX + hashReport(report);
  const [verdicts, setVerdicts] = React3.useState(() => {
    const initial = buildTriageState(report);
    const saved = storage2 ? storage2.get(storageKey) : null;
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          for (const key of Object.keys(initial)) {
            if (parsed[key] === "keep" || parsed[key] === "skip" || parsed[key] === "ignore") {
              initial[key] = parsed[key];
            }
          }
        }
      } catch {
      }
    }
    return initial;
  });
  const [payload, setPayload] = React3.useState(null);
  const [copied, setCopied] = React3.useState(false);
  const [filter, setFilter] = React3.useState({ severities: [], dimensions: [], search: "" });
  const [selected, setSelected] = React3.useState(null);
  const [selectAll, setSelectAll] = React3.useState(false);
  const [cmdCopied, setCmdCopied] = React3.useState(null);
  const [cmdFailed, setCmdFailed] = React3.useState(null);
  const cmdTimers = React3.useRef([]);
  React3.useEffect(() => () => {
    for (const t2 of cmdTimers.current) clearTimeout(t2);
    cmdTimers.current = [];
  }, []);
  const copyWithFeedback = (text, key) => {
    copyText(text).then((ok) => {
      if (ok) {
        setCmdFailed(null);
        setCmdCopied(key);
        cmdTimers.current.push(window.setTimeout(() => setCmdCopied((cur) => cur === key ? null : cur), 1600));
      } else {
        setCmdCopied(null);
        setCmdFailed(key);
        setPayload(text);
      }
    });
  };
  React3.useEffect(() => {
    if (storage2) storage2.set(storageKey, JSON.stringify(verdicts));
  }, [storageKey, verdicts]);
  const setVerdict = (index, verdict) => {
    setVerdicts((prev) => ({ ...prev, [String(index)]: verdict }));
  };
  const { filtered, indices } = filterFindingsWithIndices(findings, filter);
  const indicesKey = indices.join(",");
  const options = buildFilterOptions(findings);
  const isFilterActive = filter.severities.length > 0 || filter.dimensions.length > 0 || filter.search !== "";
  const setSeverityFilter = (value) => setFilter((f) => ({ ...f, severities: value ? [value] : [] }));
  const setDimensionFilter = (value) => setFilter((f) => ({ ...f, dimensions: value ? [value] : [] }));
  const setSearchFilter = (value) => setFilter((f) => ({ ...f, search: value }));
  const clearFilter = () => setFilter({ severities: [], dimensions: [], search: "" });
  const allIndices = allVerdictKeys(verdicts);
  const batchTarget = selectAll ? allIndices : indices;
  const applyBatch = (verdict) => {
    setVerdicts((prev) => batchSetVerdict(prev, batchTarget, verdict));
  };
  const doResetVerdicts = () => {
    setVerdicts((prev) => setAllVerdicts(prev, "keep"));
    setSelectAll(false);
  };
  const rootRef = React3.useRef(null);
  React3.useEffect(() => {
    const doc = typeof document !== "undefined" ? document : null;
    if (!doc) return;
    const onKeyDown = (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const t2 = ev.target;
      if (t2 && (t2.tagName === "INPUT" || t2.tagName === "TEXTAREA" || t2.tagName === "SELECT")) return;
      if (t2 && typeof t2.isContentEditable === "boolean" && t2.isContentEditable) return;
      const rootEl = rootRef.current;
      if (!rootEl) return;
      const activeEl = doc.activeElement;
      if (!activeEl) return;
      if (activeEl !== rootEl && !(typeof rootEl.contains === "function" && rootEl.contains(activeEl))) return;
      const verdict = keyToVerdict(ev.key);
      if (verdict && selected !== null && indices.includes(selected)) {
        ev.preventDefault();
        setVerdict(selected, verdict);
        const pos = indices.indexOf(selected);
        const nextIdx = indices[pos + 1];
        if (nextIdx !== void 0) setSelected(nextIdx);
        return;
      }
      if (ev.key === "ArrowDown" && indices.length > 0) {
        ev.preventDefault();
        const pos = selected === null ? -1 : indices.indexOf(selected);
        setSelected(indices[Math.min(pos + 1, indices.length - 1)] ?? null);
        return;
      }
      if (ev.key === "ArrowUp" && indices.length > 0) {
        ev.preventDefault();
        const pos = selected === null ? 0 : indices.indexOf(selected);
        setSelected(indices[Math.max(pos - 1, 0)] ?? null);
      }
    };
    doc.addEventListener("keydown", onKeyDown);
    return () => doc.removeEventListener("keydown", onKeyDown);
  }, [selected, indicesKey]);
  const ignored = collectIgnoredEntries(verdicts, findings);
  const ignoredCount = ignored.length;
  const counts = countVerdicts(verdicts);
  const doApproveArchitecturalFix = () => {
    const cmd = buildArchitecturalFixInstruction(findings);
    if (!cmd) return;
    copyWithFeedback(cmd, "approve-arch");
  };
  const doTriggerNewRound = () => {
    const cmd = t("\u8BF7\u7EE7\u7EED\u6267\u884C\u4E0B\u4E00\u8F6E\u8FED\u4EE3\u5BA1\u67E5");
    copyWithFeedback(cmd, "new-round");
  };
  const doRollbackToCheckpoint = () => {
    const cmd = t("\u8BF7\u56DE\u6EDA\u4E0A\u4E00\u8F6E\u8FED\u4EE3\u7684\u4FEE\u590D\uFF1A\u8C03\u7528 `iterate_history` \u67E5\u770B\u672C\u8F6E fix id\uFF0C\u518D\u7528 `iterate_rollback` \u9010\u4E2A\u64A4\u9500\u8FD9\u4E9B\u4FEE\u590D");
    copyWithFeedback(cmd, "rollback");
  };
  const assignScopeIndices = selectAll ? allIndices : indices;
  const fixableFindings = assignScopeIndices.filter((i) => (verdicts[String(i)] || "keep") === "keep").map((i) => findings[i]).filter((f) => !!f);
  const doAssignFindings = () => {
    if (fixableFindings.length === 0) return;
    const cmd = buildAssignFixesInstruction(fixableFindings);
    if (!cmd) return;
    copyWithFeedback(cmd, "assign");
  };
  const doExportTriage = () => {
    const text = buildTriageExport(verdicts, findings, getLang());
    if (!text) return;
    setPayload(text);
    copyWithFeedback(text, "export");
  };
  const doCopyYaml = () => {
    const yaml = toKnownIntentionalYaml(ignored);
    if (!yaml) return;
    copyText(yaml).then((ok) => {
      if (ok) {
        setCopied(true);
        cmdTimers.current.push(window.setTimeout(() => setCopied(false), 1600));
      } else {
        setPayload(yaml);
        setCmdFailed("yaml");
      }
    });
  };
  const doBuildInstruction = () => {
    const text = buildApplyInstruction(ignored);
    if (!text) return;
    setPayload(text);
    copyWithFeedback(text, "apply");
  };
  const doReadback = () => {
    const text = buildTriageReadbackInstruction();
    setPayload(text);
    copyWithFeedback(text, "readback");
  };
  const doRemoveInstruction = () => {
    const text = buildRemoveInstruction(ignored);
    if (!text) return;
    setPayload(text);
    copyWithFeedback(text, "remove");
  };
  const doClearInstruction = () => {
    const text = buildClearInstruction();
    setPayload(text);
    copyWithFeedback(text, "clear");
  };
  const rowPairs = [];
  for (let i = 0; i < filtered.length; i++) {
    const idx = indices[i];
    const f = filtered[i];
    if (typeof idx === "number" && f) rowPairs.push({ index: idx, finding: f });
  }
  const rows = rowPairs.map(({ index, finding }) => {
    const severity = finding.severity || "low";
    const verdict = verdicts[String(index)] || "keep";
    const isSelected = selected === index;
    const btn = (label, value, title) => React3.createElement(
      "button",
      {
        key: value,
        className: "iterate-vbtn",
        "data-active": verdict === value ? value : void 0,
        "aria-pressed": verdict === value,
        title,
        onClick: () => setVerdict(index, value)
      },
      label
    );
    return React3.createElement(
      "div",
      {
        key: String(index),
        className: "iterate-finding",
        "data-selected": isSelected ? "" : void 0,
        role: "option",
        "aria-selected": isSelected,
        tabIndex: 0,
        onClick: () => setSelected(index),
        onFocus: () => setSelected(index),
        onKeyDown: (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setSelected(index);
          }
        }
      },
      React3.createElement(
        "div",
        { className: "iterate-finding-meta" },
        React3.createElement("span", { className: "iterate-sev-dot", style: { background: severityColor(severity) } }),
        React3.createElement("span", {}, severityLabel(severity)),
        React3.createElement("span", { className: "iterate-finding-file" }, String(finding.file || "?")),
        finding.line ? React3.createElement("span", {}, `:${finding.line}`) : null,
        React3.createElement("span", {}, String(finding.dimension || ""))
      ),
      React3.createElement("div", { className: "iterate-finding-summary" }, String(finding.summary || "")),
      React3.createElement(
        "div",
        { className: "iterate-finding-actions" },
        btn(t("y \u4FEE\u590D"), "keep", t("\u4FDD\u7559\u8BE5 finding\uFF0C\u8FDB\u5165\u4FEE\u590D")),
        btn(t("n \u8DF3\u8FC7"), "skip", t("\u8DF3\u8FC7\u8BE5 finding")),
        btn(t("a \u5DF2\u77E5\u6709\u610F"), "ignore", t("\u6807\u8BB0\u4E3A\u5DF2\u77E5\u6709\u610F\u5E76\u5199\u5165 known_intentional"))
      )
    );
  });
  return React3.createElement(
    "div",
    { ref: rootRef, "data-iterate-root": "", "data-iterate": "triage", className: "iterate-triage" },
    React3.createElement(
      "div",
      { className: "iterate-triage-head" },
      React3.createElement("span", { role: "heading", "aria-level": 3 }, tf(`Iterate \xB7 Findings \u5206\u8BCA ({a0}/{a1})`, { a0: filtered.length, a1: findings.length })),
      React3.createElement("span", { className: "iterate-triage-hint" }, t("y=\u4FEE\u590D \xB7 n=\u8DF3\u8FC7 \xB7 a=\u5DF2\u77E5\u6709\u610F \xB7 \u2191/\u2193 \u9009\u62E9"))
    ),
    React3.createElement(
      "div",
      { className: "iterate-filter" },
      React3.createElement(
        "select",
        { className: "iterate-filter-select", value: filter.severities[0] || "", onChange: (e) => setSeverityFilter(e.target.value), "aria-label": t("\u6309\u4E25\u91CD\u5EA6\u7B5B\u9009") },
        React3.createElement("option", { value: "" }, t("\u5168\u90E8\u4E25\u91CD\u5EA6")),
        ...options.severities.map(
          (s) => React3.createElement("option", { key: s.value, value: s.value }, `${severityLabel(s.value)} (${s.count})`)
        )
      ),
      React3.createElement(
        "select",
        { className: "iterate-filter-select", value: filter.dimensions[0] || "", onChange: (e) => setDimensionFilter(e.target.value), "aria-label": t("\u6309\u7EF4\u5EA6\u7B5B\u9009") },
        React3.createElement("option", { value: "" }, t("\u5168\u90E8\u7EF4\u5EA6")),
        ...options.dimensions.map(
          (d) => React3.createElement("option", { key: d.value, value: d.value }, `${d.value} (${d.count})`)
        )
      ),
      React3.createElement("input", {
        className: "iterate-filter-search",
        type: "search",
        placeholder: t("\u641C\u7D22\u6587\u4EF6 / \u6458\u8981\u2026"),
        "aria-label": t("\u641C\u7D22\u6587\u4EF6\u6216\u6458\u8981"),
        value: filter.search,
        onChange: (e) => setSearchFilter(e.target.value)
      }),
      React3.createElement(
        "span",
        { className: "iterate-filter-count" },
        isFilterActive ? React3.createElement("button", { className: "iterate-batch-btn", onClick: clearFilter }, tf(`\u6E05\u9664\u7B5B\u9009\uFF08\u663E\u793A {a0}\uFF09`, { a0: filtered.length })) : tf(`\u5171 {a0} \u9879`, { a0: findings.length })
      )
    ),
    React3.createElement(
      "div",
      { className: "iterate-batch" },
      React3.createElement("span", { className: "iterate-batch-label" }, t("\u6279\u91CF\u4F5C\u7528\u4E8E\uFF1A")),
      React3.createElement("button", {
        className: selectAll ? "iterate-batch-btn iterate-batch-scope" : "iterate-batch-btn iterate-batch-scope iterate-batch-scope-on",
        onClick: () => setSelectAll(false),
        title: t("\u6279\u91CF\u6309\u94AE\u4EC5\u4F5C\u7528\u4E8E\u5F53\u524D\u7B5B\u9009\u53EF\u89C1\u7684 findings")
      }, tf(`\u53EF\u89C1 {a0}`, { a0: indices.length })),
      React3.createElement("button", {
        className: selectAll ? "iterate-batch-btn iterate-batch-scope iterate-batch-scope-on" : "iterate-batch-btn iterate-batch-scope",
        onClick: () => setSelectAll(true),
        title: t("\u6279\u91CF\u6309\u94AE\u4F5C\u7528\u4E8E\u5168\u90E8 findings")
      }, tf(`\u5168\u90E8 {a0}`, { a0: allIndices.length })),
      React3.createElement("button", { className: "iterate-batch-btn", onClick: () => applyBatch("keep"), "aria-label": t("\u6279\u91CF\u8BBE\u4E3A y\uFF1A\u4FEE\u590D"), title: t("\u628A\u5F53\u524D\u8303\u56F4\u5185\u5168\u90E8 finding \u8BBE\u4E3A y\uFF08\u4FEE\u590D\uFF09") }, "y"),
      React3.createElement("button", { className: "iterate-batch-btn", onClick: () => applyBatch("skip"), "aria-label": t("\u6279\u91CF\u8BBE\u4E3A n\uFF1A\u8DF3\u8FC7"), title: t("\u628A\u5F53\u524D\u8303\u56F4\u5185\u5168\u90E8 finding \u8BBE\u4E3A n\uFF08\u8DF3\u8FC7\uFF09") }, "n"),
      React3.createElement("button", { className: "iterate-batch-btn", onClick: () => applyBatch("ignore"), "aria-label": t("\u6279\u91CF\u8BBE\u4E3A a\uFF1A\u5DF2\u77E5\u6709\u610F"), title: t("\u628A\u5F53\u524D\u8303\u56F4\u5185\u5168\u90E8 finding \u8BBE\u4E3A a\uFF08\u5DF2\u77E5\u6709\u610F\uFF09") }, "a"),
      React3.createElement("button", { className: "iterate-batch-btn", onClick: doResetVerdicts, title: t("\u628A\u6240\u6709\u5224\u5B9A\u6062\u590D\u4E3A\u9ED8\u8BA4 y\uFF08\u4FEE\u590D\uFF09") }, t("\u91CD\u7F6E"))
    ),
    React3.createElement("div", {
      className: "iterate-triage-list",
      role: "listbox",
      "aria-label": t("\u5206\u8BCA findings \u5217\u8868")
    }, ...rows),
    React3.createElement(
      "div",
      { className: "iterate-triage-foot" },
      React3.createElement("span", {}, tf(`y {a0} \xB7 n {a1} \xB7 a {a2} \xB7 \u5F85\u5199\u56DE known_intentional\uFF1A{a3} \u6761`, { a0: counts.keep, a1: counts.skip, a2: counts.ignore, a3: ignoredCount })),
      React3.createElement(
        "span",
        { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
        // Gap #7: the apply instruction (safe path) is PRIMARY; the raw YAML
        // is demoted to an explicit "just the snippet" escape hatch.
        React3.createElement("button", {
          className: "iterate-btn",
          "data-primary": "",
          "data-copied": cmdCopied === "apply" ? "" : void 0,
          "data-failed": cmdFailed === "apply" ? "" : void 0,
          onClick: doBuildInstruction,
          disabled: ignoredCount === 0,
          title: ignoredCount === 0 ? t("\u5F53\u524D\u6CA1\u6709\u6807\u8BB0\u4E3A\u300C\u5DF2\u77E5\u6709\u610F\u300D\u7684 finding") : t("\u590D\u5236\u5E94\u7528\u6307\u4EE4\uFF1A\u7C98\u8D34\u540E\u6A21\u578B\u4F1A\u8C03\u7528 iterate_triage apply\uFF08\u6821\u9A8C\u3001\u53BB\u91CD\u3001\u5199\u5165\u524D\u5907\u4EFD\u3001\u5931\u8D25\u81EA\u52A8\u56DE\u6EDA\uFF09")
        }, cmdCopied === "apply" ? t("\u5DF2\u590D\u5236") : cmdFailed === "apply" ? t("\u590D\u5236\u5931\u8D25") : tf(`\u751F\u6210\u5E94\u7528\u6307\u4EE4{a0}`, { a0: ignoredCount > 0 ? `\uFF08${ignoredCount}\uFF09` : "" })),
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": copied ? "" : void 0,
          "data-failed": cmdFailed === "yaml" ? "" : void 0,
          onClick: doCopyYaml,
          disabled: ignoredCount === 0,
          title: ignoredCount === 0 ? t("\u5F53\u524D\u6CA1\u6709\u6807\u8BB0\u4E3A\u300C\u5DF2\u77E5\u6709\u610F\u300D\u7684 finding") : t("\u53EA\u590D\u5236 known_intentional YAML \u7247\u6BB5\uFF08\u9700\u81EA\u884C\u7C98\u5230 iterate.config.yaml \u7684 personalization.known_intentional \u4E0B\uFF09")
        }, copied ? t("\u5DF2\u590D\u5236") : cmdFailed === "yaml" ? t("\u590D\u5236\u5931\u8D25") : t("\u4EC5\u590D\u5236 YAML \u7247\u6BB5")),
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": cmdCopied === "readback" ? "" : void 0,
          "data-failed": cmdFailed === "readback" ? "" : void 0,
          onClick: doReadback,
          title: t("\u590D\u5236 iterate_triage list \u6307\u4EE4\uFF0C\u6838\u5BF9\u5DF2\u7ECF\u5199\u5165\u7684 known_intentional \u6761\u76EE\uFF08\u5199\u56DE\u95ED\u73AF\u786E\u8BA4\uFF09")
        }, cmdCopied === "readback" ? t("\u5DF2\u590D\u5236") : cmdFailed === "readback" ? t("\u590D\u5236\u5931\u8D25") : t("\u56DE\u8BFB\u5DF2\u5199\u5165\u6761\u76EE")),
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": cmdCopied === "remove" ? "" : void 0,
          "data-failed": cmdFailed === "remove" ? "" : void 0,
          onClick: doRemoveInstruction,
          disabled: ignoredCount === 0,
          title: ignoredCount === 0 ? t("\u5F53\u524D\u6CA1\u6709\u6807\u8BB0\u4E3A\u300C\u5DF2\u77E5\u6709\u610F\u300D\u7684 finding \u53EF\u64A4\u9500") : t("\u590D\u5236\u64A4\u9500\u6307\u4EE4\uFF1A\u7C98\u8D34\u540E\u6A21\u578B\u4F1A\u8C03\u7528 iterate_triage remove\uFF0C\u6309 file/dimension/line \u64A4\u9500\u8FD9\u4E9B known_intentional \u6761\u76EE\uFF08\u5199\u5165\u524D\u5907\u4EFD\u3001\u5931\u8D25\u81EA\u52A8\u56DE\u6EDA\uFF09")
        }, cmdCopied === "remove" ? t("\u5DF2\u590D\u5236") : cmdFailed === "remove" ? t("\u590D\u5236\u5931\u8D25") : t("\u64A4\u9500\u5DF2\u6807\u8BB0\u6761\u76EE")),
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": cmdCopied === "clear" ? "" : void 0,
          "data-failed": cmdFailed === "clear" ? "" : void 0,
          onClick: doClearInstruction,
          title: t("\u590D\u5236\u6E05\u7A7A\u6307\u4EE4\uFF1A\u7C98\u8D34\u540E\u6A21\u578B\u4F1A\u8C03\u7528 iterate_triage clear\uFF0C\u6E05\u7A7A\u5168\u90E8 known_intentional \u6761\u76EE\uFF08\u4EC5\u8BE5\u5217\u8868\uFF0C\u914D\u7F6E\u5176\u4F59\u5B57\u6BB5\u4E0D\u52A8\uFF09")
        }, cmdCopied === "clear" ? t("\u5DF2\u590D\u5236") : cmdFailed === "clear" ? t("\u590D\u5236\u5931\u8D25") : t("\u6E05\u7A7A\u5168\u90E8\u6761\u76EE")),
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": cmdCopied === "export" ? "" : void 0,
          "data-failed": cmdFailed === "export" ? "" : void 0,
          onClick: doExportTriage,
          disabled: findings.length === 0,
          title: findings.length === 0 ? t("\u5F53\u524D\u6CA1\u6709\u53EF\u5BFC\u51FA\u7684 finding") : t("\u590D\u5236\u5206\u8BCA\u62A5\u544A Markdown\uFF1A\u5305\u542B\u5168\u90E8 keep / skip / ignore \u5224\u5B9A\u4E0E\u6458\u8981")
        }, cmdCopied === "export" ? t("\u5DF2\u590D\u5236") : cmdFailed === "export" ? t("\u590D\u5236\u5931\u8D25") : t("\u5BFC\u51FA\u5206\u8BCA\u7ED3\u679C"))
      ),
      cmdCopied === "apply" ? React3.createElement("span", { className: "iterate-triage-hint", role: "status" }, t("\u5DF2\u590D\u5236\u5E94\u7528\u6307\u4EE4\u2014\u2014\u7C98\u8D34\u56DE\u4F1A\u8BDD\uFF0C\u6A21\u578B\u5C06\u8C03\u7528 iterate_triage apply \u5E76\u56DE\u62A5\u5199\u5165\u6761\u6570\u3002")) : cmdCopied === "readback" ? React3.createElement("span", { className: "iterate-triage-hint", role: "status" }, t("\u5DF2\u590D\u5236\u56DE\u8BFB\u6307\u4EE4\u2014\u2014\u7C98\u8D34\u56DE\u4F1A\u8BDD\u53EF\u5217\u51FA\u5F53\u524D\u5DF2\u5199\u5165\u7684 known_intentional\u3002")) : cmdCopied === "remove" ? React3.createElement("span", { className: "iterate-triage-hint", role: "status" }, t("\u5DF2\u590D\u5236\u64A4\u9500\u6307\u4EE4\u2014\u2014\u7C98\u8D34\u56DE\u4F1A\u8BDD\uFF0C\u6A21\u578B\u5C06\u8C03\u7528 iterate_triage remove \u5E76\u6309 file/dimension/line \u64A4\u9500\u8FD9\u4E9B\u6761\u76EE\u3002")) : cmdCopied === "clear" ? React3.createElement("span", { className: "iterate-triage-hint", role: "status" }, t("\u5DF2\u590D\u5236\u6E05\u7A7A\u6307\u4EE4\u2014\u2014\u7C98\u8D34\u56DE\u4F1A\u8BDD\uFF0C\u6A21\u578B\u5C06\u8C03\u7528 iterate_triage clear \u6E05\u7A7A\u5168\u90E8 known_intentional \u6761\u76EE\u3002")) : cmdCopied === "export" ? React3.createElement("span", { className: "iterate-triage-hint", role: "status" }, t("\u5DF2\u590D\u5236\u5206\u8BCA\u62A5\u544A\u2014\u2014\u5305\u542B\u5168\u90E8 keep / skip / ignore \u5224\u5B9A\u4E0E\u6458\u8981\u3002")) : null
    ),
    // v3.0: Command buttons for native actions (§8)
    React3.createElement(
      "div",
      { className: "iterate-triage-foot", style: { borderTop: "1px solid var(--dsw-alias-border-l1)" } },
      React3.createElement("span", { style: { fontSize: 11, fontWeight: 600, color: "var(--dsw-alias-label-secondary)" } }, t("\u6307\u6325\u64CD\u4F5C")),
      React3.createElement(
        "span",
        { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
        React3.createElement("button", {
          className: "iterate-cmd",
          "data-primary": "",
          "data-copied": cmdCopied === "approve-arch" ? "" : void 0,
          "data-failed": cmdFailed === "approve-arch" ? "" : void 0,
          onClick: doApproveArchitecturalFix,
          title: t("\u6279\u51C6\u67B6\u6784\u4FEE\u590D\uFF08\u590D\u5236\u6307\u4EE4\u6587\u672C\uFF1Aiterate_fix force:true\uFF0C\u542B\u5168\u90E8\u5FC5\u586B\u53C2\u6570\uFF09")
        }, cmdCopied === "approve-arch" ? t("\u5DF2\u590D\u5236") : cmdFailed === "approve-arch" ? t("\u590D\u5236\u5931\u8D25") : t("\u6279\u51C6\u67B6\u6784\u4FEE\u590D")),
        React3.createElement("button", {
          className: "iterate-cmd",
          "data-copied": cmdCopied === "new-round" ? "" : void 0,
          "data-failed": cmdFailed === "new-round" ? "" : void 0,
          onClick: doTriggerNewRound,
          title: t("\u89E6\u53D1\u65B0\u4E00\u8F6E\u8FED\u4EE3\u5BA1\u67E5")
        }, cmdCopied === "new-round" ? t("\u5DF2\u590D\u5236") : cmdFailed === "new-round" ? t("\u590D\u5236\u5931\u8D25") : t("\u89E6\u53D1\u65B0\u4E00\u8F6E")),
        React3.createElement("button", {
          className: "iterate-cmd",
          "data-primary": "",
          "data-copied": cmdCopied === "assign" ? "" : void 0,
          "data-failed": cmdFailed === "assign" ? "" : void 0,
          onClick: doAssignFindings,
          disabled: fixableFindings.length === 0,
          title: fixableFindings.length === 0 ? t("\u5F53\u524D\u8303\u56F4\u5185\u6CA1\u6709\u5224\u5B9A\u4E3A y\uFF08\u4FEE\u590D\uFF09\u7684 finding\u2014\u2014n \u8DF3\u8FC7 / a \u5DF2\u77E5\u6709\u610F\u4E0D\u4F1A\u88AB\u6307\u6D3E") : selectAll ? tf(`\u6307\u6D3E\u5168\u90E8 {a0} \u4E2A\u5224\u5B9A\u4E3A y\uFF08\u4FEE\u590D\uFF09\u7684 findings\uFF08\u8DF3\u8FC7 n \u4E0E\u5DF2\u77E5\u6709\u610F a \u4E0D\u6307\u6D3E\uFF0C\u9010\u4E2A iterate_fix\uFF09`, { a0: fixableFindings.length }) : tf(`\u6307\u6D3E\u5F53\u524D\u53EF\u89C1 {a0} \u4E2A\u5224\u5B9A\u4E3A y\uFF08\u4FEE\u590D\uFF09\u7684 findings\uFF08\u8DF3\u8FC7 n \u4E0E\u5DF2\u77E5\u6709\u610F a \u4E0D\u6307\u6D3E\uFF0C\u9010\u4E2A iterate_fix\uFF09`, { a0: fixableFindings.length })
        }, cmdCopied === "assign" ? t("\u5DF2\u590D\u5236") : cmdFailed === "assign" ? t("\u590D\u5236\u5931\u8D25") : t("\u6307\u6D3E\u4FEE\u590D")),
        React3.createElement("button", {
          className: "iterate-cmd",
          "data-danger": "",
          "data-copied": cmdCopied === "rollback" ? "" : void 0,
          "data-failed": cmdFailed === "rollback" ? "" : void 0,
          onClick: doRollbackToCheckpoint,
          title: t("\u56DE\u6EDA\u5230\u4E0A\u4E00\u4E2A\u68C0\u67E5\u70B9")
        }, cmdCopied === "rollback" ? t("\u5DF2\u590D\u5236") : cmdFailed === "rollback" ? t("\u590D\u5236\u5931\u8D25") : t("\u56DE\u6EDA\u68C0\u67E5\u70B9"))
      )
    ),
    payload ? React3.createElement("div", { className: "iterate-payload" }, payload) : null
  );
}
function VerdictBanner(props) {
  const verdict = props.verdict;
  if (!verdict) return null;
  const ok = verdict.verdict === "approved";
  const item = (num2, unit) => React3.createElement(
    "span",
    { className: "iterate-verdict-item" },
    React3.createElement("b", {}, String(num2)),
    ` ${unit}`
  );
  const phrase = (text) => React3.createElement("span", { className: "iterate-verdict-item" }, text);
  return React3.createElement(
    "div",
    { "data-iterate-root": "", "data-iterate": "verdict", className: "iterate-verdict" },
    React3.createElement(
      "span",
      { className: "iterate-verdict-tag", "data-ok": ok ? "" : void 0, "data-warn": ok ? void 0 : "" },
      ok ? t("\u62A5\u544A\u5DF2\u6279\u51C6") : t("\u62A5\u544A\u9700\u4FEE\u8BA2")
    ),
    React3.createElement(
      "span",
      { className: "iterate-verdict-detail" },
      item(verdict.totalFindings, t("\u9879\u53D1\u73B0")),
      item(verdict.totalRounds, t("\u8F6E")),
      item(verdict.checksRun, t("\u9879\u5BA1\u67E5")),
      ok ? phrase(t("\u62A5\u544A\u901A\u8FC7\u5168\u90E8\u4E00\u81F4\u6027\u68C0\u67E5")) : item(verdict.reportIssues, t("\u5904\u62A5\u544A\u7F3A\u9677")),
      phrase(verdict.converged ? t("\u5DF2\u6536\u655B") : t("\u672A\u6536\u655B"))
    )
  );
}
function TurnTailEntry(props) {
  const candidates = [];
  if (props && props.turn) candidates.push(props.turn);
  if (props && props.matched) candidates.push(props.matched);
  if (props && props.data) candidates.push(props.data);
  candidates.push(props);
  let verdict = null;
  for (const c of candidates) {
    const run = scanSessionForRunSummary(c);
    if (run) {
      verdict = extractVerdict(run);
      break;
    }
  }
  let report = null;
  for (const c of candidates) {
    const raw = findReportInObject(c, void 0, 24) || scanSessionForReport(c);
    if (raw) {
      report = normalizeReport(raw);
      break;
    }
  }
  const blocks = [];
  if (verdict) blocks.push(React3.createElement(VerdictBanner, { key: "verdict", verdict }));
  if (report) {
    const panel = !report.findings || report.findings.length === 0 ? React3.createElement(StatsCard, { report }) : React3.createElement(TriagePanel, { report });
    blocks.push(React3.createElement("div", { key: "report" }, panel));
  }
  if (blocks.length === 0) return null;
  return React3.createElement("div", { "data-iterate-root": "", className: "iterate-turn-tail-root" }, ...blocks);
}
function ProgressCapsule() {
  const [info, setInfo] = React3.useState(null);
  React3.useEffect(() => {
    let timer = null;
    const listener = (payload) => {
      const converged = payload && payload.converged === true;
      const round = payload && typeof payload.round === "number" ? payload.round : "?";
      setInfo({ text: converged ? tf(`Round {a0} \u5B8C\u6210 \xB7 \u5DF2\u6536\u655B`, { a0: round }) : tf(`Round {a0} \u5B8C\u6210`, { a0: round }), ok: converged });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setInfo(null), converged ? 3600 : 2400);
    };
    roundPulseListeners.push(listener);
    return () => {
      const i = roundPulseListeners.indexOf(listener);
      if (i >= 0) roundPulseListeners.splice(i, 1);
      if (timer) clearTimeout(timer);
    };
  }, []);
  if (!info) return null;
  return React3.createElement("div", {
    "data-iterate-root": "",
    className: "iterate-capsule",
    "data-ok": info.ok ? "" : void 0,
    role: "status",
    "aria-live": "polite"
  }, info.text);
}
function SettingsPanel(props) {
  const lang = useLang();
  const cachedSession = useSessionSnapshot();
  const session = props && props.session ? props.session : cachedSession;
  const [enabled, setEnabled] = React3.useState(themeEnabled);
  const [guideCopied, setGuideCopied] = React3.useState(false);
  const [statusCopied, setStatusCopied] = React3.useState(false);
  const [showGuide, setShowGuide] = React3.useState(false);
  const [showStatus, setShowStatus] = React3.useState(false);
  const [confirming, setConfirming] = React3.useState(false);
  const [clearedInfo, setClearedInfo] = React3.useState(null);
  const [cfgField, setCfgField] = React3.useState(
    () => CONFIG_EDIT_FIELDS.some((f) => f.key === "validation.commands") ? "validation.commands" : CONFIG_EDIT_FIELDS[0]?.key ?? "goal"
  );
  const [cfgCopied, setCfgCopied] = React3.useState(false);
  const [cfgFailed, setCfgFailed] = React3.useState(false);
  const [cfgText, setCfgText] = React3.useState(null);
  const [cfgReadCopied, setCfgReadCopied] = React3.useState(false);
  const [cfgReadText, setCfgReadText] = React3.useState(null);
  const [pullCopied, setPullCopied] = React3.useState(false);
  const [copyError, setCopyError] = React3.useState(null);
  const guide = buildConfigEditGuide();
  const statusGuide = buildRuntimeStatusGuide();
  const cfgMeta = configFieldByKey(cfgField);
  const cfgRead = scanSessionForConfigRead(session);
  const cfgCurrent = cfgRead ? configValueByPath(cfgRead, cfgField) : null;
  const cfgFieldLabel = cfgMeta ? cfgMeta.label[getLang()] : cfgField;
  const cfgTimers = React3.useRef([]);
  React3.useEffect(() => () => {
    for (const t2 of cfgTimers.current) clearTimeout(t2);
    cfgTimers.current = [];
  }, []);
  const toggleTheme = () => {
    const next = !enabled;
    setEnabled(next);
    setThemeEnabled(next);
  };
  const flashCopied = (slot) => {
    const setter = slot === "guide" ? setGuideCopied : slot === "status" ? setStatusCopied : slot === "pull" ? setPullCopied : setCfgReadCopied;
    setter(true);
    cfgTimers.current.push(window.setTimeout(() => setter(false), 1600));
  };
  const doCopy = (text, slot) => {
    copyText(text).then((ok) => {
      setCopyError(ok ? null : slot);
      if (ok) flashCopied(slot);
    });
  };
  const doBuildConfigInstruction = () => {
    const text = buildConfigFieldInstruction(cfgField);
    setCfgText(text);
    copyText(text).then((ok) => {
      setCfgFailed(!ok);
      setCfgCopied(ok);
      cfgTimers.current.push(window.setTimeout(() => setCfgCopied(false), 1600));
      if (!ok) return;
    });
  };
  const doCopyConfigRead = () => {
    const text = buildConfigReadInstruction();
    copyText(text).then((ok) => {
      setCopyError(ok ? null : "cfgRead");
      if (ok) {
        flashCopied("cfgRead");
        return;
      }
      setCfgReadText(text);
    });
  };
  const requestClear = () => {
    if (confirming) {
      const count2 = removeStorageByPrefix(TRIAGE_STORAGE_PREFIX);
      setClearedInfo(count2);
      setConfirming(false);
      cfgTimers.current.push(window.setTimeout(() => setClearedInfo(null), 3e3));
      return;
    }
    setConfirming(true);
    cfgTimers.current.push(window.setTimeout(() => setConfirming(false), 3e3));
  };
  const clearButton = clearedInfo !== null ? React3.createElement("button", { className: "iterate-btn", "data-copied": "", disabled: true }, tf(`\u5DF2\u6E05\u9664 {a0} \u6761`, { a0: clearedInfo })) : React3.createElement("button", {
    className: "iterate-btn",
    "data-danger": confirming ? void 0 : "",
    "data-confirm": confirming ? "" : void 0,
    onClick: requestClear,
    title: confirming ? t("\u518D\u6B21\u70B9\u51FB\u4EE5\u786E\u8BA4\u6E05\u9664\u5168\u90E8\u5224\u5B9A") : t("\u6E05\u9664\u6240\u6709\u5206\u8BCA\u5224\u5B9A\u8BB0\u5F55\uFF08\u9700\u8981\u4E8C\u6B21\u786E\u8BA4\uFF09")
  }, confirming ? t("\u786E\u8BA4\u6E05\u9664\uFF1F") : t("\u6E05\u9664\u5206\u8BCA"));
  const themeCard = React3.createElement(
    "div",
    { key: "theme", className: "iterate-scard" },
    React3.createElement(
      "div",
      { className: "iterate-scard-head" },
      React3.createElement(
        "div",
        {},
        React3.createElement("div", { className: "iterate-settings-title" }, t("\u8FED\u4EE3\u4E3B\u9898")),
        React3.createElement("div", { className: "iterate-settings-desc" }, t("\u542F\u7528\u6696\u7425\u73C0\u914D\u8272\u7684 iterate \u4E13\u5C5E\u76AE\u80A4\uFF0C\u8986\u76D6 dsh \u9ED8\u8BA4\u4E3B\u9898\u4EE4\u724C\u3002"))
      ),
      React3.createElement(
        "div",
        { className: "iterate-scard-actions" },
        React3.createElement("span", { className: "iterate-chip", "data-ok": enabled ? "" : void 0 }, enabled ? t("\u5DF2\u542F\u7528") : t("\u5DF2\u5173\u95ED")),
        React3.createElement("button", {
          role: "switch",
          "aria-checked": enabled,
          "aria-label": t("\u5F00\u5173 iterate \u4E3B\u9898"),
          className: "iterate-switch",
          "data-on": enabled ? "" : void 0,
          onClick: toggleTheme
        }, React3.createElement("span", { className: "iterate-switch-knob" }))
      )
    )
  );
  const langCard = React3.createElement(
    "div",
    { key: "lang", className: "iterate-scard" },
    React3.createElement(
      "div",
      { className: "iterate-scard-head" },
      React3.createElement(
        "div",
        {},
        React3.createElement("div", { className: "iterate-settings-title" }, t("\u754C\u9762\u8BED\u8A00")),
        React3.createElement(
          "div",
          { className: "iterate-settings-desc" },
          t("\u9762\u677F\u6587\u6848\u7684\u663E\u793A\u8BED\u8A00\uFF1B\u590D\u5236\u7ED9\u6A21\u578B\u7684\u6307\u4EE4\u4FDD\u6301\u4E2D\u6587\uFF0C\u4E0E SKILL.md \u7684\u5DE5\u4F5C\u6D41\u5951\u7EA6\u4E00\u81F4\u3002")
        )
      ),
      React3.createElement(
        "div",
        { className: "iterate-scard-actions" },
        React3.createElement("span", { className: "iterate-chip", "data-ok": "" }, LANG_NAMES[lang]),
        React3.createElement("button", {
          role: "switch",
          "aria-checked": lang === "en",
          "aria-label": t("\u5207\u6362\u754C\u9762\u8BED\u8A00"),
          className: "iterate-switch",
          "data-on": lang === "en" ? "" : void 0,
          onClick: () => setLang(lang === "en" ? "zh" : "en")
        }, React3.createElement("span", { className: "iterate-switch-knob" }))
      )
    )
  );
  const dataCard = React3.createElement(
    "div",
    { key: "data", className: "iterate-scard" },
    React3.createElement(
      "div",
      { className: "iterate-scard-head" },
      React3.createElement(
        "div",
        {},
        React3.createElement("div", { className: "iterate-settings-title" }, t("\u5206\u8BCA\u6301\u4E45\u5316")),
        React3.createElement("div", { className: "iterate-settings-desc" }, t("y / n / a \u5224\u5B9A\u4FDD\u5B58\u5728\u672C\u5730\u6D4F\u89C8\u5668\uFF08localStorage\uFF09\uFF0C\u5237\u65B0\u4F1A\u8BDD\u540E\u4ECD\u4FDD\u7559\u3002"))
      ),
      React3.createElement(
        "div",
        { className: "iterate-scard-actions" },
        React3.createElement("span", { className: "iterate-chip" }, t("\u672C\u5730\u4FDD\u5B58")),
        clearButton
      )
    )
  );
  const guideCard = React3.createElement(
    "div",
    { key: "guide", className: "iterate-scard" },
    React3.createElement(
      "div",
      { className: "iterate-scard-head" },
      React3.createElement(
        "div",
        {},
        React3.createElement("div", { className: "iterate-settings-title" }, t("\u914D\u7F6E\u7BA1\u7406")),
        React3.createElement("div", { className: "iterate-settings-desc" }, t("\u76EE\u6807 / \u7EF4\u5EA6 / \u6700\u5927\u8F6E\u6570 / validation.commands \u5199\u5728\u9879\u76EE\u7684 iterate.config.yaml\uFF0C\u590D\u5236\u6307\u5F15\u53EF\u8BA9\u6A21\u578B\u6309\u9700\u8C03\u6574\u3002"))
      ),
      React3.createElement(
        "div",
        { className: "iterate-scard-actions" },
        React3.createElement("button", { className: "iterate-btn", "data-primary": "", "data-copied": guideCopied ? "" : void 0, onClick: () => doCopy(guide, "guide") }, guideCopied ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236\u6307\u5F15")),
        React3.createElement("button", { className: "iterate-btn", "data-ghost": "", onClick: () => setShowGuide((v) => !v) }, showGuide ? t("\u6536\u8D77") : t("\u5C55\u5F00"))
      )
    ),
    // Gap #8: wire up the previously-dead `buildConfigFieldInstruction` — pick
    // a field, generate the `iterate_config` write payload for it, paste it to
    // the model. `validation.commands` is the default selection.
    React3.createElement(
      "div",
      { className: "iterate-guide-bar", style: { marginTop: 8, flexWrap: "wrap" } },
      React3.createElement(
        "select",
        {
          className: "iterate-filter-select",
          value: cfgField,
          "aria-label": t("\u9009\u62E9\u8981\u4FEE\u6539\u7684\u914D\u7F6E\u5B57\u6BB5"),
          onChange: (e) => setCfgField(e.target.value)
        },
        ...CONFIG_EDIT_FIELDS.map(
          (f) => React3.createElement("option", { key: f.key, value: f.key }, getLang() === "en" ? `${f.label.en} (${f.key})` : `${f.label.zh}\uFF08${f.key}\uFF09`)
        )
      ),
      React3.createElement(
        "span",
        { className: "iterate-settings-desc" },
        cfgMeta?.hint[getLang()] ?? ""
      ),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-primary": "",
        "data-copied": cfgCopied ? "" : void 0,
        "data-failed": cfgFailed ? "" : void 0,
        onClick: doBuildConfigInstruction,
        title: t("\u751F\u6210\u5E76\u590D\u5236\u8BE5\u5B57\u6BB5\u7684 iterate_config \u5199\u5165\u6307\u4EE4\uFF08\u5199\u5165\u524D\u81EA\u52A8\u5907\u4EFD\u3001\u5931\u8D25\u81EA\u52A8\u56DE\u6EDA\uFF09")
      }, cfgCopied ? t("\u5DF2\u590D\u5236") : cfgFailed ? t("\u590D\u5236\u5931\u8D25") : t("\u751F\u6210\u5199\u5165\u6307\u4EE4")),
      cfgFailed ? React3.createElement("span", { className: "iterate-settings-desc" }, t("\u526A\u8D34\u677F\u88AB\u62D2\u7EDD\u2014\u2014\u6307\u4EE4\u5DF2\u5C55\u793A\u5728\u4E0B\u65B9\uFF0C\u8BF7\u624B\u52A8\u590D\u5236\u3002")) : null
    ),
    // Gap #1 (3.7.0): close the write -> read-back loop. Three honest states:
    // nothing echoed yet, the value the model read back, or a read-back that
    // never contained this field (defaults are in play — say so, don't blank).
    React3.createElement(
      "div",
      { className: "iterate-guide-bar", style: { marginTop: 8, flexWrap: "wrap" } },
      React3.createElement(
        "span",
        { className: "iterate-settings-desc" },
        !cfgRead ? t("\u5C1A\u672A\u56DE\u8BFB\u5F53\u524D\u914D\u7F6E\u2014\u2014\u70B9\u300C\u56DE\u8BFB\u5F53\u524D\u914D\u7F6E\u300D\u590D\u5236\u6307\u4EE4\u53D1\u7ED9\u6A21\u578B\uFF0C\u56DE\u663E\u540E\u5373\u53EF\u5728\u6B64\u770B\u5230\u5F53\u524D\u503C\u3002") : cfgCurrent && cfgCurrent.resolved ? tf("\u5F53\u524D\u503C {a0}\uFF1A{a1}", { a0: cfgFieldLabel, a1: formatConfigValue(cfgCurrent.value) }) : tf("\u56DE\u8BFB\u7ED3\u679C\u4E2D\u6CA1\u6709 {a0}\uFF08\u8BE5\u5B57\u6BB5\u53EF\u80FD\u5C1A\u672A\u5199\u5165\u914D\u7F6E\u6587\u4EF6\uFF09\u3002", { a0: cfgFieldLabel })
      ),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-primary": "",
        "data-copied": cfgReadCopied ? "" : void 0,
        onClick: doCopyConfigRead,
        title: t('\u590D\u5236\u56DE\u8BFB\u6307\u4EE4\uFF1A\u8BA9\u6A21\u578B\u8C03\u7528 iterate_config(operation:"read") \u5E76\u56DE\u663E\u7ED3\u679C')
      }, cfgReadCopied ? t("\u5DF2\u590D\u5236") : t("\u56DE\u8BFB\u5F53\u524D\u914D\u7F6E"))
    ),
    cfgReadText ? React3.createElement(
      "div",
      { className: "iterate-guide" },
      React3.createElement(
        "div",
        { className: "iterate-guide-bar" },
        React3.createElement("span", {}, t("\u56DE\u8BFB\u6307\u4EE4\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\uFF09")),
        React3.createElement("button", { className: "iterate-btn", "data-ghost": "", onClick: () => doCopy(cfgReadText, "cfgRead") }, t("\u590D\u5236"))
      ),
      React3.createElement("div", { className: "iterate-guide-body" }, cfgReadText)
    ) : null,
    cfgText ? React3.createElement(
      "div",
      { className: "iterate-guide" },
      React3.createElement(
        "div",
        { className: "iterate-guide-bar" },
        React3.createElement("span", {}, t("\u5199\u5165\u6307\u4EE4\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\uFF09")),
        React3.createElement("button", { className: "iterate-btn", "data-ghost": "", onClick: () => doCopy(cfgText, "guide") }, t("\u590D\u5236"))
      ),
      React3.createElement("div", { className: "iterate-guide-body" }, cfgText)
    ) : null,
    showGuide ? React3.createElement(
      "div",
      { className: "iterate-guide" },
      React3.createElement(
        "div",
        { className: "iterate-guide-bar" },
        React3.createElement("span", {}, t("iterate.config.yaml \u53EF\u7F16\u8F91\u5B57\u6BB5")),
        React3.createElement("span", { className: "iterate-chip" }, t("\u4E2D\u6587\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\u7684\u5951\u7EA6\u6587\u6848\uFF09")),
        React3.createElement("button", { className: "iterate-btn", "data-ghost": "", onClick: () => doCopy(guide, "guide") }, t("\u590D\u5236"))
      ),
      React3.createElement("div", { className: "iterate-guide-body" }, guide)
    ) : null
  );
  const statusCard = React3.createElement(
    "div",
    { key: "status", className: "iterate-scard" },
    React3.createElement(
      "div",
      { className: "iterate-scard-head" },
      React3.createElement(
        "div",
        {},
        React3.createElement("div", { className: "iterate-settings-title" }, t("\u72B6\u6001\u6982\u89C8")),
        React3.createElement("div", { className: "iterate-settings-desc" }, t("\u67E5\u770B\u8FD0\u884C\u65F6\u4EA7\u7269\u5E03\u5C40\u4E0E\u6E05\u7406\u6307\u5F15\u3002iterate_status / iterate_history / iterate_prune \u5DE5\u5177\u7528\u4E8E\u67E5\u770B\u548C\u7BA1\u7406\u3002"))
      ),
      React3.createElement(
        "div",
        { className: "iterate-scard-actions" },
        React3.createElement("button", { className: "iterate-btn", "data-primary": "", "data-copied": statusCopied ? "" : void 0, onClick: () => doCopy(statusGuide, "status") }, statusCopied ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236\u6307\u5F15")),
        // Gap #4: RUNTIME_ARTIFACTS stops being documentation-only — this
        // copies the instruction that makes the model echo those artifacts
        // into the session so the observatory panels can read them.
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": pullCopied ? "" : void 0,
          onClick: () => doCopy(buildDiskSnapshotInstruction(), "pull")
        }, pullCopied ? t("\u5DF2\u590D\u5236") : t("\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167")),
        React3.createElement("button", { className: "iterate-btn", "data-ghost": "", onClick: () => setShowStatus((v) => !v) }, showStatus ? t("\u6536\u8D77") : t("\u5C55\u5F00"))
      )
    ),
    showStatus ? React3.createElement(
      "div",
      { className: "iterate-guide" },
      React3.createElement(
        "div",
        { className: "iterate-guide-bar" },
        React3.createElement("span", {}, t("\u8FD0\u884C\u65F6\u5E03\u5C40\u4E0E\u6E05\u7406")),
        React3.createElement("span", { className: "iterate-chip" }, t("\u4E2D\u6587\uFF08\u7C98\u8D34\u7ED9\u6A21\u578B\u7684\u5951\u7EA6\u6587\u6848\uFF09")),
        React3.createElement("button", { className: "iterate-btn", "data-ghost": "", onClick: () => doCopy(statusGuide, "status") }, t("\u590D\u5236"))
      ),
      React3.createElement("div", { className: "iterate-guide-body" }, statusGuide)
    ) : null
  );
  const banner = React3.createElement(
    "div",
    { key: "banner", className: "iterate-scard" },
    React3.createElement(
      "div",
      { className: "iterate-scard-head" },
      React3.createElement(
        "div",
        {},
        React3.createElement("div", { className: "iterate-settings-title" }, "iterate"),
        React3.createElement("div", { className: "iterate-settings-desc" }, t("\u4E3A\u6BCF\u6B21\u4EE3\u7801\u8BC4\u5BA1\u751F\u6210 Review \u62A5\u544A\u4E0E\u4EA4\u4E92\u5F0F\u5206\u8BCA\u89C6\u56FE\uFF0C\u4E13\u6CE8 AI \u81EA\u6211\u5BA1\u67E5\u4E0E\u4FEE\u6B63\u3002"))
      ),
      React3.createElement(
        "span",
        { className: "iterate-pill" },
        React3.createElement("span", { className: "iterate-pill-dot" }),
        t("\u5C31\u7EEA")
      )
    )
  );
  return React3.createElement(
    "div",
    { "data-iterate-root": "", "data-iterate": "settings", className: "iterate-settings" },
    React3.createElement("div", { className: "iterate-settings-title", style: { fontSize: 15, fontWeight: 700 } }, t("iterate \u8BBE\u7F6E")),
    banner,
    copyError ? React3.createElement(
      "div",
      { key: "copy-err", className: "iterate-scard", role: "alert" },
      React3.createElement(
        "div",
        { className: "iterate-settings-desc" },
        t("\u526A\u8D34\u677F\u5199\u5165\u88AB\u62D2\u7EDD\uFF0C\u590D\u5236\u672A\u751F\u6548\u2014\u2014\u8BF7\u5C55\u5F00\u5BF9\u5E94\u533A\u5757\u624B\u52A8\u9009\u4E2D\u6587\u672C\u590D\u5236\u3002")
      )
    ) : null,
    langCard,
    themeCard,
    dataCard,
    guideCard,
    statusCard
  );
}
var OBS_TABS = [
  { key: "live", label: { zh: "\u5B9E\u65F6\u6D3B\u52A8\u6D41", en: "Live activity" }, hotkey: "" },
  { key: "f1", label: { zh: "\u5BA1\u67E5\u7EBF\u7A0B", en: "Review threads" }, hotkey: "1" },
  { key: "f2", label: { zh: "\u6536\u655B\u8D8B\u52BF", en: "Convergence trend" }, hotkey: "2" },
  { key: "f3", label: { zh: "\u53D1\u73B0\u5B9A\u4F4D", en: "Finding locations" }, hotkey: "3" },
  { key: "f4", label: { zh: "\u4FEE\u590D\u4E0E\u56DE\u6EDA", en: "Fixes & rollback" }, hotkey: "4" },
  { key: "f5", label: { zh: "\u65AD\u70B9\u6062\u590D", en: "Checkpoint resume" }, hotkey: "5" },
  { key: "f6", label: { zh: "\u8FD0\u884C\u63A7\u5236\u53F0", en: "Run console" }, hotkey: "6" },
  { key: "f7", label: { zh: "\u51B3\u7B56\u65F6\u95F4\u7EBF", en: "Decision timeline" }, hotkey: "7" },
  // v3.0: Quality Command Center tabs
  { key: "f8", label: { zh: "\u8D28\u91CF\u95E8\u7981", en: "Quality gate" }, hotkey: "8" },
  { key: "f9", label: { zh: "\u7ECF\u9A8C\u94F6\u884C", en: "Experience bank" }, hotkey: "9" },
  { key: "f10", label: { zh: "\u9632\u5FA1\u4E8B\u4EF6", en: "Defense events" }, hotkey: "0" },
  // v3.12: pre-run readiness checklist (validation/git/dirty-tree/stale-gate/checkpoint)
  { key: "f11", label: { zh: "\u5F00\u8DD1\u9884\u68C0", en: "Preflight" }, hotkey: "" },
  // v3.23: cross-session quality trend (archive in `.iterate/runs.json`)
  { key: "f12", label: { zh: "\u8DE8\u4F1A\u8BDD\u8D8B\u52BF", en: "Session trend" }, hotkey: "" }
];
var OBS_HOTKEY_TABS = {
  1: "f1",
  2: "f2",
  3: "f3",
  4: "f4",
  5: "f5",
  6: "f6",
  7: "f7",
  8: "f8",
  9: "f9",
  0: "f10",
  "-": "live"
};
function obsTabLabel(t2) {
  const label = t2.label[getLang()];
  if (t2.key === "live") return label;
  return `${t2.key.toUpperCase()} ${label}`;
}
function obsHotkeyHint() {
  return getLang() === "en" ? `${String(OBS_TABS.length)} tabs \xB7 keys 1-9/0 switch Fn, - returns to the live feed` : tf(`{a0} \u9875 \xB7 \u6309 1-9/0 \u5207 Fn\u3001- \u56DE\u5B9E\u65F6\u6D41`, { a0: String(OBS_TABS.length) });
}
var OBS_LIVE_META = {
  read: { label: { zh: "\u9605\u8BFB", en: "Read" }, color: "var(--dsw-alias-brand-primary)" },
  fix: { label: { zh: "\u4FEE\u590D", en: "Fix" }, color: "var(--dsw-alias-state-success-primary)" },
  rollback: { label: { zh: "\u56DE\u6EDA", en: "Rollback" }, color: "var(--dsw-alias-state-error-primary)" },
  diff: { label: { zh: "\u5DEE\u5F02", en: "Diff" }, color: "var(--dsw-alias-state-warn-primary)" },
  review: { label: { zh: "\u5BA1\u67E5", en: "Review" }, color: "var(--dsw-alias-brand-primary)" },
  triage: { label: { zh: "\u5206\u6D41", en: "Triage" }, color: "var(--dsw-alias-state-warn-primary)" },
  checkpoint: { label: { zh: "\u65AD\u70B9", en: "Checkpoint" }, color: "var(--dsw-alias-brand-primary)" },
  validate: { label: { zh: "\u6821\u9A8C", en: "Validate" }, color: "var(--dsw-alias-state-success-primary)" },
  log: { label: { zh: "\u8BB0\u5F55", en: "Log" }, color: "var(--dsw-alias-label-secondary)" },
  prune: { label: { zh: "\u6E05\u7406", en: "Prune" }, color: "var(--dsw-alias-state-warn-primary)" },
  info: { label: { zh: "\u4FE1\u606F", en: "Info" }, color: "var(--dsw-alias-label-secondary)" }
};
var OBS_LIVE_FALLBACK_COLOR = "var(--dsw-alias-label-secondary)";
var RUN_COMPARE_METRIC_LABELS = {
  rounds: { zh: "\u8F6E\u6B21", en: "Rounds" },
  findings: { zh: "\u53D1\u73B0", en: "Findings" },
  criticalHigh: { zh: "\u4E25\u91CD\uFF08critical+high\uFF09", en: "Critical + high" },
  fixed: { zh: "\u4FEE\u590D\u6210\u529F", en: "Fixes applied" },
  failedFixes: { zh: "\u4FEE\u590D\u5931\u8D25", en: "Failed fixes" },
  validationPassRate: { zh: "\u9A8C\u8BC1\u901A\u8FC7\u7387", en: "Validation pass rate" },
  qualityGateScore: { zh: "\u95E8\u7981\u5F97\u5206", en: "Quality gate score" }
};
function formatObsLiveTime(ts) {
  if (!ts) return "";
  let date = null;
  const num2 = Number(ts);
  if (typeof ts === "string" && ts !== "" && !Number.isNaN(num2) && /^\d+$/.test(ts)) {
    date = new Date(num2);
  } else {
    const d = new Date(ts);
    date = Number.isNaN(d.getTime()) ? null : d;
  }
  if (!date) return String(ts);
  const p = (n) => String(n).padStart(2, "0");
  const h = p(date.getHours());
  const mi = p(date.getMinutes());
  const s = p(date.getSeconds());
  return `${p(date.getDate())}/${p(date.getMonth() + 1)} ${h}:${mi}:${s}`;
}
function latestTranscript(session) {
  if (!session) return null;
  const raw = scanSessionForTranscript(session);
  return raw ? normalizeTranscript(raw) : null;
}
function latestQualityGate(session) {
  if (!session) return null;
  return scanSessionForQualityGate(session);
}
function latestExperienceBank(session) {
  if (!session) return null;
  return scanSessionForExperienceBank(session);
}
function latestExperienceMatch(session) {
  if (!session) return null;
  return scanSessionForExperienceMatch(session);
}
function latestDefenseEvents(session) {
  if (!session) return null;
  return scanSessionForDefenseEvents(session);
}
function latestPreflight(session) {
  if (!session) return null;
  return scanSessionForPreflight(session);
}
function latestTrend(session) {
  if (!session) return null;
  const raw = scanSessionForTrend(session);
  return raw ? normalizeTrendSummary(raw) : null;
}
function buildObsFixInstruction(f) {
  return buildFixInstruction(f);
}
function ObservatoryPanel(props) {
  const session = props && props.session ? props.session : null;
  React3.useEffect(() => {
    noteSession(session);
  }, [session]);
  const manifest = latestTranscript(session);
  const qualityGate = latestQualityGate(session);
  const experienceBank = latestExperienceBank(session);
  const experienceMatch = latestExperienceMatch(session);
  const defenseEvents = latestDefenseEvents(session);
  const preflight = latestPreflight(session);
  const trend = latestTrend(session);
  const sessionDiffs = React3.useMemo(() => collectSessionDiffs(session), [session]);
  const validationOutputs = React3.useMemo(() => mapValidationOutputsByCommand(session), [session]);
  const [open, setOpen] = React3.useState(false);
  const [tab, setTab] = React3.useState("live");
  const [expandedThreads, setExpandedThreads] = React3.useState(/* @__PURE__ */ new Set());
  const [threadMode, setThreadMode] = React3.useState("auto");
  const [copiedKey, setCopiedKey] = React3.useState(null);
  const [copyFailText, setCopyFailText] = React3.useState(null);
  const [nudgeText, setNudgeText] = React3.useState("");
  const [timelineType, setTimelineType] = React3.useState("");
  const [timelineRound, setTimelineRound] = React3.useState("");
  const [timelineSearch, setTimelineSearch] = React3.useState("");
  const [liveType, setLiveType] = React3.useState("");
  const [f3Filter, setF3Filter] = React3.useState(
    { severities: [], dimensions: [], search: "" }
  );
  const [expSearch, setExpSearch] = React3.useState("");
  const [defenseFilter, setDefenseFilter] = React3.useState("");
  const [openDiffs, setOpenDiffs] = React3.useState(/* @__PURE__ */ new Set());
  const [openOutputs, setOpenOutputs] = React3.useState(/* @__PURE__ */ new Set());
  const toggleInSet = (setter, key) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const [baseline, setBaseline] = React3.useState(() => {
    try {
      return parseRunBaseline(storage2 ? storage2.get(RUN_BASELINE_STORAGE_KEY) : null);
    } catch {
      return null;
    }
  });
  const [showCompare, setShowCompare] = React3.useState(false);
  const [baselineFlash, setBaselineFlash] = React3.useState(false);
  const copyTimer = React3.useRef(null);
  React3.useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);
  React3.useEffect(() => {
    const doc = typeof document !== "undefined" ? document : null;
    if (!doc || !open) return;
    const onKeyDown = (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey || ev.shiftKey) return;
      const t2 = ev.target;
      if (t2 && (t2.tagName === "INPUT" || t2.tagName === "TEXTAREA" || t2.tagName === "SELECT")) return;
      if (t2 && typeof t2.isContentEditable === "boolean" && t2.isContentEditable) return;
      const rootEl = doc.querySelector('[data-iterate="obs"]');
      if (!rootEl) return;
      const activeEl = doc.activeElement;
      const inPanel = activeEl === rootEl || activeEl !== null && typeof rootEl.contains === "function" && rootEl.contains(activeEl);
      const idle = activeEl === null || activeEl === doc.body;
      if (!inPanel && !idle) return;
      const next = OBS_HOTKEY_TABS[ev.key];
      if (!next) return;
      ev.preventDefault();
      setTab(next);
    };
    doc.addEventListener("keydown", onKeyDown);
    return () => doc.removeEventListener("keydown", onKeyDown);
  }, [open]);
  const panelSessionId = sessionIdOfSession(session);
  React3.useEffect(() => {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    const onOpen = (ev) => {
      const detail = ev.detail;
      const detailSession = detail && typeof detail.sessionId === "string" && detail.sessionId ? detail.sessionId : null;
      if (detailSession && panelSessionId && detailSession !== panelSessionId) return;
      setOpen(true);
      const target = detail && typeof detail.tab === "string" ? detail.tab : "live";
      const valid = OBS_TABS.some((x) => x.key === target);
      setTab(valid ? target : "live");
    };
    window.addEventListener(OBS_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OBS_OPEN_EVENT, onOpen);
  }, [panelSessionId]);
  const copyInstruction = (key, text) => {
    if (!text) return;
    copyText(text).then((ok) => {
      if (!ok) {
        setCopyFailText(text);
        return;
      }
      setCopiedKey(key);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedKey((cur) => cur === key ? null : cur), 1600);
    });
  };
  const pullInstruction = buildDiskSnapshotInstruction();
  const pullTitle = tf(`\u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4\uFF1A\u8BA9\u6A21\u578B\u9010\u4E2A\u8C03\u7528 {a0} \u5E76\u56DE\u663E\u5B8C\u6574\u7ED3\u679C`, { a0: DISK_SNAPSHOT_SOURCES.map((s) => s.tool).join(" / ") });
  const toggleThread = (key) => {
    setThreadMode("auto");
    setExpandedThreads((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const exportObservatory = () => {
    if (!manifest) return;
    const json = serializeObservatoryExport(manifest, manifest.live || [], {
      qualityGate,
      experienceBank,
      defenseEvents,
      report: latestReport(session)
    });
    const filename = `iterate-observatory-${(/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-")}.json`;
    const flash = () => {
      setCopiedKey("export");
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedKey((cur) => cur === "export" ? null : cur), 1600);
    };
    if (downloadTextFile(filename, json)) {
      flash();
      return;
    }
    copyText(json).then((ok) => {
      if (!ok) {
        setCopyFailText(json);
        return;
      }
      flash();
    });
  };
  const exportReport = (format) => {
    if (!manifest) return;
    const extra = { qualityGate, experienceBank, defenseEvents };
    const content = format === "sarif" ? JSON.stringify(renderRunReportSarif(manifest, extra), null, 2) : format === "json" ? JSON.stringify(renderRunReportJson(manifest, extra), null, 2) : format === "html" ? renderRunReportHtml(manifest, extra, { lang: getLang() }) : renderRunReportMarkdown(manifest, extra, { lang: getLang() });
    const mime = format === "html" ? "text/html;charset=utf-8" : format === "markdown" ? "text/markdown;charset=utf-8" : "application/json;charset=utf-8";
    const filename = runReportFilename(format);
    const key = `report-${format}`;
    const flash = () => {
      setCopiedKey(key);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedKey((cur) => cur === key ? null : cur), 1600);
    };
    if (downloadTextFile(filename, content, mime)) {
      flash();
      return;
    }
    copyText(content).then((ok) => {
      if (!ok) {
        setCopyFailText(content);
        return;
      }
      flash();
    });
  };
  const copyChatCard = () => {
    if (!manifest) return;
    const fence = toIterateFence(renderRunReportJson(manifest, { qualityGate, experienceBank, defenseEvents }));
    copyInstruction("chat-card", fence);
  };
  const setAllThreads = (mode) => {
    setThreadMode(mode);
    setExpandedThreads(/* @__PURE__ */ new Set());
  };
  const isThreadExpanded = (key) => {
    if (threadMode === "all") return true;
    if (threadMode === "none") return false;
    return expandedThreads.has(key);
  };
  if (!manifest) {
    return React3.createElement(
      "div",
      { "data-iterate-root": "", "data-iterate": "obs", className: "iterate-obs" },
      React3.createElement(
        "div",
        { className: "iterate-obs-head", "data-closed": "" },
        React3.createElement("span", { className: "iterate-obs-title" }, t("iterate \u89C2\u6D4B\u53F0")),
        React3.createElement("span", { className: "iterate-obs-head-meta" }, tf(`\u6682\u65E0\u8FD0\u884C\u65F6\u89C2\u6D4B\u6570\u636E \xB7 {a0}`, { a0: obsHotkeyHint() })),
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": copiedKey === "pull-snapshot" ? "" : void 0,
          onClick: (e) => {
            e.stopPropagation();
            copyInstruction("pull-snapshot", pullInstruction);
          },
          title: t("\u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4\uFF1A\u78C1\u76D8\u4E0A\u53EF\u80FD\u5DF2\u6709\u5386\u53F2\u4EA7\u7269\uFF0C\u56DE\u663E\u8FDB\u4F1A\u8BDD\u540E\u89C2\u6D4B\u53F0\u5373\u53EF\u586B\u5145")
        }, copiedKey === "pull-snapshot" ? t("\u5DF2\u590D\u5236") : t("\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167"))
      )
    );
  }
  const live = manifest.active === true;
  const roundMeta = typeof manifest.round === "number" ? typeof manifest.maxRounds === "number" ? `Round ${manifest.round}/${manifest.maxRounds}` : `Round ${manifest.round}` : "";
  const headMeta = [manifest.mode || "", roundMeta, manifest.updatedAt || ""].filter(Boolean).join(" \xB7 ");
  const threadFindingPill = (f, keyBase) => {
    const loc = `${String(f.file || "?")}${typeof f.line === "number" && f.line > 0 ? `:${f.line}` : ""}`;
    return React3.createElement(
      "div",
      { key: keyBase, className: "iterate-obs-row" },
      React3.createElement("span", { className: "iterate-sev-dot", style: { background: severityColor(f.severity) } }),
      React3.createElement("span", {}, severityLabel(f.severity)),
      React3.createElement("span", { className: "iterate-obs-file" }, loc),
      React3.createElement("span", {}, String(f.dimension || "")),
      React3.createElement("span", { className: "iterate-obs-msg" }, String(f.summary || ""))
    );
  };
  const renderThreads = () => {
    const rounds = manifest.rounds || [];
    if (rounds.length === 0) {
      return React3.createElement("div", { className: "iterate-obs-empty" }, t("\u6682\u65E0\u5BA1\u67E5\u7EBF\u7A0B"));
    }
    return React3.createElement(
      "div",
      {},
      React3.createElement(
        "div",
        { className: "iterate-obs-bar", style: { marginBottom: 8, flexWrap: "wrap" } },
        React3.createElement("b", {}, t("\u5BA1\u67E5\u7EBF\u7A0B")),
        React3.createElement("button", { className: "iterate-btn", onClick: () => setAllThreads("all"), title: t("\u5C55\u5F00\u5168\u90E8\u7EBF\u7A0B") }, t("\u5168\u90E8\u5C55\u5F00")),
        React3.createElement("button", { className: "iterate-btn", onClick: () => setAllThreads("none"), title: t("\u6536\u8D77\u5168\u90E8\u7EBF\u7A0B") }, t("\u5168\u90E8\u6536\u8D77")),
        React3.createElement(
          "span",
          { className: "iterate-filter-count" },
          tf(`{a0} \xB7 {a1} \u8F6E`, { a0: threadMode === "all" ? t("\u5168\u90E8\u5C55\u5F00") : threadMode === "none" ? t("\u5168\u90E8\u6536\u8D77") : t("\u81EA\u7531\u5207\u6362"), a1: rounds.length })
        )
      ),
      ...rounds.map((r, ri) => {
        const threads = r.threads || [];
        const fCount = threads.reduce((sum, t2) => sum + (t2.findings ? t2.findings.length : 0), 0);
        const threadBlocks = threads.length === 0 ? [React3.createElement("div", { key: "none", className: "iterate-obs-empty" }, t("\u672C\u8F6E\u65E0\u7EBF\u7A0B"))] : threads.map((th, ti) => {
          const key = `${ri}-${ti}`;
          const expanded = isThreadExpanded(key);
          const dim = th.dimension || t("\u672A\u547D\u540D\u7EF4\u5EA6");
          const tFindings = th.findings || [];
          const files = th.readFiles || [];
          const msgs = th.messages || [];
          return React3.createElement(
            "div",
            { key, className: "iterate-obs-block" },
            React3.createElement(
              "div",
              { className: "iterate-obs-block-head", "data-click": "", onClick: () => toggleThread(key), title: expanded ? t("\u6536\u8D77\u7EBF\u7A0B") : t("\u5C55\u5F00\u7EBF\u7A0B") },
              React3.createElement("span", {}, expanded ? "\u2212" : "+"),
              React3.createElement("b", {}, dim),
              React3.createElement("span", { className: "iterate-obs-chip" }, `attempt ${typeof th.attempt === "number" ? th.attempt : "?"}`),
              React3.createElement("span", { className: "iterate-obs-chip" }, `${tFindings.length} findings`)
            ),
            expanded ? React3.createElement(
              "div",
              { className: "iterate-obs-block-body" },
              React3.createElement(
                "div",
                { className: "iterate-obs-bar" },
                React3.createElement("b", {}, t("\u53D9\u8FF0")),
                React3.createElement("span", { className: "iterate-obs-head-meta" }, tf(`{a0} \u6761`, { a0: msgs.length }))
              ),
              ...msgs.length === 0 ? [React3.createElement("div", { key: "msg-none", className: "iterate-obs-empty" }, t("\u65E0\u7EBF\u7D22\u53D9\u8FF0"))] : msgs.map((m, mi) => React3.createElement("div", { key: mi, className: "iterate-obs-msg" }, String(m))),
              ...files.length > 0 ? [
                React3.createElement(
                  "div",
                  { key: "files-h", className: "iterate-obs-bar", style: { marginTop: 6 } },
                  React3.createElement("b", {}, t("\u8BFB\u53D6\u6587\u4EF6"))
                ),
                ...files.map(
                  (f, fi) => React3.createElement("div", { key: `f${fi}`, className: "iterate-obs-file" }, String(f))
                )
              ] : [],
              React3.createElement(
                "div",
                { className: "iterate-obs-bar", style: { marginTop: 6 } },
                React3.createElement("b", {}, t("\u53D1\u73B0"))
              ),
              ...tFindings.length === 0 ? [React3.createElement("div", { key: "finding-none", className: "iterate-obs-empty" }, t("\u672C\u7EBF\u7A0B\u65E0\u53D1\u73B0"))] : tFindings.map((f, fi) => threadFindingPill(f, `tf${fi}`))
            ) : null
          );
        });
        return React3.createElement(
          "div",
          { key: ri, className: "iterate-obs-block" },
          React3.createElement(
            "div",
            { className: "iterate-obs-block-head" },
            React3.createElement("b", {}, `Round ${typeof r.round === "number" ? r.round : ri + 1}`),
            React3.createElement("span", { className: "iterate-obs-chip" }, tf(`{a0} \u7EBF\u7A0B`, { a0: threads.length })),
            React3.createElement("span", { className: "iterate-obs-head-meta" }, `${fCount} findings`)
          ),
          React3.createElement("div", { className: "iterate-obs-block-body" }, ...threadBlocks)
        );
      })
    );
  };
  const currentRunSummary = () => {
    const hasRun = (manifest.convergence || []).length > 0 || (manifest.findings || []).length > 0 || (manifest.fixes || []).length > 0 || typeof manifest.round === "number" && manifest.round > 0;
    if (!hasRun) return null;
    return buildRunBaseline(
      {
        project: manifest.project || void 0,
        mode: manifest.mode || void 0,
        convergence: manifest.convergence || [],
        findings: manifest.findings || [],
        fixes: manifest.fixes || [],
        validations: manifest.validations || [],
        qualityGateStatus: qualityGate && qualityGate.overallStatus || null,
        qualityGateScore: qualityGate && typeof qualityGate.overallScore === "number" ? qualityGate.overallScore : null,
        stoppedReason: manifest.stoppedReason || null
      },
      (/* @__PURE__ */ new Date()).toISOString()
    );
  };
  const saveBaseline = () => {
    const summary = currentRunSummary();
    if (!summary || !storage2) return;
    try {
      storage2.set(RUN_BASELINE_STORAGE_KEY, JSON.stringify(summary));
      setBaseline(summary);
      setShowCompare(true);
      setBaselineFlash(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setBaselineFlash(false), 1600);
    } catch (err) {
      log("failed to persist run baseline", err);
    }
  };
  const clearBaseline = () => {
    if (storage2) {
      try {
        storage2.remove(RUN_BASELINE_STORAGE_KEY);
      } catch (err) {
        log("failed to clear run baseline", err);
      }
    }
    setBaseline(null);
    setShowCompare(false);
  };
  const renderTrend = () => {
    const conv = manifest.convergence || [];
    const points = conv.map((n, i) => ({ round: i + 1, count: n }));
    const report = latestReport(session);
    const comparison = buildRoundComparison(report, manifest.validations || [], manifest.fixes || []);
    const comparisonTable = comparison.length === 0 ? null : React3.createElement(
      "table",
      { className: "iterate-obs-table" },
      React3.createElement(
        "thead",
        {},
        React3.createElement(
          "tr",
          {},
          React3.createElement("th", {}, t("\u8F6E\u6B21")),
          React3.createElement("th", {}, t("\u53D1\u73B0")),
          React3.createElement("th", {}, t("\u5DF2\u4FEE\u590D")),
          React3.createElement("th", {}, t("\u4E25\u91CD\u5EA6\u5206\u5E03")),
          React3.createElement("th", {}, t("\u9A8C\u8BC1"))
        )
      ),
      React3.createElement(
        "tbody",
        {},
        ...comparison.map((row) => {
          const sevText = Object.entries(row.severities).map(([k, v]) => `${k}:${v}`).join(" \xB7 ");
          const anyFailed = row.validations.some((v) => v.allowed !== true);
          const valText = row.validations.length === 0 ? "\u2014" : tf(`{a0}/{a1} \u901A\u8FC7{a2}`, { a0: row.validations.filter((v) => v.allowed === true).length, a1: row.validations.length, a2: anyFailed ? t("\uFF08\u542B\u5931\u8D25\uFF09") : "" });
          return React3.createElement(
            "tr",
            { key: `cmp-${row.round}` },
            React3.createElement("td", {}, `Round ${row.round}`),
            React3.createElement("td", {}, String(row.findings)),
            React3.createElement("td", {}, String(row.fixed)),
            React3.createElement("td", {}, sevText || "\u2014"),
            React3.createElement("td", {
              style: anyFailed ? { color: "var(--dsw-alias-state-error-primary)", fontWeight: 600 } : row.validations.length > 0 ? { color: "var(--dsw-alias-state-success-primary)" } : void 0
            }, valText)
          );
        })
      )
    );
    const trendBody = conv.length === 0 ? React3.createElement("div", { className: "iterate-obs-empty" }, t("\u6682\u65E0\u6536\u655B\u6570\u636E")) : React3.createElement(
      "div",
      {},
      React3.createElement(TrendChart, { points }),
      React3.createElement(
        "div",
        { className: "iterate-obs-bar", style: { marginTop: 6 } },
        tf(`\u5404\u8F6E\u53D1\u73B0\u6570\u91CF\uFF1A{a0}{a1}`, { a0: conv.join(" \u2192 "), a1: typeof manifest.round === "number" ? tf(` \xB7 \u5F53\u524D Round {a0}`, { a0: manifest.round }) : "" })
      ),
      comparisonTable ? React3.createElement(
        "div",
        { className: "iterate-obs-block", style: { marginTop: 8 } },
        React3.createElement(
          "div",
          { className: "iterate-obs-block-head" },
          React3.createElement("span", {}, t("\u8DE8\u8F6E\u5BF9\u6BD4\uFF08\u672C\u4F1A\u8BDD\uFF09")),
          React3.createElement(
            "span",
            { className: "iterate-obs-head-meta" },
            t("\u8DE8\u4F1A\u8BDD\u5BF9\u6BD4\uFF1A\u672C\u8868\u53EA\u8986\u76D6\u5F53\u524D\u4F1A\u8BDD\uFF1B\u8981\u8DE8\u4E24\u6B21\u8FED\u4EE3\u5BF9\u6BD4\uFF0C\u7528\u4E0B\u65B9\u300C\u5B58\u4E3A\u5BF9\u6BD4\u57FA\u51C6\u300D\u4FDD\u5B58\u672C\u6B21\u8FD0\u884C\uFF0C\u518D\u4E0E\u4E0B\u4E00\u6B21\u8FED\u4EE3\u5BF9\u6BD4\u3002")
          )
        ),
        React3.createElement("div", { className: "iterate-obs-block-body" }, comparisonTable)
      ) : null
    );
    return React3.createElement("div", {}, trendBody, renderCrossSessionCompare());
  };
  const renderCrossSessionCompare = () => {
    const current3 = currentRunSummary();
    const hasRun = current3 !== null;
    const metricLabel = (key) => {
      const m = RUN_COMPARE_METRIC_LABELS[key];
      return m ? m[getLang()] : key;
    };
    const fmtCell = (v, key) => {
      if (v === null) return "\u2014";
      return key === "validationPassRate" ? `${v}%` : String(v);
    };
    const deltaText = (row) => {
      if (row.baseline === null || row.current === null) return "\u2014";
      const d = row.current - row.baseline;
      return d === 0 ? "0" : `${d > 0 ? "+" : ""}${d}`;
    };
    const deltaTint = (row) => {
      if (row.baseline === null || row.current === null || row.higherIsBetter === null) return void 0;
      const d = row.current - row.baseline;
      if (d === 0) return void 0;
      const improved = row.higherIsBetter ? d > 0 : d < 0;
      return improved ? { color: "var(--dsw-alias-state-success-primary)", fontWeight: 600 } : { color: "var(--dsw-alias-state-error-primary)", fontWeight: 600 };
    };
    let compareBody = null;
    if (baseline && current3 && showCompare) {
      const rows = compareRuns(baseline, current3);
      compareBody = React3.createElement(
        "table",
        { className: "iterate-obs-table" },
        React3.createElement(
          "thead",
          {},
          React3.createElement(
            "tr",
            {},
            React3.createElement("th", {}, t("\u6307\u6807")),
            React3.createElement("th", {}, t("\u57FA\u51C6")),
            React3.createElement("th", {}, t("\u5F53\u524D")),
            React3.createElement("th", {}, t("\u53D8\u5316"))
          )
        ),
        React3.createElement(
          "tbody",
          {},
          ...rows.map(
            (row) => React3.createElement(
              "tr",
              { key: `rc-${row.key}` },
              React3.createElement("td", {}, metricLabel(row.key)),
              React3.createElement("td", {}, fmtCell(row.baseline, row.key)),
              React3.createElement("td", {}, fmtCell(row.current, row.key)),
              React3.createElement("td", { style: deltaTint(row) }, deltaText(row))
            )
          )
        )
      );
    }
    return React3.createElement(
      "div",
      { className: "iterate-obs-block", style: { marginTop: 8 } },
      React3.createElement(
        "div",
        { className: "iterate-obs-block-head" },
        React3.createElement("span", {}, t("\u8DE8\u4F1A\u8BDD\u5BF9\u6BD4")),
        baseline ? React3.createElement("span", { className: "iterate-obs-head-meta" }, tf(`\u57FA\u51C6\u5DF2\u4FDD\u5B58\uFF1A{a0}`, { a0: baseline.savedAt })) : React3.createElement("span", { className: "iterate-obs-head-meta" }, t("\u5148\u4FDD\u5B58\u5F53\u524D\u8FD0\u884C\u4E3A\u57FA\u51C6\uFF0C\u518D\u8DD1\u4E0B\u4E00\u6B21\u8FED\u4EE3\u540E\u4E00\u952E\u5BF9\u6BD4"))
      ),
      React3.createElement(
        "div",
        { className: "iterate-obs-block-body" },
        React3.createElement(
          "div",
          { className: "iterate-obs-bar", style: { flexWrap: "wrap" } },
          React3.createElement("button", {
            className: "iterate-btn",
            "data-primary": "",
            disabled: !hasRun,
            title: hasRun ? t("\u628A\u5F53\u524D\u8FD0\u884C\u6458\u8981\u4FDD\u5B58\u4E3A\u5BF9\u6BD4\u57FA\u51C6\uFF08\u542B\u8F6E\u6B21/\u53D1\u73B0/\u4FEE\u590D/\u9A8C\u8BC1/\u95E8\u7981\uFF09") : t("\u5F53\u524D\u6CA1\u6709\u53EF\u4FDD\u5B58\u7684\u8FD0\u884C\u6570\u636E"),
            onClick: saveBaseline
          }, baselineFlash ? t("\u5DF2\u5B58\u4E3A\u57FA\u51C6") : t("\u5B58\u4E3A\u5BF9\u6BD4\u57FA\u51C6")),
          baseline ? React3.createElement("button", {
            className: "iterate-btn",
            "data-copied": showCompare ? "" : void 0,
            disabled: !hasRun,
            title: t("\u663E\u793A\u6216\u9690\u85CF\u4E0E\u5DF2\u4FDD\u5B58\u57FA\u51C6\u7684\u5BF9\u6BD4\u8868"),
            onClick: () => setShowCompare((v) => !v)
          }, showCompare ? t("\u6536\u8D77\u5BF9\u6BD4") : t("\u4E0E\u57FA\u51C6\u5BF9\u6BD4")) : null,
          baseline && current3 && showCompare ? React3.createElement("button", {
            className: "iterate-btn",
            "data-copied": copiedKey === "rc-copy" ? "" : void 0,
            onClick: () => copyInstruction("rc-copy", buildRunCompareMarkdown(compareRuns(baseline, current3), {
              \u6307\u6807: t("\u6307\u6807"),
              \u57FA\u51C6: t("\u57FA\u51C6"),
              \u5F53\u524D: t("\u5F53\u524D"),
              \u53D8\u5316: t("\u53D8\u5316"),
              ...Object.fromEntries(
                Object.entries(RUN_COMPARE_METRIC_LABELS).map(([k, v]) => [k, v[getLang()]])
              )
            })),
            title: t("\u590D\u5236\u8DE8\u4F1A\u8BDD\u5BF9\u6BD4\u8868\u4E3A Markdown\uFF08\u53EF\u7C98\u8D34\u8FDB PR / issue / CI \u6CE8\u91CA\uFF09")
          }, copiedKey === "rc-copy" ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236\u5BF9\u6BD4\u8868")) : null,
          baseline ? React3.createElement("button", {
            className: "iterate-btn",
            "data-ghost": "",
            title: t("\u6E05\u9664\u5DF2\u4FDD\u5B58\u7684\u5BF9\u6BD4\u57FA\u51C6"),
            onClick: clearBaseline
          }, t("\u6E05\u9664\u57FA\u51C6")) : null
        ),
        showCompare && baseline && !hasRun ? React3.createElement("div", { className: "iterate-obs-empty", style: { marginTop: 8 } }, t("\u5F53\u524D\u4F1A\u8BDD\u6CA1\u6709\u8FD0\u884C\u6570\u636E\u53EF\u5BF9\u6BD4")) : null,
        compareBody
      )
    );
  };
  const renderFindings = () => {
    const findings = manifest.findings || [];
    if (findings.length === 0) {
      return React3.createElement("div", { className: "iterate-obs-empty" }, t("\u6682\u65E0\u53D1\u73B0"));
    }
    const opts = buildFilterOptions(findings);
    const { filtered } = filterFindingsWithIndices(findings, f3Filter);
    const filterActive = f3Filter.severities.length > 0 || f3Filter.dimensions.length > 0 || f3Filter.search.trim() !== "";
    const toggleSeverity = (sev) => {
      setF3Filter((prev) => ({
        ...prev,
        severities: prev.severities.includes(sev) ? prev.severities.filter((s) => s !== sev) : [...prev.severities, sev]
      }));
    };
    const filterBar = React3.createElement(
      "div",
      { className: "iterate-obs-bar", style: { marginBottom: 8, flexWrap: "wrap" } },
      React3.createElement("b", {}, t("\u53D1\u73B0")),
      ...opts.severities.map(
        (s) => React3.createElement("button", {
          key: `sev-${s.value}`,
          className: "iterate-filter-chip",
          "data-active": f3Filter.severities.includes(s.value) ? "" : void 0,
          title: tf(`{a0}\uFF08{a1} \u9879\uFF09`, { a0: s.value, a1: s.count }),
          onClick: () => toggleSeverity(s.value)
        }, `${s.value} ${s.count}`)
      ),
      React3.createElement(
        "select",
        {
          className: "iterate-filter-select",
          value: f3Filter.dimensions[0] || "",
          "aria-label": t("\u6309\u7EF4\u5EA6\u7B5B\u9009"),
          onChange: (e) => {
            const v = e.target.value;
            setF3Filter((prev) => ({ ...prev, dimensions: v ? [v] : [] }));
          }
        },
        React3.createElement("option", { value: "" }, t("\u5168\u90E8\u7EF4\u5EA6")),
        ...opts.dimensions.map(
          (d) => React3.createElement("option", { key: d.value, value: d.value }, `${d.value} (${d.count})`)
        )
      ),
      React3.createElement("input", {
        className: "iterate-filter-search",
        type: "search",
        placeholder: t("\u641C\u7D22\u53D1\u73B0\u2026"),
        "aria-label": t("\u641C\u7D22\u53D1\u73B0"),
        value: f3Filter.search,
        onChange: (e) => setF3Filter((prev) => ({ ...prev, search: e.target.value }))
      }),
      filterActive ? React3.createElement("button", {
        className: "iterate-filter-clear",
        onClick: () => setF3Filter({ severities: [], dimensions: [], search: "" }),
        title: t("\u6E05\u9664\u5168\u90E8\u7B5B\u9009")
      }, t("\u6E05\u9664\u7B5B\u9009")) : null,
      React3.createElement("span", { className: "iterate-filter-count" }, `${filtered.length}/${findings.length}`)
    );
    const findingBlocks = filtered.map((f, i) => {
      const k = `f3-${i}`;
      const finding = f;
      const loc = `${String(finding.file || "?")}${typeof finding.line === "number" && finding.line > 0 ? `:${finding.line}` : ""}`;
      const entry = {
        file: String(finding.file || ""),
        ...typeof finding.line === "number" && finding.line > 0 ? { line: finding.line } : {},
        dimension: String(finding.dimension || ""),
        reason: String(finding.summary || "")
      };
      const knownInstruction = buildApplyInstruction([entry]);
      const fixInstruction = buildObsFixInstruction(finding);
      return React3.createElement(
        "div",
        { key: k, className: "iterate-obs-block" },
        React3.createElement(
          "div",
          { className: "iterate-obs-block-head" },
          React3.createElement("span", { className: "iterate-sev-dot", style: { background: severityColor(finding.severity) } }),
          React3.createElement("span", {}, severityLabel(finding.severity)),
          React3.createElement("span", { className: "iterate-obs-file" }, loc),
          React3.createElement("span", {}, String(finding.dimension || "")),
          finding.acknowledged === true ? React3.createElement("span", { className: "iterate-obs-chip" }, t("\u5DF2\u786E\u8BA4")) : null
        ),
        React3.createElement(
          "div",
          { className: "iterate-obs-block-body" },
          React3.createElement("div", { className: "iterate-obs-msg" }, String(finding.summary || "")),
          React3.createElement(
            "div",
            { className: "iterate-obs-bar", style: { marginTop: 8 } },
            React3.createElement("button", {
              className: "iterate-btn",
              "data-copied": copiedKey === `${k}-fix` ? "" : void 0,
              onClick: () => copyInstruction(`${k}-fix`, String(finding.suggested_fix || "")),
              title: t("\u590D\u5236\u8BE5 finding \u7684\u5EFA\u8BAE\u4FEE\u590D\u6587\u672C")
            }, copiedKey === `${k}-fix` ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236 suggested_fix")),
            React3.createElement("button", {
              className: "iterate-btn",
              "data-copied": copiedKey === `${k}-known` ? "" : void 0,
              onClick: () => copyInstruction(`${k}-known`, knownInstruction),
              title: t("\u590D\u5236 iterate_triage \u6307\u4EE4\u6587\u672C\uFF08\u6807\u8BB0\u4E3A known_intentional\uFF09")
            }, copiedKey === `${k}-known` ? t("\u5DF2\u590D\u5236") : "known_intentional"),
            React3.createElement("button", {
              className: "iterate-btn",
              "data-primary": "",
              "data-copied": copiedKey === `${k}-repair` ? "" : void 0,
              onClick: () => copyInstruction(`${k}-repair`, fixInstruction),
              title: t("\u590D\u5236 iterate_fix \u6307\u4EE4\u6587\u672C")
            }, copiedKey === `${k}-repair` ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236\u4FEE\u590D\u6307\u4EE4"))
          )
        )
      );
    });
    if (filtered.length === 0) {
      return React3.createElement(
        "div",
        {},
        filterBar,
        React3.createElement("div", { className: "iterate-obs-empty" }, t("\u65E0\u5339\u914D\u7684\u53D1\u73B0"))
      );
    }
    return React3.createElement("div", {}, filterBar, ...findingBlocks);
  };
  const renderDiff = (text, k) => React3.createElement(
    "pre",
    { className: "iterate-diff", "data-iterate": "diff-body" },
    ...parseDiffLines(text).map((line, i) => React3.createElement(
      "span",
      { key: `${k}-l${i}`, className: "iterate-diff-line", "data-kind": line.kind },
      line.text
    ))
  );
  const renderFixes = () => {
    const fixes = manifest.fixes || [];
    if (fixes.length === 0) {
      return React3.createElement("div", { className: "iterate-obs-empty" }, t("\u6682\u65E0\u4FEE\u590D\u8BB0\u5F55"));
    }
    return React3.createElement("div", {}, ...fixes.map((f, i) => {
      const k = `f4-${i}`;
      const id = String(f.id || `fix#${i + 1}`);
      const file = String(f.file || "");
      const rollbackText = buildRollbackInstruction(id);
      const added = typeof f.linesAdded === "number" ? f.linesAdded : 0;
      const removed = typeof f.linesRemoved === "number" ? f.linesRemoved : 0;
      const persisted = typeof f.diff === "string" && f.diff.length > 0 ? f.diff : "";
      const diffText = persisted || sessionDiffs[file] || "";
      const diffOpen = openDiffs.has(k);
      const diffLines = diffText ? parseDiffLines(diffText) : [];
      const countKind = (kind) => diffLines.filter((l) => l.kind === kind).length;
      return React3.createElement(
        "div",
        { key: k, className: "iterate-obs-block" },
        React3.createElement(
          "div",
          { className: "iterate-obs-block-head" },
          React3.createElement("b", {}, id),
          React3.createElement("span", { className: "iterate-obs-file" }, file || "?"),
          React3.createElement("span", { className: "iterate-obs-chip" }, f.success === true ? t("\u6210\u529F") : t("\u5931\u8D25")),
          typeof f.round === "number" ? React3.createElement("span", { className: "iterate-obs-head-meta" }, `Round ${f.round}`) : null
        ),
        React3.createElement(
          "div",
          { className: "iterate-obs-block-body" },
          React3.createElement("div", { className: "iterate-obs-msg" }, String(f.summary || "")),
          React3.createElement(
            "div",
            { className: "iterate-obs-bar", style: { marginTop: 8 } },
            React3.createElement("span", { className: "iterate-obs-chip" }, `+${added}`),
            React3.createElement("span", { className: "iterate-obs-chip" }, `\u2212${removed}`),
            diffText ? React3.createElement("button", {
              className: "iterate-btn",
              "aria-expanded": diffOpen,
              onClick: () => toggleInSet(setOpenDiffs, k),
              title: t("\u5C55\u5F00/\u6536\u8D77\u8BE5\u4FEE\u590D\u7684\u9010\u884C\u5DEE\u5F02")
            }, diffOpen ? t("\u6536\u8D77\u5DEE\u5F02") : t("\u67E5\u770B\u5DEE\u5F02")) : React3.createElement("button", {
              className: "iterate-btn",
              "data-copied": copiedKey === `${k}-pull` ? "" : void 0,
              onClick: () => copyInstruction(`${k}-pull`, buildDiffInstruction(file)),
              title: t("\u590D\u5236 iterate_diff \u6307\u4EE4\u6587\u672C\uFF08\u8BFB\u53D6\u8BE5\u6587\u4EF6\u7684\u5B8C\u6574\u5DEE\u5F02\uFF09")
            }, copiedKey === `${k}-pull` ? t("\u5DF2\u590D\u5236") : t("\u62C9\u53D6\u5DEE\u5F02")),
            diffText ? React3.createElement("button", {
              className: "iterate-btn",
              "data-copied": copiedKey === `${k}-diff` ? "" : void 0,
              onClick: () => copyInstruction(`${k}-diff`, diffText),
              title: t("\u590D\u5236\u7EDF\u4E00\u5DEE\u5F02\u6587\u672C\uFF08\u53EF\u7C98\u8D34\u8FDB PR / issue\uFF09")
            }, copiedKey === `${k}-diff` ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236 diff")) : null,
            React3.createElement("button", {
              className: "iterate-btn",
              "data-danger": "",
              "data-copied": copiedKey === `${k}-rb` ? "" : void 0,
              onClick: () => copyInstruction(`${k}-rb`, rollbackText),
              title: t("\u590D\u5236 iterate_rollback \u6307\u4EE4\u6587\u672C")
            }, copiedKey === `${k}-rb` ? t("\u5DF2\u590D\u5236") : t("\u56DE\u6EDA"))
          ),
          diffOpen && diffText ? React3.createElement(
            "div",
            { className: "iterate-diff-wrap" },
            React3.createElement(
              "div",
              { className: "iterate-diff-meta" },
              React3.createElement("span", {}, persisted ? t("\u5DF2\u8BB0\u5F55\u7684\u5DEE\u5F02") : t("\u53D6\u81EA\u672C\u4F1A\u8BDD\u7684 iterate_diff \u7ED3\u679C")),
              React3.createElement("span", { className: "iterate-diff-stat", "data-kind": "add" }, `+${countKind("add")}`),
              React3.createElement("span", { className: "iterate-diff-stat", "data-kind": "del" }, `\u2212${countKind("del")}`)
            ),
            renderDiff(diffText, k)
          ) : null
        )
      );
    }));
  };
  const renderCheckpoint = () => {
    const cp = manifest.checkpoint;
    if (!cp) {
      return React3.createElement(
        "div",
        { className: "iterate-obs-empty" },
        diskEmptyStateText(toolCalledInSession(session, "iterate_transcript"), t("\u65AD\u70B9"), getLang())
      );
    }
    const resumeText = buildCheckpointResumeInstruction();
    const clearText = buildCheckpointClearInstruction();
    const item = (label, value) => React3.createElement("span", { className: "iterate-obs-chip" }, `${label} ${String(value ?? "?")}`);
    return React3.createElement(
      "div",
      { className: "iterate-obs-block" },
      React3.createElement(
        "div",
        { className: "iterate-obs-block-head" },
        React3.createElement("b", {}, t("\u65AD\u70B9")),
        React3.createElement("span", { className: "iterate-obs-head-meta" }, String(cp.updatedAt || ""))
      ),
      React3.createElement(
        "div",
        { className: "iterate-obs-block-body" },
        React3.createElement(
          "div",
          { className: "iterate-obs-bar", style: { marginBottom: 8 } },
          item("mode", cp.mode || "normal"),
          item("round", cp.round),
          item("maxRounds", cp.maxRounds),
          item("fixed", cp.fixedCount),
          item("resume", cp.resumeCount)
        ),
        React3.createElement(
          "div",
          { className: "iterate-obs-bar", style: { marginBottom: 4 } },
          React3.createElement("button", {
            className: "iterate-btn",
            "data-primary": "",
            "data-copied": copiedKey === "cp-resume" ? "" : void 0,
            onClick: () => copyInstruction("cp-resume", resumeText),
            title: t("\u590D\u5236 iterate_checkpoint resume \u6307\u4EE4\u6587\u672C\uFF08\u52A0\u8F7D\u65AD\u70B9\u5E76\u8BA1\u6570\u4E00\u6B21\u6062\u590D\uFF09")
          }, copiedKey === "cp-resume" ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236\u6062\u590D\u6307\u4EE4")),
          React3.createElement("button", {
            className: "iterate-btn",
            "data-danger": "",
            "data-copied": copiedKey === "cp-clear" ? "" : void 0,
            onClick: () => copyInstruction("cp-clear", clearText),
            title: t("\u590D\u5236 iterate_checkpoint clear \u6307\u4EE4\u6587\u672C\uFF08\u6E05\u9664\u5F53\u524D\u65AD\u70B9\uFF0C\u4F9B\u91CD\u65B0\u5F00\u59CB\uFF09")
          }, copiedKey === "cp-clear" ? t("\u5DF2\u590D\u5236") : t("\u6E05\u9664\u65AD\u70B9"))
        )
      )
    );
  };
  const renderConsole = () => {
    const approval = manifest.approval || { policy: "ask" };
    const policyLabelMap = { ask: t("\u8BE2\u95EE\u7528\u6237"), deny: t("\u62D2\u7EDD"), allow: t("\u76F4\u63A5\u6267\u884C") };
    const policyLabel = policyLabelMap[String(approval.policy || "ask")] || String(approval.policy || "ask");
    const nudge = manifest.nudge || null;
    const present = Boolean(nudge && nudge.text);
    const activeNudgeText = nudge && nudge.text ? nudge.text : "";
    const nudgeInstruction = tf(`\u8BF7\u8C03\u7528 \`iterate_transcript\` \u5199\u5165 nudge \u6307\u4EE4\uFF1A

\`\`\`json
{a0}
\`\`\``, { a0: JSON.stringify({ operation: "nudge", text: nudgeText }, null, 2) });
    const activeClearInstruction = tf(`\u8BF7\u8C03\u7528 \`iterate_transcript\` \u6E05\u9664\u5F53\u524D nudge\uFF1A

\`\`\`json
{a0}
\`\`\``, { a0: JSON.stringify({ operation: "nudge", text: null }, null, 2) });
    const validations = Array.isArray(manifest.validations) ? manifest.validations : [];
    const abortedByValidation = String(manifest.stoppedReason || "") === "aborted_by_validation";
    const validationRows = validations.map((v, i) => {
      const allowed = v.allowed === true;
      const failed = !allowed;
      const highlight = failed && abortedByValidation;
      const exit = typeof v.exitCode === "number" ? `exit ${v.exitCode}` : "exit \u2014";
      const command = String(v.command || "");
      const output = command && Object.hasOwn(validationOutputs, command) ? validationOutputs[command] : null;
      const rowKey = `val-${i}`;
      const outputOpen = openOutputs.has(rowKey);
      const outputText = output ? [
        output.stdout ? `[stdout]
${output.stdout}` : "",
        output.stderr ? `[stderr]
${output.stderr}` : ""
      ].filter(Boolean).join("\n") : "";
      return React3.createElement(
        "div",
        { key: rowKey, className: "iterate-val-item" },
        React3.createElement(
          "div",
          {
            className: "iterate-obs-row",
            "data-status": allowed ? "pass" : "fail",
            "data-highlight": highlight ? "" : void 0,
            title: v.rejectReason ? String(v.rejectReason) : void 0
          },
          React3.createElement("span", { className: "iterate-obs-head-meta" }, `Round ${typeof v.round === "number" ? v.round : "?"}`),
          React3.createElement("code", { className: "iterate-obs-mono" }, command),
          React3.createElement(
            "span",
            { className: "iterate-obs-chip", "data-status": allowed ? "pass" : "fail" },
            allowed ? t("\u901A\u8FC7") : t("\u5931\u8D25")
          ),
          React3.createElement("span", { className: "iterate-obs-head-meta" }, exit),
          highlight ? React3.createElement("span", { className: "iterate-obs-chip", "data-status": "fail" }, t("\u5BFC\u81F4\u4E2D\u6B62")) : null,
          outputText ? React3.createElement("button", {
            className: "iterate-btn",
            "aria-expanded": outputOpen,
            onClick: () => toggleInSet(setOpenOutputs, rowKey),
            title: t("\u5C55\u5F00/\u6536\u8D77\u8BE5\u547D\u4EE4\u7684 stdout / stderr")
          }, outputOpen ? t("\u6536\u8D77\u8F93\u51FA") : t("\u67E5\u770B\u8F93\u51FA")) : React3.createElement("span", {
            className: "iterate-obs-head-meta",
            title: t("\u672C\u4F1A\u8BDD\u8FD8\u6CA1\u6709\u8BE5\u547D\u4EE4\u7684\u8F93\u51FA\uFF08\u8DD1\u4E00\u6B21 iterate_validate \u5373\u53EF\u56DE\u586B\uFF09")
          }, t("\u65E0\u8F93\u51FA"))
        ),
        outputOpen && output ? React3.createElement(
          "div",
          { className: "iterate-obs-output", "data-iterate": "validation-output" },
          React3.createElement(
            "div",
            { className: "iterate-obs-bar", style: { marginBottom: 4 } },
            output.exitCode === null ? React3.createElement("span", { className: "iterate-obs-chip" }, "exit \u2014") : React3.createElement("span", {
              className: "iterate-obs-chip",
              "data-status": output.exitCode === 0 ? "pass" : "fail"
            }, `exit ${output.exitCode}`),
            output.durationMs > 0 ? React3.createElement("span", { className: "iterate-obs-chip" }, `${output.durationMs}ms`) : null,
            output.timedOut ? React3.createElement("span", { className: "iterate-obs-chip", "data-status": "fail" }, t("\u8D85\u65F6")) : null,
            output.canceled ? React3.createElement("span", { className: "iterate-obs-chip", "data-status": "fail" }, t("\u5DF2\u53D6\u6D88")) : null,
            output.truncated ? React3.createElement("span", { className: "iterate-obs-chip", "data-status": "fail" }, t("\u8F93\u51FA\u88AB\u622A\u65AD")) : null,
            output.rejectReason ? React3.createElement("span", { className: "iterate-obs-head-meta" }, output.rejectReason) : null,
            outputText ? React3.createElement("button", {
              className: "iterate-btn",
              "data-copied": copiedKey === `${rowKey}-out` ? "" : void 0,
              onClick: () => copyInstruction(`${rowKey}-out`, outputText),
              title: t("\u590D\u5236\u8BE5\u547D\u4EE4\u7684\u5B8C\u6574\u8F93\u51FA\uFF08\u53EF\u7C98\u8D34\u8FDB PR / issue\uFF09")
            }, copiedKey === `${rowKey}-out` ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236\u8F93\u51FA")) : null
          ),
          outputText ? React3.createElement("pre", { className: "iterate-diff", "data-iterate": "output-body" }, outputText) : React3.createElement("div", { className: "iterate-obs-empty" }, t("\u8BE5\u547D\u4EE4\u6CA1\u6709\u4EA7\u751F\u8F93\u51FA"))
        ) : null
      );
    });
    const outputsAvailable = validations.filter((v) => {
      const cmd = String(v.command || "");
      return cmd && Object.hasOwn(validationOutputs, cmd);
    }).length;
    const validationsBlock = React3.createElement(
      "div",
      { className: "iterate-obs-block", style: { marginTop: 8 } },
      React3.createElement(
        "div",
        { className: "iterate-obs-block-head" },
        React3.createElement("span", {}, t("\u9A8C\u8BC1\u7ED3\u679C")),
        validations.length === 0 ? React3.createElement("span", { className: "iterate-obs-head-meta" }, t("\u672C\u8F6E\u5C1A\u65E0\u9A8C\u8BC1\u8BB0\u5F55")) : React3.createElement("span", { className: "iterate-obs-head-meta" }, tf(`{a0} \u6761\u547D\u4EE4`, { a0: validations.length })),
        outputsAvailable > 0 ? React3.createElement("span", { className: "iterate-obs-chip" }, tf(`{a0} \u6761\u53EF\u67E5\u770B\u8F93\u51FA`, { a0: outputsAvailable })) : null,
        abortedByValidation ? React3.createElement("span", { className: "iterate-obs-badge", "data-status": "fail" }, t("\u56E0\u9A8C\u8BC1\u5931\u8D25\u4E2D\u6B62")) : null
      ),
      React3.createElement(
        "div",
        { className: "iterate-obs-block-body" },
        validations.length === 0 ? React3.createElement(
          "div",
          { className: "iterate-obs-empty" },
          t("\u5C1A\u672A\u62C9\u53D6\u9A8C\u8BC1\u7ED3\u679C\uFF1A\u6570\u636E\u5728\u78C1\u76D8 transcript \u91CC\uFF0C\u70B9\u300C\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u300D\u590D\u5236\u6307\u4EE4\u53D1\u56DE\u4F1A\u8BDD\u5373\u53EF\u56DE\u586B\u3002")
        ) : React3.createElement(React3.Fragment, null, ...validationRows)
      )
    );
    return React3.createElement(
      "div",
      { className: "iterate-obs-block" },
      React3.createElement(
        "div",
        { className: "iterate-obs-block-head" },
        React3.createElement("span", {}, t("\u8FD0\u884C\u63A7\u5236\u53F0")),
        React3.createElement("span", { className: "iterate-obs-badge", "data-live": live ? "" : void 0 }, runStatusText(live, manifest)),
        React3.createElement("span", { className: "iterate-obs-head-meta" }, tf(`\u6279\u51C6\u7B56\u7565\uFF1A{a0}`, { a0: policyLabel }))
      ),
      React3.createElement(
        "div",
        { className: "iterate-obs-block-body" },
        present ? React3.createElement(
          "div",
          { className: "iterate-obs-bar", style: { marginBottom: 6 } },
          React3.createElement("b", {}, t("\u5F53\u524D nudge")),
          React3.createElement("span", { className: "iterate-obs-msg" }, activeNudgeText),
          React3.createElement("button", {
            className: "iterate-btn",
            "data-copied": copiedKey === "nudge-clear" ? "" : void 0,
            onClick: () => copyInstruction("nudge-clear", activeClearInstruction),
            title: t("\u590D\u5236\u6E05\u9664 nudge \u6307\u4EE4\uFF08\u5199 text:null\uFF09\uFF0C\u5728\u8FD0\u884C\u63A7\u5236\u53F0\u63D0\u793A\u6E05\u9664\u5DF2\u6301\u4E45\u5316\u7684 nudge")
          }, copiedKey === "nudge-clear" ? t("\u5DF2\u590D\u5236\u6E05\u9664\u6307\u4EE4") : t("\u590D\u5236\u6E05\u9664\u6307\u4EE4"))
        ) : null,
        React3.createElement("textarea", {
          className: "iterate-obs-input iterate-obs-mono",
          rows: 3,
          placeholder: t("\u8D77\u8349\u4E00\u6761 nudge \u65B9\u5411\u6307\u4EE4\u2026"),
          value: nudgeText,
          "aria-label": t("nudge \u8349\u7A3F"),
          onChange: (e) => setNudgeText(e.target.value)
        }),
        React3.createElement(
          "div",
          { className: "iterate-obs-bar", style: { marginTop: 6 } },
          React3.createElement("button", {
            className: "iterate-btn",
            "data-primary": "",
            "data-copied": copiedKey === "nudge" ? "" : void 0,
            disabled: !nudgeText,
            onClick: () => copyInstruction("nudge", nudgeInstruction),
            title: t("\u590D\u5236 iterate_transcript nudge \u6307\u4EE4\u6587\u672C")
          }, copiedKey === "nudge" ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236 nudge \u6307\u4EE4"))
        ),
        validationsBlock
      )
    );
  };
  const renderTimeline = () => {
    const entries = manifest.timeline || [];
    if (entries.length === 0) {
      return React3.createElement("div", { className: "iterate-obs-empty" }, t("\u6682\u65E0\u65F6\u95F4\u7EBF\u6761\u76EE"));
    }
    const types = Array.from(new Set(entries.map((t2) => String(t2.type || "unknown")).filter(Boolean))).sort();
    const rounds = Array.from(
      new Set(entries.map((t2) => typeof t2.round === "number" ? String(t2.round) : "").filter(Boolean))
    ).sort((a, b) => Number(a) - Number(b));
    const filtered = filterTimelineEntries(entries, {
      type: timelineType,
      round: timelineRound,
      search: timelineSearch
    });
    const filterActive = Boolean(timelineType || timelineRound || timelineSearch.trim());
    const clearTimelineFilter = () => {
      setTimelineType("");
      setTimelineRound("");
      setTimelineSearch("");
    };
    const sorted = filtered.slice();
    const rows = sorted.map((t2, i) => {
      const k = `f7-${i}`;
      let dataText = "";
      if (t2.data && typeof t2.data === "object") {
        try {
          dataText = JSON.stringify(t2.data);
        } catch {
          dataText = String(t2.data);
        }
      }
      return React3.createElement(
        "div",
        { key: k, className: "iterate-obs-row", style: { flexDirection: "column", alignItems: "flex-start" } },
        React3.createElement(
          "div",
          { className: "iterate-obs-bar", style: { width: "100%" } },
          React3.createElement("span", { className: "iterate-obs-chip" }, String(t2.type || "?")),
          React3.createElement(
            "span",
            { className: "iterate-obs-head-meta" },
            `${typeof t2.round === "number" ? `Round ${t2.round} \xB7 ` : ""}${String(t2.timestamp || "")}`
          )
        ),
        dataText ? React3.createElement("div", { className: "iterate-obs-code" }, dataText) : null
      );
    });
    const filterBar = React3.createElement(
      "div",
      { className: "iterate-obs-bar", style: { marginBottom: 8 } },
      React3.createElement("b", {}, t("\u65F6\u95F4\u7EBF")),
      React3.createElement(
        "select",
        {
          className: "iterate-filter-select",
          value: timelineType,
          "aria-label": t("\u6309\u65F6\u95F4\u7EBF\u7C7B\u578B\u7B5B\u9009"),
          onChange: (e) => setTimelineType(e.target.value)
        },
        React3.createElement("option", { value: "" }, t("\u5168\u90E8\u7C7B\u578B")),
        ...types.map((t2) => React3.createElement("option", { key: t2, value: t2 }, t2))
      ),
      React3.createElement(
        "select",
        {
          className: "iterate-filter-select",
          value: timelineRound,
          "aria-label": t("\u6309\u8F6E\u6B21\u7B5B\u9009"),
          onChange: (e) => setTimelineRound(e.target.value)
        },
        React3.createElement("option", { value: "" }, t("\u5168\u90E8\u8F6E\u6B21")),
        ...rounds.map((r) => React3.createElement("option", { key: r, value: r }, `Round ${r}`))
      ),
      React3.createElement("input", {
        className: "iterate-filter-search",
        type: "search",
        placeholder: t("\u641C\u7D22\u65F6\u95F4\u7EBF\u2026"),
        "aria-label": t("\u641C\u7D22\u65F6\u95F4\u7EBF"),
        value: timelineSearch,
        onChange: (e) => setTimelineSearch(e.target.value)
      }),
      filterActive ? React3.createElement("button", {
        className: "iterate-filter-clear",
        onClick: clearTimelineFilter,
        title: t("\u6E05\u9664\u5168\u90E8\u7B5B\u9009")
      }, t("\u6E05\u9664")) : null,
      React3.createElement("span", { className: "iterate-filter-count" }, `${filtered.length}/${entries.length}`)
    );
    if (rows.length === 0) {
      return React3.createElement(
        "div",
        {},
        filterBar,
        React3.createElement("div", { className: "iterate-obs-empty" }, t("\u65E0\u5339\u914D\u7684\u65F6\u95F4\u7EBF\u6761\u76EE"))
      );
    }
    return React3.createElement("div", {}, filterBar, ...rows);
  };
  const renderQualityGate = () => {
    const gateInstruction = buildQualityGateQueryInstruction();
    const gateClearInstruction = buildQualityGateClearInstruction();
    const computeInput = deriveQualityGateComputeInput(
      manifest,
      qualityGate
    );
    const computeInstruction = buildQualityGateComputeInstruction(computeInput);
    const hasComputeData = computeInput.dimensions.length > 0 || computeInput.findings.length > 0 || computeInput.validationResults.length > 0;
    const gate = qualityGate;
    const dims = gate && gate.dimensions ? gate.dimensions : [];
    const hasGate = gate !== null && Boolean(gate.overallStatus || gate.overallScore != null || dims.length > 0);
    const status = gate && gate.overallStatus ? String(gate.overallStatus) : "pending";
    const statusLabel = status === "pass" ? "PASS" : status === "fail" ? "FAIL" : "PENDING";
    const num2 = (v) => Number(v != null ? v : 0);
    const pulled = toolCalledInSession(session, "iterate_quality_gate");
    const headerBar = React3.createElement(
      "div",
      { className: "iterate-obs-bar", style: { marginBottom: 8 } },
      React3.createElement("b", {}, t("\u8D28\u91CF\u95E8\u7981")),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-primary": "",
        "data-copied": copiedKey === "qgate" ? "" : void 0,
        onClick: () => copyInstruction("qgate", gateInstruction),
        title: t("\u590D\u5236 iterate_quality_gate \u67E5\u8BE2\u6307\u4EE4\uFF08\u542B JSON \u53C2\u6570\uFF09")
      }, copiedKey === "qgate" ? t("\u5DF2\u590D\u5236") : t("\u67E5\u8BE2\u95E8\u7981")),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-primary": "",
        "data-copied": copiedKey === "qgate-compute" ? "" : void 0,
        disabled: !hasComputeData,
        onClick: () => copyInstruction("qgate-compute", computeInstruction),
        title: hasComputeData ? t("\u590D\u5236 iterate_quality_gate compute \u6307\u4EE4\uFF1A\u4ECE\u5F53\u524D\u4F1A\u8BDD\u63A8\u5BFC\u7EF4\u5EA6/\u53D1\u73B0/\u9A8C\u8BC1\u7ED3\u679C\uFF0C\u4E00\u952E\u91CD\u7B97\u5E76\u6301\u4E45\u5316\u95E8\u7981\u8BC1\u4E66") : t("\u5F53\u524D\u4F1A\u8BDD\u6CA1\u6709\u53EF\u91CD\u7B97\u7684\u95E8\u7981\u6570\u636E\uFF08\u9700\u5148\u6709\u5BA1\u67E5/\u9A8C\u8BC1\u7ED3\u679C\uFF09")
      }, copiedKey === "qgate-compute" ? t("\u5DF2\u590D\u5236") : t("\u91CD\u7B97\u95E8\u7981")),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-danger": "",
        "data-copied": copiedKey === "qgate-clear" ? "" : void 0,
        onClick: () => copyInstruction("qgate-clear", gateClearInstruction),
        title: t("\u590D\u5236 iterate_quality_gate clear \u6307\u4EE4\u6587\u672C\uFF08\u91CD\u7F6E\u9648\u65E7\u7684 FAIL \u8BC1\u4E66\uFF09")
      }, copiedKey === "qgate-clear" ? t("\u5DF2\u590D\u5236") : t("\u6E05\u9664\u95E8\u7981")),
      // Gap #4: the browser cannot read `.iterate/` directly — one click
      // copies the pull instruction that makes the model echo it into the stream.
      React3.createElement("button", {
        className: "iterate-btn",
        "data-copied": copiedKey === "disk-snapshot" ? "" : void 0,
        onClick: () => copyInstruction("disk-snapshot", pullInstruction),
        title: t("\u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4\uFF1A\u8BA9\u6A21\u578B\u56DE\u663E .iterate/ \u4E0B\u7684\u95E8\u7981\u3001\u7ECF\u9A8C\u3001\u9632\u5FA1\u4E8B\u4EF6\u4E0E transcript")
      }, copiedKey === "disk-snapshot" ? t("\u5DF2\u590D\u5236") : t("\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167"))
    );
    if (!hasGate) {
      return React3.createElement(
        "div",
        {},
        headerBar,
        React3.createElement(
          "div",
          { className: "iterate-obs-block" },
          React3.createElement(
            "div",
            { className: "iterate-obs-block-head" },
            React3.createElement("span", {}, t("\u8D28\u91CF\u95E8\u7981\u89C6\u56FE")),
            React3.createElement("span", { className: "iterate-obs-badge" }, "v3.0")
          ),
          React3.createElement(
            "div",
            { className: "iterate-obs-block-body" },
            React3.createElement(
              "div",
              { className: "iterate-obs-msg" },
              // Gap #4: distinguish "we pulled it and it is empty" from "we
              // never asked the model to read the disk".
              diskEmptyStateText(pulled, t("\u8D28\u91CF\u95E8\u7981\u8BC1\u4E66"), getLang())
            ),
            React3.createElement(
              "div",
              { className: "iterate-obs-msg", style: { marginTop: 6 } },
              t("\u8D28\u91CF\u95E8\u7981\u663E\u793A\u5404\u7EF4\u5EA6\u6536\u655B\u5EA6\u3001\u9A8C\u8BC1\u901A\u8FC7\u7387\u548C\u6574\u4F53 PASS/FAIL \u72B6\u6001\u3002")
            ),
            React3.createElement(
              "div",
              { className: "iterate-obs-bar", style: { marginTop: 8 } },
              React3.createElement("button", {
                className: "iterate-btn",
                "data-copied": copiedKey === "qgate-instr" ? "" : void 0,
                onClick: () => copyInstruction("qgate-instr", gateInstruction),
                title: t("\u590D\u5236\u67E5\u8BE2\u6307\u4EE4")
              }, copiedKey === "qgate-instr" ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236\u67E5\u8BE2\u6307\u4EE4")),
              React3.createElement("button", {
                className: "iterate-btn",
                "data-copied": copiedKey === "disk-snapshot-2" ? "" : void 0,
                onClick: () => copyInstruction("disk-snapshot-2", pullInstruction),
                title: t("\u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4")
              }, copiedKey === "disk-snapshot-2" ? t("\u5DF2\u590D\u5236") : t("\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167"))
            )
          )
        )
      );
    }
    return React3.createElement(
      "div",
      {},
      headerBar,
      React3.createElement(
        "div",
        { className: "iterate-obs-block" },
        React3.createElement(
          "div",
          { className: "iterate-obs-block-head" },
          React3.createElement("span", { className: "iterate-gate", "data-status": status }, statusLabel),
          React3.createElement(
            "span",
            { className: "iterate-obs-head-meta" },
            tf(`\u6574\u4F53\u8BC4\u5206 {a0} \xB7 \u9A8C\u8BC1 {a1}/{a2} \xB7 \u901A\u8FC7\u7387 {a3}%`, { a0: num2(gate && gate.overallScore), a1: num2(gate && gate.passedChecks), a2: num2(gate && gate.totalChecks), a3: num2(gate && gate.verificationPassRate) })
          )
        ),
        React3.createElement(
          "div",
          { className: "iterate-obs-block-body" },
          dims.length > 0 ? React3.createElement(
            "div",
            { className: "iterate-obs-bar", style: { flexWrap: "wrap", gap: 6 } },
            ...dims.map(
              (d, i) => React3.createElement(
                "span",
                { key: `gdim-${i}`, className: "iterate-obs-chip" },
                tf(`{a0} \xB7 \u6536\u655B {a1}% \xB7 \u8BC4\u5206 {a2}`, { a0: String(d.dimension || "?"), a1: num2(d.convergenceRate), a2: num2(d.score) })
              )
            )
          ) : null,
          React3.createElement(
            "div",
            { className: "iterate-obs-bar", style: { flexWrap: "wrap" } },
            ...dims.map((d, i) => {
              const fill = Math.min(100, Math.max(0, num2(d.score)));
              return React3.createElement(
                "div",
                { key: `gbar-${i}`, className: "iterate-dim-score" },
                React3.createElement("span", {}, String(d.dimension || "?")),
                React3.createElement(
                  "div",
                  { className: "iterate-dim-score-bar" },
                  React3.createElement("div", {
                    className: "iterate-dim-score-fill",
                    "data-status": String(d.status || "warn"),
                    style: { width: `${fill}%` }
                  })
                ),
                React3.createElement("span", {}, tf(`\u8BC4\u5206 {a0} \xB7 \u53D1\u73B0 {a1} \xB7 \u5DF2\u4FEE\u590D {a2}`, { a0: num2(d.score), a1: num2(d.findingsCount), a2: num2(d.fixedCount) }))
              );
            })
          ),
          gate && gate.failReason ? React3.createElement("div", { className: "iterate-obs-msg", style: { marginTop: 6 } }, tf(`\u5931\u8D25\u539F\u56E0\uFF1A{a0}`, { a0: String(gate.failReason) })) : null
        )
      )
    );
  };
  const renderExperienceBank = () => {
    const expInstruction = expSearch ? tf(`\u8BF7\u8C03\u7528 \`iterate_experience\` \u641C\u7D22\u7ECF\u9A8C\uFF1A

\`\`\`json
{a0}
\`\`\``, { a0: JSON.stringify({ operation: "search", query: expSearch }, null, 2) }) : buildExperienceListInstruction();
    const expEntries = experienceBank && experienceBank.entries ? experienceBank.entries : [];
    const query = expSearch.trim().toLowerCase();
    const visible = query ? expEntries.filter(
      (e) => [e.pattern, e.description, e.id, e.dimension, e.severity, ...e.tags || []].filter(Boolean).some((t2) => String(t2).toLowerCase().includes(query))
    ) : expEntries;
    const pulled = toolCalledInSession(session, "iterate_experience");
    const matchFindings = manifest && Array.isArray(manifest.findings) ? manifest.findings : [];
    const matchInstruction = buildExperienceMatchInstruction(matchFindings);
    const matchResult = experienceMatch;
    const matchRows = (matchResult && Array.isArray(matchResult.matches) ? matchResult.matches : []).map((m, i) => {
      const entry = m.entry || {};
      const score = typeof m.score === "number" && Number.isFinite(m.score) ? Math.round(m.score) : 0;
      const reasons = (m.reasons || []).filter((r) => typeof r === "string" && r.length > 0);
      const adoptInstruction = tf(`\u8BF7\u8C03\u7528 \`iterate_experience\` \u91C7\u7EB3\u7ECF\u9A8C\u5E76\u5E94\u7528\u5DF2\u9A8C\u8BC1\u4FEE\u6CD5\uFF1A

\`\`\`json
{a0}
\`\`\``, { a0: JSON.stringify({ operation: "get", id: entry.id }, null, 2) });
      return React3.createElement(
        "div",
        { key: `exp-match-${i}`, className: "iterate-obs-block" },
        React3.createElement(
          "div",
          { className: "iterate-obs-block-head" },
          React3.createElement("span", { className: "iterate-obs-chip", "data-status": score >= 70 ? "pass" : void 0 }, tf(`\u8BC4\u5206 {a0}`, { a0: score })),
          React3.createElement("span", { className: "iterate-obs-chip" }, tf(`\u53D1\u73B0 #{a0}`, { a0: typeof m.findingIndex === "number" ? m.findingIndex : i })),
          React3.createElement("span", {}, String(entry.pattern || entry.id || "?")),
          React3.createElement("span", { className: "iterate-exp-hit" }, tf(`\u547D\u4E2D {a0} \u6B21`, { a0: entry.hitCount ?? 0 }))
        ),
        React3.createElement(
          "div",
          { className: "iterate-obs-block-body" },
          reasons.length > 0 ? React3.createElement("div", { className: "iterate-obs-msg" }, tf(`\u7406\u7531\uFF1A{a0}`, { a0: reasons.join(" \xB7 ") })) : null,
          React3.createElement("div", { className: "iterate-obs-msg" }, String(entry.description || "")),
          React3.createElement(
            "div",
            { className: "iterate-obs-bar", style: { marginTop: 6 } },
            entry.verifiedFix ? React3.createElement("button", {
              className: "iterate-btn",
              "data-primary": "",
              "data-copied": copiedKey === `exp-match-adopt-${i}` ? "" : void 0,
              onClick: () => copyInstruction(`exp-match-adopt-${i}`, adoptInstruction),
              title: t("\u590D\u5236\u91C7\u7EB3\u6307\u4EE4\uFF08\u67E5\u8BE2\u8BE5\u7ECF\u9A8C\u5E76\u5E94\u7528\u5230\u5F53\u524D\u4E0A\u4E0B\u6587\uFF09")
            }, copiedKey === `exp-match-adopt-${i}` ? t("\u5DF2\u590D\u5236") : t("\u91C7\u7EB3")) : null
          )
        )
      );
    });
    const matchSection = matchResult ? React3.createElement(
      "div",
      { style: { marginBottom: 10 } },
      React3.createElement(
        "div",
        { className: "iterate-obs-bar", style: { marginBottom: 6 } },
        React3.createElement("b", {}, t("\u5339\u914D\u7ED3\u679C")),
        React3.createElement(
          "span",
          { className: "iterate-obs-head-meta" },
          tf(`{a0} \u6761\uFF08\u6BD4\u8F83 {a1} \u6761\u7ECF\u9A8C\u3001{a2} \u4E2A\u53D1\u73B0\uFF09`, {
            a0: matchRows.length,
            a1: typeof matchResult.considered === "number" ? matchResult.considered : 0,
            a2: typeof matchResult.findings === "number" ? matchResult.findings : 0
          })
        )
      ),
      matchRows.length > 0 ? React3.createElement("div", {}, ...matchRows) : React3.createElement(
        "div",
        { className: "iterate-obs-empty" },
        tf(`\u672A\u5339\u914D\u5230\u76F8\u4F3C\u7684\u5386\u53F2\u7ECF\u9A8C\uFF08\u5DF2\u6BD4\u8F83 {a0} \u6761\u7ECF\u9A8C\u3001{a1} \u4E2A\u53D1\u73B0\uFF09\u3002`, {
          a0: typeof matchResult.considered === "number" ? matchResult.considered : 0,
          a1: typeof matchResult.findings === "number" ? matchResult.findings : 0
        })
      )
    ) : null;
    const resultRows = visible.map((e, i) => {
      const adoptInstruction = tf(`\u8BF7\u8C03\u7528 \`iterate_experience\` \u91C7\u7EB3\u7ECF\u9A8C\u5E76\u5E94\u7528\u5DF2\u9A8C\u8BC1\u4FEE\u6CD5\uFF1A

\`\`\`json
{a0}
\`\`\``, { a0: JSON.stringify({ operation: "get", id: e.id }, null, 2) });
      return React3.createElement(
        "div",
        { key: `exp-${i}`, className: "iterate-obs-block" },
        React3.createElement(
          "div",
          { className: "iterate-obs-block-head" },
          React3.createElement("span", { className: "iterate-obs-chip" }, String(e.dimension || "")),
          React3.createElement("span", {}, String(e.pattern || "?")),
          React3.createElement("span", { className: "iterate-exp-hit" }, tf(`\u547D\u4E2D {a0} \u6B21`, { a0: e.hitCount ?? 0 }))
        ),
        React3.createElement(
          "div",
          { className: "iterate-obs-block-body" },
          React3.createElement("div", { className: "iterate-obs-msg" }, String(e.description || "")),
          React3.createElement(
            "div",
            { className: "iterate-obs-bar", style: { marginTop: 6 } },
            e.verifiedFix ? React3.createElement("button", {
              className: "iterate-btn",
              "data-primary": "",
              "data-copied": copiedKey === `exp-adopt-${i}` ? "" : void 0,
              onClick: () => copyInstruction(`exp-adopt-${i}`, adoptInstruction),
              title: t("\u590D\u5236\u91C7\u7EB3\u6307\u4EE4\uFF08\u67E5\u8BE2\u8BE5\u7ECF\u9A8C\u5E76\u5E94\u7528\u5230\u5F53\u524D\u4E0A\u4E0B\u6587\uFF09")
            }, copiedKey === `exp-adopt-${i}` ? t("\u5DF2\u590D\u5236") : t("\u91C7\u7EB3")) : null
          )
        )
      );
    });
    return React3.createElement(
      "div",
      {},
      React3.createElement(
        "div",
        { className: "iterate-obs-bar", style: { marginBottom: 8 } },
        React3.createElement("b", {}, t("\u7ECF\u9A8C\u94F6\u884C")),
        React3.createElement("span", { className: "iterate-obs-head-meta" }, tf(`\u4F1A\u8BDD\u5185 {a0} \u6761`, { a0: expEntries.length })),
        React3.createElement("button", {
          className: "iterate-btn",
          "data-primary": "",
          "data-copied": copiedKey === "exp-list" ? "" : void 0,
          onClick: () => copyInstruction("exp-list", buildExperienceListInstruction()),
          title: t("\u590D\u5236\u5217\u51FA\u7ECF\u9A8C\u6307\u4EE4\uFF08\u542B JSON \u53C2\u6570\uFF09")
        }, copiedKey === "exp-list" ? t("\u5DF2\u590D\u5236") : t("\u5217\u51FA\u7ECF\u9A8C")),
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": copiedKey === "exp-match" ? "" : void 0,
          disabled: matchFindings.length === 0,
          onClick: () => copyInstruction("exp-match", matchInstruction),
          title: matchFindings.length === 0 ? t("\u5F53\u524D transcript \u6CA1\u6709\u53EF\u5339\u914D\u7684\u53D1\u73B0") : t("\u590D\u5236\u5339\u914D\u6307\u4EE4\uFF1A\u628A\u5F53\u524D\u8BC4\u5BA1\u53D1\u73B0\u4E0E\u7ECF\u9A8C\u5E93\u5386\u53F2\u7ECF\u9A8C\u9010\u6761\u6BD4\u5BF9\u8BC4\u5206")
        }, copiedKey === "exp-match" ? t("\u5DF2\u590D\u5236") : t("\u5339\u914D\u5F53\u524D\u53D1\u73B0")),
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": copiedKey === "exp-snapshot" ? "" : void 0,
          onClick: () => copyInstruction("exp-snapshot", pullInstruction),
          title: t("\u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4\uFF1A\u628A .iterate/ \u4E0B\u7684\u7ECF\u9A8C\u94F6\u884C\u7B49\u4EA7\u7269\u56DE\u663E\u8FDB\u4F1A\u8BDD")
        }, copiedKey === "exp-snapshot" ? t("\u5DF2\u590D\u5236") : t("\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167"))
      ),
      React3.createElement(
        "div",
        { className: "iterate-obs-bar", style: { marginBottom: 8 } },
        React3.createElement("input", {
          className: "iterate-filter-search",
          type: "search",
          placeholder: t("\u641C\u7D22\u7ECF\u9A8C\u6A21\u5F0F\u2026"),
          "aria-label": t("\u641C\u7D22\u7ECF\u9A8C"),
          value: expSearch,
          onChange: (e) => setExpSearch(e.target.value)
        }),
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": copiedKey === "exp-search" ? "" : void 0,
          disabled: !expSearch,
          onClick: () => copyInstruction("exp-search", expInstruction),
          title: t("\u590D\u5236\u641C\u7D22\u6307\u4EE4")
        }, copiedKey === "exp-search" ? t("\u5DF2\u590D\u5236") : t("\u641C\u7D22"))
      ),
      matchSection,
      resultRows.length > 0 ? React3.createElement("div", {}, ...resultRows) : expEntries.length > 0 ? React3.createElement("div", { className: "iterate-obs-empty" }, t("\u6CA1\u6709\u5339\u914D\u300C") + expSearch + t("\u300D\u7684\u7ECF\u9A8C")) : React3.createElement(
        "div",
        {},
        // Gap #4: separate "pulled and empty" from "never pulled".
        React3.createElement("div", { className: "iterate-obs-empty" }, diskEmptyStateText(pulled, t("\u7ECF\u9A8C\u94F6\u884C"), getLang())),
        React3.createElement("div", { className: "iterate-obs-empty" }, t("\u4E5F\u53EF\u70B9\u300C\u5217\u51FA\u7ECF\u9A8C\u300D\u67E5\u8BE2\u78C1\u76D8\u4E0A\u7684\u5168\u90E8\u5386\u53F2\u7ECF\u9A8C\u3002"))
      )
    );
  };
  const renderDefenseEvents = () => {
    const defenseInstruction = defenseFilter ? tf(`\u8BF7\u8C03\u7528 \`iterate_defense_events\` \u67E5\u8BE2\u9632\u5FA1\u4E8B\u4EF6\uFF1A

\`\`\`json
{a0}
\`\`\``, { a0: JSON.stringify({ operation: "list", type: defenseFilter || void 0 }, null, 2) }) : buildDefenseEventsListInstruction();
    const typeOptions = [
      { value: "", label: t("\u5168\u90E8\u7C7B\u578B") },
      { value: "precondition_failed", label: t("\u524D\u7F6E\u6821\u9A8C\u5931\u8D25") },
      { value: "rollback", label: t("\u56DE\u6EDA") },
      { value: "invariant_violated", label: t("\u4E0D\u53D8\u91CF\u8FDD\u53CD") },
      { value: "assumption_falsified", label: t("\u5047\u8BBE\u88AB\u8BC1\u4F2A") }
    ];
    const TYPE_LABEL = {
      precondition_failed: t("\u524D\u7F6E\u6821\u9A8C\u5931\u8D25"),
      rollback: t("\u56DE\u6EDA"),
      invariant_violated: t("\u4E0D\u53D8\u91CF\u8FDD\u53CD"),
      assumption_falsified: t("\u5047\u8BBE\u88AB\u8BC1\u4F2A")
    };
    const counts = defenseEvents && defenseEvents.counts || {};
    const allEvents = defenseEvents && defenseEvents.events ? defenseEvents.events : [];
    const totalCount = typeOptions.slice(1).reduce((acc, o) => acc + (counts[o.value] || 0), 0);
    const visibleEvents = defenseFilter ? allEvents.filter((e) => e.type === defenseFilter) : allEvents;
    const headerBar = React3.createElement(
      "div",
      { className: "iterate-obs-bar", style: { marginBottom: 8 } },
      React3.createElement("b", {}, t("\u9632\u5FA1\u4E8B\u4EF6")),
      React3.createElement("span", { className: "iterate-obs-head-meta" }, tf(`\u4F1A\u8BDD\u5185 {a0} \u6761 / \u7D2F\u8BA1 {a1}`, { a0: allEvents.length, a1: totalCount })),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-primary": "",
        "data-copied": copiedKey === "defense-list" ? "" : void 0,
        onClick: () => copyInstruction("defense-list", buildDefenseEventsListInstruction()),
        title: t("\u590D\u5236\u5217\u51FA\u9632\u5FA1\u4E8B\u4EF6\u6307\u4EE4\uFF08\u542B JSON \u53C2\u6570\uFF09")
      }, copiedKey === "defense-list" ? t("\u5DF2\u590D\u5236") : t("\u5217\u51FA\u4E8B\u4EF6")),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-copied": copiedKey === "defense-snapshot" ? "" : void 0,
        onClick: () => copyInstruction("defense-snapshot", pullInstruction),
        title: t("\u590D\u5236\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167\u6307\u4EE4\uFF1A\u628A .iterate/ \u4E0B\u7684\u9632\u5FA1\u4E8B\u4EF6\u6D41\u56DE\u663E\u8FDB\u4F1A\u8BDD")
      }, copiedKey === "defense-snapshot" ? t("\u5DF2\u590D\u5236") : t("\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167")),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-copied": copiedKey === "defense-counts" ? "" : void 0,
        onClick: () => copyInstruction("defense-counts", tf(`\u8BF7\u8C03\u7528 \`iterate_defense_events\` \u67E5\u8BE2\u4E8B\u4EF6\u7EDF\u8BA1\uFF1A

\`\`\`json
{a0}
\`\`\``, { a0: JSON.stringify({ operation: "counts" }, null, 2) })),
        title: t("\u590D\u5236\u7EDF\u8BA1\u6307\u4EE4\uFF08\u542B JSON \u53C2\u6570\uFF09")
      }, copiedKey === "defense-counts" ? t("\u5DF2\u590D\u5236") : t("\u7EDF\u8BA1")),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-danger": "",
        "data-copied": copiedKey === "defense-clear" ? "" : void 0,
        onClick: () => copyInstruction("defense-clear", tf(`\u8BF7\u8C03\u7528 \`iterate_defense_events\` \u6E05\u9664\u9632\u5FA1\u4E8B\u4EF6\u6D41\uFF1A

\`\`\`json
{a0}
\`\`\``, { a0: JSON.stringify({ operation: "clear" }, null, 2) })),
        title: t("\u590D\u5236 iterate_defense_events clear \u6307\u4EE4\u6587\u672C\uFF08\u91CD\u7F6E\u9648\u65E7\u4E8B\u4EF6\u6D41\uFF09")
      }, copiedKey === "defense-clear" ? t("\u5DF2\u590D\u5236") : t("\u6E05\u9664\u4E8B\u4EF6"))
    );
    if (allEvents.length === 0 && totalCount === 0) {
      return React3.createElement(
        "div",
        {},
        headerBar,
        React3.createElement(
          "div",
          { className: "iterate-obs-block" },
          React3.createElement(
            "div",
            { className: "iterate-obs-block-head" },
            React3.createElement("span", {}, t("\u9632\u5FA1\u4E8B\u4EF6\u6D41")),
            React3.createElement("span", { className: "iterate-obs-badge" }, "v3.0")
          ),
          React3.createElement(
            "div",
            { className: "iterate-obs-block-body" },
            React3.createElement(
              "div",
              { className: "iterate-obs-msg" },
              diskEmptyStateText(toolCalledInSession(session, "iterate_defense_events"), t("\u9632\u5FA1\u4E8B\u4EF6\u6D41"), getLang())
            ),
            React3.createElement(
              "div",
              { className: "iterate-obs-msg", style: { marginTop: 6 } },
              t("\u9632\u5FA1\u4E8B\u4EF6\u5305\u62EC\uFF1A\u524D\u7F6E\u6821\u9A8C\u5931\u8D25\u3001\u56DE\u6EDA\u3001\u4E0D\u53D8\u91CF\u8FDD\u53CD\u3001\u5047\u8BBE\u88AB\u8BC1\u4F2A\u3002")
            ),
            React3.createElement(
              "div",
              { className: "iterate-obs-bar", style: { marginTop: 8 } },
              React3.createElement("button", {
                className: "iterate-btn",
                "data-copied": copiedKey === "defense-instr" ? "" : void 0,
                onClick: () => copyInstruction("defense-instr", defenseInstruction),
                title: t("\u590D\u5236\u67E5\u8BE2\u6307\u4EE4")
              }, copiedKey === "defense-instr" ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236\u67E5\u8BE2\u6307\u4EE4"))
            )
          )
        )
      );
    }
    const filterBar = React3.createElement(
      "div",
      { className: "iterate-obs-bar", style: { marginBottom: 8 } },
      React3.createElement(
        "select",
        {
          className: "iterate-filter-select",
          value: defenseFilter,
          "aria-label": t("\u6309\u4E8B\u4EF6\u7C7B\u578B\u7B5B\u9009"),
          onChange: (e) => setDefenseFilter(e.target.value)
        },
        ...typeOptions.map((opt) => React3.createElement("option", { key: opt.value, value: opt.value }, opt.label))
      ),
      defenseFilter ? React3.createElement("button", {
        className: "iterate-filter-clear",
        onClick: () => setDefenseFilter(""),
        title: t("\u6E05\u9664\u7C7B\u578B\u7B5B\u9009")
      }, t("\u6E05\u9664")) : null
    );
    let eventRows = [];
    if (visibleEvents.length > 0) {
      eventRows = visibleEvents.map((e, i) => {
        const type = String(e.type || "unknown");
        const loc = `${String(e.file || "?")}${typeof e.line === "number" && e.line > 0 ? `:${e.line}` : ""}`;
        return React3.createElement(
          "div",
          { key: `def-${i}`, className: "iterate-obs-block" },
          React3.createElement(
            "div",
            { className: "iterate-obs-block-head" },
            React3.createElement("span", { className: "iterate-defense-badge", "data-type": type }, TYPE_LABEL[type] || type),
            typeof e.round === "number" ? React3.createElement("span", { className: "iterate-obs-head-meta" }, `Round ${e.round}`) : null,
            React3.createElement("span", { className: "iterate-obs-head-meta" }, loc)
          ),
          React3.createElement(
            "div",
            { className: "iterate-obs-block-body" },
            React3.createElement("div", { className: "iterate-obs-msg" }, String(e.description || "")),
            e.defense ? React3.createElement("div", { className: "iterate-obs-msg", style: { marginTop: 4 } }, tf(`\u9632\u7EBF\uFF1A{a0}`, { a0: String(e.defense) })) : null
          )
        );
      });
    }
    return React3.createElement(
      "div",
      {},
      headerBar,
      filterBar,
      React3.createElement(
        "div",
        { className: "iterate-obs-bar", style: { flexWrap: "wrap", gap: 6, marginBottom: 8 } },
        ...typeOptions.slice(1).map(
          (opt) => React3.createElement(
            "span",
            { key: `cnt-${opt.value}`, className: "iterate-defense-badge", "data-type": opt.value },
            `${opt.label} ${counts[opt.value] || 0}`
          )
        )
      ),
      eventRows.length > 0 ? React3.createElement("div", {}, ...eventRows) : React3.createElement("div", { className: "iterate-obs-empty" }, t("\u6CA1\u6709\u5339\u914D\u8BE5\u7C7B\u578B\u7684\u9632\u5FA1\u4E8B\u4EF6"))
    );
  };
  const renderPreflight = () => {
    const preflightInstruction = buildPreflightInstruction();
    const report = preflight;
    const hasReport = report !== null && Array.isArray(report.checks);
    const ready = report !== null && report.ready === true;
    const blocking = Number(report && report.blocking != null ? report.blocking : 0);
    const warnings = Number(report && report.warnings != null ? report.warnings : 0);
    const statusLabel = !hasReport ? t("\u5F85\u9884\u68C0") : ready ? t("\u5C31\u7EEA") : t("\u672A\u5C31\u7EEA");
    const statusTone = !hasReport ? "pending" : ready ? "pass" : "fail";
    const headerBar = React3.createElement(
      "div",
      { className: "iterate-obs-bar", style: { marginBottom: 8 } },
      React3.createElement("b", {}, t("\u5F00\u8DD1\u9884\u68C0")),
      React3.createElement("span", { className: "iterate-gate", "data-status": statusTone }, statusLabel),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-primary": "",
        "data-copied": copiedKey === "preflight" ? "" : void 0,
        onClick: () => copyInstruction("preflight", preflightInstruction),
        title: t("\u590D\u5236 iterate_preflight \u9884\u68C0\u6307\u4EE4\uFF08\u542B JSON \u53C2\u6570\uFF09")
      }, copiedKey === "preflight" ? t("\u5DF2\u590D\u5236") : t("\u8FD0\u884C\u9884\u68C0"))
    );
    if (!hasReport) {
      return React3.createElement(
        "div",
        {},
        headerBar,
        React3.createElement(
          "div",
          { className: "iterate-obs-block" },
          React3.createElement(
            "div",
            { className: "iterate-obs-block-head" },
            React3.createElement("span", {}, t("\u5F00\u8DD1\u9884\u68C0\u6E05\u5355")),
            React3.createElement("span", { className: "iterate-obs-badge" }, "v3.12")
          ),
          React3.createElement(
            "div",
            { className: "iterate-obs-block-body" },
            React3.createElement(
              "div",
              { className: "iterate-obs-msg" },
              // Gap #4: separate "pulled and empty" from "never pulled".
              diskEmptyStateText(toolCalledInSession(session, "iterate_preflight"), t("\u9884\u68C0\u7ED3\u679C"), getLang())
            ),
            React3.createElement(
              "div",
              { className: "iterate-obs-msg", style: { marginTop: 6 } },
              t("\u5F00\u8DD1\u524D\u5148\u9884\u68C0\uFF1A\u786E\u8BA4\u9A8C\u8BC1\u547D\u4EE4\u3001Git\u3001\u5DE5\u4F5C\u533A\u3001\u9648\u65E7\u95E8\u7981\u4E0E\u4E2D\u65AD\u65AD\u70B9\u90FD\u5DF2\u5C31\u7EEA\uFF0C\u907F\u514D\u5F00\u8DD1\u540E\u624D\u53D1\u73B0\u73AF\u5883\u95EE\u9898\u3002")
            ),
            React3.createElement(
              "div",
              { className: "iterate-obs-bar", style: { marginTop: 8 } },
              React3.createElement("button", {
                className: "iterate-btn",
                "data-copied": copiedKey === "preflight-instr" ? "" : void 0,
                onClick: () => copyInstruction("preflight-instr", preflightInstruction),
                title: t("\u590D\u5236\u9884\u68C0\u6307\u4EE4")
              }, copiedKey === "preflight-instr" ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236\u9884\u68C0\u6307\u4EE4"))
            )
          )
        )
      );
    }
    if (report && report.ok === false) {
      return React3.createElement(
        "div",
        {},
        headerBar,
        React3.createElement(
          "div",
          { className: "iterate-obs-block" },
          React3.createElement(
            "div",
            { className: "iterate-obs-block-head" },
            React3.createElement("span", {}, t("\u5F00\u8DD1\u9884\u68C0\u6E05\u5355")),
            React3.createElement("span", { className: "iterate-obs-badge" }, "v3.12")
          ),
          React3.createElement(
            "div",
            { className: "iterate-obs-block-body" },
            React3.createElement(
              "div",
              { className: "iterate-obs-msg" },
              tf("\u9884\u68C0\u5931\u8D25\uFF1A{a0}", { a0: String(report.error || "") })
            )
          )
        )
      );
    }
    const CHECK_META = {
      validation: {
        label: t("\u9A8C\u8BC1\u547D\u4EE4"),
        detail: (d) => {
          const n = Number(d.commandCount ?? 0);
          if (n > 0) return tf("\u5DF2\u914D\u7F6E {a0} \u6761\u9A8C\u8BC1\u547D\u4EE4", { a0: n });
          const suggested = Array.isArray(d.suggestedCommands) ? d.suggestedCommands.map((c) => String(c)).filter((c) => c.length > 0) : [];
          if (suggested.length > 0) {
            return tf("\u672A\u914D\u7F6E validation.commands\uFF08\u963B\u65AD\u9879\uFF09\u2014\u2014 \u68C0\u6D4B\u5230 {a0} \u9879\u76EE\uFF0C\u5EFA\u8BAE\uFF1A{a1}", {
              a0: String(d.ecosystem || ""),
              a1: suggested.join(" \xB7 ")
            });
          }
          return t("\u672A\u914D\u7F6E validation.commands \u2014\u2014 \u672C\u8F6E\u65E0\u6CD5\u8BC1\u660E\u4FEE\u590D\uFF0C\u5C5E\u963B\u65AD\u9879");
        }
      },
      git: {
        label: t("Git \u4ED3\u5E93"),
        detail: (d) => d.isRepo === true ? t("\u5DF2\u68C0\u6D4B\u5230 Git \u4ED3\u5E93") : t("\u4E0D\u662F Git \u4ED3\u5E93 \u2014\u2014 changed-only \u8303\u56F4\u4E0E iterate_diff \u9700\u8981\u5B83")
      },
      "dirty-tree": {
        label: t("\u5DE5\u4F5C\u533A"),
        detail: (d) => {
          const n = d.changedFiles;
          if (n === null || n === void 0) return t("\u672A\u63D0\u4EA4\u6539\u52A8\uFF1A\u672A\u77E5");
          const num2 = Number(n);
          return num2 > 0 ? tf("{a0} \u4E2A\u672A\u63D0\u4EA4/\u672A\u8DDF\u8E2A\u6587\u4EF6 \u2014\u2014 \u5EFA\u8BAE\u5148 commit \u6216 stash", { a0: num2 }) : t("\u5DE5\u4F5C\u533A\u5E72\u51C0");
        }
      },
      "stale-gate": {
        label: t("\u9648\u65E7\u95E8\u7981"),
        detail: (d) => {
          const s = d.overallStatus;
          if (s === "fail") return t("\u78C1\u76D8\u4E0A\u6B8B\u7559 FAIL \u8D28\u91CF\u95E8\u7981 \u2014\u2014 \u5F00\u65B0\u8F6E\u524D\u5148\u6E05\u9664");
          return s ? tf("\u8D28\u91CF\u95E8\u7981\uFF1A{a0}", { a0: String(s) }) : t("\u65E0\u6301\u4E45\u5316\u8D28\u91CF\u95E8\u7981");
        }
      },
      "interrupted-checkpoint": {
        label: t("\u4E2D\u65AD\u65AD\u70B9"),
        detail: (d) => {
          if (d.interrupted === true) {
            const rc = Number(d.resumeCount ?? 0);
            return tf("\u5B58\u5728\u4E2D\u65AD\u65AD\u70B9\uFF08\u5DF2\u6062\u590D {a0} \u6B21\uFF09\u2014\u2014 \u6062\u590D\u6216\u6E05\u9664\u540E\u518D\u5F00\u8DD1", { a0: rc });
          }
          return t("\u65E0\u4E2D\u65AD\u65AD\u70B9");
        }
      }
    };
    const fixFor = (id, detail) => {
      switch (id) {
        case "validation": {
          const suggested = Array.isArray(detail.suggestedCommands) ? detail.suggestedCommands.map((c) => String(c)).filter((c) => c.length > 0) : [];
          if (suggested.length > 0) {
            return {
              key: "preflight-fix-validation",
              label: t("\u5E94\u7528\u5EFA\u8BAE"),
              instruction: buildValidationApplyInstruction(suggested)
            };
          }
          return { key: "preflight-fix-validation", label: t("\u914D\u7F6E\u9A8C\u8BC1\u547D\u4EE4"), instruction: buildConfigFieldInstruction("validation.commands") };
        }
        case "stale-gate":
          return { key: "preflight-fix-gate", label: t("\u6E05\u9664\u95E8\u7981"), instruction: buildQualityGateClearInstruction() };
        case "interrupted-checkpoint":
          return { key: "preflight-fix-checkpoint", label: t("\u6062\u590D\u65AD\u70B9"), instruction: buildCheckpointResumeInstruction() };
        default:
          return null;
      }
    };
    const rows = (report.checks || []).map((c, i) => {
      const id = String(c.id || "");
      const status = String(c.status || "warn");
      const meta = CHECK_META[id];
      const label = meta ? meta.label : id || "?";
      const detailText = meta ? meta.detail(c.detail || {}) : "";
      const fix = status !== "pass" ? fixFor(id, c.detail || {}) : null;
      return React3.createElement(
        "div",
        { key: `pf-${i}`, className: "iterate-obs-row" },
        React3.createElement("span", { className: "iterate-gate", "data-status": status }, status.toUpperCase()),
        React3.createElement("b", {}, label),
        React3.createElement("span", { className: "iterate-obs-msg" }, detailText),
        fix ? React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": copiedKey === fix.key ? "" : void 0,
          onClick: () => copyInstruction(fix.key, fix.instruction),
          title: fix.instruction
        }, copiedKey === fix.key ? t("\u5DF2\u590D\u5236") : fix.label) : null
      );
    });
    return React3.createElement(
      "div",
      {},
      headerBar,
      React3.createElement(
        "div",
        { className: "iterate-obs-block" },
        React3.createElement(
          "div",
          { className: "iterate-obs-block-head" },
          React3.createElement("span", {}, t("\u5F00\u8DD1\u9884\u68C0\u6E05\u5355")),
          React3.createElement(
            "span",
            { className: "iterate-obs-head-meta" },
            tf("\u963B\u65AD {a0} \xB7 \u8B66\u544A {a1}", { a0: blocking, a1: warnings })
          )
        ),
        React3.createElement(
          "div",
          { className: "iterate-obs-block-body" },
          React3.createElement("div", { className: "iterate-obs-msg" }, t("\u9884\u68C0\u53EA\u8BFB\uFF0C\u4E0D\u4F1A\u4FEE\u6539\u914D\u7F6E\u6216\u6587\u4EF6\u3002")),
          ...rows
        )
      )
    );
  };
  const renderLive = () => {
    const liveEntries = manifest.live || [];
    if (liveEntries.length === 0) {
      const hasThreads = (manifest.rounds || []).length > 0;
      const hasFindings = (manifest.findings || []).length > 0;
      if (hasThreads || hasFindings) {
        return React3.createElement(
          "div",
          { className: "iterate-obs-empty" },
          React3.createElement("div", {}, t("\u5B9E\u65F6\u6D3B\u52A8\u6D41\u4EC5\u5728\u8FD0\u884C\u671F\u95F4\u8BB0\u5F55\uFF0C\u5F53\u524D\u5DF2\u5B8C\u6210\u3002")),
          React3.createElement(
            "div",
            { className: "iterate-obs-bar", style: { marginTop: 8 } },
            React3.createElement("button", { className: "iterate-btn", onClick: () => setTab("f1") }, t("\u67E5\u770B\u5BA1\u67E5\u7EBF\u7A0B")),
            React3.createElement("button", { className: "iterate-btn", onClick: () => setTab("f3") }, t("\u67E5\u770B\u53D1\u73B0"))
          )
        );
      }
      return React3.createElement("div", { className: "iterate-obs-empty" }, t("\u6682\u65E0\u5B9E\u65F6\u6D3B\u52A8"));
    }
    const types = Array.from(new Set(liveEntries.map((e) => String(e.type || "unknown")).filter(Boolean))).sort();
    const filtered = filterLiveEntries(liveEntries, liveType);
    const rows = filtered.map((e, i) => {
      const type = String(e.type || "unknown");
      const meta = OBS_LIVE_META[type];
      const typeLabel = meta ? meta.label[getLang()] : String(e.type || "?");
      const typeColor = meta ? meta.color : OBS_LIVE_FALLBACK_COLOR;
      const tool = String(e.tool || "");
      const target = String(e.target || "");
      const time = formatObsLiveTime(String(e.ts || ""));
      return React3.createElement(
        "div",
        { key: `live-${i}`, className: "iterate-obs-row" },
        React3.createElement("span", { className: "iterate-obs-livebadge", style: { color: typeColor } }, typeLabel),
        tool ? React3.createElement("span", { className: "iterate-obs-chip" }, tool) : null,
        React3.createElement("span", { className: "iterate-obs-msg" }, target || "\u2014"),
        React3.createElement("span", { className: "iterate-obs-head-meta" }, time)
      );
    });
    const filterBar = React3.createElement(
      "div",
      { className: "iterate-obs-bar", style: { marginBottom: 8 } },
      React3.createElement("b", {}, t("\u5B9E\u65F6\u6D3B\u52A8")),
      React3.createElement(
        "select",
        {
          className: "iterate-filter-select",
          value: liveType,
          "aria-label": t("\u6309\u6D3B\u52A8\u7C7B\u578B\u7B5B\u9009"),
          onChange: (e) => setLiveType(e.target.value)
        },
        React3.createElement("option", { value: "" }, t("\u5168\u90E8\u6D3B\u52A8")),
        ...types.map((t2) => React3.createElement("option", { key: t2, value: t2 }, t2))
      ),
      liveType ? React3.createElement("button", {
        className: "iterate-filter-clear",
        onClick: () => setLiveType(""),
        title: t("\u6E05\u9664\u7C7B\u578B\u7B5B\u9009")
      }, t("\u6E05\u9664")) : null,
      React3.createElement("span", { className: "iterate-filter-count" }, `${filtered.length}/${liveEntries.length}`)
    );
    if (rows.length === 0) {
      return React3.createElement(
        "div",
        {},
        filterBar,
        React3.createElement("div", { className: "iterate-obs-empty" }, t("\u65E0\u5339\u914D\u7684\u5B9E\u65F6\u6D3B\u52A8"))
      );
    }
    return React3.createElement("div", {}, filterBar, ...rows);
  };
  const renderSessionTrend = () => {
    const trendInstruction = buildTrendListInstruction();
    const recordInstruction = buildTrendRecordInstruction();
    const summary = trend;
    const pulled = toolCalledInSession(session, "iterate_trend");
    const signedText = (n) => n > 0 ? `+${n}` : n < 0 ? `\u2212${Math.abs(n)}` : "0";
    const regressionMetrics = new Set((summary ? summary.regressions : []).map((d) => d.metric));
    const headerBar = React3.createElement(
      "div",
      {
        className: "iterate-obs-bar",
        style: { marginBottom: 8, flexWrap: "wrap", gap: 6 }
      },
      React3.createElement("b", {}, t("\u8DE8\u4F1A\u8BDD\u8D28\u91CF\u8D8B\u52BF")),
      summary && summary.count > 0 ? React3.createElement("span", { className: "iterate-obs-badge" }, tf("{a0} \u4E2A\u4F1A\u8BDD", { a0: summary.count })) : null,
      React3.createElement("button", {
        className: "iterate-btn",
        "data-primary": "",
        "data-copied": copiedKey === "trend-refresh" ? "" : void 0,
        onClick: () => copyInstruction("trend-refresh", trendInstruction),
        title: t("\u590D\u5236 iterate_trend list \u6307\u4EE4\uFF08\u542B JSON \u53C2\u6570\uFF09")
      }, copiedKey === "trend-refresh" ? t("\u5DF2\u590D\u5236") : t("\u5237\u65B0\u8D8B\u52BF")),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-copied": copiedKey === "trend-record" ? "" : void 0,
        onClick: () => copyInstruction("trend-record", recordInstruction),
        title: t("\u590D\u5236 iterate_trend record \u6307\u4EE4\uFF0C\u628A\u5F53\u524D\u8FD0\u884C\u5F52\u6863\u4E3A\u4E00\u4E2A\u8D8B\u52BF\u70B9")
      }, copiedKey === "trend-record" ? t("\u5DF2\u590D\u5236") : t("\u5F52\u6863\u5F53\u524D\u8FD0\u884C")),
      summary && summary.count > 0 ? React3.createElement("button", {
        className: "iterate-btn",
        "data-copied": copiedKey === "trend-md" ? "" : void 0,
        onClick: () => copyInstruction("trend-md", renderTrendMarkdown(summary, getLang())),
        title: t("\u590D\u5236\u8D8B\u52BF Markdown \u8868\u683C\uFF08\u53EF\u7C98\u8D34\u8FDB PR / issue\uFF09")
      }, copiedKey === "trend-md" ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236 Markdown")) : null
    );
    if (!summary || summary.count === 0 || !summary.latest) {
      return React3.createElement(
        "div",
        {},
        headerBar,
        React3.createElement(
          "div",
          { className: "iterate-obs-block" },
          React3.createElement(
            "div",
            { className: "iterate-obs-block-head" },
            React3.createElement("span", {}, t("\u8DE8\u4F1A\u8BDD\u8D8B\u52BF\u5F52\u6863")),
            React3.createElement("span", { className: "iterate-obs-badge" }, "v3.23")
          ),
          React3.createElement(
            "div",
            { className: "iterate-obs-block-body" },
            React3.createElement(
              "div",
              { className: "iterate-obs-msg" },
              // Gap #4: separate "pulled and empty" from "never pulled".
              diskEmptyStateText(pulled, t("\u8DE8\u4F1A\u8BDD\u8D8B\u52BF\u5F52\u6863"), getLang())
            ),
            React3.createElement(
              "div",
              { className: "iterate-obs-msg", style: { marginTop: 6 } },
              t("\u6BCF\u4E2A dsh \u4F1A\u8BDD\u5728 iterate_transcript capture \u540E\u4F1A\u81EA\u52A8\u5F52\u6863\u4E00\u4E2A\u70B9\uFF1B\u5148\u8DD1\u4E00\u8F6E\u518D\u770B\u8D8B\u52BF\u3002")
            ),
            React3.createElement(
              "div",
              { className: "iterate-obs-msg", style: { marginTop: 6 } },
              t("\u8D8B\u52BF\u6309 dsh \u4F1A\u8BDD\u5F52\u6863\uFF08.iterate/runs.json\uFF09\uFF0C\u5BF9\u6BD4\u6700\u65B0\u4E0E\u4E0A\u4E00\u6B21\u4F1A\u8BDD\u7684\u95E8\u7981\u5F97\u5206\u3001\u9A8C\u8BC1\u901A\u8FC7\u7387\u3001\u53D1\u73B0\u6570\u4E0E\u8F6E\u6B21\uFF0C\u5E76\u6807\u51FA\u8DE8\u4F1A\u8BDD\u6301\u7EED\u5931\u8D25\u7684\u987D\u56FA\u7EF4\u5EA6\u3002")
            ),
            React3.createElement(
              "div",
              { className: "iterate-obs-bar", style: { marginTop: 8 } },
              React3.createElement("button", {
                className: "iterate-btn",
                "data-copied": copiedKey === "trend-refresh-instr" ? "" : void 0,
                onClick: () => copyInstruction("trend-refresh-instr", trendInstruction),
                title: t("\u590D\u5236\u8D8B\u52BF\u6307\u4EE4")
              }, copiedKey === "trend-refresh-instr" ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236\u8D8B\u52BF\u6307\u4EE4"))
            )
          )
        )
      );
    }
    const latest = summary.latest;
    const gateLabel = latest.gate.status ? latest.gate.status.toUpperCase() : "\u2014";
    const gateTone2 = latest.gate.status === "pass" ? "pass" : latest.gate.status === "fail" ? "fail" : "pending";
    const latestBlock = React3.createElement(
      "div",
      { className: "iterate-obs-block" },
      React3.createElement(
        "div",
        { className: "iterate-obs-block-head" },
        React3.createElement("span", {}, t("\u6700\u65B0\u4F1A\u8BDD")),
        React3.createElement(
          "span",
          { className: "iterate-gate", "data-status": gateTone2 },
          `${gateLabel}${latest.gate.score !== null ? ` ${latest.gate.score}` : ""}`
        )
      ),
      React3.createElement(
        "div",
        { className: "iterate-obs-block-body" },
        React3.createElement(
          "div",
          { className: "iterate-obs-msg" },
          `${formatObsLiveTime(latest.recordedAt)} \xB7 ${latest.mode ?? "\u2014"} \xB7 ${t("\u8F6E\u6B21")} ${latest.round}/${latest.maxRounds || "\u2014"}`
        ),
        React3.createElement(
          "div",
          { className: "iterate-obs-msg", style: { marginTop: 4 } },
          `${t("\u53D1\u73B0")} ${latest.findings.total} (critical ${latest.findings.critical}) \xB7 ${t("\u4FEE\u590D\u6570")} ${latest.fixedCount} \xB7 ${t("\u9A8C\u8BC1\u901A\u8FC7\u7387")} ${latest.gate.verificationPassRate !== null ? `${latest.gate.verificationPassRate}%` : "\u2014"}`
        ),
        React3.createElement(
          "div",
          { className: "iterate-obs-bar", style: { marginTop: 8, flexWrap: "wrap", gap: 6 } },
          React3.createElement("span", { className: "iterate-obs-msg" }, t("\u5BF9\u6BD4\u4E0A\u6B21")),
          ...summary.deltas.length > 0 ? summary.deltas.map((d) => React3.createElement("span", {
            key: `delta-${d.metric}`,
            className: "iterate-obs-chip",
            "data-status": regressionMetrics.has(d.metric) ? "fail" : "pass"
          }, `${trendMetricLabel(d.metric, getLang())} ${signedText(d.delta)}`)) : [React3.createElement(
            "span",
            { key: "delta-none", className: "iterate-obs-msg" },
            t("\u53EA\u6709\u4E00\u4E2A\u5F52\u6863\u4F1A\u8BDD\uFF0C\u6682\u65E0\u5BF9\u6BD4")
          )]
        )
      )
    );
    const regressionsBlock = summary.regressions.length > 0 ? React3.createElement(
      "div",
      { className: "iterate-obs-block" },
      React3.createElement(
        "div",
        { className: "iterate-obs-block-head" },
        React3.createElement("span", {}, t("\u56DE\u5F52")),
        React3.createElement(
          "span",
          { className: "iterate-obs-badge", "data-status": "fail" },
          `${summary.regressions.length}`
        )
      ),
      React3.createElement(
        "div",
        { className: "iterate-obs-block-body" },
        ...summary.regressions.map((d) => React3.createElement(
          "div",
          { key: `reg-${d.metric}`, className: "iterate-obs-row", "data-status": "fail" },
          React3.createElement(
            "span",
            { className: "iterate-obs-chip", "data-status": "fail" },
            trendMetricLabel(d.metric, getLang())
          ),
          React3.createElement("span", { className: "iterate-obs-msg" }, signedText(d.delta))
        ))
      )
    ) : null;
    const stickyBlock = summary.weakDimensions.length > 0 ? React3.createElement(
      "div",
      { className: "iterate-obs-block" },
      React3.createElement(
        "div",
        { className: "iterate-obs-block-head" },
        React3.createElement("span", {}, t("\u987D\u56FA\u7EF4\u5EA6")),
        React3.createElement("span", { className: "iterate-obs-badge" }, `${summary.weakDimensions.length}`)
      ),
      React3.createElement(
        "div",
        { className: "iterate-obs-block-body" },
        ...summary.weakDimensions.map((d) => React3.createElement(
          "div",
          { key: `sticky-${d.dimension}`, className: "iterate-obs-row" },
          React3.createElement(
            "span",
            { className: "iterate-obs-chip", "data-status": d.status === "fail" ? "fail" : d.status === "warn" ? "pass" : void 0 },
            d.status.toUpperCase()
          ),
          React3.createElement("span", { className: "iterate-obs-msg" }, d.dimension),
          React3.createElement("span", { className: "iterate-obs-head-meta" }, `${d.score}`),
          React3.createElement("span", { className: "iterate-obs-msg" }, tf("\u8FDE\u7EED {a0} \u6B21\u672A\u901A\u8FC7", { a0: d.streak }))
        ))
      )
    ) : null;
    const scores = summary.series.gateScores;
    const sparkBlock = scores.some((s) => s !== null) ? React3.createElement(
      "div",
      { className: "iterate-obs-block" },
      React3.createElement(
        "div",
        { className: "iterate-obs-block-head" },
        React3.createElement("span", {}, t("\u95E8\u7981\u5F97\u5206\u8D8B\u52BF")),
        React3.createElement("span", { className: "iterate-obs-head-meta" }, `${scores.length}`)
      ),
      React3.createElement(
        "div",
        { className: "iterate-obs-block-body" },
        React3.createElement("div", {
          className: "iterate-trend",
          role: "img",
          "aria-label": tf("\u95E8\u7981\u5F97\u5206\u8D8B\u52BF\uFF08\u6700\u8FD1 {a0} \u4E2A\u4F1A\u8BDD\uFF09", { a0: scores.length })
        }, ...scores.map((s, i) => React3.createElement("div", {
          key: `score-${i}`,
          className: "iterate-trend-bar",
          "data-hot": s !== null && s < 60 ? "" : void 0,
          title: `gate ${s === null ? "\u2014" : s}`,
          style: { height: `${Math.max(4, Math.round((s ?? 0) / 100 * 24))}px` }
        })))
      )
    ) : null;
    const rowRuns = summary.runs.slice(0, 12);
    const th = (label) => React3.createElement("th", {}, label);
    const runsTable = React3.createElement(
      "div",
      { className: "iterate-obs-block" },
      React3.createElement(
        "div",
        { className: "iterate-obs-block-head" },
        React3.createElement("span", {}, t("\u4F1A\u8BDD\u8D8B\u52BF\u8868")),
        React3.createElement("span", { className: "iterate-obs-head-meta" }, tf("\u663E\u793A\u6700\u8FD1 {a0} / {a1}", { a0: rowRuns.length, a1: summary.count }))
      ),
      React3.createElement(
        "div",
        { className: "iterate-obs-block-body", style: { overflowX: "auto" } },
        React3.createElement(
          "table",
          { className: "iterate-obs-table" },
          React3.createElement(
            "thead",
            {},
            React3.createElement(
              "tr",
              {},
              th(t("\u65F6\u95F4")),
              th(t("\u6A21\u5F0F")),
              th(t("\u76EE\u6807")),
              th(t("\u8F6E\u6B21")),
              th(t("\u53D1\u73B0")),
              th(t("\u4FEE\u590D\u6570")),
              th(t("\u95E8\u7981")),
              th(t("\u9A8C\u8BC1\u901A\u8FC7\u7387")),
              th("")
            )
          ),
          React3.createElement(
            "tbody",
            {},
            ...rowRuns.map((run) => {
              const gate = run.gate.status ? `${run.gate.status.toUpperCase()}${run.gate.score !== null ? ` ${run.gate.score}` : ""}` : "\u2014";
              const removeKey = `trend-rm-${run.runId}`;
              return React3.createElement(
                "tr",
                { key: run.runId },
                React3.createElement("td", {}, formatObsLiveTime(run.recordedAt)),
                React3.createElement("td", {}, run.mode ?? "\u2014"),
                React3.createElement(
                  "td",
                  { title: run.goal },
                  run.goal ? run.goal.length > 40 ? `${run.goal.slice(0, 40)}\u2026` : run.goal : "\u2014"
                ),
                React3.createElement("td", {}, String(run.round)),
                React3.createElement("td", {}, `${run.findings.total}/${run.findings.critical}`),
                React3.createElement("td", {}, String(run.fixedCount)),
                React3.createElement("td", {}, gate),
                React3.createElement("td", {}, run.gate.verificationPassRate !== null ? `${run.gate.verificationPassRate}%` : "\u2014"),
                React3.createElement(
                  "td",
                  {},
                  React3.createElement("button", {
                    className: "iterate-btn",
                    "data-ghost": "",
                    "data-copied": copiedKey === removeKey ? "" : void 0,
                    title: t("\u590D\u5236\u79FB\u9664\u8BE5\u5F52\u6863\u4F1A\u8BDD\u7684\u6307\u4EE4"),
                    onClick: () => copyInstruction(removeKey, buildTrendRemoveInstruction(run.runId))
                  }, copiedKey === removeKey ? t("\u5DF2\u590D\u5236") : t("\u79FB\u9664"))
                )
              );
            })
          )
        )
      )
    );
    return React3.createElement(
      "div",
      {},
      headerBar,
      latestBlock,
      regressionsBlock,
      stickyBlock,
      sparkBlock,
      runsTable
    );
  };
  const renderBody = () => {
    switch (tab) {
      case "live":
        return renderLive();
      case "f1":
        return renderThreads();
      case "f2":
        return renderTrend();
      case "f3":
        return renderFindings();
      case "f4":
        return renderFixes();
      case "f5":
        return renderCheckpoint();
      case "f6":
        return renderConsole();
      case "f7":
        return renderTimeline();
      // v3.0: Quality Command Center tabs
      case "f8":
        return renderQualityGate();
      case "f9":
        return renderExperienceBank();
      case "f10":
        return renderDefenseEvents();
      case "f11":
        return renderPreflight();
      case "f12":
        return renderSessionTrend();
      default:
        return null;
    }
  };
  return React3.createElement(
    "div",
    { "data-iterate-root": "", "data-iterate": "obs", className: "iterate-obs" },
    React3.createElement(
      "div",
      { className: "iterate-obs-head", "data-closed": open ? void 0 : "", onClick: () => setOpen((v) => !v) },
      React3.createElement("span", { className: "iterate-obs-title" }, t("iterate \u89C2\u6D4B\u53F0")),
      React3.createElement("span", { className: "iterate-obs-badge", "data-live": live ? "" : void 0 }, runStatusText(live, manifest)),
      React3.createElement("span", { className: "iterate-obs-head-meta" }, headMeta || "runtime"),
      // Gap #14: make the tab system discoverable without expanding it.
      React3.createElement("span", {
        className: "iterate-obs-head-meta",
        title: obsHotkeyHint()
      }, obsHotkeyHint()),
      React3.createElement("button", {
        className: "iterate-btn",
        "data-ghost": "",
        onClick: (e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }
      }, open ? t("\u6536\u8D77") : t("\u5C55\u5F00"))
    ),
    open ? React3.createElement(
      "div",
      {},
      copyFailText ? React3.createElement(
        "div",
        { className: "iterate-obs-block" },
        React3.createElement(
          "div",
          { className: "iterate-obs-block-head" },
          React3.createElement("b", {}, t("\u590D\u5236\u672A\u6210\u529F")),
          React3.createElement("span", { className: "iterate-obs-head-meta" }, t("\u526A\u8D34\u677F\u5199\u5165\u88AB\u62D2\u7EDD\uFF0C\u8BF7\u624B\u52A8\u9009\u4E2D\u4E0B\u65B9\u6307\u4EE4\u590D\u5236")),
          React3.createElement("button", {
            className: "iterate-btn",
            "data-ghost": "",
            "aria-label": t("\u5173\u95ED\u590D\u5236\u5931\u8D25\u63D0\u793A"),
            onClick: () => setCopyFailText(null)
          }, t("\u5173\u95ED"))
        ),
        React3.createElement("div", { className: "iterate-obs-code" }, copyFailText)
      ) : null,
      React3.createElement(
        "div",
        { className: "iterate-obs-bar", style: { marginBottom: 8, flexWrap: "wrap" } },
        React3.createElement(
          "span",
          { className: "iterate-obs-head-meta" },
          `${manifest.mode || "runtime"} \xB7 ${String(manifest.updatedAt || "")}`
        ),
        React3.createElement("button", {
          className: "iterate-btn",
          "data-primary": "",
          "data-copied": copiedKey === "export" ? "" : void 0,
          onClick: exportObservatory,
          title: t("\u5C06\u89C2\u6D4B\u53F0\u5168\u90E8\u6570\u636E\u5BFC\u51FA\u4E3A JSON\uFF08\u4F18\u5148\u4E0B\u8F7D\uFF0C\u5931\u8D25\u5219\u590D\u5236\uFF09")
        }, copiedKey === "export" ? t("\u5DF2\u5BFC\u51FA") : t("\u5BFC\u51FA JSON")),
        // v3.9: portable report export — Markdown for a PR body, SARIF for
        // CI / GitHub Code Scanning, JSON for CI dashboards / PR bots.
        // Rendered from the same data model as the `iterate_report` tool.
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": copiedKey === "report-markdown" ? "" : void 0,
          onClick: () => exportReport("markdown"),
          title: t("\u5BFC\u51FA\u53EF\u7C98\u8D34\u8FDB PR \u7684 Markdown \u8FD0\u884C\u62A5\u544A\uFF08\u4F18\u5148\u4E0B\u8F7D\uFF0C\u5931\u8D25\u5219\u590D\u5236\uFF09")
        }, copiedKey === "report-markdown" ? t("\u5DF2\u5BFC\u51FA") : t("\u5BFC\u51FA\u62A5\u544A")),
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": copiedKey === "report-sarif" ? "" : void 0,
          onClick: () => exportReport("sarif"),
          title: t("\u5BFC\u51FA SARIF 2.1.0\uFF08\u4F9B CI / GitHub Code Scanning \u6D88\u8D39\uFF09")
        }, copiedKey === "report-sarif" ? t("\u5DF2\u5BFC\u51FA") : t("\u5BFC\u51FA SARIF")),
        // v3.11: lossless JSON export — the complete normalized run model
        // (findings + fixes + validations + quality gate + experience bank
        // + defense events) for CI dashboards and PR bots.
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": copiedKey === "report-json" ? "" : void 0,
          onClick: () => exportReport("json"),
          title: t("\u5BFC\u51FA\u5B8C\u6574\u8FD0\u884C\u6A21\u578B\u7684 JSON\uFF08\u4F9B CI \u4EEA\u8868\u76D8 / PR \u673A\u5668\u4EBA\u6D88\u8D39\uFF0C\u65E0\u635F\u683C\u5F0F\uFF09")
        }, copiedKey === "report-json" ? t("\u5DF2\u5BFC\u51FA") : t("\u5BFC\u51FA JSON \u62A5\u544A")),
        // v3.26: self-contained single-file HTML report — inline CSS, no
        // scripts, no external assets; opens offline in any browser.
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": copiedKey === "report-html" ? "" : void 0,
          onClick: () => exportReport("html"),
          title: t("\u5BFC\u51FA\u81EA\u5305\u542B\u7684\u5355\u6587\u4EF6 HTML \u8FD0\u884C\u62A5\u544A\uFF08\u5185\u8054\u6837\u5F0F\u3001\u65E0\u811A\u672C\uFF0C\u79BB\u7EBF\u6D4F\u89C8\u5668\u53EF\u76F4\u63A5\u6253\u5F00\uFF09")
        }, copiedKey === "report-html" ? t("\u5DF2\u5BFC\u51FA") : t("\u5BFC\u51FA HTML \u62A5\u544A")),
        // Gap #4: `.iterate/` artifacts are unreachable from the browser;
        // this copies the one instruction that makes the model echo them
        // into the session stream (which is what every panel scans).
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": copiedKey === "pull-snapshot" ? "" : void 0,
          onClick: () => copyInstruction("pull-snapshot", pullInstruction),
          title: pullTitle
        }, copiedKey === "pull-snapshot" ? t("\u5DF2\u590D\u5236") : t("\u62C9\u53D6\u78C1\u76D8\u5FEB\u7167")),
        // v3.19: the chat report card — copies the exact ```iterate-report
        // fence Chat renders as an interactive run card (metrics, gate,
        // findings, copy actions). Paste it into a reply / PR comment.
        React3.createElement("button", {
          className: "iterate-btn",
          "data-copied": copiedKey === "chat-card" ? "" : void 0,
          onClick: copyChatCard,
          title: t("\u590D\u5236 ```iterate-report \u4EE3\u7801\u5757\uFF1A\u7C98\u8D34\u5230\u56DE\u590D\u91CC\uFF0CChat \u4F1A\u6E32\u67D3\u6210\u53EF\u4EA4\u4E92\u8FD0\u884C\u5361\u7247\uFF08\u6307\u6807 / \u8D28\u91CF\u95F8\u95E8 / \u53D1\u73B0 / \u590D\u5236\u6309\u94AE\uFF09")
        }, copiedKey === "chat-card" ? t("\u5DF2\u590D\u5236") : t("\u590D\u5236\u804A\u5929\u5361\u7247"))
      ),
      React3.createElement(
        "div",
        { className: "iterate-obs-tabs", role: "tablist", "aria-label": t("\u89C2\u6D4B\u53F0\u9875\u7B7E\uFF08\u5FEB\u6377\u952E 1-9 / 0 / -\uFF09") },
        ...OBS_TABS.map(
          (t2) => React3.createElement("button", {
            key: t2.key,
            className: "iterate-obs-tab",
            role: "tab",
            "aria-selected": tab === t2.key,
            "data-active": tab === t2.key ? "" : void 0,
            onClick: () => setTab(t2.key),
            title: t2.hotkey ? tf(`{a0}\uFF08\u6309 {a1} \u5207\u6362\uFF09`, { a0: obsTabLabel(t2), a1: t2.hotkey }) : tf(`{a0}\uFF08\u6309 - \u5207\u6362\uFF09`, { a0: obsTabLabel(t2) })
          }, obsTabLabel(t2))
        )
      ),
      React3.createElement("div", { className: "iterate-obs-body" }, renderBody())
    ) : null
  );
}
function selectTurnTail(owner) {
  if (!owner) return null;
  if (findReportInObject(owner.turn, void 0, 24) || scanSessionForReport(owner.turn)) return { matched: true };
  if (scanSessionForRunSummary(owner.turn)) return { matched: true };
  return null;
}
function ComposerHint(props) {
  const sessionId = props && typeof props.sessionId === "string" ? props.sessionId : null;
  const session = useSessionById(sessionId);
  const state = composerHintState(session);
  if (!state) return null;
  let text = "";
  if (state.kind === "running") {
    text = tf(
      `\u8F93\u5165\u6D88\u606F \xB7 iterate \u7B2C {a0} \u8F6E \xB7 {a1} \u2014 F8 \u8D28\u91CF\u9762\u677F \xB7 F9 \u7ECF\u9A8C\u5E93`,
      { a0: String(state.round), a1: state.phase || t("\u2026") }
    );
  } else if (state.kind === "done") {
    text = tf(
      `\u8F93\u5165\u6D88\u606F \xB7 iterate \u5DF2\u505C\u6B62{a0} \xB7 \u7B2C {b0} \u8F6E \u2014 F8 \u8D28\u91CF\u9762\u677F \xB7 F9 \u7ECF\u9A8C\u5E93`,
      { a0: state.reason ? parenthesize(stoppedReasonLabel(state.reason, getLang())) : "", b0: String(state.round) }
    );
  } else if (state.kind === "converged") {
    text = tf(
      `\u8F93\u5165\u6D88\u606F \xB7 iterate \u5DF2\u6536\u655B \xB7 {a0}/{b0} \u8F6E \xB7 {c0} \u9879\u53D1\u73B0 \u2014 F8 \u8D28\u91CF\u9762\u677F`,
      { a0: String(state.round), b0: String(state.total), c0: String(state.findings) }
    );
  } else {
    text = tf(
      `\u8F93\u5165\u6D88\u606F \xB7 iterate \u7B2C {a0} \u8F6E \xB7 {b0} \u9879\u53D1\u73B0 \u2014 F8 \u8D28\u91CF\u9762\u677F \xB7 F9 \u7ECF\u9A8C\u5E93`,
      { a0: String(state.round), b0: String(state.findings) }
    );
  }
  return React3.createElement(
    "span",
    { className: "iterate-composer-hint", "data-iterate": "composer-hint", "data-run-state": state.kind },
    text
  );
}
function SessionRunIndicator(props) {
  const sessionId = props && typeof props.sessionId === "string" ? props.sessionId : null;
  const session = useSessionById(sessionId);
  const state = composerHintState(session);
  if (!state) return null;
  if (state.kind === "running") {
    const title2 = tf(`iterate \u8FD0\u884C\u4E2D \xB7 \u7B2C {a0} \u8F6E`, { a0: String(state.round) });
    return React3.createElement("span", {
      className: "iterate-session-indicator",
      "data-run-state": "running",
      title: title2,
      "aria-label": title2
    });
  }
  if (state.kind === "converged") {
    return React3.createElement("span", {
      className: "iterate-session-indicator",
      "data-run-state": "converged",
      title: t("iterate \u5DF2\u6536\u655B"),
      "aria-label": t("iterate \u5DF2\u6536\u655B")
    }, "\u2713");
  }
  const title = t("iterate \u8FDB\u884C\u4E2D");
  return React3.createElement("span", {
    className: "iterate-session-indicator",
    "data-run-state": "active",
    title,
    "aria-label": title
  });
}
function formatToolAnnotation(ann) {
  const kind = typeof ann.kind === "string" ? ann.kind : "";
  const num2 = (v) => typeof v === "number" && Number.isFinite(v) ? v : 0;
  const str3 = (v) => typeof v === "string" ? v : "";
  if (kind === "error") {
    const tool = str3(ann.tool);
    let label = t("\u5931\u8D25");
    if (tool === "review") label = t("\u5BA1\u67E5\u5931\u8D25");
    else if (tool === "gate") label = t("\u95E8\u7981\u5931\u8D25");
    else if (tool === "validate") label = t("\u9A8C\u8BC1\u5931\u8D25");
    else if (tool === "preflight") label = t("\u9884\u68C0\u5931\u8D25");
    else if (tool === "fix") label = t("\u4FEE\u590D\u5931\u8D25");
    else if (tool === "rollback") label = t("\u56DE\u6EDA\u5931\u8D25");
    else if (tool === "triage") label = t("\u5206\u8BCA\u5931\u8D25");
    const message = str3(ann.message);
    return { text: label, title: message ? `${label}: ${message}` : label };
  }
  if (kind === "review-plan") {
    return { text: t("\u5BA1\u67E5 \xB7 \u8BA1\u5212\u5DF2\u751F\u6210"), title: t("\u5BA1\u67E5\u8BA1\u5212\u5DF2\u751F\u6210\uFF0C\u7B49\u5F85\u8BC4\u5BA1\u5B50\u667A\u80FD\u4F53\u6267\u884C") };
  }
  if (kind === "review") {
    const total = num2(ann.total);
    const critical = num2(ann.critical);
    const high = num2(ann.high);
    const medium = num2(ann.medium);
    const low = num2(ann.low);
    const highPlus = critical + high;
    const title = tf("\u5BA1\u67E5\u62A5\u544A\uFF1A{a0} \u9879\u53D1\u73B0\uFF08\u4E25\u91CD {b0} \xB7 \u9AD8 {c0} \xB7 \u4E2D {d0} \xB7 \u4F4E {e0}\uFF09", {
      a0: total,
      b0: critical,
      c0: high,
      d0: medium,
      e0: low
    });
    let text = "";
    if (total === 0) text = t("\u5BA1\u67E5 \xB7 \u65E0\u53D1\u73B0");
    else if (highPlus > 0) text = tf("\u5BA1\u67E5 \xB7 {a0} \u53D1\u73B0 \xB7 \u9AD8\u5371 {b0}", { a0: total, b0: highPlus });
    else text = tf("\u5BA1\u67E5 \xB7 {a0} \u53D1\u73B0", { a0: total });
    return { text, title };
  }
  if (kind === "gate") {
    const status = str3(ann.status) || "pending";
    const statusLabel = status.toUpperCase();
    const rawScore = num2(ann.score);
    const score = Number.isInteger(rawScore) ? String(rawScore) : rawScore.toFixed(1);
    const failed = num2(ann.failedChecks);
    const title = tf("\u8D28\u91CF\u95E8\u7981 {a0} \xB7 \u5F97\u5206 {a1} \xB7 \u5931\u8D25\u68C0\u67E5 {a2} \u9879", { a0: statusLabel, a1: score, a2: failed });
    return { text: tf("\u95E8\u7981 {a0} \xB7 {a1}", { a0: statusLabel, a1: score }), title };
  }
  if (kind === "gate-clear") {
    return { text: t("\u95E8\u7981\u5DF2\u6E05\u9664"), title: t("\u8D28\u91CF\u95E8\u7981\u8BC1\u4E66\u5DF2\u6E05\u9664\uFF0C\u4E0B\u6B21\u8FED\u4EE3\u5C06\u91CD\u65B0\u8BA1\u7B97") };
  }
  if (kind === "validate") {
    const command = str3(ann.command);
    const exitCode = num2(ann.exitCode);
    const duration = num2(ann.durationMs);
    if (ann.allowed === false) {
      const reason = str3(ann.reason);
      return {
        text: t("\u9A8C\u8BC1\u547D\u4EE4\u88AB\u62D2"),
        title: reason ? tf("\u9A8C\u8BC1\u547D\u4EE4\u88AB\u62D2\uFF1A{a0}", { a0: reason }) : t("\u9A8C\u8BC1\u547D\u4EE4\u88AB\u62D2")
      };
    }
    const title = command ? tf("\u9A8C\u8BC1 {a0}\uFF1Aexit {b0}\uFF0C\u8017\u65F6 {c0} ms", { a0: command, b0: exitCode, c0: duration }) : tf("\u9A8C\u8BC1\u9000\u51FA\u7801 {a0}\uFF0C\u8017\u65F6 {b0} ms", { a0: exitCode, b0: duration });
    if (ann.ok === true) return { text: tf("\u9A8C\u8BC1\u901A\u8FC7 \xB7 exit {a0}", { a0: exitCode }), title };
    if (ann.timedOut === true) return { text: t("\u9A8C\u8BC1\u8D85\u65F6"), title };
    if (ann.canceled === true) return { text: t("\u9A8C\u8BC1\u5DF2\u53D6\u6D88"), title };
    return { text: tf("\u9A8C\u8BC1\u5931\u8D25 \xB7 exit {a0}", { a0: exitCode }), title };
  }
  if (kind === "preflight") {
    const blocking = num2(ann.blocking);
    const warnings = num2(ann.warnings);
    const title = tf("\u5F00\u8DD1\u9884\u68C0\uFF1A\u963B\u65AD {a0} \u9879\uFF0C\u8B66\u544A {a1} \u9879", { a0: blocking, a1: warnings });
    if (ann.ready === true) return { text: tf("\u9884\u68C0\u5C31\u7EEA \xB7 \u8B66\u544A {a0}", { a0: warnings }), title };
    return { text: tf("\u9884\u68C0 \xB7 {a0} \u9879\u963B\u65AD", { a0: blocking }), title };
  }
  if (kind === "fix") {
    const file = str3(ann.file);
    const added = num2(ann.added);
    const removed = num2(ann.removed);
    const summary = str3(ann.diffSummary);
    const warning = str3(ann.warning);
    const text = file ? tf("\u5DF2\u4FEE\u590D {a0}\uFF08+{b0}/-{c0}\uFF09", { a0: file, b0: added, c0: removed }) : tf("\u5DF2\u4FEE\u590D\uFF08+{a0}/-{b0}\uFF09", { a0: added, b0: removed });
    const base = summary ? `${text} \xB7 ${summary}` : text;
    return { text, title: warning ? `${base} \xB7 ${warning}` : base };
  }
  if (kind === "rollback") {
    const file = str3(ann.file);
    if (file) {
      const text = tf("\u5DF2\u56DE\u6EDA {a0}", { a0: file });
      return { text, title: text };
    }
    return { text: t("\u5DF2\u56DE\u6EDA"), title: t("\u5DF2\u56DE\u6EDA") };
  }
  if (kind === "triage") {
    const op = str3(ann.op);
    const count2 = num2(ann.count);
    if (op === "apply") {
      const text = tf("\u5206\u8BCA\u5DF2\u5199\u5165 \xB7 +{a0}", { a0: count2 });
      return { text, title: text };
    }
    if (op === "remove") {
      const text = tf("\u5206\u8BCA\u5DF2\u79FB\u9664 \xB7 -{a0}", { a0: count2 });
      return { text, title: text };
    }
    if (op === "clear") {
      const text = tf("\u5206\u8BCA\u5DF2\u6E05\u7A7A \xB7 {a0} \u6761", { a0: count2 });
      return { text, title: text };
    }
    if (op === "list") {
      const text = tf("\u5206\u8BCA\u6E05\u5355 \xB7 {a0} \u6761", { a0: count2 });
      return { text, title: text };
    }
    return null;
  }
  return null;
}
function ToolCallAnnotation(props) {
  const callId = props && typeof props.callId === "string" ? props.callId : "";
  const toolName = props && typeof props.toolName === "string" ? props.toolName : "";
  React3.useSyncExternalStore(subscribeSession, readSessionVersion, readSessionVersion);
  if (!callId || !toolName) return null;
  const ann = toolCallAnnotationFromSessions(readCachedSessions(), callId, toolName);
  if (!ann) return null;
  const formatted = formatToolAnnotation(ann);
  if (!formatted) return null;
  return React3.createElement(
    "span",
    {
      className: "iterate-tool-annotation",
      "data-iterate": "tool-annotation",
      "data-annotation-kind": typeof ann.kind === "string" ? ann.kind : "",
      "data-tone": typeof ann.tone === "string" ? ann.tone : "info",
      title: formatted.title,
      "aria-label": formatted.title || formatted.text
    },
    formatted.text
  );
}
var LangDashboard = withLang(ConvergenceDashboard);
var LangObservatory = withLang(ObservatoryPanel);
var LangTurnTail = withLang(TurnTailEntry);
var LangProgress = withLang(ProgressCapsule);
var LangSettings = withLang(SettingsPanel);
var LangComposerHint = withLang(ComposerHint);
var LangSessionIndicator = withLang(SessionRunIndicator);
var LangUserMessageActions = withLang(UserMessageActions);
var LangToolCallAnnotation = withLang(ToolCallAnnotation);
function UserMessageActions(props) {
  const session = useSessionSnapshot();
  const [copied, setCopied] = React3.useState(null);
  const [copyFailed, setCopyFailed] = React3.useState(null);
  const messageId = props && typeof props.messageId === "string" && props.messageId ? props.messageId : null;
  if (messageId === null) return null;
  const lang = getLang();
  const manifest = latestTranscript(session);
  const computeInput = manifest ? deriveQualityGateComputeInput(
    manifest,
    latestQualityGate(session)
  ) : void 0;
  const copyAction = (id, zh) => {
    const text = instructionForUserAction(id, computeInput);
    void copyText(text).then((ok) => {
      if (ok) {
        setCopyFailed(null);
        setCopied(id);
      } else {
        setCopied(null);
        setCopyFailed(zh);
      }
    });
  };
  return React3.createElement(
    "span",
    { className: "iterate-user-actions", "data-iterate": "user-actions", role: "group" },
    USER_ACTIONS.map((a) => {
      const isCopied = copied === a.id;
      const isFailed = copyFailed === a.zh;
      const tip = isCopied ? t("\u5DF2\u590D\u5236") : isFailed ? t("\u590D\u5236\u5931\u8D25") : a.tooltip(lang);
      return React3.createElement(
        "button",
        {
          key: a.id,
          type: "button",
          className: "iterate-user-action",
          title: tip,
          "aria-label": tip,
          "data-copied": isCopied ? "" : void 0,
          "data-copy-error": isFailed ? "" : void 0,
          onClick: () => copyAction(a.id, a.zh)
        },
        React3.createElement(
          "svg",
          { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
          isCopied ? React3.createElement("path", { d: "M3.5 8.5 L6.5 11.5 L12.5 4.5", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" }) : React3.createElement(
            "path",
            { d: a.icon, stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" }
          ),
          !isCopied && a.icon2 ? React3.createElement("path", { d: a.icon2, stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" }) : null
        )
      );
    })
  );
}
function IterateSettingsIcon(props) {
  const size = typeof props.size === "number" && props.size > 0 ? props.size : 16;
  return React3.createElement(
    "svg",
    { width: size, height: size, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    // Iterate loop: an open circular arrow plus a terminal head.
    React3.createElement("path", {
      d: "M13.5 8 A5.5 5.5 0 1 1 8 2.5",
      stroke: "currentColor",
      strokeWidth: 1.6,
      strokeLinecap: "round"
    }),
    React3.createElement("path", {
      d: "M8 1 L10.2 3.2 L8 5.4",
      stroke: "currentColor",
      strokeWidth: 1.6,
      strokeLinecap: "round",
      strokeLinejoin: "round"
    }),
    React3.createElement("circle", { cx: 8, cy: 8, r: 1.2, fill: "currentColor" })
  );
}
function apply(ctx) {
  slotsSvc = readSlots(ctx);
  themeSvc = readTheme(ctx);
  storage2 = createStorage();
  configureLangStorage(storage2);
  setLang(
    detectLang(storage2.get(LANG_STORAGE_KEY), typeof navigator !== "undefined" ? navigator.language : ""),
    false
  );
  const savedTheme = storage2.get(THEME_STORAGE_KEY);
  themeEnabled = savedTheme === null ? true : savedTheme === "1";
  if (themeEnabled) applyThemeSkin();
  if (typeof document !== "undefined" && document.createElement && document.head) {
    if (!document.head.querySelector('style[data-iterate-lock="1"]')) {
      const style = document.createElement("style");
      style.dataset.iterateLock = "1";
      style.dataset.plugin = PLUGIN_TAG;
      style.dataset.pluginCss = "iterate-main";
      style.textContent = ITERATE_CSS;
      document.head.appendChild(style);
      if (typeof ctx.effect === "function") {
        ctx.effect(() => {
          try {
            style.remove();
          } catch {
          }
        });
      }
    }
  }
  if (slotsSvc === void 0) {
    log("slots service unavailable \u2014 slot UI disabled");
    return;
  }
  if (typeof slotsSvc.inject === "function") {
    slotsSvc.inject(
      "conversation.input.dock",
      () => slotsSvc?.register(
        { name: "conversation.input.dock", id: "iterate-dashboard", order: 90 },
        (props) => React3.createElement(LangDashboard, props)
      )
    );
    slotsSvc.inject(
      "conversation.input.dock",
      () => slotsSvc?.register(
        { name: "conversation.input.dock", id: "iterate-observatory", order: 91 },
        (props) => React3.createElement(LangObservatory, props)
      )
    );
    slotsSvc.inject(
      "conversation.chat.turnTail",
      () => slotsSvc?.register(
        { name: "conversation.chat.turnTail", id: "iterate-turn-tail", select: selectTurnTail },
        (props) => React3.createElement(LangTurnTail, props)
      )
    );
    slotsSvc.inject(
      "shell.overlay",
      () => slotsSvc?.register(
        { name: "shell.overlay", id: "iterate-progress", order: 0 },
        (props) => React3.createElement(LangProgress, props)
      )
    );
    slotsSvc.inject(
      "settings.section",
      () => slotsSvc?.register(
        { name: "settings.section", id: "iterate-settings", order: 30, label: () => "iterate" },
        (props) => React3.createElement(LangSettings, props)
      )
    );
    slotsSvc.inject(
      "settings.section.icon",
      () => slotsSvc?.register(
        { name: "settings.section.icon", id: "iterate-settings", order: 30 },
        (props) => React3.createElement(IterateSettingsIcon, props)
      )
    );
    slotsSvc.inject(
      "conversation.input.placeholder",
      () => slotsSvc?.register(
        {
          name: "conversation.input.placeholder",
          id: "iterate-composer-hint",
          select: (owner) => {
            const sid = owner && typeof owner.sessionId === "string" ? owner.sessionId : null;
            if (!sid) return null;
            const session = readSessionById(sid);
            return composerHintState(session) ? { matched: true } : null;
          }
        },
        (props) => React3.createElement(LangComposerHint, props)
      )
    );
    slotsSvc.inject(
      "conversation.session.panel.indicator",
      () => slotsSvc?.register(
        { name: "conversation.session.panel.indicator", id: "iterate-run-indicator", order: 30 },
        (props) => React3.createElement(LangSessionIndicator, props)
      )
    );
    slotsSvc.inject(
      "conversation.chat.user-actions",
      () => slotsSvc?.register(
        { name: "conversation.chat.user-actions", id: "iterate-user-actions", order: 30 },
        (props) => React3.createElement(LangUserMessageActions, props)
      )
    );
    slotsSvc.inject(
      "tool.call.annotation",
      () => slotsSvc?.register(
        { name: "tool.call.annotation", id: "iterate-tool-annotation", order: 40 },
        (props) => React3.createElement(LangToolCallAnnotation, props)
      )
    );
    registerReportFence(slotsSvc, {
      copyText,
      openObservatory: (tab) => {
        openObservatory(tab === void 0 ? void 0 : { tab });
      }
    });
  }
  {
    const menuSvc = readContextMenus(ctx);
    if (menuSvc) {
      const instructionByEntry = (id) => {
        if (id === "iterate.preflight") return buildPreflightInstruction();
        if (id === "iterate.dry-run") return START_INSTRUCTIONS.reviewOnly;
        if (id === "iterate.resume") return buildCheckpointResumeInstruction();
        if (id === "iterate.pull") return buildDiskSnapshotInstruction();
        if (id.startsWith("file:")) {
          const rest = id.slice("file:".length);
          const colon = rest.lastIndexOf(":");
          const path = colon > 0 ? rest.slice(0, colon) : rest;
          const line = colon > 0 ? Number(rest.slice(colon + 1)) : void 0;
          return buildScopedReviewInstruction({ file: path, ...Number.isInteger(line) && line > 0 ? { line } : {} });
        }
        if (id.startsWith("dir:")) return buildScopedReviewInstruction({ dir: id.slice("dir:".length) });
        return "";
      };
      if (menuDisposer) {
        try {
          menuDisposer();
        } catch {
        }
        menuDisposer = null;
      }
      menuDisposer = registerIterateContextMenus(
        menuSvc,
        {
          copy: (text) => copyText(text),
          openPanel: (detail) => {
            openObservatory(detail);
          },
          notify: (text, success, action) => {
            menuSvc.notify(text, success, action);
          }
        },
        instructionByEntry
      );
      if (typeof ctx.effect === "function") {
        ctx.effect(() => {
          if (menuDisposer) {
            menuDisposer();
            menuDisposer = null;
          }
        });
      }
    }
  }
  {
    const shortcutSvc = readShortcuts(ctx);
    if (shortcutSvc) {
      if (shortcutDisposer) {
        try {
          shortcutDisposer();
        } catch {
        }
        shortcutDisposer = null;
      }
      shortcutDisposer = registerIterateShortcuts(shortcutSvc, {
        openObservatory: (detail) => {
          openObservatory(detail);
        },
        lang: () => getLang()
      });
      if (typeof ctx.effect === "function") {
        ctx.effect(() => {
          if (shortcutDisposer) {
            shortcutDisposer();
            shortcutDisposer = null;
          }
        });
      }
    }
  }
  registerThemeListener(ctx);
}
return module.exports; } });

