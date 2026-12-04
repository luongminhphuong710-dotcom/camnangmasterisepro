"use client";

import { CheckCircle2, Send, X } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { LISTING_UNIT_TYPES } from "@/lib/listings";

// Lead form for rental / resale listings. Submissions go to /api/listing-leads
// and end up in the "Khách hàng" tab of the BĐS Sheet, where the admin connects
// the customer with the owner. Two modes:
// - listing: "Nhận thông tin căn này" on a listing (the listing is sent along);
// - search: "Đăng ký tìm căn" when no listing fits (need, project, unit type, budget).

type ListingLeadDialogProps = {
  triggerLabel: ReactNode;
  triggerClassName?: string;
  title: string;
  description?: string;
  storeId?: string;
  defaultNeed?: "Thuê" | "Mua";
  projects?: ReadonlyArray<{ id: string; name: string }>;
  defaultProjectId?: string;
};

type Status = "idle" | "sending" | "done" | "error";

export function ListingLeadDialog({
  triggerLabel,
  triggerClassName = "primary-button",
  title,
  description,
  storeId,
  defaultNeed = "Thuê",
  projects = [],
  defaultProjectId = "",
}: ListingLeadDialogProps) {
  const id = useId();
  const isSearch = !storeId;
  const [isOpen, setIsOpen] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  function close() {
    setIsOpen(false);
    if (status === "done") setStatus("idle");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setStatus("sending");
    setError("");
    try {
      const response = await fetch("/api/listing-leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId,
          name: form.get("name"),
          phone: form.get("phone"),
          need: form.get("need"),
          projectId: form.get("projectId"),
          unitType: form.get("unitType"),
          budget: form.get("budget"),
          message: form.get("message"),
          consent: form.get("consent") === "on",
          website: form.get("website"),
          pageUrl: window.location.href,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) throw new Error(data.message || "Chưa gửi được, vui lòng thử lại.");
      setStatus("done");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Chưa gửi được, vui lòng thử lại.");
      setStatus("error");
    }
  }

  const inputClass =
    "min-h-11 w-full rounded-lg border border-masterise-line bg-white px-3 py-2 text-sm text-masterise-ink outline-masterise-primary";

  return (
    <>
      <button className={triggerClassName} type="button" onClick={() => setIsOpen(true)}>
        {triggerLabel}
      </button>

      {isOpen ? (
        <div
          className="fixed inset-0 z-[110] grid place-items-center overflow-y-auto bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${id}-title`}
          onClick={close}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
        >
          <div className="relative w-full max-w-md rounded-lg bg-white p-5 shadow-masterise" onClick={(event) => event.stopPropagation()}>
            <button
              className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full text-masterise-muted hover:bg-masterise-soft"
              type="button"
              aria-label="Đóng"
              onClick={close}
            >
              <X size={18} aria-hidden />
            </button>

            {status === "done" ? (
              <div className="grid justify-items-center gap-3 py-6 text-center">
                <CheckCircle2 size={44} aria-hidden className="text-masterise-primary" />
                <p id={`${id}-title`} className="text-lg font-semibold text-masterise-ink">
                  Đã nhận thông tin của bạn
                </p>
                <p className="body-text text-sm">Cẩm nang Masterise sẽ liên hệ với bạn sớm nhất để kết nối với chủ nhà.</p>
                <button className="primary-button mt-2" type="button" onClick={close}>
                  Đóng
                </button>
              </div>
            ) : (
              <form className="grid gap-3" onSubmit={submit}>
                <div className="pr-8">
                  <p id={`${id}-title`} className="text-lg font-semibold leading-snug text-masterise-ink">
                    {title}
                  </p>
                  {description ? <p className="body-text mt-1 text-sm">{description}</p> : null}
                </div>

                <label className="grid gap-1 text-sm font-semibold text-masterise-muted">
                  Họ tên *
                  <input className={inputClass} name="name" autoComplete="name" required minLength={2} maxLength={80} autoFocus />
                </label>
                <label className="grid gap-1 text-sm font-semibold text-masterise-muted">
                  Số điện thoại *
                  <input
                    className={inputClass}
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    pattern="[0-9 .+()\-]{9,20}"
                    placeholder="0912 345 678"
                  />
                </label>

                {isSearch ? (
                  <>
                    <fieldset className="grid gap-1 text-sm font-semibold text-masterise-muted">
                      <legend className="mb-1">Bạn cần</legend>
                      <div className="flex gap-2">
                        {(["Thuê", "Mua"] as const).map((need) => (
                          <label key={need} className="chip inline-flex cursor-pointer items-center gap-2 has-[:checked]:bg-masterise-primary has-[:checked]:text-white">
                            <input className="sr-only" type="radio" name="need" value={need} defaultChecked={need === defaultNeed} />
                            {need === "Thuê" ? "Thuê căn hộ" : "Mua lại (chuyển nhượng)"}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="grid gap-1 text-sm font-semibold text-masterise-muted">
                        Dự án
                        <select className={inputClass} name="projectId" defaultValue={defaultProjectId}>
                          <option value="">Dự án nào cũng được</option>
                          {projects.map((project) => (
                            <option key={project.id} value={project.id}>
                              {project.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-1 text-sm font-semibold text-masterise-muted">
                        Loại căn
                        <select className={inputClass} name="unitType" defaultValue="">
                          <option value="">Chưa xác định</option>
                          {LISTING_UNIT_TYPES.map((unit) => (
                            <option key={unit} value={unit}>
                              {unit}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="grid gap-1 text-sm font-semibold text-masterise-muted">
                      Ngân sách
                      <input className={inputClass} name="budget" maxLength={80} placeholder="Ví dụ: 12–15 triệu/tháng hoặc 4–5 tỷ" />
                    </label>
                  </>
                ) : null}

                <label className="grid gap-1 text-sm font-semibold text-masterise-muted">
                  Lời nhắn
                  <textarea
                    className={`${inputClass} min-h-20`}
                    name="message"
                    maxLength={1000}
                    placeholder={isSearch ? "Tầng, hướng, thời gian dọn vào…" : "Thời gian muốn xem nhà, câu hỏi về căn…"}
                  />
                </label>

                {/* Honeypot for bots; hidden from people and screen readers. */}
                <input className="hidden" name="website" tabIndex={-1} autoComplete="off" aria-hidden />

                <label className="flex items-start gap-2 text-xs leading-5 text-masterise-muted">
                  <input className="mt-1 h-4 w-4 shrink-0 accent-masterise-primary" type="checkbox" name="consent" required />
                  Tôi đồng ý để Cẩm nang Masterise lưu thông tin trên và liên hệ với tôi về nhu cầu này.
                </label>

                {status === "error" && error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}

                <button className="primary-button w-full" type="submit" disabled={status === "sending"}>
                  <Send size={16} aria-hidden />
                  {status === "sending" ? "Đang gửi…" : "Gửi thông tin"}
                </button>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
