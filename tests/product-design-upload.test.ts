import assert from "node:assert/strict";
import test from "node:test";
import { DESIGN_REQUEST_MAX_BYTES, prepareDesignUpload, readDesignResponse } from "@/lib/product-design/upload-client";

test("413 텍스트 응답은 JSON 구문 오류 대신 용량 안내를 표시한다", async () => {
  await assert.rejects(readDesignResponse(new Response("Request Entity Too Large", { status: 413 })), /첨부파일 용량/);
});

test("비 JSON 서버 오류와 비정상 성공 응답을 구분한다", async () => {
  await assert.rejects(readDesignResponse(new Response("Bad Gateway", { status: 502 })), /오류 502/);
  await assert.rejects(readDesignResponse(new Response("<html>Login</html>")), /저장 여부를 먼저 확인/);
  await assert.rejects(readDesignResponse(Response.json(null)), /서버 응답/);
  assert.deepEqual(await readDesignResponse(Response.json({ message: "권한 없음" }, { status: 403 })), { message: "권한 없음" });
  assert.deepEqual(await readDesignResponse(Response.json({ ok: true }, { status: 201 })), { message: undefined });
});

test("작은 이미지는 원본을 유지하고 5MB를 넘는 원본은 전송 전에 차단한다", async () => {
  const form = new FormData();
  const small = new File(["image"], "photo.png", { type: "image/png" });
  form.set("representativeImage", small);
  await prepareDesignUpload(form);
  assert.equal(form.get("representativeImage"), small);
  form.set("representativeImage", new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.png", { type: "image/png" }));
  await assert.rejects(prepareDesignUpload(form), /최대 5MB/);
});

test("이미지와 엑셀 합산 용량을 줄이고 엑셀 원본은 유지한다", async (t) => {
  let closed = false;
  const originalBitmap = Object.getOwnPropertyDescriptor(globalThis, "createImageBitmap");
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  t.after(() => {
    for (const [key, descriptor] of [["createImageBitmap", originalBitmap], ["document", originalDocument]] as const) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  Object.defineProperty(globalThis, "createImageBitmap", { configurable: true, value: async () => ({ width: 3000, height: 2000, close: () => { closed = true; } }) });
  Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: () => ({
    width: 0, height: 0,
    getContext: () => ({ drawImage() {} }),
    toBlob: (callback: (blob: Blob) => void) => callback(new Blob([new Uint8Array(100_000)], { type: "image/webp" })),
  }) } });
  const form = new FormData();
  const sheet = new File(["PK", new Uint8Array(4 * 1024 * 1024 - 2)], "data.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  form.set("spreadsheet", sheet);
  form.set("representativeImage", new File([new Uint8Array(1_000_000)], "photo.png", { type: "image/png" }));
  await prepareDesignUpload(form);
  assert.equal(form.get("spreadsheet"), sheet);
  assert.ok((await new Response(form).blob()).size < DESIGN_REQUEST_MAX_BYTES);
  assert.equal((form.get("representativeImage") as File).type, "image/webp");
  assert.equal(closed, true);

  const imageOnly = new FormData();
  imageOnly.set("representativeImage", new File([new Uint8Array(4 * 1024 * 1024)], "four-mb.png", { type: "image/png" }));
  await prepareDesignUpload(imageOnly);
  assert.ok((imageOnly.get("representativeImage") as File).size <= 2 * 1024 * 1024);
});

test("파일 없이 지나치게 큰 입력도 전송 전에 차단한다", async () => {
  const form = new FormData();
  form.set("text", "x".repeat(DESIGN_REQUEST_MAX_BYTES));
  await assert.rejects(prepareDesignUpload(form), /전체 용량/);
});
