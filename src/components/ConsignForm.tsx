"use client";

import Link from "next/link";
import { ArrowLeftRight, CheckCircle2, ImagePlus, KeyRound, Send, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { buildStoresListUrl } from "@/lib/store-navigation";
import {
  LISTING_DIRECTION_OPTIONS,
  LISTING_FURNITURE_OPTIONS,
  LISTING_UNIT_TYPES,
  MAX_CONSIGN_IMAGES,
  RENT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  formatListingPrice,
  parseVnAmount,
} from "@/lib/listings";

type ProjectOption = { id: string; name: string };

type Photo = { id: string; file: File; preview: string };

type SignResponse = {
  uploadUrl: string;
  apiKey: string;
  params: Record<string, string | number>;
  signature: string;
  message?: string;
};

const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
const PHOTO_MAX_EDGE = 1600;
const OWNER_ROLES = ["Chủ nhà", "Người được chủ nhà ủy quyền", "Môi giới"];

const inputClass =
  "min-h-11 w-full rounded-lg border border-masterise-line bg-white px-3 py-2 text-sm text-masterise-ink outline-masterise-primary";
const labelClass = "grid gap-1 text-sm font-semibold text-masterise-muted";

export function ConsignForm({
  projects,
  defaultCategory,
  defaultProjectId,
}: {
  projects: ProjectOption[];
  defaultCategory: string;
  defaultProjectId: string;
}) {
  const formId = useId();
  const [category, setCategory] = useState(defaultCategory);
  const [priceText, setPriceText] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [photoNote, setPhotoNote] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [doneCode, setDoneCode] = useState("");
  // Photos already on Cloudinary, so a retry after a failed submit does not upload them again.
  const uploaded = useRef(new Map<string, string>());
  const previews = useRef(new Set<string>());

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const isRent = category === RENT_CATEGORY_ID;
  const parsedPrice = parseVnAmount(priceText, true);

  function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    const room = MAX_CONSIGN_IMAGES - photos.length;
    const images = files.filter((file) => file.type.startsWith("image/") && file.size <= MAX_PHOTO_BYTES);
    const added = images.slice(0, Math.max(room, 0)).map((file) => {
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      return { id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`, file, preview };
    });
    const notes = [];
    if (images.length < files.length) notes.push("Bỏ qua tệp không phải ảnh hoặc lớn hơn 20MB.");
    if (images.length > room) notes.push(`Chỉ đăng tối đa ${MAX_CONSIGN_IMAGES} ảnh.`);
    setPhotoNote(notes.join(" "));
    setPhotos((current) => [...current, ...added]);
  }

  function removePhoto(id: string) {
    setPhotos((current) => {
      const photo = current.find((item) => item.id === id);
      if (photo) {
        URL.revokeObjectURL(photo.preview);
        previews.current.delete(photo.preview);
      }
      return current.filter((item) => item.id !== id);
    });
    uploaded.current.delete(id);
    setPhotoNote("");
  }

  async function uploadPhotos() {
    const pending = photos.filter((photo) => !uploaded.current.has(photo.id));
    if (pending.length) {
      const signResponse = await fetch("/api/listing-submissions?action=sign", { method: "POST" });
      const sign = (await signResponse.json().catch(() => ({}))) as SignResponse;
      if (!signResponse.ok) throw new Error(sign.message || "Chưa tải được ảnh, vui lòng thử lại.");
      for (const [index, photo] of pending.entries()) {
        setProgress(`Đang tải ảnh ${index + 1}/${pending.length}…`);
        const body = new FormData();
        body.append("file", await shrinkPhoto(photo.file), `${photo.id}.jpg`);
        body.append("api_key", sign.apiKey);
        body.append("signature", sign.signature);
        Object.entries(sign.params).forEach(([key, value]) => body.append(key, String(value)));
        const response = await fetch(sign.uploadUrl, { method: "POST", body });
        const result = (await response.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
        if (!response.ok || !result.secure_url) {
          throw new Error(
            /format/i.test(result.error?.message || "")
              ? `Ảnh "${photo.file.name}" chưa đúng định dạng. Dùng ảnh JPG hoặc PNG.`
              : `Chưa tải được ảnh "${photo.file.name}", vui lòng thử lại.`,
          );
        }
        uploaded.current.set(photo.id, result.secure_url);
      }
    }
    return photos.map((photo) => uploaded.current.get(photo.id) as string);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!photos.length) {
      setError("Thêm ít nhất 1 ảnh căn hộ.");
      setStatus("error");
      return;
    }
    const form = new FormData(event.currentTarget);
    setStatus("sending");
    setError("");
    try {
      const images = await uploadPhotos();
      setProgress("Đang gửi tin…");
      const response = await fetch("/api/listing-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          projectId: form.get("projectId"),
          floor: form.get("floor"),
          unitCode: form.get("unitCode"),
          unitType: form.get("unitType"),
          area: form.get("area"),
          price: priceText,
          furniture: form.get("furniture"),
          direction: form.get("direction"),
          legalStatus: form.get("legalStatus"),
          title: form.get("title"),
          description: form.get("description"),
          images,
          ownerName: form.get("ownerName"),
          ownerPhone: form.get("ownerPhone"),
          ownerEmail: form.get("ownerEmail"),
          ownerRole: form.get("ownerRole"),
          contactTime: form.get("contactTime"),
          consent: form.get("consent") === "on",
          website: form.get("website"),
          pageUrl: window.location.href,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as { code?: string; message?: string };
      if (!response.ok) throw new Error(result.message || "Chưa gửi được, vui lòng thử lại.");
      setDoneCode(result.code || "");
      setStatus("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Chưa gửi được, vui lòng thử lại.");
      setStatus("error");
    } finally {
      setProgress("");
    }
  }

  if (status === "done") {
    return (
      <div className="mx-auto grid max-w-2xl justify-items-center gap-3 rounded-lg border border-masterise-line bg-white p-8 text-center">
        <CheckCircle2 size={48} aria-hidden className="text-masterise-primary" />
        <h2 className="text-xl font-semibold text-masterise-ink">Đã nhận tin ký gửi của bạn</h2>
        {doneCode ? (
          <p className="body-text">
            Mã tin: <strong className="text-masterise-ink">{doneCode}</strong>
          </p>
        ) : null}
        <p className="body-text text-sm">
          Tin đang chờ Cẩm nang Masterise duyệt. Chúng tôi sẽ liên hệ xác nhận với bạn trước khi đăng lên web.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Link className="primary-button" href={buildStoresListUrl({ category })}>
            Xem tin {isRent ? "cho thuê" : "chuyển nhượng"}
          </Link>
          <button className="secondary-button" type="button" onClick={() => window.location.reload()}>
            Đăng tin khác
          </button>
        </div>
      </div>
    );
  }

  const sending = status === "sending";

  return (
    <form className="mx-auto grid max-w-3xl gap-6" onSubmit={submit} aria-describedby={`${formId}-note`}>
      <Section title="Hình thức">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Hình thức">
          {[
            { id: RENT_CATEGORY_ID, label: "Cho thuê", icon: <KeyRound size={16} aria-hidden /> },
            { id: TRANSFER_CATEGORY_ID, label: "Chuyển nhượng", icon: <ArrowLeftRight size={16} aria-hidden /> },
          ].map((option) => (
            <button
              key={option.id}
              className={`chip inline-flex items-center gap-1.5 ${category === option.id ? "active" : ""}`}
              type="button"
              role="radio"
              aria-checked={category === option.id}
              onClick={() => setCategory(option.id)}
            >
              {option.icon}
              {option.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Thông tin căn hộ" hint="Hiển thị trên web sau khi được duyệt (trừ mã căn).">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            Dự án *
            <select className={inputClass} name="projectId" required defaultValue={defaultProjectId}>
              <option value="" disabled>
                Chọn dự án
              </option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Tòa / tầng *
            <input className={inputClass} name="floor" required maxLength={80} placeholder="Ví dụ: Tòa M1, tầng trung" />
          </label>
          <label className={labelClass}>
            Loại căn *
            <select className={inputClass} name="unitType" required defaultValue="">
              <option value="" disabled>
                Chọn loại căn
              </option>
              {LISTING_UNIT_TYPES.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Diện tích (m²) *
            <input
              className={inputClass}
              name="area"
              required
              inputMode="decimal"
              pattern="[0-9]+([.,][0-9]+)?"
              maxLength={10}
              placeholder="Ví dụ: 75 hoặc 65,5"
            />
          </label>
          <label className={labelClass}>
            {isRent ? "Giá thuê mỗi tháng *" : "Giá chuyển nhượng *"}
            <input
              className={inputClass}
              name="price"
              required
              maxLength={40}
              value={priceText}
              onChange={(event) => setPriceText(event.target.value)}
              placeholder={isRent ? "Ví dụ: 15 triệu" : "Ví dụ: 5,2 tỷ"}
            />
            <span className="text-xs font-normal">
              {priceText
                ? parsedPrice
                  ? `Hiển thị: ${formatListingPrice({ category, price: parsedPrice })}`
                  : "Chưa đọc được giá, ví dụ 15 triệu hoặc 5,2 tỷ."
                : isRent
                  ? "Giá mỗi tháng."
                  : "Tổng giá căn hộ."}
            </span>
          </label>
          <label className={labelClass}>
            Nội thất *
            <select className={inputClass} name="furniture" required defaultValue="">
              <option value="" disabled>
                Chọn nội thất
              </option>
              {LISTING_FURNITURE_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Hướng ban công
            <select className={inputClass} name="direction" defaultValue="">
              <option value="">Chưa rõ</option>
              {LISTING_DIRECTION_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Pháp lý / tình trạng
            <input
              className={inputClass}
              name="legalStatus"
              maxLength={160}
              placeholder={isRent ? "Ví dụ: trống, vào ở ngay" : "Ví dụ: sổ hồng lâu dài"}
            />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>
            Tiêu đề tin
            <input
              className={inputClass}
              name="title"
              maxLength={140}
              placeholder="Để trống, Cẩm nang Masterise sẽ đặt tiêu đề giúp bạn"
            />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>
            Mô tả căn hộ *
            <textarea
              className={`${inputClass} min-h-32`}
              name="description"
              required
              minLength={20}
              maxLength={3000}
              placeholder="Vị trí trong tòa, view, tiện ích, thời gian xem nhà, điều kiện thuê hoặc thanh toán…"
            />
          </label>
          <label className={labelClass}>
            Mã căn (chỉ ban quản trị xem)
            <input className={inputClass} name="unitCode" maxLength={40} placeholder="Ví dụ: M1-1208" />
          </label>
        </div>
      </Section>

      <Section title={`Ảnh căn hộ * (tối đa ${MAX_CONSIGN_IMAGES} ảnh)`} hint="Ảnh đầu tiên là ảnh đại diện của tin.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo, index) => (
            <figure key={photo.id} className="relative aspect-[4/3] overflow-hidden rounded-lg border border-masterise-line bg-masterise-soft">
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a file not yet uploaded */}
              <img src={photo.preview} alt={`Ảnh ${index + 1}`} className="h-full w-full object-cover" />
              {index === 0 ? (
                <span className="absolute left-2 top-2 rounded bg-masterise-primary px-2 py-0.5 text-xs font-semibold text-white">
                  Ảnh đại diện
                </span>
              ) : null}
              <button
                className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white"
                type="button"
                aria-label={`Xóa ảnh ${index + 1}`}
                disabled={sending}
                onClick={() => removePhoto(photo.id)}
              >
                <X size={16} aria-hidden />
              </button>
            </figure>
          ))}
          {photos.length < MAX_CONSIGN_IMAGES ? (
            <label className="grid aspect-[4/3] cursor-pointer place-items-center rounded-lg border border-dashed border-masterise-primary bg-white text-center text-sm font-semibold text-masterise-primary hover:bg-masterise-soft">
              <span className="grid justify-items-center gap-1">
                <ImagePlus size={26} aria-hidden />
                Thêm ảnh ({photos.length}/{MAX_CONSIGN_IMAGES})
              </span>
              <input className="sr-only" type="file" accept="image/*" multiple disabled={sending} onChange={addPhotos} />
            </label>
          ) : null}
        </div>
        {photoNote ? <p className="mt-2 text-sm text-red-700">{photoNote}</p> : null}
      </Section>

      <Section title="Thông tin liên hệ" hint="Chỉ ban quản trị xem, không hiển thị trên web.">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            Họ tên *
            <input className={inputClass} name="ownerName" required minLength={2} maxLength={80} autoComplete="name" />
          </label>
          <label className={labelClass}>
            Số điện thoại *
            <input
              className={inputClass}
              name="ownerPhone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              pattern="[0-9 .+()\-]{9,20}"
              placeholder="0912 345 678"
            />
          </label>
          <label className={labelClass}>
            Email
            <input className={inputClass} name="ownerEmail" type="email" maxLength={120} autoComplete="email" />
          </label>
          <label className={labelClass}>
            Bạn là *
            <select className={inputClass} name="ownerRole" required defaultValue="Chủ nhà">
              {OWNER_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </label>
          <label className={`${labelClass} sm:col-span-2`}>
            Thời gian liên hệ thuận tiện
            <input className={inputClass} name="contactTime" maxLength={120} placeholder="Ví dụ: buổi tối sau 19h" />
          </label>
        </div>
      </Section>

      <input className="hidden" name="website" tabIndex={-1} autoComplete="off" aria-hidden />

      <div className="grid gap-3 rounded-lg border border-masterise-line bg-white p-5">
        <label className="flex items-start gap-2 text-sm leading-6 text-masterise-muted">
          <input className="mt-1 h-4 w-4 shrink-0 accent-masterise-primary" type="checkbox" name="consent" required />
          Tôi xác nhận thông tin trên là đúng và đồng ý để Cẩm nang Masterise đăng tin, lưu thông tin liên hệ để kết nối với
          khách quan tâm.
        </label>
        <p id={`${formId}-note`} className="body-text text-xs">
          Tin sẽ hiển thị sau khi Cẩm nang Masterise duyệt. Ảnh được lưu trên kho ảnh Cloudinary của Cẩm nang Masterise.
        </p>
        {status === "error" && error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
        <button className="primary-button w-full sm:w-auto sm:justify-self-start" type="submit" disabled={sending}>
          <Send size={16} aria-hidden />
          {sending ? progress || "Đang gửi…" : "Gửi tin chờ duyệt"}
        </button>
      </div>
    </form>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 rounded-lg border border-masterise-line bg-white p-5">
      <div>
        <h2 className="text-lg font-semibold text-masterise-ink">{title}</h2>
        {hint ? <p className="body-text mt-1 text-sm">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

// Shrinks a photo to at most 1600px on its long edge as a JPEG, so uploads stay
// small on phones and the free Cloudinary plan lasts. Falls back to the original
// file when the browser cannot decode it.
async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) return file;
    const keepOriginal = /^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= blob.size;
    return keepOriginal ? file : blob;
  } catch {
    return file;
  }
}
