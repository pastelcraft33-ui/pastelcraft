import { validateProductDesignImage, validateProductDesignSpreadsheet } from "@/lib/product-design/files";

// Leave room below the hosting provider's default 4.5 MB request limit.
export const DESIGN_REQUEST_MAX_BYTES = 4_400_000;
const MULTIPART_RESERVE_BYTES = 16_384;
const IMAGE_UPLOAD_TARGET_BYTES = 2 * 1024 * 1024;

export async function readDesignResponse(response: Response): Promise<{ message?: string }> {
  if (response.status === 413) {
    throw new Error("첨부파일 용량이 너무 커서 전송하지 못했습니다. 이미지 크기를 줄인 뒤 다시 등록해 주세요.");
  }
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error(response.ok
      ? "서버 응답을 확인하지 못했습니다. 작업 목록에서 저장 여부를 먼저 확인해 주세요."
      : `서버가 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. (오류 ${response.status})`);
  }
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    throw new Error("서버 응답을 확인하지 못했습니다. 작업 목록에서 저장 여부를 먼저 확인해 주세요.");
  }
  const message = "message" in result && typeof result.message === "string" ? result.message : undefined;
  return { message };
}

async function shrinkImage(file: File, maxBytes: number): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("대표 이미지를 읽을 수 없습니다. 다른 JPG, PNG, WEBP 파일을 선택해 주세요.");
  }
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("이미지 크기를 조정할 수 없습니다. 작은 이미지로 다시 시도해 주세요.");
    let scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 8; attempt++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
      if (blob && blob.size > 0 && blob.size <= maxBytes) {
        const extension = blob.type === "image/webp" ? "webp" : "png";
        return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.${extension}`, { type: blob.type });
      }
      scale *= 0.7;
    }
    throw new Error("첨부파일 용량을 충분히 줄이지 못했습니다. 더 작은 이미지를 선택해 주세요.");
  } finally {
    bitmap.close();
  }
}

export async function prepareDesignUpload(formData: FormData): Promise<void> {
  const image = formData.get("representativeImage");
  const spreadsheet = formData.get("spreadsheet");
  const imageError = validateProductDesignImage(image instanceof File ? image : null);
  if (imageError) throw new Error(imageError);
  const spreadsheetError = await validateProductDesignSpreadsheet(spreadsheet instanceof File ? spreadsheet : null);
  if (spreadsheetError) throw new Error(spreadsheetError);

  const totalBytes = (await new Response(formData).blob()).size;
  if (totalBytes <= DESIGN_REQUEST_MAX_BYTES && (!(image instanceof File) || image.size <= IMAGE_UPLOAD_TARGET_BYTES)) return;
  if (image instanceof File) {
    const imageBudget = Math.min(IMAGE_UPLOAD_TARGET_BYTES, DESIGN_REQUEST_MAX_BYTES - (totalBytes - image.size) - MULTIPART_RESERVE_BYTES);
    if (imageBudget > 0) {
      formData.set("representativeImage", await shrinkImage(image, imageBudget));
      if ((await new Response(formData).blob()).size <= DESIGN_REQUEST_MAX_BYTES) return;
    }
  }
  throw new Error("첨부파일과 입력 내용의 전체 용량이 너무 큽니다. 파일 크기나 입력 내용을 줄여 주세요.");
}
