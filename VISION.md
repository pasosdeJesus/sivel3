# Visión: SIVeL 3 — Un protocolo para testimoniar éticamente la violencia
política

## 1. Principios fundamentales

SIVeL 3 se rige por los principios formulados por el sacerdote Javier Giraldo:

- **Máxima accesibilidad**: la información sobre violaciones de derechos humanos
  pertenece a las víctimas y a la sociedad. Debe ser gratuita y abierta. El
código fuente está licenciado bajo ISC y los datos bajo CC BY. El público
general y las víctimas nunca pagan por acceder a los casos documentados.
- **Confidencialidad de las fuentes**: por seguridad personal.
- **No comercialización de los datos de las víctimas**: los ingresos provienen
  de servicios institucionales y préstamos, no de la venta de información.
- **Alineación con el Derecho Internacional Humanitario**: clasificación según
  el marco conceptual del Banco de Datos del CINEP hasta 2026.
- Corresponsabilidad social en el sostenimiento de la memoria (principio del
  operador, no de Giraldo): la memoria de la violencia política es un 
  bien común que pertenece a las víctimas y a la sociedad. Su sostenimiento 
  no debe recaer únicamente en el operador ni en donantes externos; la 
  sociedad (investigadores, instituciones, ciudadanos) tiene la 
  responsabilidad de contribuir a que el sistema que la custodia siga 
  existiendo. SIVeL 3 debe facilitar esa corresponsabilidad con mecanismos 
  de financiación accesibles, transparentes y proporcionales a la 
  capacidad de cada actor, sin que el acceso básico a la información 
  deje de ser gratuito para víctimas y público general.


Estos principios no son negociables y no dependen de ninguna institución. 
Son el fundamento ético de sivel.xyz en cualquier fase.

## 2. Resumen

SIVeL 3 es un protocolo Web3 diseñado para transformar la documentación 
ética de la violencia política. Opera desde **https://sivel.xyz** y 
se sostiene con un modelo híbrido que combina donaciones, servicios de 
valor agregado para usuarios institucionales, un sistema de créditos y un 
mercado de pre-alertas donde los ciudadanos compran y mejoran alertas 
generadas por IA. Las operaciones iniciales son financiadas con ingresos 
personales del operador hasta que el modelo alcance ingresos sostenibles.

El sistema permite que un **agente de IA** detecte eventos potenciales en
fuentes públicas, que ciudadanos testigos verifiquen y mejoren esas alertas, que
reciban recompensas por sus contribuciones, que investigadores profesionales
accedan a datos valiosos, y que se establezca un registro inmutable y
certificado en blockchain de los eventos en la red Celo.

**SIVeL 3 nunca cobra a las víctimas ni al público general por acceder a los
datos de casos.** La información sobre violaciones de derechos humanos pertenece
a las víctimas y a la sociedad; debe permanecer gratuita y abierta. Los usuarios
profesionales (investigadores, periodistas, empresas de seguridad, agencias
gubernamentales) que requieran acceso masivo pueden contribuir a la
sostenibilidad de la plataforma, recordando que no compartimos las fuentes de
información.

## 3. Actores y roles del ecosistema

### 3.1 Roles comunitarios

- **Público general (sin billetera)**: explora el mapa con el filtro fijo que
  viene por omisión. No puede mover el filtro ni ver detalles de casos. Acceso
mínimo, sin créditos.
- **Público general (con billetera)**: puede mover el filtro, ver detalles de
  casos y usar la cuota gratuita mensual de créditos. Acceso completo con
créditos.
- **Ciudadanos (denunciantes)**: navegan por las pre-alertas disponibles,
  compran acceso a una pre-alerta con créditos, investigan el evento con sus
propias fuentes, mejoran la pre-alerta con información verificada (fotos,
ubicación exacta, testimonios) y la envían como **alerta ciudadana**. Si se
verifica, reciben una recompensa en créditos del fondo de alertas y
documentadores (sujeto a disponibilidad). También pueden enviar alertas directas
sin pasar por una pre-alerta si tienen información de primera mano sobre un caso
no descubierto por el agente de IA.
- **Víctimas o familiares**: pueden **registrarse** y **reclamar un caso**
  existente (ya publicado por el Banco de Datos) y entrevistarse con un
documentador o validador para verificarlo. Al hacerlo, reciben **créditos** y,
si el fondo de víctimas alcanza, hasta **5 USDT**; si no alcanza en el momento
de la acreditación, quedan en cola hasta que haya disponibilidad. Sus billeteras
quedan registradas para posibles donaciones a su caso, y futuras reparaciones o
asistencia sin necesidad de mantener su información personal en línea. Si por
seguridad o privacidad lo prefieren, pueden solicitar que el nombre de la
víctima sea anonimizado en sivel.xyz (permanente o temporalmente). **Las
víctimas acreditadas tienen acceso completo a sus casos sin pago alguno, sin
cuota y sin créditos.**

### 3.2 Roles operativos

- **Agente de IA**: monitorea fuentes públicas (noticias, RSS, APIs) para
  detectar posibles violaciones de derechos humanos. Genera **pre-alertas**
