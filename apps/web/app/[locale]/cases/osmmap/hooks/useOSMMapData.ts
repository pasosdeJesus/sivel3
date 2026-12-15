import { useState, useEffect } from 'react';
import { avisarCreditos } from '@/lib/creditosEventos';
import { logger } from '@/lib/logger';
import { useToast } from '@pasosdejesus/m/shadcn-components/ui/use-toast';

interface DonationRegion {
  id: number;
  name: string;
}

interface Filters {
  'filtro[fechaini]': string;
  'filtro[fechafin]': string;
  'filtro[departamento_id]': string;
  'filtro[presponsable_id]': string;
  'filtro[categoria_id]': string;
}

interface Counts {
  casos: number;
  victimas: number;
  victimizaciones: number;
  actos: number;
}

interface Ventana {
  desde: string | null;
  hasta: string | null;
  activa: boolean;
}

const FILTROS_VACIOS: Filters = {
  'filtro[fechaini]': '',
  'filtro[fechafin]': '',
  'filtro[departamento_id]': '',
  'filtro[presponsable_id]': '',
  'filtro[categoria_id]': '',
};

export function useOSMMapData(currentLocale: string) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState<Counts>({ casos: 0, victimas: 0, victimizaciones: 0, actos: 0 });
  // `filters` es el borrador que se edita en el panel; `appliedFilters` es lo que el mapa
  // consulta. Sólo `applyFilters` (botón «Filtrar») pasa uno a otro: así escribir un año en
  // la fecha no dispara consultas a medio teclear, ni se cobra un cambio de filtro por
  // cada tecla (VISION.md §5, R-#17).
  const [filters, setFilters] = useState<Filters>(FILTROS_VACIOS);
  const [appliedFilters, setAppliedFilters] = useState<Filters>(FILTROS_VACIOS);

  const [departments, setDepartments] = useState<Array<{id: string, nombre: string}>>([]);
  const [categories, setCategories] = useState<Array<{id: string, nombre: string}>>([]);
  const [allegedPerpetrators, setAllegedPerpetrators] = useState<Array<{id: string, nombre: string}>>([]);
  const [donationRegions, setDonationRegions] = useState<DonationRegion[]>([]);
  const [selectedRegion, setSelectedRegion] = useState<string>('');
  const [ventana, setVentana] = useState<Ventana | null>(null);

  const handleFilterChange = (key: string, value: string) => {
    if (value === "separator") return;
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const mensajeDeAplicar = (code: string) => {
    const es = currentLocale === 'es';
    if (code === 'cuota_filtro') {
      return es
        ? 'Agotaste los cambios de filtro gratuitos de hoy. Conecta tu billetera para seguir filtrando.'
        : 'You used today’s free filter changes. Connect your wallet to keep filtering.';
    }
    if (code === 'creditos_insuficientes') {
      return es
        ? 'No te quedan créditos para cambiar el filtro.'
        : 'Not enough credits to change the filter.';
    }
    return es
      ? 'No se pudo aplicar el filtro. Inténtalo de nuevo.'
      : 'Could not apply the filter. Try again.';
  };

  const applyFilters = async (): Promise<boolean> => {
    if (JSON.stringify(filters) === JSON.stringify(appliedFilters)) {
      logger.info('Filtros sin cambios: no se consulta ni se cobra', 'Filters');
      return true;
    }
    try {
      const res = await fetch('/api/cases/filtro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ filtros: filters }),
      });
      if (!res.ok) {
        const datos = (await res.json().catch(() => ({}))) as { code?: string };
        toast({
          title: currentLocale === 'es' ? 'Filtros' : 'Filters',
          description: mensajeDeAplicar(String(datos.code ?? '')),
          duration: 6000,
        });
        return false;
      }
      setAppliedFilters(filters);
      avisarCreditos();
      logger.info('Filtros aplicados', 'Filters');
      return true;
    } catch (error) {
      logger.error(`Error aplicando filtros: ${error}`, 'Filters');
      toast({
        title: currentLocale === 'es' ? 'Filtros' : 'Filters',
        description: mensajeDeAplicar(''),
        duration: 6000,
      });
      return false;
    }
  };

  const handleCountsLoad = (newCounts: Counts) => {
    setCounts(newCounts);
  };

  useEffect(() => {
    const loadInitialData = async () => {
      setLoading(true);
      try {
        const [deptRes, catRes, presRes, regionRes, ventanaRes] = await Promise.all([
          fetch('/api/departments'),
          fetch('/api/categories'),
          fetch('/api/alleged-perpetrators'),
          fetch(`/api/regions?locale=${currentLocale}`),
          fetch('/api/cases/ventana')
        ]);
        
        const departmentsData = await deptRes.json();
        const categoriesData = await catRes.json();
        const allegedPerpetratorsData = await presRes.json();
        const regionsData = await regionRes.json();
        // Un servidor viejo sin este endpoint no debe romper el mapa: sin ventana
        // simplemente se muestran los filtros vacíos como antes.
        const ventanaData = ventanaRes.ok ? await ventanaRes.json().catch(() => null) : null;
        
        setDepartments(departmentsData);
        setCategories(categoriesData);
        setAllegedPerpetrators(allegedPerpetratorsData);
        setDonationRegions(regionsData);
        
        if (regionsData.length > 0) {
          setSelectedRegion(String(regionsData[0].id));
        }

        // La ventana pública del corpus (R-#22) se inicializa en los filtros: el
        // mapa no avisa nada mientras el usuario esté dentro de ella. Es el filtro por
        // omisión, así que también queda aplicado sin cobrar ningún cambio.
        const infoVentana: Ventana | null = ventanaData?.ventana ?? null;
        setVentana(infoVentana);
        if (infoVentana?.activa) {
          const conVentana: Filters = {
            ...FILTROS_VACIOS,
            'filtro[fechaini]': infoVentana.desde || '',
            'filtro[fechafin]': infoVentana.hasta || '',
          };
          setFilters(prev => ({
            ...prev,
            'filtro[fechaini]': prev['filtro[fechaini]'] || conVentana['filtro[fechaini]'],
            'filtro[fechafin]': prev['filtro[fechafin]'] || conVentana['filtro[fechafin]'],
          }));
          setAppliedFilters(prev => ({
            ...prev,
            'filtro[fechaini]': prev['filtro[fechaini]'] || conVentana['filtro[fechaini]'],
            'filtro[fechafin]': prev['filtro[fechafin]'] || conVentana['filtro[fechafin]'],
          }));
        }
        
        logger.info('Datos iniciales cargados correctamente', 'OSMMapData');
      } catch (error) {
        logger.error(`Error loading data: ${error}`, 'OSMMapData');
        console.error('Error loading data:', error);
        toast({
          title: currentLocale === 'es' ? 'Error al cargar datos' : 'Error loading data',
          description: currentLocale === 'es'
            ? 'No se pudieron cargar los datos del mapa. Verifica tu conexión e intenta de nuevo.'
            : 'Unable to load map data. Check your connection and try again.',
          variant: 'destructive',
          duration: 0,
        });
      } finally {
        setLoading(false);
      }
    };
    
    loadInitialData();
  }, [currentLocale]);

  return {
    loading,
    counts,
    filters,
    appliedFilters,
    departments,
    categories,
    allegedPerpetrators,
    donationRegions,
    selectedRegion,
    ventana,
    setSelectedRegion,
    handleFilterChange,
    applyFilters,
    handleCountsLoad
  };
}
