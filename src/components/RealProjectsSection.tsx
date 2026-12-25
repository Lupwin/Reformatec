import { useState } from 'react';
import { REAL_PROJECTS, type RealProjectItem } from '../config/site';

function RealProjectCard({ project }: { project: RealProjectItem }) {
  const [showBefore, setShowBefore] = useState(false);
  const activeImage = showBefore && project.beforeImage ? project.beforeImage : project.afterImage;
  const activeAlt =
    showBefore && project.beforeAlt ? project.beforeAlt : project.afterAlt;

  return (
    <article className="flex flex-col border border-[#14263D]/12 bg-white">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F5F6F7]">
        <img src={activeImage} alt={activeAlt} loading="lazy" className="h-full w-full object-cover" />
        {project.beforeImage && (
          <div className="absolute bottom-3 left-3 flex border border-[#14263D]/15 bg-white/95 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setShowBefore(true)}
              className={`cursor-pointer px-3 py-1.5 ${
                showBefore ? 'bg-[#14263D] text-white' : 'text-[#14263D]'
              }`}
            >
              Antes
            </button>
            <button
              type="button"
              onClick={() => setShowBefore(false)}
              className={`cursor-pointer px-3 py-1.5 ${
                !showBefore ? 'bg-[#14263D] text-white' : 'text-[#14263D]'
              }`}
            >
              Después
            </button>
          </div>
        )}
      </div>
      <div className="p-6">
        <p className="text-xs font-semibold text-[#a67c3c]">
          {project.category} · {project.location}
        </p>
        <h3 className="mt-1.5 text-lg font-bold text-[#14263D]">{project.title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-[#5a6470]">{project.summary}</p>
      </div>
    </article>
  );
}

export function RealProjectsSection() {
  if (REAL_PROJECTS.length === 0) return null;

  return (
    <section className="border-t border-[#14263D]/10 bg-white py-16 lg:py-20">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
        <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">Trabajos realizados</p>
        <h2 className="mt-2.5 text-3xl font-bold leading-tight tracking-[-0.015em] text-[#14263D]">
          Proyectos reales de empresas colaboradoras
        </h2>
        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {REAL_PROJECTS.map((project) => (
            <RealProjectCard key={project.id} project={project} />
          ))}
        </div>
      </div>
    </section>
  );
}