(informes estructurados en JSON siguiendo la metodología SIVeL y el marco
conceptual del Banco de Datos) y las publica en una sección de sivel.xyz.
- **Documentadores**: investigan alertas ciudadanas, las transforman en casos
  estructurados y participan en la revisión por pares. **Su rol se define en
base de datos, no por SBT**, porque además de confianza depende de que hagan
trabajo efectivo en la plataforma. Reciben **créditos mensualmente** y, si hay
USDT en el fondo para ellos, también USDT (si no hay, no queda deuda alguna). Si
el sistema alcanza estabilidad financiera, recibirán un estipendio mensual en
lugar de pago por caso. En Colombia, los miembros de la Red de Bancos de Datos
ya están capacitados en el marco conceptual y solo necesitan registrarse para
ser preferidos para autenticar víctimas en su región.
- **Validadores regionales de publicación** (por ejemplo, el Banco de Datos de
  Violencia Política del CINEP en Colombia): una organización de derechos
humanos reconocida de la región que realiza la auditoría final para su región y
certifica casos en la blockchain de Celo. Mantiene su propio sistema de
información interno con acceso completo a todos los datos de su región. También
ayuda a autenticar víctimas y sus familiares cuando presentan una reclamación.

### 3.3 Roles profesionales y financiadores

- **Usuarios profesionales** (investigadores, periodistas, empresas de
  seguridad, instituciones): acceden a la base de datos de casos y herramientas
especializadas mediante un **sistema de créditos**. Compran créditos según su
país y rol.
- **Donantes**: donan USDT para documentar casos en regiones específicas o como
  micro-reparaciones a víctimas registradas en la plataforma. Reciben
reconocimiento y créditos de cortesía.

## 4. Agente de IA y mercado de pre-alertas

El agente de IA es una innovación central de SIVeL 3:

1. **Monitorea fuentes públicas** (RSS, ReliefWeb API, HRW, Amnistía, etc.) de
   forma gratuita.
2. **Detecta posibles eventos** usando un LLM pequeño.
3. **Genera pre-alertas** —informes estructurados en JSON siguiendo la
   metodología SIVeL y el marco conceptual del Banco de Datos— y las publica en
la sección correspondiente de sivel.xyz con certificación blockchain.
4. **Verifica duplicados** consultando la base de datos existente, asegurando
   que no se publiquen pre-alertas redundantes.

**Mercado de pre-alertas (precios en créditos):**

- **Publicar una pre-alerta**: 100 créditos.
- **Exportar una pre-alerta, pre-caso o caso a JSON/XML**: 50 créditos (equivale
  a ver completa la pre-alerta y el pre-caso).
- **Recompensa por alerta verificada**: 200 a 500 créditos.
- **100 créditos corresponden a 1 USDT en Colombia**; el precio variará según
  país y rol de quien compra.

Los ciudadanos navegan por las pre-alertas disponibles en un mapa interactivo.
Para acceder a los detalles completos, pagan en créditos. Tras la compra,
investigan, mejoran y envían la pre-alerta como alerta ciudadana. Si un
Documentador verifica la alerta, el ciudadano recibe la recompensa en créditos.

## 5. Acceso graduado y créditos

SIVeL 3 usa un sistema de **créditos que se gastan por operación**. Los créditos
se compran con USDT, se reciben gratuitamente cada mes (cuota) y se ganan por
contribuciones (recompensas).

| Nivel | Acceso | Coste | Audiencia |
| :---- | :---- | :---- | :---- |
| **Víctima acreditada** | Completo a sus casos, sin cuota, sin créditos | $0 |
Víctimas y familiares verificados |
| **Público general (sin billetera)** | Mapa con filtro fijo por omisión | $0 |
Visitantes ocasionales |
| **Público general (con billetera)** | Mapa con filtro móvil + cuota gratuita
mensual de créditos | $0 hasta agotar cuota | Registrados con billetera |
| **Investigador básico** (billetera verificada) | Cuota profesional + API |
Créditos comprados | Académicos, periodistas |
| **Profesional** (billetera verificada) | Cuota profesional ampliada + API
completa | Créditos comprados | ONGs, empresas de seguridad |
| **Institucional** (billetera verificada del representante) | Personalizado
(exportación masiva, soporte prioritario) | Créditos comprados | Gobiernos,
universidades |

**Reglas del acceso:**

- **La noticia original es gratuita en su fuente** (por ahora, el Banco de Datos
  del CINEP con URLs tipo `https://base.nocheyniebla.org/casos/<id>`). Lo que
gasta créditos es el **acceso estructurado**: el caso con metadatos, filtros,
agregados y exportación.
- **La fuente confidencial** (notas de ciudadanos, documentadores, testimonios
  directos) **nunca se revela**, ni siquiera a quien compra créditos o exporta.
- **La cuota gratuita mensual** existe porque el servicio cuesta. No es una
  barrera económica para el acceso básico; es una forma de sostenerlo.
- **Las víctimas están exentas** de la cuota y de los créditos.

