import { X } from 'lucide-react';
import { useEffect } from 'react';
import { type LegalDocKey } from '../config/site';
import { hasActiveTracking, requestOpenCookieBanner } from '../utils/analytics';
import { useSiteConfig } from './SiteConfigProvider';

export const LEGAL_DOC_TITLES: Record<LegalDocKey, string> = {
  'aviso-legal': 'Aviso legal',
  privacidad: 'Política de privacidad',
  cookies: 'Política de cookies',
};

export function LegalDocumentContent({ doc }: { doc: LegalDocKey }) {
  const { config } = useSiteConfig();
  const brand = config.brandName;
  const ownerName = config.legalOwnerName || brand;
  const ownerId = config.legalOwnerId;
  const ownerAddress = config.legalOwnerAddress;
  const ownerCity = config.legalOwnerCity;
  const email = config.contactEmail;
  const isDirect = config.businessMode === 'ejecucion_directa';

  if (doc === 'aviso-legal') {
    return (
      <div className="space-y-5">
        <section>
          <h3 className="text-base font-bold text-[#14263D]">1. Datos del titular del sitio web</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[#333333]">
            <li>Nombre comercial: {brand}</li>
            <li>Titular: {ownerName}</li>
            {ownerId && <li>NIF / NIE / CIF: {ownerId}</li>}
            {ownerAddress && <li>Dirección fiscal: {ownerAddress}</li>}
            {ownerCity && <li>Localidad: {ownerCity}</li>}
            {email && <li>Correo electrónico de contacto: {email}</li>}
          </ul>
        </section>
        <section>
          <h3 className="text-base font-bold text-[#14263D]">2. Objeto y naturaleza del servicio</h3>
          <p className="mt-2">
            {isDirect
              ? `${brand} presta servicios de reforma y acondicionamiento de viviendas y locales en ${config.serviceArea || 'su ámbito de actuación'}. Los presupuestos, contratos de obra, plazos y garantías se acuerdan directamente con el cliente por escrito antes del inicio de los trabajos.`
              : `${brand} es un servicio de intermediación comercial que facilita el contacto entre personas o empresas interesadas en realizar una reforma y empresas colaboradoras especializadas del sector, con actividad principal en ${config.serviceArea || 'España'}. ${brand} no ejecuta directamente las obras ni actúa como contratista. Los presupuestos, contratos de obra, plazos, garantías y ejecución de los trabajos corresponden exclusivamente a la empresa que el cliente decida contratar.`}
          </p>
        </section>
        <section>
          <h3 className="text-base font-bold text-[#14263D]">3. Propiedad intelectual e industrial</h3>
          <p className="mt-2">
            Los contenidos, textos, logotipos y estructura del sitio web pertenecen a su titular o
            se utilizan con autorización. Las fotografías de interiores utilizadas en esta web son
            imágenes ilustrativas salvo que se indique expresamente como proyecto real ejecutado.
          </p>
        </section>
        <section>
          <h3 className="text-base font-bold text-[#14263D]">4. Legislación aplicable</h3>
          <p className="mt-2">
            Las condiciones de uso de este sitio web se rigen por la normativa española vigente,
            incluida la Ley 34/2002 (LSSI-CE). Para cualquier cuestión derivada del uso del sitio
            web, las partes se someten a los juzgados y tribunales que correspondan conforme a la
            legislación aplicable.
          </p>
        </section>
      </div>
    );
  }

  if (doc === 'privacidad') {
    return (
      <div className="space-y-5">
        <section>
          <h3 className="text-base font-bold text-[#14263D]">1. Responsable del tratamiento</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              Identidad: {ownerName} ({brand})
            </li>
            {ownerId && <li>NIF / NIE / CIF: {ownerId}</li>}
            {ownerAddress && <li>Dirección fiscal: {ownerAddress}</li>}
            {ownerCity && <li>Localidad: {ownerCity}</li>}
            {email && <li>Correo para ejercicio de derechos: {email}</li>}
          </ul>
        </section>
        <section>
          <h3 className="text-base font-bold text-[#14263D]">2. Finalidad del tratamiento</h3>
          <p className="mt-2">
            Los datos facilitados en el formulario de solicitud de presupuesto (nombre, teléfono,
            correo electrónico y detalles de la reforma) o en el alta de colaboradores se tratan
            únicamente para: gestionar tu solicitud, analizar las características del proyecto y
            ponerte en contacto con empresas colaboradoras que puedan valorar la reforma y elaborar
            una propuesta.
          </p>
        </section>
        <section>
          <h3 className="text-base font-bold text-[#14263D]">3. Base legitimadora</h3>
          <p className="mt-2">
            El tratamiento se basa en el consentimiento expreso e inequívoco otorgado al marcar la
            casilla correspondiente y enviar el formulario, así como en la gestión de medidas
            precontractuales solicitadas por el usuario (RGPD art. 6.1.a y 6.1.b).
          </p>
        </section>
        <section>
          <h3 className="text-base font-bold text-[#14263D]">
            4. Destinatarios y encargados del tratamiento
          </h3>
          <p className="mt-2">
            Para poder valorar tu solicitud, tus datos de contacto y la información técnica de tu
            reforma podrán comunicarse a empresas colaboradoras especializadas del sector de
            reformas en tu zona, únicamente cuando resulte necesario para atender la petición
            realizada. No se venden ni ceden datos a terceros con fines ajenos a tu solicitud.
          </p>
          <p className="mt-2">
            Para la prestación técnica del servicio intervienen proveedores que actúan como
            encargados del tratamiento bajo sus respectivas garantías de seguridad: infraestructura
            de base de datos y autenticación en la nube (Google Cloud / Firebase), servicio de
            alojamiento web y proveedor de correo electrónico utilizado para remitir notificaciones
            y confirmaciones.
          </p>
        </section>
        <section>
          <h3 className="text-base font-bold text-[#14263D]">5. Plazo de conservación</h3>
          <p className="mt-2">
            Los datos de solicitudes de presupuesto no contratadas se conservarán durante un máximo
            orientativo de 12 meses desde la última interacción, salvo que el usuario solicite antes
            su supresión. Los datos vinculados a operaciones facturadas o acuerdos comerciales se
            conservarán durante los plazos legales exigibles en materia fiscal y mercantil.
          </p>
        </section>
        <section>
          <h3 className="text-base font-bold text-[#14263D]">6. Derechos del usuario</h3>
          <p className="mt-2">
            Puedes ejercer tus derechos de acceso, rectificación, supresión, oposición, limitación y
            portabilidad escribiendo a {email || 'nuestro correo de contacto'} e indicando el derecho que deseas
            ejercer. Asimismo, tienes derecho a presentar una reclamación ante la Agencia Española de
            Protección de Datos (www.aepd.es).
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section>
        <h3 className="text-base font-bold text-[#14263D]">1. ¿Qué son las cookies?</h3>
        <p className="mt-2">
          Las cookies son pequeños archivos de texto que se almacenan en tu navegador al visitar una
          página web para garantizar su funcionamiento técnico o recordar preferencias.
        </p>
      </section>
      <section>
        <h3 className="text-base font-bold text-[#14263D]">2. Estado actual de cookies</h3>
        {hasActiveTracking(config.tracking) ? (
          <div className="mt-2 space-y-2.5">
            <p>
              Esta web emplea almacenamiento técnico local necesario para el funcionamiento de la
              navegación y, únicamente si lo aceptas de forma expresa en el aviso de cookies,
              herramientas de analítica y medición de campañas (Google Analytics / Google Ads) con
              el fin de evaluar visitas y solicitudes enviadas.
            </p>
            <button
              type="button"
              onClick={requestOpenCookieBanner}
              className="inline-flex cursor-pointer border border-[#14263D]/25 bg-[#F5F6F7] px-3.5 py-2 text-xs font-semibold text-[#14263D] transition-colors hover:border-[#C69A57] hover:bg-white"
            >
              Cambiar preferencias de cookies
            </button>
          </div>
        ) : (
          <p className="mt-2">
            Actualmente esta web emplea únicamente almacenamiento técnico local necesario para el
            funcionamiento de la navegación, conservar temporalmente el borrador de tu solicitud en
            curso y recordar la procedencia técnica de la visita (por ejemplo, si llegaste desde una
            página de servicio o calculadora). No utiliza cookies publicitarias ni herramientas de
            seguimiento invasivas de terceros. En caso de incorporar analítica o marketing en el
            futuro, se habilitará previamente el correspondiente panel de consentimiento conforme a
            la guía de la AEPD.
          </p>
        )}
      </section>
      <section>
        <h3 className="text-base font-bold text-[#14263D]">3. Cómo desactivar las cookies</h3>
        <p className="mt-2">
          Puedes configurar o bloquear las cookies y el almacenamiento local en cualquier momento
          desde las opciones de privacidad de tu navegador (Chrome, Safari, Firefox o Edge).
        </p>
      </section>
    </div>
  );
}

interface LegalModalProps {
  activeDoc: LegalDocKey | null;
  onClose: () => void;
  onSelectDoc: (doc: LegalDocKey) => void;
}

export function LegalModal({ activeDoc, onClose, onSelectDoc }: LegalModalProps) {
  const { config } = useSiteConfig();
  useEffect(() => {
    if (!activeDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeDoc, onClose]);

  if (!activeDoc) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1b2c]/70 p-4 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/10 px-6 py-5 sm:px-8">
          <div>
            <p className="text-xs font-medium text-[#5a6470]">
              Documentación legal · {config.brandName}
            </p>
            <h2 id="legal-modal-title" className="mt-1 text-2xl font-bold text-[#14263D]">
              {LEGAL_DOC_TITLES[activeDoc]}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana legal"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-[#14263D]/15 text-[#14263D] transition-colors hover:bg-[#F5F6F7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005AA7]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1 border-b border-[#14263D]/10 bg-[#F5F6F7] px-6 py-2 sm:px-8">
          {(Object.keys(LEGAL_DOC_TITLES) as LegalDocKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDoc(key)}
              className={`cursor-pointer whitespace-nowrap px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeDoc === key
                  ? 'bg-white text-[#14263D] shadow-xs'
                  : 'text-[#5a6470] hover:text-[#14263D]'
              }`}
            >
              {LEGAL_DOC_TITLES[key]}
            </button>
          ))}
        </div>

        <div className="overflow-y-auto px-6 py-6 text-sm leading-relaxed text-[#333333] sm:px-8">
          <LegalDocumentContent doc={activeDoc} />
        </div>

        <div className="flex justify-end border-t border-[#14263D]/10 bg-[#F5F6F7] px-6 py-4 sm:px-8">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer bg-[#14263D] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
