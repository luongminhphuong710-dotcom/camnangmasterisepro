import Link from "next/link";
import { isListingCategory } from "@/lib/listings";
import Image from "next/image";
import { Info, Store } from "lucide-react";
import { projects as staticProjects, regionMeta as staticRegionMeta, stores as staticStores } from "@/lib/data";
import type { Project, RegionMeta, Store as StoreItem } from "@/lib/site-types";
import { regionLabel } from "@/lib/helpers";
import { regionLabelFromMeta } from "@/lib/site-utils";

type ProjectCardProps = {
  project: Project;
  regionMeta?: RegionMeta;
  stores?: readonly StoreItem[];
};

export function ProjectCard({ project, regionMeta = staticRegionMeta, stores = staticStores }: ProjectCardProps) {
  const projectStores = stores.filter((store) => store.projectId === project.id && !isListingCategory(store.category));
  const displayRegion = regionMeta === staticRegionMeta ? regionLabel(project.region) : regionLabelFromMeta(regionMeta, project.region);

  return (
    <article className="project-card relative flex h-full cursor-pointer flex-col transition hover:shadow-masterise">
      <Link
        className="absolute inset-0 z-10 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-masterise-primary focus-visible:ring-offset-2"
        href={`/du-an/${project.id}`}
        prefetch={true}
        aria-label={`Xem thông tin chi tiết ${project.name}`}
      />
      <figure>
        <Image src={project.image} alt={project.name} fill sizes="(min-width: 1280px) 33vw, (min-width: 768px) 50vw, 100vw" />
      </figure>
      <div className="project-body">
        <div>
          <span className="eyebrow mb-1 block">
            {displayRegion} / {project.city}
          </span>
          <h3 className="project-card-title">{project.name}</h3>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <span className="tag">{project.segment}</span>
            <span className="tag">{projectStores.length} gian hàng</span>
          </div>
        </div>
        <p className="body-text text-sm">{keepLastWordsTogether(project.summary)}</p>
        <div className="action-row mt-auto">
          <Link className="primary-button relative z-20" href={`/du-an/${project.id}`} prefetch={true}>
            <Info size={18} aria-hidden />
            Thông tin
          </Link>
          <Link className="secondary-button relative z-20" href={`/gian-hang?project=${project.id}`} prefetch={true}>
            <Store size={18} aria-hidden />
            Gian hàng
          </Link>
        </div>
      </div>
    </article>
  );
}

export function ProjectPreviewGrid({
  projects = staticProjects,
  regionMeta = staticRegionMeta,
  stores = staticStores,
}: {
  projects?: readonly Project[];
  regionMeta?: RegionMeta;
  stores?: readonly StoreItem[];
}) {
  return (
    <div className="project-grid">
      {projects.slice(0, 6).map((project) => (
        <ProjectCard key={project.id} project={project} regionMeta={regionMeta} stores={stores} />
      ))}
    </div>
  );
}
function keepLastWordsTogether(value: string) {
  return value.replace(/(\S+)\s+(\S+)$/, "$1\u00a0$2");
}