## 6. Modelo financiero y distribución de ingresos

Los porcentajes se aplican al ingreso neto que llega al fondo de donación de una
región, y a los ingresos por suscripción y créditos. No se aplican a la reserva
SLEARN: cada donación se divide en cadena cuando el backend la verifica, **10% a
la reserva SLEARN** y **90% al fondo de la región**. Si el paso SLEARN no está
disponible, el 100% va al fondo regional.

| Destinatario | Porcentaje | Notas |
| :---- | :---- | :---- |
| **Banco de Datos del CINEP** | 20% | Acceso a datos, marco conceptual, proceso
interno. Sujeto a que siga produciendo información y manteniendo principios
éticos; sujeto a cambio. |
| **Pasos de Jesús (operador)** | 30% | Tope de **$1,500 USD por mes**.
Operación, desarrollo, hosting, agente de IA, capital semilla. |
| **Documentadores independientes** | 30% | Créditos mensuales; si hay USDT en
el fondo, también USDT. |
| **Fondo de Restauración (víctimas)** | 5% | Bono de bienvenida, reparaciones,
eventos conmemorativos, reforestación. |
| **Fondo de Iglesias** | 5% | Iglesias pacifistas verificadas (vía learn.tg). |
| **Reinversión** | 10% | Marketing, nuevas funcionalidades, hackathons. |

**Implementación:** `SIVeL3RegionalDonationV2` mantiene el saldo de cada región
y `withdraw` lo libera al destino que el operador elija. El Fondo de
Restauración y el Fondo de Iglesias (5% cada uno) están pendientes. Los pagos de
recompensas a ciudadanos (200–500 créditos por alerta verificada) ya se liberan
del fondo regional a través de `SIVeL3RewardEscrow`.

**Mecanismo de tope:** si el 30% de los ingresos mensuales para PdJ supera los
$1,500 USD, el excedente se distribuye equitativamente entre el Fondo de
Restauración, el Fondo de Iglesias y cada contrato regional activo.

**Ajustes:** Pasos de Jesús puede cambiar los porcentajes para abordar
preocupaciones operativas, éticas o legales, informando a todos los usuarios de
la plataforma.

**Licencia de datos:** los casos procedentes del Banco de Datos del CINEP tienen
licencia **Creative Commons Attribution (CC BY)**. La información procedente de
usuarios del sistema y del agente de IA es de **dominio público**.

**Diezmo unificado:** el 10% de todos los ingresos (donaciones, suscripciones,
créditos) se destina a iglesias verificadas (5%, a la billetera que learn.tg ya
tiene como fondo de iglesias) y al Fondo de Restauración (5%, a otra billetera
manejada por el sistema), según `PRINCIPLES.md`.

## 7. Sostenibilidad

- **La compra de créditos con USDT es la entrada de dinero real.**
  `CREDITS_TREASURY_ADDRESS` debe definirse antes de habilitar
`/api/credits/purchase`.
- **El precio base (100 créditos = 1 USDT en Colombia) y la recompensa (200–500
  créditos) mantienen el flujo.** El precio varía según país y rol.
- **El ingreso por créditos entra al cálculo del diezmo** (5% iglesias, 5% Fondo
  de Restauración).
- **El operador financia sivel.xyz con sus ingresos personales** hasta que el
  modelo alcance ingresos sostenibles.

## 8. Escalabilidad

Este mecanismo descentralizado y de financiación híbrida es inherentemente
escalable. A medida que el proyecto crece, se pueden añadir nuevas regiones,
permitiendo que el sistema se expanda orgánicamente donde haya necesidad de
testimonio ético y apoyo comunitario.

**Uso:** al iniciar en una nueva región, el operador del servicio (Pasos de
Jesús) puede cumplir inicialmente el rol de documentador mientras surgen
documentadores locales.

## 9. Métricas de éxito

- **Integridad del sistema**: 1 Validador Regional y al menos 3 Documentadores
  incorporados (de los cuales al menos 1 es de la Red de Bancos de Datos en
Colombia).
- **Efectividad del agente de IA**: el agente genera consistentemente
  pre-alertas relevantes que conducen a alertas ciudadanas verificadas.
- **Participación ciudadana**: un número creciente de ciudadanos activos compra,
  investiga y mejora pre-alertas.
- **Registro inmutable**: flujo constante de casos documentados y certificados
  en Celo.
- **Sostenibilidad**: el modelo de pago por investigador genera ingresos
  suficientes para cubrir costos operativos, hardware y estipendios de
Documentadores.
- **Donaciones a víctimas**: las víctimas reciben las donaciones realizadas.
- **Funcionalidad de la plataforma**: toda la funcionalidad central implementada
  y operativa en producción en sivel.xyz.
- **Ingreso recurrente**: suscripciones activas, retención, churn.
- **Costo por caso documentado**: para saber si el modelo es sostenible o solo
  no deficitario.

---

**Creado:** 2026-12-09
**Estado:** Borrador para revisión del equipo. No publicar hasta que el operador
lo apruebe.
