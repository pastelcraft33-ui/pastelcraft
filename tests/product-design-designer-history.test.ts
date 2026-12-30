import assert from "node:assert/strict";
import test from "node:test";
import { recentDesignerHistory } from "@/lib/product-design/designer-history";

const now = new Date("2026-12-29T03:00:00Z");
const log = (id: string, createdAt: string) => ({ id, createdAt });

test("한국 날짜 기준 오늘과 이전 이틀만 포함하고 미래 날짜는 제외한다", () => {
  const result = recentDesignerHistory([{ id: "a", createdAt: "2020-01-01", logs: [
    log("old", "2026-12-26T14:59:59Z"),
    log("boundary", "2026-12-26T15:00:00Z"),
    log("today", "2026-12-28T15:00:00Z"),
    log("future", "2026-12-29T15:00:00Z"),
    log("invalid", "invalid"),
  ] }], now);
  assert.deepEqual(result.map(day => day.date), ["2026-12-29", "2026-12-27"]);
  assert.deepEqual(result.flatMap(day => day.items.flatMap(item => item.logs.map(log => log.id))), ["today", "boundary"]);
});

test("동일 프로젝트의 날짜별 기록을 분리하고 같은 날짜는 최신 기록순으로 묶는다", () => {
  const logs = [log("early", "2026-12-29T00:00:00Z"), log("yesterday", "2026-12-28T00:00:00Z"), log("late", "2026-12-29T01:00:00Z")];
  const result = recentDesignerHistory([{ id: "a", createdAt: "2020-01-01", logs }], now);
  assert.equal(result.length, 2);
  assert.equal(result[0].items.length, 1);
  assert.deepEqual(result[0].items[0].logs.map(log => log.id), ["late", "early"]);
  assert.deepEqual(logs.map(log => log.id), ["early", "yesterday", "late"]);
});

test("기록 없는 신규 프로젝트는 등록일에 표시하며 오래된 프로젝트는 제외한다", () => {
  const result = recentDesignerHistory([
    { id: "new", createdAt: "2026-12-29T00:00:00Z", logs: [] },
    { id: "old", createdAt: "2020-01-01", logs: [] },
  ], now);
  assert.deepEqual(result[0].items.map(item => item.task.id), ["new"]);
  assert.equal(recentDesignerHistory([], now).length, 0);
});
