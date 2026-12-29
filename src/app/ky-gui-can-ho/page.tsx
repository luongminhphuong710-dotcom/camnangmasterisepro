import { ConsignForm } from "@/components/ConsignForm";
import { SectionHeading } from "@/components/SectionHeading";
import { isListingCategory, RENT_CATEGORY_ID } from "@/lib/listings";
import { getSiteData } from "@/lib/runtime-data";
import { seoMetadata } from "@/lib/seo";

export const metadata = seoMetadata({
  title: "Đăng tin ký gửi căn hộ",
  description:
    "Đăng tin cho thuê hoặc chuyển nhượng căn hộ Masterise miễn phí trên Cẩm nang Masterise. Tin được duyệt trước khi hiển thị, số điện thoại chủ nhà được bảo mật.",
  path: "/ky-gui-can-ho",
});

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ConsignPage({ searchParams }: PageProps) {
  const [data, params] = await Promise.all([getSiteData(), searchParams]);
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || "";
  const requestedType = first(params.type);
  const requestedProject = first(params.project);
  const projectOptions = data.projects
    .map((project) => ({ id: project.id.trim(), name: project.name.trim() }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));

  return (
    <main className="detail-shell">
      <SectionHeading
        centered
        eyebrow="Ký gửi căn hộ"
        title="Đăng tin cho thuê, chuyển nhượng"
        description="Miễn phí. Tin được Cẩm nang Masterise duyệt trước khi hiển thị. Số điện thoại của bạn được bảo mật, khách quan tâm sẽ liên hệ qua Cẩm nang."
      />
      <ConsignForm
        projects={projectOptions}
        defaultCategory={isListingCategory(requestedType) ? requestedType : RENT_CATEGORY_ID}
        defaultProjectId={projectOptions.some((project) => project.id === requestedProject) ? requestedProject : ""}
      />
    </main>
  );
}
